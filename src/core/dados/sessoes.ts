import { db } from './db';
import { agoraIso, atualizar, criar, excluir } from './repositorio';
import type { SessaoEstudo, SessaoEvento, Topico } from './tipos';
import { duracaoEfetiva } from '../calculos/cronometro';
import { garantirRevisoes } from './revisoes';

export class ErroSessao extends Error {}

export interface AlvoEstudo {
  concurso_id: string;
  disciplina_id: string;
  topico_id: string | null;
}

/** Sessão do cronômetro em andamento ou pausada (no máximo uma por vez). */
export async function sessaoAberta(): Promise<SessaoEstudo | null> {
  const abertas = (await db.sessoes_estudo.where('estado').anyOf('em_andamento', 'pausada').toArray()).filter((s) => !s.excluido_em);
  return abertas.sort((a, b) => b.inicio.localeCompare(a.inicio))[0] ?? null;
}

export async function eventosDa(sessaoId: string): Promise<SessaoEvento[]> {
  return (await db.sessoes_evento.where('sessao_id').equals(sessaoId).toArray()).sort((a, b) => a.instante.localeCompare(b.instante));
}

async function validarAlvo(a: AlvoEstudo) {
  const disc = await db.disciplinas.get(a.disciplina_id);
  if (!disc || disc.excluido_em || disc.concurso_id !== a.concurso_id) throw new ErroSessao('Selecione uma disciplina do concurso.');
  if (a.topico_id) {
    const t = await db.topicos.get(a.topico_id);
    if (!t || t.excluido_em || t.disciplina_id !== a.disciplina_id) throw new ErroSessao('O tópico não pertence à disciplina selecionada.');
  }
}

async function registrarEvento(sessaoId: string, tipo: SessaoEvento['tipo'], instante = agoraIso()) {
  await criar<SessaoEvento>('sessoes_evento', { sessao_id: sessaoId, tipo, instante });
}

export async function iniciarSessao(alvo: AlvoEstudo, observacao = ''): Promise<SessaoEstudo> {
  await validarAlvo(alvo);
  if (await sessaoAberta()) throw new ErroSessao('Já existe uma sessão em andamento. Finalize ou descarte antes de iniciar outra.');
  const agora = agoraIso();
  const s = await criar<SessaoEstudo>('sessoes_estudo', {
    ...alvo, inicio: agora, fim: null, duracao_efetiva_seg: 0, origem: 'cronometro', estado: 'em_andamento', observacao,
  });
  await registrarEvento(s.id, 'iniciar', agora);
  return s;
}

async function exigirAberta(id: string): Promise<SessaoEstudo> {
  const s = await db.sessoes_estudo.get(id);
  if (!s || s.excluido_em || (s.estado !== 'em_andamento' && s.estado !== 'pausada')) throw new ErroSessao('Esta sessão não está mais aberta.');
  return s;
}

export async function pausarSessao(id: string): Promise<void> {
  const s = await exigirAberta(id);
  if (s.estado !== 'em_andamento') return;
  const agora = agoraIso();
  await registrarEvento(id, 'pausar', agora);
  await atualizar<SessaoEstudo>('sessoes_estudo', id, { estado: 'pausada', duracao_efetiva_seg: duracaoEfetiva(await eventosDa(id), new Date(agora)) });
}

export async function continuarSessao(id: string): Promise<void> {
  const s = await exigirAberta(id);
  if (s.estado !== 'pausada') return;
  await registrarEvento(id, 'continuar');
  await atualizar<SessaoEstudo>('sessoes_estudo', id, { estado: 'em_andamento' });
}

/** Finaliza: grava fim e duração efetiva, e marca o tópico como "Em andamento" se ainda não iniciado. */
export async function finalizarSessao(id: string, observacao?: string): Promise<SessaoEstudo> {
  const s = await exigirAberta(id);
  const agora = agoraIso();
  await registrarEvento(id, 'finalizar', agora);
  const duracao = duracaoEfetiva(await eventosDa(id), new Date(agora));
  const final = await atualizar<SessaoEstudo>('sessoes_estudo', id, {
    estado: 'concluida', fim: agora, duracao_efetiva_seg: duracao, ...(observacao !== undefined ? { observacao } : {}),
  });
  await marcarTopicoIniciado(s.topico_id);
  return final;
}

export async function descartarSessao(id: string): Promise<void> {
  await exigirAberta(id);
  const agora = agoraIso();
  await registrarEvento(id, 'descartar', agora);
  await atualizar<SessaoEstudo>('sessoes_estudo', id, { estado: 'descartada', fim: agora });
}

/** Após um estudo: tópico "Não iniciado" vira "Em andamento" e o calendário de revisões é criado/ajustado. */
async function marcarTopicoIniciado(topicoId: string | null) {
  if (!topicoId) return;
  const t = await db.topicos.get(topicoId);
  if (t && !t.excluido_em && t.status === 'nao_iniciado') await atualizar<Topico>('topicos', t.id, { status: 'em_andamento' });
  await garantirRevisoes(topicoId);
}

// ---- Lançamento e correção manual ----

export interface SessaoManual extends AlvoEstudo {
  data: string; // AAAA-MM-DD
  hora_inicio: string; // HH:MM
  hora_fim: string; // HH:MM
  /** Minutos efetivos; se vazio, usa o intervalo inteiro. Permite descontar pausas. */
  minutos_efetivos: number | null;
  observacao: string;
}

function montarIntervalo(m: SessaoManual): { inicio: string; fim: string; duracao: number } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.data)) throw new ErroSessao('Informe a data.');
  if (!/^\d{2}:\d{2}$/.test(m.hora_inicio) || !/^\d{2}:\d{2}$/.test(m.hora_fim)) throw new ErroSessao('Informe os horários de início e término.');
  const [a, mes, d] = m.data.split('-').map(Number);
  const [hi, mi] = m.hora_inicio.split(':').map(Number);
  const [hf, mf] = m.hora_fim.split(':').map(Number);
  const inicio = new Date(a, mes - 1, d, hi, mi);
  const fim = new Date(a, mes - 1, d, hf, mf);
  if (fim <= inicio) fim.setDate(fim.getDate() + 1); // passou da meia-noite
  const intervalo = Math.round((fim.getTime() - inicio.getTime()) / 1000);
  if (intervalo > 16 * 3600) throw new ErroSessao('Uma sessão não pode passar de 16 horas. Confira os horários.');
  let duracao = intervalo;
  if (m.minutos_efetivos !== null) {
    if (!Number.isFinite(m.minutos_efetivos) || m.minutos_efetivos <= 0) throw new ErroSessao('O tempo efetivo deve ser maior que zero.');
    duracao = Math.round(m.minutos_efetivos * 60);
    if (duracao > intervalo) throw new ErroSessao('O tempo efetivo não pode ser maior que o intervalo entre início e término.');
  }
  if (fim.getTime() > Date.now() + 60_000) throw new ErroSessao('A sessão não pode terminar no futuro.');
  return { inicio: inicio.toISOString(), fim: fim.toISOString(), duracao };
}

export async function lancarSessaoManual(m: SessaoManual): Promise<SessaoEstudo> {
  await validarAlvo(m);
  const { inicio, fim, duracao } = montarIntervalo(m);
  const s = await criar<SessaoEstudo>('sessoes_estudo', {
    concurso_id: m.concurso_id, disciplina_id: m.disciplina_id, topico_id: m.topico_id,
    inicio, fim, duracao_efetiva_seg: duracao, origem: 'manual', estado: 'concluida', observacao: m.observacao,
  });
  await marcarTopicoIniciado(m.topico_id);
  return s;
}

/** Corrige uma sessão concluída (inclusive as do cronômetro). O histórico fica na auditoria. */
export async function corrigirSessao(id: string, m: SessaoManual): Promise<void> {
  const atual = await db.sessoes_estudo.get(id);
  if (!atual || atual.excluido_em) throw new ErroSessao('Sessão não encontrada.');
  if (atual.estado !== 'concluida') throw new ErroSessao('Só é possível corrigir sessões finalizadas.');
  await validarAlvo(m);
  const { inicio, fim, duracao } = montarIntervalo(m);
  await atualizar<SessaoEstudo>('sessoes_estudo', id, {
    disciplina_id: m.disciplina_id, topico_id: m.topico_id, inicio, fim, duracao_efetiva_seg: duracao, observacao: m.observacao,
  });
  if (m.topico_id) await garantirRevisoes(m.topico_id);
}

export async function excluirSessao(id: string): Promise<void> {
  await excluir('sessoes_estudo', id);
}

/** Converte uma sessão gravada para o formato do formulário de correção. */
export function paraFormulario(s: SessaoEstudo): SessaoManual {
  const ini = new Date(s.inicio);
  const fim = s.fim ? new Date(s.fim) : ini;
  const p = (n: number) => String(n).padStart(2, '0');
  const data = `${ini.getFullYear()}-${p(ini.getMonth() + 1)}-${p(ini.getDate())}`;
  const intervalo = Math.round((fim.getTime() - ini.getTime()) / 1000);
  return {
    concurso_id: s.concurso_id, disciplina_id: s.disciplina_id, topico_id: s.topico_id, data,
    hora_inicio: `${p(ini.getHours())}:${p(ini.getMinutes())}`, hora_fim: `${p(fim.getHours())}:${p(fim.getMinutes())}`,
    minutos_efetivos: Math.abs(intervalo - s.duracao_efetiva_seg) >= 60 ? Math.round(s.duracao_efetiva_seg / 60) : null,
    observacao: s.observacao,
  };
}
