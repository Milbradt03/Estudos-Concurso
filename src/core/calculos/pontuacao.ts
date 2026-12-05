import type { RegraPontuacao } from '../dados/tipos';

export interface Resultado {
  total: number;
  acertos: number;
  erros: number;
  brancos: number;
}

export class ErroValidacao extends Error {}

/** Garante que acertos + erros + brancos = total e que nada é negativo. */
export function validarResultado(r: Resultado): void {
  for (const [campo, valor] of Object.entries(r)) {
    if (!Number.isInteger(valor) || valor < 0) {
      throw new ErroValidacao(`"${campo}" deve ser um número inteiro maior ou igual a zero.`);
    }
  }
  if (r.acertos + r.erros + r.brancos !== r.total) {
    throw new ErroValidacao(
      `Acertos (${r.acertos}) + erros (${r.erros}) + em branco (${r.brancos}) devem somar o total (${r.total}).`,
    );
  }
}

/**
 * Pontuação líquida conforme a regra da banca.
 * CEBRASPE (edital INSS 2022, item 8.13.2): +1 por acerto, -1 por erro, 0 em branco.
 */
export function pontuacaoLiquida(r: Resultado, regra: RegraPontuacao): number {
  validarResultado(r);
  return r.acertos * regra.acerto + r.erros * regra.erro + r.brancos * regra.branco;
}

/** Percentual de acertos sobre as questões respondidas e em branco (total). Null sem dados. */
export function percentualAcertos(r: Resultado): number | null {
  if (r.total === 0) return null;
  return (r.acertos / r.total) * 100;
}

/** Aproveitamento líquido: pontuação líquida ÷ pontuação máxima possível, em %. */
export function aproveitamentoLiquido(r: Resultado, regra: RegraPontuacao): number | null {
  if (r.total === 0 || regra.acerto <= 0) return null;
  return (pontuacaoLiquida(r, regra) / (r.total * regra.acerto)) * 100;
}

export interface ProvaComMinimo {
  nome: string;
  nota: number;
  nota_minima: number | null;
}

export interface VerificacaoMinimos {
  aprovado: boolean;
  motivos: string[];
}

/** Verifica as notas mínimas por prova e no conjunto (INSS 2022, item 8.13.4). */
export function verificarMinimos(
  provas: ProvaComMinimo[],
  minimoTotal: number | null,
): VerificacaoMinimos {
  const motivos: string[] = [];
  for (const p of provas) {
    if (p.nota_minima !== null && p.nota < p.nota_minima) {
      motivos.push(`${p.nome}: ${p.nota} pontos, abaixo do mínimo de ${p.nota_minima}.`);
    }
  }
  const soma = provas.reduce((acc, p) => acc + p.nota, 0);
  if (minimoTotal !== null && soma < minimoTotal) {
    motivos.push(`Total: ${soma} pontos, abaixo do mínimo de ${minimoTotal}.`);
  }
  return { aprovado: motivos.length === 0, motivos };
}
