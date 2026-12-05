import { hojeIso } from '../core/calculos/datas';

const CHAVE_ATIVAS = 'notificacoes_revisoes';
const CHAVE_ULTIMO = 'ultimo_aviso_revisoes';

export const notificacoesSuportadas = () => typeof window !== 'undefined' && 'Notification' in window;

export function notificacoesAtivas(): boolean {
  return notificacoesSuportadas() && Notification.permission === 'granted' && localStorage.getItem(CHAVE_ATIVAS) === '1';
}

/** Pede permissão ao navegador e grava a preferência. Retorna se ficou ativo. */
export async function ativarNotificacoes(ativar: boolean): Promise<boolean> {
  if (!ativar) { localStorage.removeItem(CHAVE_ATIVAS); return false; }
  if (!notificacoesSuportadas()) return false;
  const permissao = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permissao !== 'granted') return false;
  localStorage.setItem(CHAVE_ATIVAS, '1');
  return true;
}

/** Avisa no máximo uma vez por dia quando há revisões atrasadas ou para hoje. */
export function avisarRevisoes(atrasadas: number, hoje: number, dia = hojeIso()): boolean {
  if (!notificacoesAtivas() || atrasadas + hoje === 0 || localStorage.getItem(CHAVE_ULTIMO) === dia) return false;
  localStorage.setItem(CHAVE_ULTIMO, dia);
  const partes = [hoje && `${hoje} para hoje`, atrasadas && `${atrasadas} atrasada${atrasadas > 1 ? 's' : ''}`].filter(Boolean);
  try {
    new Notification('Revisões pendentes', { body: `Você tem ${partes.join(' e ')}.`, tag: 'revisoes' });
  } catch {
    return false; // alguns navegadores móveis só notificam via service worker (etapa 7, PWA)
  }
  return true;
}
