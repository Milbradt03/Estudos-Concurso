/**
 * Converte o conteúdo de texto de um PDF (formato do pdf.js) em linhas,
 * agrupando os trechos pela posição vertical. Separado do carregamento do
 * pdf.js para poder ser testado sem navegador.
 */
export interface TrechoTexto {
  str: string;
  transform: number[]; // [a, b, c, d, x, y]
  width?: number;
  hasEOL?: boolean;
}

export function trechosParaLinhas(trechos: TrechoTexto[]): string[] {
  const linhas: string[] = [];
  let atual = '';
  let yAtual: number | null = null;
  let fimX: number | null = null;
  for (const t of trechos) {
    const [a, , , , x, y] = t.transform;
    if (yAtual !== null && Math.abs(y - yAtual) > 2 && atual.trim()) {
      linhas.push(atual);
      atual = '';
      fimX = null;
    }
    if (t.str) {
      // Insere espaço entre trechos da mesma linha só quando há distância visível
      // entre eles; trechos colados (ex.: "CONSTITUCIONA" + "L") formam uma palavra.
      const tamanhoFonte = Math.abs(a) || 10;
      const distante = fimX === null || t.width === undefined ? true : x - fimX > tamanhoFonte * 0.2;
      if (atual && !/\s$/.test(atual) && !/^\s/.test(t.str) && distante) atual += ' ';
      atual += t.str;
      yAtual = y;
      fimX = t.width !== undefined ? x + t.width : null;
    }
    if (t.hasEOL && atual.trim()) {
      linhas.push(atual);
      atual = '';
      yAtual = null;
      fimX = null;
    }
  }
  if (atual.trim()) linhas.push(atual);
  return linhas.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Interface mínima do pdf.js usada aqui (browser e Node usam builds diferentes). */
export interface PdfJsMinimo {
  getDocument(src: { data: Uint8Array }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
    }>;
    destroy(): Promise<void>;
  };
}

/** Extrai o texto do PDF, uma página por bloco, separadas por "\f". */
export async function extrairTextoPdf(pdfjs: PdfJsMinimo, bytes: Uint8Array): Promise<string> {
  // pdf.js pode transferir o buffer para o worker; usa uma cópia para preservar o original.
  const tarefa = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await tarefa.promise;
  try {
    const paginas: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pagina = await doc.getPage(i);
      const conteudo = await pagina.getTextContent();
      const trechos = conteudo.items.filter((x): x is TrechoTexto => typeof (x as TrechoTexto).str === 'string');
      paginas.push(trechosParaLinhas(trechos).join('\n'));
    }
    return paginas.join('\n\f\n');
  } finally {
    await tarefa.destroy();
  }
}
