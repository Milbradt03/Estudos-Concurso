export type Tema = 'escuro' | 'claro';

export function temaAtual(): Tema {
  return document.documentElement.classList.contains('dark') ? 'escuro' : 'claro';
}

export function aplicarTema(tema: Tema): void {
  document.documentElement.classList.toggle('dark', tema === 'escuro');
  try {
    localStorage.setItem('tema', tema);
  } catch {
    /* armazenamento indisponível: o tema vale só para esta sessão */
  }
}
