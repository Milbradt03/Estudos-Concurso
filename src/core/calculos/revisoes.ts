import { hojeIso } from './datas';

/** Soma dias a uma data AAAA-MM-DD (calendário local). */
export function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  return hojeIso(new Date(a, m - 1, d + n));
}

/**
 * Datas das revisões contadas a partir da data do primeiro estudo.
 * Padrão: D+7, D+14, D+24, D+34, D+44, D+54. Uma revisão feita com atraso não desloca as seguintes.
 */
export function datasRevisao(primeiroEstudo: string, intervalos: number[]): string[] {
  return intervalos.map((n) => somarDias(primeiroEstudo, n));
}

export function validarIntervalos(intervalos: number[]): string | null {
  if (!intervalos.length) return 'Informe pelo menos um intervalo.';
  if (intervalos.some((n) => !Number.isInteger(n) || n <= 0 || n > 730)) return 'Os intervalos devem ser números inteiros de 1 a 730 dias.';
  for (let i = 1; i < intervalos.length; i++) {
    if (intervalos[i] <= intervalos[i - 1]) return 'Os intervalos devem ser crescentes (cada um contado a partir do primeiro estudo).';
  }
  return null;
}

export type SituacaoRevisao = 'atrasada' | 'hoje' | 'futura' | 'concluida' | 'cancelada';

export function situacaoRevisao(r: { status: string; data_prevista: string }, hoje = hojeIso()): SituacaoRevisao {
  if (r.status === 'concluida') return 'concluida';
  if (r.status === 'cancelada') return 'cancelada';
  if (r.data_prevista < hoje) return 'atrasada';
  if (r.data_prevista === hoje) return 'hoje';
  return 'futura';
}

/** Dias de `de` até `ate` (datas AAAA-MM-DD); positivo se `ate` é depois. */
export function diasEntre(de: string, ate: string): number {
  const utc = (s: string) => { const [a, m, d] = s.split('-').map(Number); return Date.UTC(a, m - 1, d); };
  return Math.round((utc(ate) - utc(de)) / 86_400_000);
}
