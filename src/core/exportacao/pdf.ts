import type { Tabela } from './xlsx';

/** Gera o PDF (paisagem A4) com uma seção por tabela. jsPDF é carregado só quando usado. */
export async function gerarPdf(titulo: string, subtitulo: string, tabelas: Tabela[]): Promise<Uint8Array> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const margem = 36;
  doc.setFontSize(16);
  doc.text(titulo, margem, margem + 6);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(subtitulo, margem, margem + 22);
  let y = margem + 40;
  tabelas.forEach((t, i) => {
    if (i > 0) { doc.addPage(); y = margem; }
    doc.setFontSize(12);
    doc.setTextColor(20);
    doc.text(t.titulo, margem, y);
    autoTable(doc, {
      startY: y + 8,
      head: [t.colunas],
      body: t.linhas.length ? t.linhas.map((l) => l.map((v) => (v === null ? '—' : typeof v === 'number' ? v.toLocaleString('pt-BR') : v))) : [[{ content: 'Sem registros.', colSpan: t.colunas.length }]],
      margin: { left: margem, right: margem },
      styles: { fontSize: 7.5, cellPadding: 3, overflow: 'linebreak', textColor: 30 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 247, 250] },
    });
  });
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`${p} / ${paginas}`, doc.internal.pageSize.getWidth() - margem, doc.internal.pageSize.getHeight() - 18, { align: 'right' });
  }
  return new Uint8Array(doc.output('arraybuffer'));
}
