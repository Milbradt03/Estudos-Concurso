import { extrairTextoPdf, type PdfJsMinimo } from './extrairTexto';

/** Carrega o pdf.js sob demanda (só quando o usuário importa um edital) e extrai o texto. */
export async function extrairTextoDoArquivo(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return extrairTextoPdf(pdfjs as unknown as PdfJsMinimo, bytes);
}
