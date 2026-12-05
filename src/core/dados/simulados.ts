import { db } from './db';
import { ativos, atualizar, criar, excluir } from './repositorio';
import type { Disciplina, ProvaConfig, RegraPontuacao, Simulado, SimuladoItem } from './tipos';
import { ErroValidacao, pontuacaoLiquida, validarResultado, verificarMinimos, type VerificacaoMinimos } from '../calculos/pontuacao';
import { hojeIso } from '../calculos/datas';
import { somarDias } from '../calculos/revisoes';

export class ErroSimulado extends Error {}

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

export interface AgendaSimulado {
  concurso_id: string;
  nome: string;
  banca: string;
  data_prevista: string;
  observacao: string;
}

export interface Repeticao {
  /** Quantas semanas seguidas (1 = só a data informada). */
  semanas: number;
}

export async function simuladosDoConcurso(concursoId: string): Promise<Simulado[]> {
  return ativos(await db.simulados.where('concurso_id').equals(concursoId).toArray());
}

export async function itensDoSimulado(simuladoId: string): Promise<SimuladoItem[]> {
  return ativos(await db.simulado_itens.where('simulado_id').equals(simuladoId).toArray());
}

/** Agenda um simulado; com repetição, cria um por semana no mesmo dia da semana (ex.: todo sábado). */
export async function agendarSimulado(a: AgendaSimulado, rep: Repeticao = { semanas: 1 }): Promise<Simulado[]> {
  if (!a.nome.trim()) throw new ErroSimulado('Dê um nome ao simulado.');
  if (!RE_DATA.test(a.data_prevista)) throw new ErroSimulado('Informe a data prevista.');
  if (!Number.isInteger(rep.semanas) || rep.semanas < 1 || rep.semanas > 52) throw new ErroSimulado('A repetição deve ser de 1 a 52 semanas.');
  const criados: Simulado[] = [];
  for (let i = 0; i < rep.semanas; i++) {
    criados.push(await criar<Simulado>('simulados', {
      concurso_id: a.concurso_id,
      nome: rep.semanas > 1 ? `${a.nome.trim()} ${i + 1}` : a.nome.trim(),
      banca: a.banca.trim(), data_prevista: somarDias(a.data_prevista, 7 * i), data_realizada: null,
      status: 'agendado', total: 0, acertos: 0, erros: 0, brancos: 0, observacao: a.observacao,
    }));
  }
  return criados;
}

export async function editarAgenda(id: string, a: Omit<AgendaSimulado, 'concurso_id'>): Promise<void> {
  if (!a.nome.trim()) throw new ErroSimulado('Dê um nome ao simulado.');
  if (!RE_DATA.test(a.data_prevista)) throw new ErroSimulado('Informe a data prevista.');
  await atualizar<Simulado>('simulados', id, { nome: a.nome.trim(), banca: a.banca.trim(), data_prevista: a.data_prevista, observacao: a.observacao });
}

/** Adia para uma nova data (o simulado volta a ficar agendado; o status "adiado" fica no histórico de auditoria). */
export async function adiarSimulado(id: string, novaData: string): Promise<void> {
  if (!RE_DATA.test(novaData)) throw new ErroSimulado('Informe a nova data.');
  const s = await db.simulados.get(id);
  if (!s || s.status === 'realizado') throw new ErroSimulado('Só é possível adiar um simulado que ainda não foi feito.');
  await atualizar<Simulado>('simulados', id, { status: 'adiado', data_prevista: novaData });
}

export async function cancelarSimulado(id: string): Promise<void> {
  await atualizar<Simulado>('simulados', id, { status: 'cancelado' });
}

export async function excluirSimulado(id: string): Promise<void> {
  for (const i of await itensDoSimulado(id)) await excluir('simulado_itens', i.id);
  await excluir('simulados', id);
}

export interface ItemResultado {
  disciplina_id: string;
  acertos: number;
  erros: number;
  brancos: number;
}

/** Registra (ou corrige) o resultado por disciplina. O total do simulado é a soma dos itens. */
export async function registrarResultado(id: string, dataRealizada: string, itens: ItemResultado[], observacao: string): Promise<Simulado> {
  const s = await db.simulados.get(id);
  if (!s || s.excluido_em) throw new ErroSimulado('Simulado não encontrado.');
  if (!RE_DATA.test(dataRealizada)) throw new ErroSimulado('Informe a data em que o simulado foi feito.');
  if (dataRealizada > hojeIso()) throw new ErroSimulado('A data de realização não pode estar no futuro.');
  const validos = itens.filter((i) => i.acertos + i.erros + i.brancos > 0);
  if (!validos.length) throw new ErroSimulado('Informe o resultado de pelo menos uma disciplina.');
  const ids = new Set<string>();
  for (const i of validos) {
    const d = await db.disciplinas.get(i.disciplina_id);
    if (!d || d.excluido_em || d.concurso_id !== s.concurso_id) throw new ErroSimulado('Disciplina não pertence ao concurso.');
    if (ids.has(i.disciplina_id)) throw new ErroSimulado(`A disciplina ${d.nome} aparece duas vezes.`);
    ids.add(i.disciplina_id);
    try {
      validarResultado({ total: i.acertos + i.erros + i.brancos, acertos: i.acertos, erros: i.erros, brancos: i.brancos });
    } catch (e) {
      throw new ErroSimulado(`${d.nome}: ${e instanceof ErroValidacao ? e.message : 'valores inválidos.'}`);
    }
  }
  // Substitui os itens anteriores (correção de resultado).
  for (const antigo of await itensDoSimulado(id)) await excluir('simulado_itens', antigo.id);
  for (const i of validos) {
    await criar<SimuladoItem>('simulado_itens', { simulado_id: id, disciplina_id: i.disciplina_id, topico_id: null, total: i.acertos + i.erros + i.brancos, acertos: i.acertos, erros: i.erros, brancos: i.brancos });
  }
  const soma = (k: 'acertos' | 'erros' | 'brancos') => validos.reduce((a, i) => a + i[k], 0);
  return atualizar<Simulado>('simulados', id, {
    status: 'realizado', data_realizada: dataRealizada, acertos: soma('acertos'), erros: soma('erros'), brancos: soma('brancos'),
    total: soma('acertos') + soma('erros') + soma('brancos'), observacao,
  });
}

export interface ResultadoProva {
  prova: ProvaConfig | null;
  nome: string;
  total: number;
  acertos: number;
  erros: number;
  brancos: number;
  nota: number;
  nota_minima: number | null;
  /** Itens da prova real; se o simulado tiver outro tamanho, a nota é só do simulado. */
  itens_prova: number | null;
}

export interface ResultadoSimulado {
  nota: number;
  porProva: ResultadoProva[];
  porDisciplina: { disciplina: Disciplina; total: number; acertos: number; erros: number; brancos: number; nota: number }[];
  /** Só é avaliado quando o simulado tem o mesmo número de itens da prova real em cada prova. */
  minimos: VerificacaoMinimos | null;
  tamanhoReal: boolean;
}

/** Nota líquida pela regra da banca, por disciplina, por prova e no total, com os mínimos do edital. */
export function calcularResultado(
  itens: SimuladoItem[], disciplinas: Disciplina[], provas: ProvaConfig[], regra: RegraPontuacao, minimoTotal: number | null,
): ResultadoSimulado {
  const discPorId = new Map(disciplinas.map((d) => [d.id, d]));
  const porDisciplina = itens.filter((i) => discPorId.has(i.disciplina_id)).map((i) => ({
    disciplina: discPorId.get(i.disciplina_id)!, total: i.total, acertos: i.acertos, erros: i.erros, brancos: i.brancos, nota: pontuacaoLiquida({ total: i.total, acertos: i.acertos, erros: i.erros, brancos: i.brancos }, regra),
  })).sort((a, b) => a.disciplina.ordem - b.disciplina.ordem);
  const grupos = new Map<string, ResultadoProva>();
  for (const d of porDisciplina) {
    const chave = d.disciplina.prova_config_id ?? '';
    const prova = provas.find((p) => p.id === chave) ?? null;
    const g = grupos.get(chave) ?? { prova, nome: prova?.nome ?? 'Sem prova definida', total: 0, acertos: 0, erros: 0, brancos: 0, nota: 0, nota_minima: prova?.nota_minima ?? null, itens_prova: prova?.num_itens ?? null };
    g.total += d.total; g.acertos += d.acertos; g.erros += d.erros; g.brancos += d.brancos; g.nota += d.nota;
    grupos.set(chave, g);
  }
  const porProva = [...grupos.values()].sort((a, b) => (a.prova?.ordem ?? 99) - (b.prova?.ordem ?? 99));
  const nota = porProva.reduce((a, p) => a + p.nota, 0);
  const tamanhoReal = provas.length > 0 && provas.every((p) => porProva.some((g) => g.prova?.id === p.id && g.total === p.num_itens));
  const minimos = tamanhoReal ? verificarMinimos(porProva.map((p) => ({ nome: p.nome, nota: p.nota, nota_minima: p.nota_minima })), minimoTotal) : null;
  return { nota, porProva, porDisciplina, minimos, tamanhoReal };
}

/** Próximo simulado agendado (inclui atrasados ainda não feitos). */
export function proximoSimulado(lista: Simulado[]): Simulado | null {
  return lista.filter((s) => s.status === 'agendado' || s.status === 'adiado').sort((a, b) => a.data_prevista.localeCompare(b.data_prevista))[0] ?? null;
}
