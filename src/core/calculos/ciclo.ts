import type { CicloEstudo, SessaoEstudo } from '../dados/tipos';

export interface ProgressoBloco {
  segundos: number;
  alvo: number;
  pct: number;
  cumprido: boolean;
  faltam: number;
}

/**
 * Sessão que entra no bloco: iniciada depois do começo do bloco, terminada depois dele (estava rodando quando o bloco
 * começou) ou lançada à mão depois dele (mesmo com horário anterior).
 */
export function contaNoBloco(s: Pick<SessaoEstudo, 'inicio' | 'fim' | 'criado_em' | 'origem'>, inicioBloco: string): boolean {
  return s.inicio >= inicioBloco || (s.fim !== null && s.fim >= inicioBloco) || (s.origem === 'manual' && s.criado_em >= inicioBloco);
}

/** Segundos da sessão que contam no bloco: se ela começou antes do bloco, só a parte depois do começo do bloco. */
export function segundosNoBloco(s: Pick<SessaoEstudo, 'inicio' | 'fim' | 'criado_em' | 'origem' | 'duracao_efetiva_seg'>, inicioBloco: string): number {
  if (!contaNoBloco(s, inicioBloco)) return 0;
  if (s.inicio >= inicioBloco || (s.origem === 'manual' && s.criado_em >= inicioBloco)) return s.duracao_efetiva_seg;
  const depois = Math.max(0, Math.floor((Date.parse(s.fim!) - Date.parse(inicioBloco)) / 1000));
  return Math.min(s.duracao_efetiva_seg, depois);
}

/**
 * Tempo do bloco atual: sessões concluídas da disciplina do bloco que entram no bloco (ver `contaNoBloco`),
 * mais o ajuste manual e, se houver, o tempo da sessão aberta da mesma disciplina.
 */
export function progressoDoBloco(c: CicloEstudo, sessoes: SessaoEstudo[], aberta?: { disciplina_id: string; segundos: number } | null): ProgressoBloco | null {
  const b = c.blocos[c.posicao];
  if (!b) return null;
  let segundos = c.ajuste_seg;
  for (const s of sessoes) {
    if (s.excluido_em || s.estado !== 'concluida' || s.concurso_id !== c.concurso_id) continue;
    if (s.disciplina_id === b.disciplina_id) segundos += segundosNoBloco(s, c.inicio_bloco);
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

/**
 * Lê uma duração digitada: "01:24", "1:24", "1h24", "1h", "1h24min" ou só minutos ("90").
 * Um "-" na frente desconta. Devolve os minutos ou null se não der para entender.
 */
export function lerDuracao(texto: string): number | null {
  const t = texto.trim().toLowerCase().replace(/\s+/g, '');
  const m = /^(-)?(?:(\d{1,2})(?::|h)(\d{0,2})(?:min|m)?|(\d{1,4})(?:min|m)?)$/.exec(t);
  if (!m) return null;
  const sinal = m[1] ? -1 : 1;
  if (m[4] !== undefined) return sinal * Number(m[4]);
  const min = m[3] ? Number(m[3]) : 0;
  if (min > 59) return null;
  return sinal * (Number(m[2]) * 60 + min);
}
