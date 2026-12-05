import type { SessaoEstudo } from '../dados/tipos';
import { hojeIso } from './datas';

/** Sessões que contam como horas estudadas: concluídas e não excluídas. */
export function sessoesValidas(sessoes: SessaoEstudo[]): SessaoEstudo[] {
  return sessoes.filter((s) => !s.excluido_em && s.estado === 'concluida');
}

/** Dia local (AAAA-MM-DD) em que a sessão começou. Sessões que passam da meia-noite contam no dia de início. */
export function diaDaSessao(s: Pick<SessaoEstudo, 'inicio'>): string {
  return hojeIso(new Date(s.inicio));
}

function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  return hojeIso(new Date(a, m - 1, d + n));
}

/** Segunda-feira da semana do dia informado. */
export function inicioDaSemana(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number);
  const semana = new Date(a, m - 1, d).getDay(); // 0 = domingo
  return somarDias(dia, -((semana + 6) % 7));
}

export interface Periodo {
  inicio: string; // AAAA-MM-DD inclusive
  fim: string; // AAAA-MM-DD inclusive
}

export function periodoHoje(hoje = hojeIso()): Periodo {
  return { inicio: hoje, fim: hoje };
}

export function periodoSemana(hoje = hojeIso(), deslocamento = 0): Periodo {
  const ini = somarDias(inicioDaSemana(hoje), 7 * deslocamento);
  return { inicio: ini, fim: somarDias(ini, 6) };
}

export function periodoMes(hoje = hojeIso(), deslocamento = 0): Periodo {
  const [a, m] = hoje.split('-').map(Number);
  const ini = new Date(a, m - 1 + deslocamento, 1);
  const fim = new Date(a, m + deslocamento, 0);
  return { inicio: hojeIso(ini), fim: hojeIso(fim) };
}

export function noPeriodo(s: SessaoEstudo, p: Periodo): boolean {
  const d = diaDaSessao(s);
  return d >= p.inicio && d <= p.fim;
}

export function totalSegundos(sessoes: SessaoEstudo[]): number {
  return sessoes.reduce((a, s) => a + s.duracao_efetiva_seg, 0);
}

export function somarPor<K extends string>(sessoes: SessaoEstudo[], chave: (s: SessaoEstudo) => K | null): Map<K, number> {
  const m = new Map<K, number>();
  for (const s of sessoes) {
    const k = chave(s);
    if (k === null) continue;
    m.set(k, (m.get(k) ?? 0) + s.duracao_efetiva_seg);
  }
  return m;
}

/** Série diária contínua (inclui dias sem estudo, com zero). */
export function serieDiaria(sessoes: SessaoEstudo[], p: Periodo): { dia: string; segundos: number }[] {
  const por = somarPor(sessoes, diaDaSessao);
  const saida: { dia: string; segundos: number }[] = [];
  for (let d = p.inicio; d <= p.fim; d = somarDias(d, 1)) saida.push({ dia: d, segundos: por.get(d) ?? 0 });
  return saida;
}

/** Total por dia da semana (segunda a domingo). */
export function porDiaDaSemana(sessoes: SessaoEstudo[]): number[] {
  const t = [0, 0, 0, 0, 0, 0, 0];
  for (const s of sessoes) t[(new Date(s.inicio).getDay() + 6) % 7] += s.duracao_efetiva_seg;
  return t;
}

/** Totais mensais dos últimos `n` meses, do mais antigo ao atual. */
export function serieMensal(sessoes: SessaoEstudo[], n: number, hoje = hojeIso()): { mes: string; segundos: number }[] {
  const por = somarPor(sessoes, (s) => diaDaSessao(s).slice(0, 7));
  return Array.from({ length: n }, (_, i) => {
    const mes = periodoMes(hoje, i - n + 1).inicio.slice(0, 7);
    return { mes, segundos: por.get(mes) ?? 0 };
  });
}

export const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function rotuloMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]}/${String(a).slice(2)}`;
}
