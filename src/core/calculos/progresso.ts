import type { LancamentoQuestoes, Revisao, SessaoEstudo, StatusTopico, Topico } from '../dados/tipos';

export const ROTULO_STATUS: Record<StatusTopico, string> = {
  nao_iniciado: 'Não iniciado',
  em_andamento: 'Em andamento',
  estudado: 'Estudado',
  revisao_pendente: 'Revisão pendente',
  revisado: 'Revisado',
  dominado: 'Dominado',
};

export const ORDEM_STATUS: StatusTopico[] = ['nao_iniciado', 'em_andamento', 'estudado', 'revisao_pendente', 'revisado', 'dominado'];

/** Um tópico conta como concluído a partir de "Estudado". */
export function concluido(status: StatusTopico): boolean {
  return status !== 'nao_iniciado' && status !== 'em_andamento';
}

export interface MetricasTopico {
  /** % de subtópicos-folha concluídos (para folhas: 0 ou 100). */
  conclusao: number;
  folhas: number;
  folhasConcluidas: number;
  primeiroEstudo: string | null; // ISO
  ultimaRevisao: string | null; // AAAA-MM-DD
  proximaRevisao: string | null; // AAAA-MM-DD
  segundos: number;
  questoes: number;
  acertos: number;
  /** Null quando não há questões: ausência de dados não é desempenho ruim. */
  percentualAcertos: number | null;
}

export interface DadosProgresso {
  topicos: Topico[];
  sessoes: SessaoEstudo[];
  revisoes: Revisao[];
  questoes: LancamentoQuestoes[];
}

/**
 * Calcula as métricas de cada tópico somando as dos subtópicos.
 * Só considera registros não excluídos e sessões concluídas.
 */
export function calcularMetricas(d: DadosProgresso): Map<string, MetricasTopico> {
  const filhos = new Map<string | null, Topico[]>();
  for (const t of d.topicos) {
    const lista = filhos.get(t.parent_id) ?? [];
    lista.push(t);
    filhos.set(t.parent_id, lista);
  }
  const sessoesPor = agrupar(d.sessoes.filter((s) => !s.excluido_em && s.estado === 'concluida' && s.topico_id), (s) => s.topico_id!);
  const revisoesPor = agrupar(d.revisoes.filter((r) => !r.excluido_em), (r) => r.topico_id);
  const questoesPor = agrupar(d.questoes.filter((q) => !q.excluido_em && q.topico_id), (q) => q.topico_id!);

  const resultado = new Map<string, MetricasTopico>();
  const calcular = (t: Topico): MetricasTopico => {
    const sess = sessoesPor.get(t.id) ?? [];
    const revs = revisoesPor.get(t.id) ?? [];
    const qs = questoesPor.get(t.id) ?? [];
    const proprio: MetricasTopico = {
      conclusao: 0,
      folhas: 0,
      folhasConcluidas: 0,
      primeiroEstudo: minimo(sess.map((s) => s.inicio)),
      ultimaRevisao: maximo(revs.filter((r) => r.data_realizada).map((r) => r.data_realizada!)),
      proximaRevisao: minimo(revs.filter((r) => r.status === 'pendente').map((r) => r.data_prevista)),
      segundos: sess.reduce((a, s) => a + s.duracao_efetiva_seg, 0),
      questoes: qs.reduce((a, q) => a + q.total, 0),
      acertos: qs.reduce((a, q) => a + q.acertos, 0),
      percentualAcertos: null,
    };
    const subs = (filhos.get(t.id) ?? []).map(calcular);
    if (!subs.length) {
      proprio.folhas = 1;
      proprio.folhasConcluidas = concluido(t.status) ? 1 : 0;
    }
    for (const s of subs) {
      proprio.folhas += s.folhas;
      proprio.folhasConcluidas += s.folhasConcluidas;
      proprio.segundos += s.segundos;
      proprio.questoes += s.questoes;
      proprio.acertos += s.acertos;
      proprio.primeiroEstudo = minimo([proprio.primeiroEstudo, s.primeiroEstudo]);
      proprio.ultimaRevisao = maximo([proprio.ultimaRevisao, s.ultimaRevisao]);
      proprio.proximaRevisao = minimo([proprio.proximaRevisao, s.proximaRevisao]);
    }
    proprio.conclusao = proprio.folhas ? (proprio.folhasConcluidas / proprio.folhas) * 100 : 0;
    proprio.percentualAcertos = proprio.questoes ? (proprio.acertos / proprio.questoes) * 100 : null;
    resultado.set(t.id, proprio);
    return proprio;
  };
  for (const raiz of filhos.get(null) ?? []) calcular(raiz);
  // Tópicos cujo pai foi excluído: calcula isoladamente.
  for (const t of d.topicos) if (!resultado.has(t.id)) calcular(t);
  return resultado;
}

/** Soma as métricas de vários tópicos de primeiro nível (disciplina ou edital inteiro). */
export function somarMetricas(lista: MetricasTopico[]): MetricasTopico {
  const s: MetricasTopico = {
    conclusao: 0, folhas: 0, folhasConcluidas: 0, primeiroEstudo: null, ultimaRevisao: null, proximaRevisao: null,
    segundos: 0, questoes: 0, acertos: 0, percentualAcertos: null,
  };
  for (const m of lista) {
    s.folhas += m.folhas;
    s.folhasConcluidas += m.folhasConcluidas;
    s.segundos += m.segundos;
    s.questoes += m.questoes;
    s.acertos += m.acertos;
    s.primeiroEstudo = minimo([s.primeiroEstudo, m.primeiroEstudo]);
    s.ultimaRevisao = maximo([s.ultimaRevisao, m.ultimaRevisao]);
    s.proximaRevisao = minimo([s.proximaRevisao, m.proximaRevisao]);
  }
  s.conclusao = s.folhas ? (s.folhasConcluidas / s.folhas) * 100 : 0;
  s.percentualAcertos = s.questoes ? (s.acertos / s.questoes) * 100 : null;
  return s;
}

function agrupar<T>(itens: T[], chave: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const i of itens) {
    const k = chave(i);
    const l = m.get(k) ?? [];
    l.push(i);
    m.set(k, l);
  }
  return m;
}

function minimo(v: (string | null)[]): string | null {
  const f = v.filter((x): x is string => !!x).sort();
  return f[0] ?? null;
}

function maximo(v: (string | null)[]): string | null {
  const f = v.filter((x): x is string => !!x).sort();
  return f[f.length - 1] ?? null;
}

export function formatarHoras(segundos: number): string {
  if (segundos > 0 && segundos < 60) return '<1min';
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`;
}
