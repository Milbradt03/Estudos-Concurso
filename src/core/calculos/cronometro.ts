import type { SessaoEvento } from '../dados/tipos';

/**
 * Duração efetiva (em segundos) a partir dos eventos da sessão.
 * Só conta os trechos entre "iniciar/continuar" e "pausar/finalizar":
 * o tempo pausado nunca é somado. Se a sessão está rodando, conta até `agora`.
 */
export function duracaoEfetiva(eventos: Pick<SessaoEvento, 'tipo' | 'instante'>[], agora: Date = new Date()): number {
  const ordenados = [...eventos].sort((a, b) => a.instante.localeCompare(b.instante));
  let total = 0;
  let rodandoDesde: number | null = null;
  for (const e of ordenados) {
    const t = Date.parse(e.instante);
    if (e.tipo === 'iniciar' || e.tipo === 'continuar') {
      if (rodandoDesde === null) rodandoDesde = t;
    } else if (rodandoDesde !== null) {
      total += Math.max(0, t - rodandoDesde);
      rodandoDesde = null;
    }
    if (e.tipo === 'finalizar' || e.tipo === 'descartar') break;
  }
  if (rodandoDesde !== null) total += Math.max(0, agora.getTime() - rodandoDesde);
  return Math.floor(total / 1000);
}

export function estaRodando(eventos: Pick<SessaoEvento, 'tipo' | 'instante'>[]): boolean {
  const ultimo = [...eventos].sort((a, b) => a.instante.localeCompare(b.instante)).at(-1);
  return !!ultimo && (ultimo.tipo === 'iniciar' || ultimo.tipo === 'continuar');
}

export function formatarRelogio(segundos: number): string {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(h)}:${p(m)}:${p(s)}`;
}
