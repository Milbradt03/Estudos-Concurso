import type { Revisao, SessaoEstudo, Topico } from '../dados/tipos';
import { AMOSTRA_MINIMA, type Resumo } from './desempenho';
import { diaDaSessao } from './horas';
import { descreverAmostra, type ResumoIncidencia } from './incidencia';
import { concluido, type MetricasTopico } from './progresso';
import { diasEntre } from './revisoes';
import { somarDias } from './datas';

/** Abaixo deste % de acertos (com amostra suficiente) o tópico é ponto fraco. */
export const LIMITE_FRACO = 60;

export type TipoRecomendacao = 'revisar' | 'reforcar' | 'continuar' | 'praticar' | 'iniciar';

export const ROTULO_RECOMENDACAO: Record<TipoRecomendacao, string> = {
  revisar: 'Revisar',
  reforcar: 'Reforçar',
  continuar: 'Continuar',
  praticar: 'Praticar questões',
  iniciar: 'Começar',
};

export interface Recomendacao {
  topico: Topico;
  tipo: TipoRecomendacao;
  motivo: string;
  /** Linha com a incidência e a amostra (ou "dados insuficientes"). */
  incidencia: string;
  pontos: number;
}

/** Regras usadas, mostradas na tela para o cálculo ser verificável. */
export const REGRAS_RECOMENDACAO = [
  'Revisões vencidas vêm primeiro (as mais atrasadas antes).',
  `Depois, tópicos com ${AMOSTRA_MINIMA} ou mais questões e menos de ${LIMITE_FRACO}% de acertos (os piores antes).`,
  'Depois, tópicos começados e não concluídos.',
  `Depois, tópicos estudados com menos de ${AMOSTRA_MINIMA} questões resolvidas.`,
  'Por último, tópicos não iniciados, na ordem do edital.',
  'Dentro de cada grupo, a incidência só desempata quando há provas suficientes classificadas; sem amostra ela não pesa.',
];

export function recomendacoes(d: {
  topicos: Topico[];
  metricas: Map<string, MetricasTopico>;
  revisoes: Revisao[];
  incidencia: ResumoIncidencia;
  ordemDisciplina: Map<string, number>;
  hoje: string;
}): Recomendacao[] {
  const temFilho = new Set(d.topicos.map((t) => t.parent_id).filter(Boolean));
  const folhas = d.topicos.filter((t) => !temFilho.has(t.id));
  const vencidas = new Map<string, Revisao>();
  for (const r of d.revisoes) {
    if (r.excluido_em || r.status !== 'pendente' || r.data_prevista > d.hoje) continue;
    const atual = vencidas.get(r.topico_id);
    if (!atual || r.data_prevista < atual.data_prevista) vencidas.set(r.topico_id, r);
  }
  // Ordem do edital como desempate final (menor = antes).
  const posicao = new Map<string, number>();
  [...d.topicos].sort((a, b) => (d.ordemDisciplina.get(a.disciplina_id) ?? 0) - (d.ordemDisciplina.get(b.disciplina_id) ?? 0)
    || a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })).forEach((t, i) => posicao.set(t.id, i));

  const saida: Recomendacao[] = [];
  for (const t of folhas) {
    const m = d.metricas.get(t.id);
    const inc = d.incidencia.porTopico.get(t.id);
    const bonusInc = inc?.pct != null ? inc.pct * 10 : 0;
    const linhaInc = `Incidência: ${inc?.pct != null ? `${inc.pct.toFixed(1).replace('.', ',')}% · ` : ''}${descreverAmostra(inc, d.incidencia)}`;
    const desempate = -(posicao.get(t.id) ?? 0) / 10_000;
    const add = (tipo: TipoRecomendacao, motivo: string, base: number) => saida.push({ topico: t, tipo, motivo, incidencia: linhaInc, pontos: base + bonusInc + desempate });
    const rev = vencidas.get(t.id);
    const q = m?.questoes ?? 0;
    const pct = m?.percentualAcertos ?? null;
    if (rev) {
      const atraso = diasEntre(rev.data_prevista, d.hoje);
      add('revisar', atraso > 0 ? `Revisão ${rev.numero} atrasada há ${atraso} ${atraso === 1 ? 'dia' : 'dias'}` : `Revisão ${rev.numero} prevista para hoje`, 1000 + atraso);
    } else if (q >= AMOSTRA_MINIMA && pct !== null && pct < LIMITE_FRACO) {
      add('reforcar', `Acertos de ${pct.toFixed(0)}% em ${q} questões`, 500 + (LIMITE_FRACO - pct) * 5);
    } else if (t.status === 'em_andamento') {
      add('continuar', 'Estudo começado e ainda não concluído', 300);
    } else if (concluido(t.status) && t.status !== 'dominado' && q < AMOSTRA_MINIMA) {
      add('praticar', q ? `Estudado, mas só ${q} ${q === 1 ? 'questão resolvida' : 'questões resolvidas'}` : 'Estudado, sem questões resolvidas', 200);
    } else if (t.status === 'nao_iniciado') {
      add('iniciar', 'Ainda não estudado', 100);
    }
  }
  return saida.sort((a, b) => b.pontos - a.pontos);
}

export interface PontoFraco {
  topico: Topico;
  questoes: number;
  pct: number;
}

/** Tópicos com amostra suficiente e acertos abaixo do limite, do pior ao melhor. */
export function pontosFracos(topicos: Topico[], metricas: Map<string, MetricasTopico>): PontoFraco[] {
  const temFilho = new Set(topicos.map((t) => t.parent_id).filter(Boolean));
  return topicos.filter((t) => !temFilho.has(t.id)).flatMap((t) => {
    const m = metricas.get(t.id);
    return m && m.questoes >= AMOSTRA_MINIMA && m.percentualAcertos !== null && m.percentualAcertos < LIMITE_FRACO
      ? [{ topico: t, questoes: m.questoes, pct: m.percentualAcertos }] : [];
  }).sort((a, b) => a.pct - b.pct);
}

// ---------------- Índice de Preparação ----------------

export type ComponenteIndice = 'cobertura' | 'desempenho' | 'revisoes' | 'simulados' | 'constancia';

export const PESOS_PADRAO: Record<ComponenteIndice, number> = { cobertura: 30, desempenho: 30, revisoes: 15, simulados: 15, constancia: 10 };

/** Mínimo de questões para o componente de desempenho entrar no índice. */
export const AMOSTRA_INDICE_QUESTOES = 30;

export const DESCRICAO_COMPONENTE: Record<ComponenteIndice, { nome: string; regra: string }> = {
  cobertura: { nome: 'Cobertura do edital', regra: '% de assuntos (folhas do edital) já estudados.' },
  desempenho: { nome: 'Desempenho em questões', regra: `Aproveitamento líquido de todas as questões pela regra da banca (de 0 a 100). Entra com ${AMOSTRA_INDICE_QUESTOES} questões ou mais.` },
  revisoes: { nome: 'Revisões em dia', regra: '% das revisões feitas entre as já concluídas e as com data passada (as de hoje ainda não contam).' },
  simulados: { nome: 'Simulados', regra: 'Média do aproveitamento líquido dos 3 últimos simulados (de 0 a 100).' },
  constancia: { nome: 'Constância', regra: 'Dias com estudo nos últimos 14 dias ÷ 14.' },
};

export interface ResultadoIndice {
  valor: number | null;
  componentes: Record<ComponenteIndice, number | null>;
  /** Pesos efetivamente usados (os sem dados ficam fora e os demais são reescalados). */
  pesosUsados: Partial<Record<ComponenteIndice, number>>;
  motivo: string | null;
}

export function calcularIndice(d: {
  cobertura: number | null;
  questoes: Resumo;
  revisoes: Revisao[];
  aproveitamentoSimulados: number[]; // do mais recente ao mais antigo
  sessoes: SessaoEstudo[];
  hoje: string;
  pesos?: Record<ComponenteIndice, number>;
}): ResultadoIndice {
  const pesos = d.pesos ?? PESOS_PADRAO;
  const limitar = (v: number) => Math.max(0, Math.min(100, v));
  const vencidas = d.revisoes.filter((r) => !r.excluido_em && r.status !== 'cancelada' && (r.status === 'concluida' || r.data_prevista < d.hoje));
  const ultimos = d.aproveitamentoSimulados.slice(0, 3);
  const inicio14 = somarDias(d.hoje, -13);
  const dias = new Set(d.sessoes.map(diaDaSessao).filter((x) => x >= inicio14 && x <= d.hoje));
  const componentes: Record<ComponenteIndice, number | null> = {
    cobertura: d.cobertura,
    desempenho: d.questoes.total >= AMOSTRA_INDICE_QUESTOES && d.questoes.aproveitamento !== null ? limitar(d.questoes.aproveitamento) : null,
    revisoes: vencidas.length ? (vencidas.filter((r) => r.status === 'concluida').length / vencidas.length) * 100 : null,
    simulados: ultimos.length ? limitar(ultimos.reduce((a, b) => a + b, 0) / ultimos.length) : null,
    constancia: d.sessoes.length ? (dias.size / 14) * 100 : null,
  };
  const disponiveis = (Object.keys(componentes) as ComponenteIndice[]).filter((k) => componentes[k] !== null && pesos[k] > 0);
  const somaPesos = disponiveis.reduce((a, k) => a + pesos[k], 0);
  const pesosUsados: Partial<Record<ComponenteIndice, number>> = {};
  for (const k of disponiveis) pesosUsados[k] = (pesos[k] / somaPesos) * 100;
  if (disponiveis.length < 2 || !somaPesos) {
    return { valor: null, componentes, pesosUsados, motivo: 'Dados insuficientes: o índice precisa de pelo menos 2 componentes com dados.' };
  }
  const valor = disponiveis.reduce((a, k) => a + componentes[k]! * pesos[k], 0) / somaPesos;
  return { valor, componentes, pesosUsados, motivo: null };
}
