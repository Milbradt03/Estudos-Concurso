import type { CicloEstudo, SessaoEstudo } from '../dados/tipos';

export interface ProgressoBloco {
  segundos: number;
  alvo: number;
  pct: number;
  cumprido: boolean;
  faltam: number;
}

/** Sessão iniciada depois do começo do bloco, ou lançada à mão depois dele (mesmo com horário anterior). */
export function contaNoBloco(s: Pick<SessaoEstudo, 'inicio' | 'criado_em' | 'origem'>, inicioBloco: string): boolean {
  return s.inicio >= inicioBloco || (s.origem === 'manual' && s.criado_em >= inicioBloco);
}

/**
 * Tempo do bloco atual: sessões concluídas da disciplina do bloco iniciadas (ou lançadas à mão) depois de `inicio_bloco`,
 * mais o ajuste manual e, se houver, o tempo da sessão aberta da mesma disciplina.
 */
export function progressoDoBloco(c: CicloEstudo, sessoes: SessaoEstudo[], aberta?: { disciplina_id: string; segundos: number } | null): ProgressoBloco | null {
  const b = c.blocos[c.posicao];
  if (!b) return null;
  let segundos = c.ajuste_seg;
  for (const s of sessoes) {
    if (s.excluido_em || s.estado !== 'concluida' || s.concurso_id !== c.concurso_id) continue;
    if (s.disciplina_id === b.disciplina_id && contaNoBloco(s, c.inicio_bloco)) segundos += s.duracao_efetiva_seg;
  }
  if (aberta && aberta.disciplina_id === b.disciplina_id) segundos += aberta.segundos;
  segundos = Math.max(0, segundos);
  const alvo = b.minutos * 60;
  return { segundos, alvo, pct: alvo ? Math.min(100, (segundos / alvo) * 100) : 0, cumprido: segundos >= alvo, faltam: Math.max(0, alvo - segundos) };
}

export function duracaoTotalMin(c: Pick<CicloEstudo, 'blocos'>): number {
  return c.blocos.reduce((s, b) => s + b.minutos, 0);
}

/** Minutos por disciplina no ciclo, do maior para o menor. */
export function minutosPorDisciplina(c: Pick<CicloEstudo, 'blocos'>): { disciplina_id: string; minutos: number }[] {
  const m = new Map<string, number>();
  for (const b of c.blocos) m.set(b.disciplina_id, (m.get(b.disciplina_id) ?? 0) + b.minutos);
  return [...m.entries()].map(([disciplina_id, minutos]) => ({ disciplina_id, minutos })).sort((a, b) => b.minutos - a.minutos);
}

export function formatarMinutos(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? (m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`) : `${m}min`;
}
