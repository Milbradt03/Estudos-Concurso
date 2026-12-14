import type { Disciplina, LancamentoQuestoes, Revisao, SessaoEstudo, Simulado, Topico } from '../dados/tipos';
import { diaDaSessao, type Periodo } from './horas';
import { hojeIso, somarDias } from './datas';
import type { MetricasTopico } from './progresso';
import { AMOSTRA_MINIMA } from './desempenho';

// ---------- Sequência de dias estudados ----------

export interface Sequencia {
  /** Dias seguidos com estudo, terminando hoje (ou ontem, se hoje ainda não houve estudo). */
  atual: number;
  estudouHoje: boolean;
  /** Maior sequência já registrada. */
  maior: number;
  /** Últimos 7 dias (mais antigo primeiro, hoje por último): houve estudo? */
  ultimos7: { dia: string; estudou: boolean }[];
}

/** Um dia conta quando há sessão concluída ou questões lançadas nele. */
export function diasComEstudo(sessoes: SessaoEstudo[], questoes: Pick<LancamentoQuestoes, 'data' | 'total'>[]): Set<string> {
  const dias = new Set<string>();
  for (const s of sessoes) if (s.duracao_efetiva_seg > 0) dias.add(diaDaSessao(s));
  for (const q of questoes) if (q.total > 0) dias.add(q.data);
  return dias;
}

export function calcularSequencia(dias: Set<string>, hoje = hojeIso()): Sequencia {
  const estudouHoje = dias.has(hoje);
  let atual = 0;
  for (let d = estudouHoje ? hoje : somarDias(hoje, -1); dias.has(d); d = somarDias(d, -1)) atual++;
  let maior = 0;
  for (const d of [...dias].sort()) {
    if (dias.has(somarDias(d, -1))) continue; // não é início de sequência
    let n = 0;
    for (let x = d; dias.has(x); x = somarDias(x, 1)) n++;
    maior = Math.max(maior, n);
  }
  const ultimos7 = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i - 6)).map((dia) => ({ dia, estudou: dias.has(dia) }));
  return { atual, estudouHoje, maior, ultimos7 };
}

// ---------- Resumo dia a dia ----------

export interface LinhaDia {
  dia: string;
  segundos: number;
  acertos: number;
  erros: number;
  total: number;
}

export function resumoPorDia(sessoes: SessaoEstudo[], questoes: LancamentoQuestoes[], p: Periodo): LinhaDia[] {
  const linhas: LinhaDia[] = [];
  for (let d = p.inicio; d <= p.fim; d = somarDias(d, 1)) linhas.push({ dia: d, segundos: 0, acertos: 0, erros: 0, total: 0 });
  const por = new Map(linhas.map((l) => [l.dia, l]));
  for (const s of sessoes) {
    const l = por.get(diaDaSessao(s));
    if (l) l.segundos += s.duracao_efetiva_seg;
  }
  for (const q of questoes) {
    const l = por.get(q.data);
    if (!l) continue;
    l.acertos += q.acertos;
    l.erros += q.erros;
    l.total += q.total;
  }
  return linhas;
}

// ---------- Controle por disciplina ----------

export interface LinhaDisciplina {
  disciplina: Disciplina;
  revisoesHoje: number;
  revisoesAtrasadas: number;
  segundos: number;
  acertos: number;
  erros: number;
  total: number;
  topicosConcluidos: number;
  topicos: number;
}

export function controlePorDisciplina(d: {
  disciplinas: Disciplina[]; topicos: Topico[]; metricas: Map<string, MetricasTopico>;
  sessoes: SessaoEstudo[]; questoes: LancamentoQuestoes[]; revisoes: Revisao[]; hoje?: string;
}): LinhaDisciplina[] {
  const hoje = d.hoje ?? hojeIso();
  const discDoTopico = new Map(d.topicos.map((t) => [t.id, t.disciplina_id]));
  const linhas = new Map<string, LinhaDisciplina>(
    [...d.disciplinas].sort((a, b) => a.ordem - b.ordem).map((disc) => [disc.id, {
      disciplina: disc, revisoesHoje: 0, revisoesAtrasadas: 0, segundos: 0, acertos: 0, erros: 0, total: 0, topicosConcluidos: 0, topicos: 0,
    }]),
  );
  for (const t of d.topicos) {
    if (t.parent_id) continue;
    const l = linhas.get(t.disciplina_id);
    const m = d.metricas.get(t.id);
    if (!l || !m) continue;
    l.topicos += m.folhas;
    l.topicosConcluidos += m.folhasConcluidas;
  }
  for (const s of d.sessoes) { const l = linhas.get(s.disciplina_id); if (l) l.segundos += s.duracao_efetiva_seg; }
  for (const q of d.questoes) {
    const l = linhas.get(q.disciplina_id);
    if (!l) continue;
    l.acertos += q.acertos; l.erros += q.erros; l.total += q.total;
  }
  for (const r of d.revisoes) {
    if (r.status !== 'pendente') continue;
    const l = linhas.get(discDoTopico.get(r.topico_id) ?? '');
    if (!l) continue;
    if (r.data_prevista === hoje) l.revisoesHoje++;
    else if (r.data_prevista < hoje) l.revisoesAtrasadas++;
  }
  return [...linhas.values()];
}

export function totalDisciplinas(linhas: LinhaDisciplina[]): Omit<LinhaDisciplina, 'disciplina'> {
  const t = { revisoesHoje: 0, revisoesAtrasadas: 0, segundos: 0, acertos: 0, erros: 0, total: 0, topicosConcluidos: 0, topicos: 0 };
  for (const l of linhas) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += l[k];
  return t;
}

// ---------- Faixa de acerto ----------

export type FaixaAcerto = 'sem_dados' | 'poucos_dados' | 'fraco' | 'regular' | 'bom';

/** Faixas: abaixo de 60% é ponto fraco (mesmo critério do diagnóstico); 80% ou mais é bom. */
export function faixaAcerto(acertos: number, total: number): FaixaAcerto {
  if (!total) return 'sem_dados';
  if (total < AMOSTRA_MINIMA) return 'poucos_dados';
  const pct = (acertos / total) * 100;
  return pct < 60 ? 'fraco' : pct < 80 ? 'regular' : 'bom';
}

export const ROTULO_FAIXA: Record<FaixaAcerto, string> = {
  sem_dados: 'Sem questões', poucos_dados: 'Poucos dados', fraco: 'Fraco', regular: 'Regular', bom: 'Bom',
};

// ---------- Conquistas ----------

export interface Conquista {
  id: string;
  nome: string;
  descricao: string;
  grupo: 'estudo' | 'constancia' | 'questoes' | 'revisoes' | 'edital' | 'simulados';
  alvo: number;
  atual: number;
  obtida: boolean;
}

export interface DadosConquistas {
  sessoes: SessaoEstudo[];
  questoes: LancamentoQuestoes[];
  revisoes: Revisao[];
  simulados: Simulado[];
  maiorSequencia: number;
  conclusaoEdital: number | null;
}

/** Marcos calculados só a partir dos registros: nada é concedido sem o dado correspondente. */
export function calcularConquistas(d: DadosConquistas): Conquista[] {
  const horas = d.sessoes.reduce((a, s) => a + s.duracao_efetiva_seg, 0) / 3600;
  const questoes = d.questoes.reduce((a, q) => a + q.total, 0);
  const acertosDia = new Map<string, { a: number; t: number }>();
  for (const q of d.questoes) {
    const x = acertosDia.get(q.data) ?? { a: 0, t: 0 };
    x.a += q.acertos; x.t += q.total;
    acertosDia.set(q.data, x);
  }
  const diaPerfeito = [...acertosDia.values()].some((x) => x.t >= 20 && x.a / x.t >= 0.9) ? 1 : 0;
  const revisoes = d.revisoes.filter((r) => r.status === 'concluida').length;
  const simulados = d.simulados.filter((s) => s.status === 'realizado').length;
  const edital = d.conclusaoEdital ?? 0;
  const lista: Omit<Conquista, 'obtida'>[] = [
    { id: 'primeira-sessao', grupo: 'estudo', nome: 'Primeiro passo', descricao: 'Registrar a primeira sessão de estudo', alvo: 1, atual: d.sessoes.length },
    { id: 'sessoes-50', grupo: 'estudo', nome: '50 sessões', descricao: 'Registrar 50 sessões de estudo', alvo: 50, atual: d.sessoes.length },
    { id: 'horas-10', grupo: 'estudo', nome: '10 horas', descricao: 'Somar 10 horas de estudo', alvo: 10, atual: horas },
    { id: 'horas-50', grupo: 'estudo', nome: '50 horas', descricao: 'Somar 50 horas de estudo', alvo: 50, atual: horas },
    { id: 'horas-100', grupo: 'estudo', nome: '100 horas', descricao: 'Somar 100 horas de estudo', alvo: 100, atual: horas },
    { id: 'horas-300', grupo: 'estudo', nome: '300 horas', descricao: 'Somar 300 horas de estudo', alvo: 300, atual: horas },
    { id: 'seq-3', grupo: 'constancia', nome: '3 dias seguidos', descricao: 'Estudar 3 dias seguidos', alvo: 3, atual: d.maiorSequencia },
    { id: 'seq-7', grupo: 'constancia', nome: 'Semana cheia', descricao: 'Estudar 7 dias seguidos', alvo: 7, atual: d.maiorSequencia },
    { id: 'seq-30', grupo: 'constancia', nome: '30 dias seguidos', descricao: 'Estudar 30 dias seguidos', alvo: 30, atual: d.maiorSequencia },
    { id: 'questoes-100', grupo: 'questoes', nome: '100 questões', descricao: 'Resolver 100 questões', alvo: 100, atual: questoes },
    { id: 'questoes-500', grupo: 'questoes', nome: '500 questões', descricao: 'Resolver 500 questões', alvo: 500, atual: questoes },
    { id: 'questoes-1000', grupo: 'questoes', nome: '1.000 questões', descricao: 'Resolver 1.000 questões', alvo: 1000, atual: questoes },
    { id: 'questoes-5000', grupo: 'questoes', nome: '5.000 questões', descricao: 'Resolver 5.000 questões', alvo: 5000, atual: questoes },
    { id: 'dia-90', grupo: 'questoes', nome: 'Dia afiado', descricao: 'Acertar 90% ou mais em um dia com pelo menos 20 questões', alvo: 1, atual: diaPerfeito },
    { id: 'revisao-1', grupo: 'revisoes', nome: 'Primeira revisão', descricao: 'Concluir a primeira revisão', alvo: 1, atual: revisoes },
    { id: 'revisao-50', grupo: 'revisoes', nome: '50 revisões', descricao: 'Concluir 50 revisões', alvo: 50, atual: revisoes },
    { id: 'edital-25', grupo: 'edital', nome: '25% do edital', descricao: 'Concluir 25% dos assuntos do edital', alvo: 25, atual: edital },
    { id: 'edital-50', grupo: 'edital', nome: 'Metade do edital', descricao: 'Concluir 50% dos assuntos do edital', alvo: 50, atual: edital },
    { id: 'edital-100', grupo: 'edital', nome: 'Edital fechado', descricao: 'Concluir 100% dos assuntos do edital', alvo: 100, atual: edital },
    { id: 'simulado-1', grupo: 'simulados', nome: 'Primeiro simulado', descricao: 'Registrar o resultado de um simulado', alvo: 1, atual: simulados },
    { id: 'simulado-5', grupo: 'simulados', nome: '5 simulados', descricao: 'Registrar o resultado de 5 simulados', alvo: 5, atual: simulados },
  ];
  return lista.map((c) => ({ ...c, obtida: c.atual >= c.alvo }));
}

/** Conquistas a partir dos dados do diagnóstico (mesma conta do painel e do aviso de nova conquista). */
export function conquistasDosRegistros(d: {
  sessoes: SessaoEstudo[]; questoes: LancamentoQuestoes[]; topicos: Topico[]; revisoes: Revisao[]; simulados: Simulado[];
  conclusaoEdital: number | null; hoje?: string;
}): { conquistas: Conquista[]; sequencia: Sequencia; revisoesValidas: Revisao[] } {
  const sequencia = calcularSequencia(diasComEstudo(d.sessoes, d.questoes), d.hoje ?? hojeIso());
  const idsTopicos = new Set(d.topicos.map((t) => t.id));
  const revisoesValidas = d.revisoes.filter((r) => idsTopicos.has(r.topico_id));
  const conquistas = calcularConquistas({
    sessoes: d.sessoes, questoes: d.questoes, revisoes: revisoesValidas, simulados: d.simulados,
    maiorSequencia: sequencia.maior, conclusaoEdital: d.conclusaoEdital,
  });
  return { conquistas, sequencia, revisoesValidas };
}

/**
 * Conquistas obtidas agora que ainda não tinham sido vistas. Na primeira vez (nada visto ainda),
 * só registra as atuais, sem comemorar conquistas antigas.
 */
export function novasConquistas(obtidas: string[], vistas: string[] | null): { novas: string[]; vistas: string[] } {
  if (vistas === null) return { novas: [], vistas: [...obtidas] };
  const jaVistas = new Set(vistas);
  const novas = obtidas.filter((id) => !jaVistas.has(id));
  return { novas, vistas: novas.length ? [...vistas, ...novas] : vistas };
}
