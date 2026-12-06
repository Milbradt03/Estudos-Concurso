import type { Disciplina, Topico } from '../dados/tipos';
import { REFERENCIA_CEBRASPE, type AssuntoReferencia, type DisciplinaReferencia } from '../referencias/incidenciaCebraspe';

export function normalizarTexto(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export type FaixaIncidencia = 'alta' | 'media' | 'baixa' | 'sem_dado';

export interface ParteIncidencia {
  assunto: AssuntoReferencia;
  /** Parte do percentual do assunto atribuída a este tópico (dividido quando vários tópicos tratam do mesmo assunto). */
  pct: number;
  divididoEm: number;
}

export interface IncidenciaTopico {
  /** Soma das partes do próprio tópico e dos subtópicos (% das questões da disciplina). */
  pct: number;
  partes: ParteIncidencia[];
  faixa: FaixaIncidencia;
  /** Código do tópico acima que já conta os assuntos deste (quando este não tem percentual próprio). */
  contadoEm: string | null;
}

export interface IncidenciaDisciplina {
  referencia: DisciplinaReferencia;
  /** % das questões da disciplina que caiu em algum tópico do edital. */
  cobertura: number;
  /** Assuntos da fonte sem tópico correspondente no edital (cobrados de forma transversal ou fora do edital). */
  semTopico: AssuntoReferencia[];
  /** Ligação de cada assunto aos tópicos encontrados. */
  ligacoes: { assunto: AssuntoReferencia; topicos: Topico[] }[];
}

export interface ResultadoIncidenciaReferencia {
  porTopico: Map<string, IncidenciaTopico>;
  porDisciplina: Map<string, IncidenciaDisciplina>;
}

export function faixaIncidencia(pct: number | null): FaixaIncidencia {
  if (pct === null || pct <= 0) return 'sem_dado';
  return pct >= 10 ? 'alta' : pct >= 4 ? 'media' : 'baixa';
}

export const ROTULO_FAIXA_INCIDENCIA: Record<FaixaIncidencia, string> = {
  alta: 'Muito cobrado', media: 'Cobrado com frequência média', baixa: 'Pouco cobrado', sem_dado: 'Sem dado na fonte',
};

export function referenciaDaDisciplina(nome: string, refs = REFERENCIA_CEBRASPE): DisciplinaReferencia | null {
  const n = normalizarTexto(nome);
  return refs.find((r) => r.disciplina.test(n)) ?? null;
}

/**
 * Liga os assuntos da referência aos tópicos do edital pelo texto.
 * Quando um assunto aparece num tópico e também nos subtópicos dele, fica só no tópico mais alto.
 * Quando aparece em vários tópicos independentes, o percentual é dividido igualmente entre eles.
 */
export function calcularIncidenciaReferencia(disciplinas: Disciplina[], topicos: Topico[], refs = REFERENCIA_CEBRASPE): ResultadoIncidenciaReferencia {
  const porTopico = new Map<string, IncidenciaTopico>();
  const porDisciplina = new Map<string, IncidenciaDisciplina>();
  const porId = new Map(topicos.map((t) => [t.id, t]));
  const ancestrais = (t: Topico): Set<string> => {
    const s = new Set<string>();
    for (let p = t.parent_id ? porId.get(t.parent_id) : undefined; p; p = p.parent_id ? porId.get(p.parent_id) : undefined) s.add(p.id);
    return s;
  };
  const proprias = new Map<string, ParteIncidencia[]>();

  for (const d of disciplinas) {
    const ref = referenciaDaDisciplina(d.nome, refs);
    if (!ref) continue;
    const daDisc = topicos.filter((t) => t.disciplina_id === d.id);
    const textos = new Map(daDisc.map((t) => [t.id, normalizarTexto(t.titulo)]));
    const ligacoes: IncidenciaDisciplina['ligacoes'] = [];
    for (const a of ref.assuntos) {
      if (!a.busca) { ligacoes.push({ assunto: a, topicos: [] }); continue; }
      const achados = daDisc.filter((t) => a.busca!.test(textos.get(t.id)!));
      const ids = new Set(achados.map((t) => t.id));
      const maisAltos = achados.filter((t) => ![...ancestrais(t)].some((x) => ids.has(x)));
      ligacoes.push({ assunto: a, topicos: maisAltos });
      for (const t of maisAltos) {
        const l = proprias.get(t.id) ?? [];
        l.push({ assunto: a, pct: a.pct / maisAltos.length, divididoEm: maisAltos.length });
        proprias.set(t.id, l);
      }
    }
    const comTopico = ligacoes.filter((l) => l.topicos.length);
    porDisciplina.set(d.id, {
      referencia: ref,
      cobertura: comTopico.reduce((s, l) => s + l.assunto.pct, 0),
      semTopico: ligacoes.filter((l) => !l.topicos.length && l.assunto.pct > 0).map((l) => l.assunto),
      ligacoes,
    });

    // Soma de baixo para cima: cada tópico = partes próprias + subtópicos.
    const filhos = new Map<string, Topico[]>();
    for (const t of daDisc) if (t.parent_id) filhos.set(t.parent_id, [...(filhos.get(t.parent_id) ?? []), t]);
    const somar = (t: Topico): number => {
      const partes = proprias.get(t.id) ?? [];
      const total = partes.reduce((s, p) => s + p.pct, 0) + (filhos.get(t.id) ?? []).reduce((s, f) => s + somar(f), 0);
      porTopico.set(t.id, { pct: total, partes, faixa: faixaIncidencia(total), contadoEm: null });
      return total;
    };
    for (const t of daDisc) if (!t.parent_id || !porId.has(t.parent_id)) somar(t);
    for (const t of daDisc) {
      const inc = porTopico.get(t.id)!;
      if (inc.pct > 0) continue;
      for (let p = t.parent_id ? porId.get(t.parent_id) : undefined; p; p = p.parent_id ? porId.get(p.parent_id) : undefined) {
        if (proprias.get(p.id)?.length) { inc.contadoEm = p.codigo; break; }
      }
    }
  }
  return { porTopico, porDisciplina };
}

export function formatarPct(v: number, casas = 1): string {
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: casas })}%`;
}
