import type { LancamentoQuestoes, RegraPontuacao } from '../dados/tipos';
import { inicioDaSemana } from './horas';

/** Mínimo de questões para julgar desempenho de um assunto. Abaixo disso: "poucos dados". */
export const AMOSTRA_MINIMA = 10;

export interface Resumo {
  total: number;
  acertos: number;
  erros: number;
  brancos: number;
  pctAcertos: number | null;
  pctErros: number | null;
  /** Pontuação líquida ÷ máximo possível, conforme a regra da banca. */
  aproveitamento: number | null;
  amostraSuficiente: boolean;
}

export function resumir(lista: Pick<LancamentoQuestoes, 'total' | 'acertos' | 'erros' | 'brancos'>[], regra: RegraPontuacao): Resumo {
  const total = lista.reduce((a, q) => a + q.total, 0);
  const acertos = lista.reduce((a, q) => a + q.acertos, 0);
  const erros = lista.reduce((a, q) => a + q.erros, 0);
  const brancos = lista.reduce((a, q) => a + q.brancos, 0);
  return {
    total, acertos, erros, brancos,
    pctAcertos: total ? (acertos / total) * 100 : null,
    pctErros: total ? (erros / total) * 100 : null,
    aproveitamento: total && regra.acerto > 0 ? ((acertos * regra.acerto + erros * regra.erro + brancos * regra.branco) / (total * regra.acerto)) * 100 : null,
    amostraSuficiente: total >= AMOSTRA_MINIMA,
  };
}

export function agrupar<T extends LancamentoQuestoes>(lista: T[], chave: (q: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const q of lista) {
    const k = chave(q);
    if (k === null) continue;
    m.set(k, [...(m.get(k) ?? []), q]);
  }
  return m;
}

/** Evolução semanal (semana começando na segunda), da mais antiga para a mais recente. */
export function evolucaoSemanal(lista: LancamentoQuestoes[], regra: RegraPontuacao): { semana: string; resumo: Resumo }[] {
  const por = agrupar(lista, (q) => inicioDaSemana(q.data));
  return [...por.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([semana, l]) => ({ semana, resumo: resumir(l, regra) }));
}
