import { db } from './db';
import { agoraIso, ativos, atualizar, criar, novoId } from './repositorio';
import type { BlocoCiclo, CicloEstudo, Disciplina } from './tipos';
import { normalizarTexto } from '../calculos/incidenciaReferencia';

export class ErroCiclo extends Error {}

export async function cicloDoConcurso(concursoId: string): Promise<CicloEstudo | null> {
  const lista = ativos(await db.ciclos.where('concurso_id').equals(concursoId).toArray());
  return lista.sort((a, b) => a.criado_em.localeCompare(b.criado_em))[0] ?? null;
}

async function validar(concursoId: string, blocos: BlocoCiclo[]): Promise<BlocoCiclo[]> {
  if (!blocos.length) throw new ErroCiclo('Adicione pelo menos um bloco ao ciclo.');
  if (blocos.length > 100) throw new ErroCiclo('Use no máximo 100 blocos.');
  const ids = new Set((await db.disciplinas.where('concurso_id').equals(concursoId).toArray()).filter((d) => !d.excluido_em).map((d) => d.id));
  return blocos.map((b, i) => {
    if (!ids.has(b.disciplina_id)) throw new ErroCiclo(`Escolha a disciplina do bloco ${i + 1}.`);
    if (!Number.isFinite(b.minutos) || b.minutos < 5 || b.minutos > 600) throw new ErroCiclo(`O bloco ${i + 1} deve ter de 5 a 600 minutos.`);
    return { id: b.id || novoId(), disciplina_id: b.disciplina_id, minutos: Math.round(b.minutos), observacao: b.observacao.trim() };
  });
}

/** Cria o ciclo ou troca os blocos. Mantém o bloco atual quando ele continua na lista. */
export async function salvarCiclo(concursoId: string, blocos: BlocoCiclo[]): Promise<CicloEstudo> {
  const validos = await validar(concursoId, blocos);
  const atual = await cicloDoConcurso(concursoId);
  if (!atual) {
    return criar<CicloEstudo>('ciclos', { concurso_id: concursoId, blocos: validos, posicao: 0, inicio_bloco: agoraIso(), voltas: 0, ajuste_seg: 0 });
  }
  const idAtual = atual.blocos[atual.posicao]?.id;
  const novaPos = validos.findIndex((b) => b.id === idAtual);
  const mudancas: Partial<CicloEstudo> = { blocos: validos };
  if (novaPos >= 0) mudancas.posicao = novaPos;
  else Object.assign(mudancas, { posicao: Math.min(atual.posicao, validos.length - 1), inicio_bloco: agoraIso(), ajuste_seg: 0 });
  return atualizar<CicloEstudo>('ciclos', atual.id, mudancas);
}

async function exigir(id: string): Promise<CicloEstudo> {
  const c = await db.ciclos.get(id);
  if (!c || c.excluido_em) throw new ErroCiclo('Ciclo não encontrado.');
  return c;
}

/** Vai para o próximo bloco (ao passar do último, começa uma nova volta). */
export async function avancarBloco(id: string): Promise<CicloEstudo> {
  const c = await exigir(id);
  const ultimo = c.posicao >= c.blocos.length - 1;
  return atualizar<CicloEstudo>('ciclos', id, { posicao: ultimo ? 0 : c.posicao + 1, voltas: c.voltas + (ultimo ? 1 : 0), inicio_bloco: agoraIso(), ajuste_seg: 0 });
}

/** Volta para o bloco anterior, recomeçando a contagem dele. */
export async function voltarBloco(id: string): Promise<CicloEstudo> {
  const c = await exigir(id);
  if (c.posicao === 0 && c.voltas === 0) return c;
  const primeiro = c.posicao === 0;
  return atualizar<CicloEstudo>('ciclos', id, { posicao: primeiro ? c.blocos.length - 1 : c.posicao - 1, voltas: c.voltas - (primeiro ? 1 : 0), inicio_bloco: agoraIso(), ajuste_seg: 0 });
}

/** Vai direto para um bloco, recomeçando a contagem dele. */
export async function irParaBloco(id: string, posicao: number): Promise<CicloEstudo> {
  const c = await exigir(id);
  if (posicao < 0 || posicao >= c.blocos.length) throw new ErroCiclo('Bloco inválido.');
  return atualizar<CicloEstudo>('ciclos', id, { posicao, inicio_bloco: agoraIso(), ajuste_seg: 0 });
}

/** Soma (ou desconta, com valor negativo) minutos no bloco atual, para estudo feito sem cronômetro. */
export async function ajustarTempoBloco(id: string, minutos: number): Promise<CicloEstudo> {
  if (!Number.isFinite(minutos) || minutos === 0 || Math.abs(minutos) > 600) throw new ErroCiclo('Informe de 1 a 600 minutos.');
  const c = await exigir(id);
  return atualizar<CicloEstudo>('ciclos', id, { ajuste_seg: c.ajuste_seg + Math.round(minutos * 60) });
}

export async function reiniciarCiclo(id: string): Promise<CicloEstudo> {
  await exigir(id);
  return atualizar<CicloEstudo>('ciclos', id, { posicao: 0, voltas: 0, inicio_bloco: agoraIso(), ajuste_seg: 0 });
}

const PREV = /previdenc|conhecimentos especificos|seguridade/;

/**
 * Peso de cada disciplina na prova objetiva de Técnico do Seguro Social do INSS 2022 (Cebraspe, 120 itens).
 * Contagem feita no caderno de prova: Português itens 1 a 14, Ética 15 a 20, Constitucional 21 a 30,
 * Administrativo 31 a 40, Informática 41 a 45, Raciocínio lógico 46 a 50, Conhecimentos específicos 51 a 120.
 */
export const ITENS_PROVA_INSS_2022: { nome: string; disciplina: RegExp; itens: number }[] = [
  { nome: 'Conhecimentos específicos (Previdenciário)', disciplina: PREV, itens: 70 },
  { nome: 'Língua Portuguesa', disciplina: /portugu/, itens: 14 },
  { nome: 'Direito Constitucional', disciplina: /constitucional/, itens: 10 },
  { nome: 'Direito Administrativo', disciplina: /administrativo/, itens: 10 },
  { nome: 'Ética no serviço público', disciplina: /etica/, itens: 6 },
  { nome: 'Informática', disciplina: /informatica/, itens: 5 },
  { nome: 'Raciocínio lógico', disciplina: /raciocinio|logic/, itens: 5 },
];

/**
 * Ciclo sugerido para o INSS (20 h), proporcional aos itens da prova de 2022, com piso de 1 h por matéria
 * para nenhuma ficar parada. Montado com as disciplinas que existirem no edital.
 */
export const CICLO_SUGERIDO_INSS: { disciplina: RegExp; minutos: number; observacao?: string }[] = [
  { disciplina: PREV, minutos: 120 },
  { disciplina: /portugu/, minutos: 90 },
  { disciplina: /constitucional/, minutos: 60 },
  { disciplina: PREV, minutos: 120 },
  { disciplina: /administrativo/, minutos: 60 },
  { disciplina: /raciocinio|logic/, minutos: 60 },
  { disciplina: PREV, minutos: 120 },
  { disciplina: /constitucional/, minutos: 60 },
  { disciplina: /etica/, minutos: 60 },
  { disciplina: PREV, minutos: 90 },
  { disciplina: /portugu/, minutos: 60, observacao: 'Só questões' },
  { disciplina: PREV, minutos: 60, observacao: 'Revisão e questões' },
  { disciplina: /administrativo/, minutos: 60 },
  { disciplina: PREV, minutos: 120 },
  { disciplina: /informatica/, minutos: 60 },
];

export function blocosSugeridos(disciplinas: Disciplina[]): BlocoCiclo[] {
  const blocos: BlocoCiclo[] = [];
  for (const s of CICLO_SUGERIDO_INSS) {
    const d = disciplinas.find((x) => s.disciplina.test(normalizarTexto(x.nome)));
    if (d) blocos.push({ id: novoId(), disciplina_id: d.id, minutos: s.minutos, observacao: s.observacao ?? '' });
  }
  return blocos;
}

/** Diz se o ciclo já segue exatamente a sequência sugerida (mesmas disciplinas e minutos, na mesma ordem). */
export function segueSugestao(blocos: BlocoCiclo[], sugeridos: BlocoCiclo[]): boolean {
  return blocos.length === sugeridos.length && blocos.every((b, i) => b.disciplina_id === sugeridos[i].disciplina_id && b.minutos === sugeridos[i].minutos);
}

/** Troca os blocos pela sugestão e recomeça do bloco 1, mantendo as voltas já feitas. */
export async function aplicarCicloSugerido(concursoId: string, sugeridos: BlocoCiclo[]): Promise<CicloEstudo> {
  const c = await salvarCiclo(concursoId, sugeridos);
  return irParaBloco(c.id, 0);
}
