import { db } from './db';
import { ativos, atualizar, criar, excluir } from './repositorio';
import type { Diario } from './tipos';
import { hojeIso } from '../calculos/datas';

export class ErroDiario extends Error {}

export const TIPOS_DIARIO: Record<Diario['tipo'], string> = {
  aprendi: 'O que aprendi',
  dificil: 'O que achei difícil',
  duvida: 'Dúvida',
  reforcar: 'Preciso reforçar',
  simulado: 'Observação de simulado',
  revisao: 'Observação de revisão',
  outro: 'Anotação livre',
};

export type EntradaDiario = Omit<Diario, keyof import('./tipos').RegistroBase>;

async function validar(e: EntradaDiario) {
  if (!e.texto.trim()) throw new ErroDiario('Escreva a anotação.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data)) throw new ErroDiario('Informe a data.');
  if (e.data > hojeIso()) throw new ErroDiario('A data não pode estar no futuro.');
  if (!(e.tipo in TIPOS_DIARIO)) throw new ErroDiario('Tipo inválido.');
  if (e.disciplina_id) {
    const d = await db.disciplinas.get(e.disciplina_id);
    if (!d || d.excluido_em || d.concurso_id !== e.concurso_id) throw new ErroDiario('Disciplina inválida.');
  }
  if (e.topico_id) {
    const t = await db.topicos.get(e.topico_id);
    if (!t || t.excluido_em || t.disciplina_id !== e.disciplina_id) throw new ErroDiario('O tópico não pertence à disciplina.');
  }
}

export async function criarAnotacao(e: EntradaDiario): Promise<Diario> {
  await validar(e);
  return criar<Diario>('diario', { ...e, texto: e.texto.trim() });
}

export async function editarAnotacao(id: string, e: EntradaDiario): Promise<void> {
  await validar(e);
  await atualizar<Diario>('diario', id, { ...e, texto: e.texto.trim() });
}

export async function excluirAnotacao(id: string): Promise<void> {
  await excluir('diario', id);
}

export async function anotacoesDoConcurso(concursoId: string): Promise<Diario[]> {
  return ativos(await db.diario.where('concurso_id').equals(concursoId).toArray())
    .sort((a, b) => b.data.localeCompare(a.data) || b.criado_em.localeCompare(a.criado_em));
}

/** Busca sem diferenciar maiúsculas nem acentos. */
export function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
