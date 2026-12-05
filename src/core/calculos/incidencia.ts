import type { FonteIncidencia, IncidenciaItem, Topico } from '../dados/tipos';

/**
 * Mínimo de itens classificados (somando todas as provas cadastradas) para mostrar percentuais.
 * Abaixo disso a tela mostra apenas as contagens e "dados insuficientes".
 */
export const AMOSTRA_INCIDENCIA = 30;

export interface IncidenciaTopico {
  /** Itens classificados neste tópico e nos subtópicos. */
  itens: number;
  /** Em quantas provas diferentes o assunto apareceu. */
  provas: number;
  /** % sobre o total de itens classificados; null quando a amostra é insuficiente. */
  pct: number | null;
}

export interface ResumoIncidencia {
  porTopico: Map<string, IncidenciaTopico>;
  porDisciplina: Map<string, IncidenciaTopico>;
  totalClassificado: number;
  fontes: number;
  suficiente: boolean;
}

/** Soma os itens classificados por tópico, levando a contagem dos subtópicos para os tópicos acima. */
export function calcularIncidencia(topicos: Topico[], itens: IncidenciaItem[], fontes: FonteIncidencia[]): ResumoIncidencia {
  const fontesValidas = new Set(fontes.filter((f) => !f.excluido_em).map((f) => f.id));
  const porId = new Map(topicos.map((t) => [t.id, t]));
  const validos = itens.filter((i) => !i.excluido_em && i.qtd_itens > 0 && fontesValidas.has(i.fonte_id) && porId.has(i.topico_id));
  const totalClassificado = validos.reduce((a, i) => a + i.qtd_itens, 0);
  const fontesUsadas = new Set(validos.map((i) => i.fonte_id));
  const suficiente = totalClassificado >= AMOSTRA_INCIDENCIA;

  const acum = new Map<string, { itens: number; fontes: Set<string> }>();
  const somar = (chave: string, qtd: number, fonte: string) => {
    const a = acum.get(chave) ?? { itens: 0, fontes: new Set<string>() };
    a.itens += qtd;
    a.fontes.add(fonte);
    acum.set(chave, a);
  };
  for (const i of validos) {
    let t: Topico | undefined = porId.get(i.topico_id);
    while (t) {
      somar(t.id, i.qtd_itens, i.fonte_id);
      t = t.parent_id ? porId.get(t.parent_id) : undefined;
    }
    somar(`disc:${porId.get(i.topico_id)!.disciplina_id}`, i.qtd_itens, i.fonte_id);
  }
  const converter = (a: { itens: number; fontes: Set<string> }): IncidenciaTopico => ({
    itens: a.itens, provas: a.fontes.size, pct: suficiente ? (a.itens / totalClassificado) * 100 : null,
  });
  const porTopico = new Map<string, IncidenciaTopico>();
  const porDisciplina = new Map<string, IncidenciaTopico>();
  for (const [k, a] of acum) {
    if (k.startsWith('disc:')) porDisciplina.set(k.slice(5), converter(a));
    else porTopico.set(k, converter(a));
  }
  return { porTopico, porDisciplina, totalClassificado, fontes: fontesUsadas.size, suficiente };
}

/** Texto padrão com a amostra, para nunca mostrar percentual sem a base. */
export function descreverAmostra(i: IncidenciaTopico | undefined, r: ResumoIncidencia): string {
  if (!r.totalClassificado) return 'sem provas classificadas';
  const base = `${i?.itens ?? 0} de ${r.totalClassificado} itens em ${r.fontes} ${r.fontes === 1 ? 'prova' : 'provas'}`;
  if (!r.suficiente) return `${base} (dados insuficientes)`;
  return base;
}
