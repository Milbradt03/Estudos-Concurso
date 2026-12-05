import { db } from './db';
import { ativos, atualizar, criar, excluir } from './repositorio';
import type { LancamentoQuestoes } from './tipos';
import { ErroValidacao, validarResultado } from '../calculos/pontuacao';
import { hojeIso } from '../calculos/datas';

export class ErroQuestoes extends Error {}

export interface EntradaQuestoes {
  concurso_id: string;
  disciplina_id: string;
  topico_id: string | null;
  banca: string;
  origem: string;
  data: string;
  acertos: number;
  erros: number;
  brancos: number;
  observacao: string;
}

async function validar(e: EntradaQuestoes) {
  const disc = await db.disciplinas.get(e.disciplina_id);
  if (!disc || disc.excluido_em || disc.concurso_id !== e.concurso_id) throw new ErroQuestoes('Selecione uma disciplina do concurso.');
  if (e.topico_id) {
    const t = await db.topicos.get(e.topico_id);
    if (!t || t.excluido_em || t.disciplina_id !== e.disciplina_id) throw new ErroQuestoes('O tópico não pertence à disciplina selecionada.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data)) throw new ErroQuestoes('Informe a data.');
  if (e.data > hojeIso()) throw new ErroQuestoes('A data não pode estar no futuro.');
  const total = e.acertos + e.erros + e.brancos;
  try {
    validarResultado({ total, acertos: e.acertos, erros: e.erros, brancos: e.brancos });
  } catch (err) {
    throw new ErroQuestoes(err instanceof ErroValidacao ? err.message : 'Valores inválidos.');
  }
  if (total === 0) throw new ErroQuestoes('Informe pelo menos uma questão.');
  if (total > 1000) throw new ErroQuestoes('Lançamento muito grande (mais de 1.000 questões). Divida em lançamentos menores.');
  return total;
}

export async function lancarQuestoes(e: EntradaQuestoes): Promise<LancamentoQuestoes> {
  const total = await validar(e);
  return criar<LancamentoQuestoes>('lancamentos_questoes', { ...e, banca: e.banca.trim(), origem: e.origem.trim(), total });
}

export async function corrigirQuestoes(id: string, e: EntradaQuestoes): Promise<void> {
  const total = await validar(e);
  await atualizar<LancamentoQuestoes>('lancamentos_questoes', id, { ...e, banca: e.banca.trim(), origem: e.origem.trim(), total });
}

export async function excluirQuestoes(id: string): Promise<void> {
  await excluir('lancamentos_questoes', id);
}

export async function questoesDoConcurso(concursoId: string): Promise<LancamentoQuestoes[]> {
  return ativos(await db.lancamentos_questoes.where('concurso_id').equals(concursoId).toArray());
}

/** Origens usadas antes, para sugerir no formulário. */
export async function origensUsadas(concursoId: string): Promise<string[]> {
  const l = await questoesDoConcurso(concursoId);
  return [...new Set(l.map((q) => q.origem).filter(Boolean))].sort();
}
