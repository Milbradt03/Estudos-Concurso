import { db } from './db';
import { ativos, atualizar, criar } from './repositorio';
import type { LancamentoQuestoes, PlanoRevisao, Revisao, Topico } from './tipos';
import { INTERVALOS_REVISAO_PADRAO } from './concursos';
import { datasRevisao, validarIntervalos } from '../calculos/revisoes';
import { hojeIso } from '../calculos/datas';
import { diaDaSessao, sessoesValidas } from '../calculos/horas';
import { validarResultado } from '../calculos/pontuacao';

export class ErroRevisao extends Error {}

export async function planoDoConcurso(concursoId: string): Promise<number[]> {
  const p = await db.planos_revisao.where('concurso_id').equals(concursoId).first();
  return p && !p.excluido_em ? p.intervalos_dias : [...INTERVALOS_REVISAO_PADRAO];
}

export async function revisoesDoTopico(topicoId: string): Promise<Revisao[]> {
  return ativos(await db.revisoes.where('topico_id').equals(topicoId).toArray()).sort((a, b) => a.numero - b.numero);
}

/** Data do primeiro estudo: a sessão mais antiga do tópico (ou `padrao`, se não houver sessões). */
async function primeiroEstudo(topicoId: string, padrao: string): Promise<string> {
  const sessoes = sessoesValidas(await db.sessoes_estudo.where('topico_id').equals(topicoId).toArray());
  const dias = sessoes.map(diaDaSessao).sort();
  return dias[0] ?? padrao;
}

/**
 * Garante o calendário de revisões do tópico, vinculado à data do primeiro estudo.
 * - Sem revisões: cria todas.
 * - Já existem mas nenhuma foi concluída e o primeiro estudo mudou (ex.: sessão lançada com data anterior): reagenda.
 * Idempotente: chamar várias vezes não duplica revisões.
 */
export async function garantirRevisoes(topicoId: string, dataPadrao = hojeIso()): Promise<Revisao[]> {
  const t = await db.topicos.get(topicoId);
  if (!t || t.excluido_em) return [];
  const inicio = await primeiroEstudo(topicoId, dataPadrao);
  const intervalos = await planoDoConcurso(t.concurso_id);
  const datas = datasRevisao(inicio, intervalos);
  const existentes = await revisoesDoTopico(topicoId);
  if (!existentes.length) {
    const criadas: Revisao[] = [];
    for (const [i, data] of datas.entries()) {
      criadas.push(await criar<Revisao>('revisoes', {
        concurso_id: t.concurso_id, topico_id: t.id, numero: i + 1, data_prevista: data,
        data_realizada: null, status: 'pendente', desempenho_pct: null, observacao: '',
      }));
    }
    return criadas;
  }
  if (!existentes.some((r) => r.status === 'concluida')) {
    for (const r of existentes) {
      const nova = datas[r.numero - 1];
      if (nova && nova !== r.data_prevista && r.status === 'pendente') await atualizar<Revisao>('revisoes', r.id, { data_prevista: nova });
    }
  }
  return revisoesDoTopico(topicoId);
}

export interface ConclusaoRevisao {
  data_realizada: string;
  observacao: string;
  /** Questões resolvidas na revisão (opcional): viram um lançamento de questões e o desempenho da revisão. */
  questoes: { acertos: number; erros: number; brancos: number } | null;
}

export async function concluirRevisao(id: string, c: ConclusaoRevisao): Promise<Revisao> {
  const r = await db.revisoes.get(id);
  if (!r || r.excluido_em) throw new ErroRevisao('Revisão não encontrada.');
  if (r.status === 'concluida') throw new ErroRevisao('Esta revisão já foi concluída.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.data_realizada)) throw new ErroRevisao('Informe a data em que a revisão foi feita.');
  if (c.data_realizada > hojeIso()) throw new ErroRevisao('A data da revisão não pode estar no futuro.');
  let desempenho: number | null = null;
  if (c.questoes) {
    const total = c.questoes.acertos + c.questoes.erros + c.questoes.brancos;
    validarResultado({ total, ...c.questoes });
    if (total > 0) {
      const t = (await db.topicos.get(r.topico_id))!;
      const concurso = await db.concursos.get(r.concurso_id);
      const banca = concurso ? await db.bancas.get(concurso.banca_id) : undefined;
      await criar<LancamentoQuestoes>('lancamentos_questoes', {
        concurso_id: r.concurso_id, disciplina_id: t.disciplina_id, topico_id: t.id, banca: banca?.nome ?? '',
        origem: `Revisão ${r.numero}`, data: c.data_realizada, total, ...c.questoes, observacao: c.observacao,
      });
      desempenho = (c.questoes.acertos / total) * 100;
    }
  }
  const feita = await atualizar<Revisao>('revisoes', id, {
    status: 'concluida', data_realizada: c.data_realizada, desempenho_pct: desempenho, observacao: c.observacao,
  });
  // Tópico passa a "Revisado", exceto se já está "Dominado".
  const t = await db.topicos.get(r.topico_id);
  if (t && !t.excluido_em && t.status !== 'dominado') await atualizar<Topico>('topicos', t.id, { status: 'revisado' });
  return feita;
}

/** Desfaz a conclusão (correção de registro feito por engano). O lançamento de questões, se houver, continua e pode ser excluído na aba Questões. */
export async function reabrirRevisao(id: string): Promise<void> {
  await atualizar<Revisao>('revisoes', id, { status: 'pendente', data_realizada: null, desempenho_pct: null });
}

/**
 * Marca como "Revisão pendente" os tópicos com revisão vencida (hoje ou antes),
 * quando estão em "Estudado" ou "Revisado". Não mexe em "Dominado" nem em estados escolhidos à mão antes do estudo.
 */
export async function atualizarStatusPorRevisoes(concursoId: string, hoje = hojeIso()): Promise<number> {
  const vencidas = ativos(await db.revisoes.where('concurso_id').equals(concursoId).toArray())
    .filter((r) => r.status === 'pendente' && r.data_prevista <= hoje);
  const ids = new Set(vencidas.map((r) => r.topico_id));
  let alterados = 0;
  for (const id of ids) {
    const t = await db.topicos.get(id);
    if (t && !t.excluido_em && (t.status === 'estudado' || t.status === 'revisado')) {
      await atualizar<Topico>('topicos', id, { status: 'revisao_pendente' });
      alterados++;
    }
  }
  return alterados;
}

/** Altera os intervalos do concurso; opcionalmente reagenda as revisões pendentes dos tópicos já estudados. */
export async function salvarIntervalos(concursoId: string, intervalos: number[], reagendarPendentes: boolean): Promise<void> {
  const erro = validarIntervalos(intervalos);
  if (erro) throw new ErroRevisao(erro);
  const plano = await db.planos_revisao.where('concurso_id').equals(concursoId).first();
  if (plano) await atualizar<PlanoRevisao>('planos_revisao', plano.id, { intervalos_dias: intervalos });
  else await criar<PlanoRevisao>('planos_revisao', { concurso_id: concursoId, intervalos_dias: intervalos });
  if (!reagendarPendentes) return;
  const revisoes = ativos(await db.revisoes.where('concurso_id').equals(concursoId).toArray());
  const porTopico = new Map<string, Revisao[]>();
  for (const r of revisoes) porTopico.set(r.topico_id, [...(porTopico.get(r.topico_id) ?? []), r]);
  for (const [topicoId, lista] of porTopico) {
    const inicio = await primeiroEstudo(topicoId, lista.map((r) => r.criado_em.slice(0, 10)).sort()[0]);
    const datas = datasRevisao(inicio, intervalos);
    for (const r of lista.filter((x) => x.status === 'pendente')) {
      if (r.numero > intervalos.length) await atualizar<Revisao>('revisoes', r.id, { status: 'cancelada' });
      else if (datas[r.numero - 1] !== r.data_prevista) await atualizar<Revisao>('revisoes', r.id, { data_prevista: datas[r.numero - 1] });
    }
    const maior = Math.max(...lista.map((r) => r.numero));
    const t = await db.topicos.get(topicoId);
    if (!t) continue;
    for (let n = maior + 1; n <= intervalos.length; n++) {
      await criar<Revisao>('revisoes', {
        concurso_id: concursoId, topico_id: topicoId, numero: n, data_prevista: datas[n - 1],
        data_realizada: null, status: 'pendente', desempenho_pct: null, observacao: '',
      });
    }
  }
}
