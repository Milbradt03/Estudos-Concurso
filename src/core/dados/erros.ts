import { db } from './db';
import { ativos, atualizar, criar, excluir } from './repositorio';
import type { ErroCaderno, MotivoErro } from './tipos';
import { hojeIso, somarDias } from '../calculos/datas';

export class ErroCadernoErros extends Error {}

export const MOTIVOS_ERRO: Record<MotivoErro, string> = {
  nao_sabia: 'Não sabia',
  confundiu: 'Confundi com outra regra',
  leu_rapido: 'Li rápido',
  pegadinha: 'Caí na pegadinha',
  chute: 'Acertei no chute',
};

/** Releituras da regra: 1, 7 e 30 dias depois do erro mais recente. */
export const DIAS_REVISAO_ERRO = [1, 7, 30];

/** A partir de quantos erros na mesma regra ela vira prioridade de teoria. */
export const ERROS_PRIORIDADE = 3;

export type EntradaErro = Pick<ErroCaderno, 'concurso_id' | 'disciplina_id' | 'topico_id' | 'data' | 'afirmacao' | 'gabarito' | 'motivo' | 'regra'>;

async function validar(e: EntradaErro) {
  if (!e.disciplina_id) throw new ErroCadernoErros('Selecione a disciplina.');
  const d = await db.disciplinas.get(e.disciplina_id);
  if (!d || d.excluido_em || d.concurso_id !== e.concurso_id) throw new ErroCadernoErros('Disciplina inválida.');
  if (e.topico_id) {
    const t = await db.topicos.get(e.topico_id);
    if (!t || t.excluido_em || t.disciplina_id !== e.disciplina_id) throw new ErroCadernoErros('O tópico não pertence à disciplina.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data)) throw new ErroCadernoErros('Informe a data.');
  if (e.data > hojeIso()) throw new ErroCadernoErros('A data não pode estar no futuro.');
  if (!e.afirmacao.trim()) throw new ErroCadernoErros('Resuma a afirmação da questão.');
  if (!e.regra.trim()) throw new ErroCadernoErros('Escreva a regra certa.');
  if (e.gabarito !== 'certo' && e.gabarito !== 'errado') throw new ErroCadernoErros('Marque o gabarito: certo ou errado.');
  if (!(e.motivo in MOTIVOS_ERRO)) throw new ErroCadernoErros('Escolha o motivo.');
}

const limpar = (e: EntradaErro): EntradaErro => ({ ...e, afirmacao: e.afirmacao.trim(), regra: e.regra.trim() });

/** Data da próxima releitura, ou null se as 3 já foram feitas. Nunca cai antes de amanhã. */
export function proximaRevisaoErro(ultimoErro: string, revisoesFeitas: number, hoje = hojeIso()): string | null {
  const dias = DIAS_REVISAO_ERRO[revisoesFeitas];
  if (dias === undefined) return null;
  const prevista = somarDias(ultimoErro, dias);
  const amanha = somarDias(hoje, 1);
  return revisoesFeitas > 0 && prevista < amanha ? amanha : prevista;
}

export async function anotarErro(e: EntradaErro): Promise<ErroCaderno> {
  await validar(e);
  return criar<ErroCaderno>('erros', {
    ...limpar(e), vezes: 1, ultimo_erro: e.data, revisoes_feitas: 0, proxima_revisao: proximaRevisaoErro(e.data, 0),
  });
}

export async function editarErro(id: string, e: EntradaErro): Promise<void> {
  await validar(e);
  await atualizar<ErroCaderno>('erros', id, limpar(e));
}

export async function excluirErro(id: string): Promise<void> {
  await excluir('erros', id);
}

async function exigir(id: string): Promise<ErroCaderno> {
  const e = await db.erros.get(id);
  if (!e || e.excluido_em) throw new ErroCadernoErros('Anotação não encontrada.');
  return e;
}

/** Releu a regra e lembrou: passa para a próxima releitura (1 → 7 → 30 dias). */
export async function revisarErro(id: string, hoje = hojeIso()): Promise<ErroCaderno> {
  const e = await exigir(id);
  const feitas = Math.min(DIAS_REVISAO_ERRO.length, e.revisoes_feitas + 1);
  return atualizar<ErroCaderno>('erros', id, { revisoes_feitas: feitas, proxima_revisao: proximaRevisaoErro(e.ultimo_erro, feitas, hoje) });
}

/** Errou a mesma regra de novo: soma um erro e recomeça as releituras a partir de hoje. */
export async function errarDeNovo(id: string, hoje = hojeIso()): Promise<ErroCaderno> {
  const e = await exigir(id);
  return atualizar<ErroCaderno>('erros', id, { vezes: e.vezes + 1, ultimo_erro: hoje, revisoes_feitas: 0, proxima_revisao: proximaRevisaoErro(hoje, 0) });
}

export async function errosDoConcurso(concursoId: string): Promise<ErroCaderno[]> {
  return ativos(await db.erros.where('concurso_id').equals(concursoId).toArray())
    .sort((a, b) => b.ultimo_erro.localeCompare(a.ultimo_erro) || b.criado_em.localeCompare(a.criado_em));
}

/** Anotações com releitura para hoje ou atrasada. */
export function errosParaRevisar<T extends Pick<ErroCaderno, 'proxima_revisao'>>(lista: T[], hoje = hojeIso()): T[] {
  return lista.filter((e) => e.proxima_revisao !== null && e.proxima_revisao <= hoje);
}

export const ehPrioridade = (e: Pick<ErroCaderno, 'vezes'>) => e.vezes >= ERROS_PRIORIDADE;

/** Soma os erros (contando as repetições) por tópico; sem tópico, agrupa na disciplina. Maior primeiro. */
export function errosPorAssunto(lista: Pick<ErroCaderno, 'disciplina_id' | 'topico_id' | 'vezes'>[]): { disciplina_id: string; topico_id: string | null; erros: number; anotacoes: number }[] {
  const m = new Map<string, { disciplina_id: string; topico_id: string | null; erros: number; anotacoes: number }>();
  for (const e of lista) {
    const k = e.topico_id ?? `d:${e.disciplina_id}`;
    const x = m.get(k) ?? { disciplina_id: e.disciplina_id, topico_id: e.topico_id, erros: 0, anotacoes: 0 };
    x.erros += e.vezes;
    x.anotacoes++;
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.erros - a.erros || b.anotacoes - a.anotacoes);
}
