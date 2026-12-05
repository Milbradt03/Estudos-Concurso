import { db } from './db';
import { ativos, atualizar, criar, gravarConfig, lerConfig } from './repositorio';
import { disciplinasDoConcurso, topicosDoConcurso } from './edital';
import { questoesDoConcurso } from './questoes';
import { fontesIncidencia, itensDoConcurso } from './incidencia';
import { simuladosDoConcurso } from './simulados';
import type { IndiceSnapshot } from './tipos';
import { resumir } from '../calculos/desempenho';
import { sessoesValidas } from '../calculos/horas';
import { calcularIncidencia } from '../calculos/incidencia';
import { calcularMetricas, somarMetricas } from '../calculos/progresso';
import { calcularIndice, PESOS_PADRAO, pontosFracos, recomendacoes, type ComponenteIndice } from '../calculos/diagnostico';
import { hojeIso } from '../calculos/datas';

const chavePesos = (concursoId: string) => `pesos_indice:${concursoId}`;

export async function pesosDoIndice(concursoId: string): Promise<Record<ComponenteIndice, number>> {
  return { ...PESOS_PADRAO, ...(await lerConfig<Partial<Record<ComponenteIndice, number>>>(chavePesos(concursoId), {})) };
}

export async function salvarPesos(concursoId: string, pesos: Record<ComponenteIndice, number>): Promise<void> {
  if (Object.values(pesos).some((p) => !Number.isFinite(p) || p < 0 || p > 100)) throw new Error('Cada peso deve ficar entre 0 e 100.');
  if (Object.values(pesos).reduce((a, b) => a + b, 0) <= 0) throw new Error('Pelo menos um peso deve ser maior que zero.');
  await gravarConfig(chavePesos(concursoId), pesos);
}

/** Junta tudo o que o diagnóstico, o índice e o "O que estudar agora?" precisam. */
export async function carregarDiagnostico(concursoId: string, hoje = hojeIso()) {
  const concurso = await db.concursos.get(concursoId);
  const banca = concurso ? await db.bancas.get(concurso.banca_id) : undefined;
  const regra = banca?.regra_pontuacao ?? { acerto: 1, erro: 0, branco: 0 };
  const [topicos, disciplinas, questoes, revisoes, sessoes, simulados, fontes, itensInc, pesos] = await Promise.all([
    topicosDoConcurso(concursoId), disciplinasDoConcurso(concursoId), questoesDoConcurso(concursoId),
    db.revisoes.where('concurso_id').equals(concursoId).toArray().then(ativos),
    db.sessoes_estudo.where('concurso_id').equals(concursoId).toArray().then(sessoesValidas),
    simuladosDoConcurso(concursoId), fontesIncidencia(), itensDoConcurso(concursoId), pesosDoIndice(concursoId),
  ]);
  const idsTopicos = new Set(topicos.map((t) => t.id));
  const revisoesValidas = revisoes.filter((r) => idsTopicos.has(r.topico_id));
  const metricas = calcularMetricas({ topicos, sessoes, revisoes: revisoesValidas, questoes });
  const raizes = topicos.filter((t) => !t.parent_id).map((t) => metricas.get(t.id)!);
  const edital = topicos.length ? somarMetricas(raizes) : null;
  const incidencia = calcularIncidencia(topicos, itensInc, fontes);
  const resumoQuestoes = resumir(questoes, regra);
  const realizados = simulados.filter((s) => s.status === 'realizado' && s.total > 0)
    .sort((a, b) => (b.data_realizada ?? '').localeCompare(a.data_realizada ?? ''));
  const indice = calcularIndice({
    cobertura: edital ? edital.conclusao : null,
    questoes: resumoQuestoes,
    revisoes: revisoesValidas,
    aproveitamentoSimulados: realizados.map((s) => resumir([s], regra).aproveitamento ?? 0),
    sessoes, hoje, pesos,
  });
  const ordemDisciplina = new Map(disciplinas.map((d) => [d.id, d.ordem]));
  return {
    topicos, disciplinas, metricas, edital, incidencia, resumoQuestoes, indice, pesos, regra, questoes, sessoes,
    recomendacoes: recomendacoes({ topicos, metricas, revisoes: revisoesValidas, incidencia, ordemDisciplina, hoje }),
    pontosFracos: pontosFracos(topicos, metricas),
  };
}

/** Guarda um registro por dia do valor do índice, para o histórico. */
export async function registrarIndiceDoDia(concursoId: string, r: { valor: number | null; componentes: Record<string, number | null> }, pesos: Record<string, number>, hoje = hojeIso()): Promise<void> {
  if (r.valor === null) return;
  const existente = ativos(await db.indice_snapshots.where('concurso_id').equals(concursoId).toArray()).find((s) => s.data === hoje);
  const valor = Math.round(r.valor * 10) / 10;
  if (existente) {
    if (existente.valor !== valor) await atualizar<IndiceSnapshot>('indice_snapshots', existente.id, { valor, componentes: r.componentes, pesos });
  } else {
    await criar<IndiceSnapshot>('indice_snapshots', { concurso_id: concursoId, data: hoje, valor, componentes: r.componentes, pesos });
  }
}

export async function historicoIndice(concursoId: string): Promise<IndiceSnapshot[]> {
  return ativos(await db.indice_snapshots.where('concurso_id').equals(concursoId).toArray()).sort((a, b) => a.data.localeCompare(b.data));
}
