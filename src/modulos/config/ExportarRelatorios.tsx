import { FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { gerarPdf } from '../../core/exportacao/pdf';
import { nomeArquivoRelatorio, RELATORIOS, tabelasDoConcurso, type Relatorio } from '../../core/exportacao/relatorios';
import { gerarXlsx } from '../../core/exportacao/xlsx';
import { formatarData, hojeIso } from '../../core/calculos/datas';
import { Aviso, Botao, Card } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { salvarArquivo } from '../../ui/arquivos';

export function ExportarRelatorios() {
  const ativo = useConcursoAtivo();
  const [escolha, setEscolha] = useState<Relatorio[]>([...RELATORIOS]);
  const [gerando, setGerando] = useState<'xlsx' | 'pdf' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<string | null>(null);

  const exportar = async (tipo: 'xlsx' | 'pdf') => {
    if (!ativo || !escolha.length) return;
    setErro(null);
    setSalvo(null);
    setGerando(tipo);
    try {
      const ordem = RELATORIOS.filter((r) => escolha.includes(r));
      const { nomeConcurso, tabelas } = await tabelasDoConcurso(ativo.id, ordem);
      if (tipo === 'xlsx') {
        setSalvo(await salvarArquivo(gerarXlsx(tabelas), nomeArquivoRelatorio(nomeConcurso, 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
      } else {
        const bytes = await gerarPdf(`Relatório de estudos · ${nomeConcurso}`, `Gerado em ${formatarData(hojeIso())} a partir dos registros deste aparelho.`, tabelas);
        setSalvo(await salvarArquivo(bytes, nomeArquivoRelatorio(nomeConcurso, 'pdf'), 'application/pdf'));
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gerar o arquivo.');
    } finally {
      setGerando(null);
    }
  };

  return (
    <Card>
      <h2 id="exportar" className="font-semibold">Exportar relatórios</h2>
      {!ativo ? <p className="mt-2 text-sm text-suave">Selecione um concurso para exportar.</p> : (
        <div className="mt-2 space-y-3">
          <p className="text-sm text-suave">Planilha Excel (uma aba por relatório) ou PDF de <strong>{ativo.nome}</strong>, com os mesmos números mostrados nas telas.</p>
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <legend className="sr-only">Relatórios incluídos</legend>
            {RELATORIOS.map((r) => (
              <label key={r} className="flex items-center gap-1.5">
                <input type="checkbox" checked={escolha.includes(r)} onChange={(e) => setEscolha((x) => (e.target.checked ? [...x, r] : x.filter((y) => y !== r)))} />
                {r}
              </label>
            ))}
          </fieldset>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          {salvo && <Aviso tipo="sucesso">Arquivo salvo em {salvo}</Aviso>}
          <div className="flex flex-wrap gap-2">
            <Botao variante="primario" disabled={!escolha.length || !!gerando} onClick={() => exportar('xlsx')}><FileSpreadsheet size={16} /> {gerando === 'xlsx' ? 'Gerando…' : 'Baixar Excel'}</Botao>
            <Botao disabled={!escolha.length || !!gerando} onClick={() => exportar('pdf')}><FileText size={16} /> {gerando === 'pdf' ? 'Gerando…' : 'Baixar PDF'}</Botao>
          </div>
        </div>
      )}
    </Card>
  );
}
