import { db } from './db';
import { ativos, atualizar, criar, excluir } from './repositorio';
import type { DiaEstudo, Meta } from './tipos';
import { noPeriodo, sessoesValidas, type Periodo } from '../calculos/horas';

export class ErroMeta extends Error {}

export const ROTULO_META: Record<Meta['tipo'], { nome: string; unidade: string }> = {
  horas: { nome: 'Horas de estudo', unidade: 'h' },
  questoes: { nome: 'Questões resolvidas', unidade: 'questões' },
  revisoes: { nome: 'Revisões concluídas', unidade: 'revisões' },
  simulados: { nome: 'Simulados feitos', unidade: 'simulados' },
};

export async function metasDoConcurso(concursoId: string): Promise<Meta[]> {
  return ativos(await db.metas.where('concurso_id').equals(concursoId).toArray());
}

/** Uma meta semanal por tipo e disciplina (ou geral). Gravar de novo a mesma combinação atualiza o valor. */
export async function salvarMeta(m: { concurso_id: string; tipo: Meta['tipo']; disciplina_id: string | null; valor: number }): Promise<Meta> {
  if (!(m.valor > 0) || m.valor > 10_000) throw new ErroMeta('Informe um valor maior que zero.');
  if (m.tipo !== 'horas' && !Number.isInteger(m.valor)) throw new ErroMeta('Use um número inteiro.');
  if (m.disciplina_id) {
    if (m.tipo === 'simulados') throw new ErroMeta('Meta de simulados é sempre geral.');
    const d = await db.disciplinas.get(m.disciplina_id);
    if (!d || d.excluido_em || d.concurso_id !== m.concurso_id) throw new ErroMeta('Disciplina inválida.');
  }
  const existente = (await metasDoConcurso(m.concurso_id)).find((x) => x.tipo === m.tipo && x.disciplina_id === m.disciplina_id);
  if (existente) return atualizar<Meta>('metas', existente.id, { valor: m.valor });
  return criar<Meta>('metas', { ...m, periodo: 'semanal' });
}

export async function excluirMeta(id: string): Promise<void> {
  await excluir('metas', id);
}

/** Horas planejadas por dia da semana, na ordem segunda → domingo. */
export async function planoSemanal(concursoId: string): Promise<number[]> {
  const dias = ativos(await db.dias_estudo.where('concurso_id').equals(concursoId).toArray());
  // dia_semana: 0 = domingo … 6 = sábado (como Date.getDay)
  return [1, 2, 3, 4, 5, 6, 0].map((d) => dias.find((x) => x.dia_semana === d)?.horas_planejadas ?? 0);
}

export async function salvarPlanoSemanal(concursoId: string, horasSegADom: number[]): Promise<void> {
  if (horasSegADom.length !== 7 || horasSegADom.some((h) => !(h >= 0) || h > 24)) throw new ErroMeta('Cada dia deve ter de 0 a 24 horas.');
  const dias = ativos(await db.dias_estudo.where('concurso_id').equals(concursoId).toArray());
  const ordem = [1, 2, 3, 4, 5, 6, 0];
  for (let i = 0; i < 7; i++) {
    const existente = dias.find((x) => x.dia_semana === ordem[i]);
    if (existente) {
      if (existente.horas_planejadas !== horasSegADom[i]) await atualizar<DiaEstudo>('dias_estudo', existente.id, { horas_planejadas: horasSegADom[i] });
    } else if (horasSegADom[i] > 0) {
      await criar<DiaEstudo>('dias_estudo', { concurso_id: concursoId, dia_semana: ordem[i], horas_planejadas: horasSegADom[i] });
    }
  }
}

export interface ProgressoMeta {
  meta: Meta;
  realizado: number;
  pct: number;
}

/** Quanto de cada meta foi cumprido no período (normalmente a semana de segunda a domingo). */
export async function progressoMetas(concursoId: string, p: Periodo): Promise<ProgressoMeta[]> {
  const metas = await metasDoConcurso(concursoId);
  if (!metas.length) return [];
  const [sessoes, questoes, revisoes, simulados, topicos] = await Promise.all([
    db.sessoes_estudo.where('concurso_id').equals(concursoId).toArray().then(sessoesValidas),
    db.lancamentos_questoes.where('concurso_id').equals(concursoId).toArray().then(ativos),
    db.revisoes.where('concurso_id').equals(concursoId).toArray().then(ativos),
    db.simulados.where('concurso_id').equals(concursoId).toArray().then(ativos),
    db.topicos.where('concurso_id').equals(concursoId).toArray(),
  ]);
  const discDoTopico = new Map(topicos.map((t) => [t.id, t.disciplina_id]));
  const dentro = (d: string | null) => !!d && d >= p.inicio && d <= p.fim;
  return metas.map((meta) => {
    const daDisc = (id: string | null | undefined) => !meta.disciplina_id || id === meta.disciplina_id;
    let realizado = 0;
    if (meta.tipo === 'horas') realizado = sessoes.filter((s) => noPeriodo(s, p) && daDisc(s.disciplina_id)).reduce((a, s) => a + s.duracao_efetiva_seg, 0) / 3600;
    if (meta.tipo === 'questoes') realizado = questoes.filter((q) => dentro(q.data) && daDisc(q.disciplina_id)).reduce((a, q) => a + q.total, 0);
    if (meta.tipo === 'revisoes') realizado = revisoes.filter((r) => r.status === 'concluida' && dentro(r.data_realizada) && daDisc(discDoTopico.get(r.topico_id))).length;
    if (meta.tipo === 'simulados') realizado = simulados.filter((s) => s.status === 'realizado' && dentro(s.data_realizada)).length;
    return { meta, realizado, pct: Math.min(100, (realizado / meta.valor) * 100) };
  });
}
