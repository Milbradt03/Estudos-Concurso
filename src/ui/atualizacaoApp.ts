import { registerSW } from 'virtual:pwa-register';

/**
 * Mantém o app instalado (PWA) sempre na versão publicada mais recente:
 * procura atualização ao abrir, a cada 30 minutos e quando o app volta para a tela,
 * e recarrega sozinho assim que a nova versão é instalada.
 */
export function iniciarAtualizacaoAutomatica() {
  if (!('serviceWorker' in navigator) || location.protocol === 'tauri:') return;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      const verificar = () => { if (navigator.onLine) void registro.update(); };
      setInterval(verificar, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verificar(); });
    },
  });
}
