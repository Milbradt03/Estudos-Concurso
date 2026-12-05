/** Está rodando dentro do app de computador (Tauri)? */
export const noAppDesktop = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/**
 * Entrega um arquivo gerado ao usuário. No navegador/PWA, dispara o download.
 * No app de computador, grava na pasta Downloads e devolve o caminho.
 */
export async function salvarArquivo(conteudo: Uint8Array | string, nome: string, tipo: string): Promise<string | null> {
  const bytes = typeof conteudo === 'string' ? new TextEncoder().encode(conteudo) : conteudo;
  if (noAppDesktop()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<string>('salvar_em_downloads', { nome, conteudo: Array.from(bytes) });
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return null;
}
