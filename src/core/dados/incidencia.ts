import { db } from './db';
import { ativos, atualizar, criar, excluir } from './repositorio';
import type { FonteIncidencia, IncidenciaItem } from './tipos';

export class ErroIncidencia extends Error {}

export type EntradaFonte = Pick<FonteIncidencia, 'banca' | 'orgao' | 'cargo' | 'ano' | 'url' | 'total_itens'>;

function validarFonte(f: EntradaFonte) {
  if (!f.banca.trim() || !f.orgao.trim()) throw new ErroIncidencia('Informe a banca e o órgão da prova.');
  if (!Number.isInteger(f.ano) || f.ano < 1990 || f.ano > new Date().getFullYear()) throw new ErroIncidencia('Ano inválido.');
  if (!Number.isInteger(f.total_itens) || f.total_itens < 1 || f.total_itens > 1000) throw new ErroIncidencia('Informe o total de itens da prova (1 a 1000).');
  if (f.url && !/^https?:\/\//i.test(f.url.trim())) throw new ErroIncidencia('O link da fonte deve começar com http:// ou https://');
}

export async function fontesIncidencia(): Promise<FonteIncidencia[]> {
  return ativos(await db.fontes_incidencia.toArray()).sort((a, b) => b.ano - a.ano || a.orgao.localeCompare(b.orgao));
}

export async function criarFonte(f: EntradaFonte): Promise<FonteIncidencia> {
  validarFonte(f);
  return criar<FonteIncidencia>('fontes_incidencia', { ...f, banca: f.banca.trim(), orgao: f.orgao.trim(), cargo: f.cargo.trim(), url: f.url.trim() });
}

export async function editarFonte(id: string, f: EntradaFonte): Promise<void> {
  validarFonte(f);
  const ja = await itensDaFonte(id);
  const usados = ja.reduce((a, i) => a + i.qtd_itens, 0);
  if (usados > f.total_itens) throw new ErroIncidencia(`Já há ${usados} itens classificados nesta prova; o total não pode ser menor.`);
  await atualizar<FonteIncidencia>('fontes_incidencia', id, { ...f, banca: f.banca.trim(), orgao: f.orgao.trim(), cargo: f.cargo.trim(), url: f.url.trim() });
}

export async function excluirFonte(id: string): Promise<void> {
  for (const i of await itensDaFonte(id)) await excluir('incidencia_itens', i.id);
  await excluir('fontes_incidencia', id);
}

export async function itensDaFonte(fonteId: string): Promise<IncidenciaItem[]> {
  return ativos(await db.incidencia_itens.where('fonte_id').equals(fonteId).toArray());
}

export async function itensDoConcurso(concursoId: string): Promise<IncidenciaItem[]> {
  return ativos(await db.incidencia_itens.where('concurso_id').equals(concursoId).toArray());
}

/** Define quantos itens da prova `fonteId` tratam do tópico (0 remove). Não deixa passar do total da prova. */
export async function definirIncidencia(fonteId: string, topicoId: string, qtd: number): Promise<void> {
  if (!Number.isInteger(qtd) || qtd < 0) throw new ErroIncidencia('Use um número inteiro maior ou igual a zero.');
  const fonte = await db.fontes_incidencia.get(fonteId);
  const topico = await db.topicos.get(topicoId);
  if (!fonte || fonte.excluido_em) throw new ErroIncidencia('Prova não encontrada.');
  if (!topico || topico.excluido_em) throw new ErroIncidencia('Tópico não encontrado.');
  const itens = await itensDaFonte(fonteId);
  const atual = itens.find((i) => i.topico_id === topicoId && i.concurso_id === topico.concurso_id);
  const outros = itens.filter((i) => i !== atual).reduce((a, i) => a + i.qtd_itens, 0);
  if (outros + qtd > fonte.total_itens) throw new ErroIncidencia(`A prova tem ${fonte.total_itens} itens e ${outros} já estão classificados: sobram ${fonte.total_itens - outros}.`);
  if (atual) {
    if (qtd === 0) await excluir('incidencia_itens', atual.id);
    else if (atual.qtd_itens !== qtd) await atualizar<IncidenciaItem>('incidencia_itens', atual.id, { qtd_itens: qtd });
  } else if (qtd > 0) {
    await criar<IncidenciaItem>('incidencia_itens', { fonte_id: fonteId, concurso_id: topico.concurso_id, topico_id: topicoId, qtd_itens: qtd, classificado_por: 'usuario' });
  }
}
