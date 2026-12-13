import { useEffect, useState } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { garantirBancasPadrao } from './core/dados/concursos';
import { CicloPagina } from './modulos/ciclo/CicloPagina';
import { ConcursosPagina } from './modulos/concursos/ConcursosPagina';
import { ConfiguracoesPagina } from './modulos/config/ConfiguracoesPagina';
import { DashboardPagina } from './modulos/dashboard/DashboardPagina';
import { ErrosPagina } from './modulos/erros/ErrosPagina';
import { EditalPagina } from './modulos/edital/EditalPagina';
import { CronometroPagina } from './modulos/cronometro/CronometroPagina';
import { HorasPagina } from './modulos/horas/HorasPagina';
import { ImportarEditalPagina } from './modulos/edital/ImportarEditalPagina';
import { QuestoesPagina } from './modulos/questoes/QuestoesPagina';
import { RevisoesPagina } from './modulos/revisoes/RevisoesPagina';
import { SimuladosPagina } from './modulos/simulados/SimuladosPagina';
import { MetasPagina } from './modulos/metas/MetasPagina';
import { DiarioPagina } from './modulos/diario/DiarioPagina';
import { DesempenhoPagina } from './modulos/desempenho/DesempenhoPagina';
import { Aviso } from './ui/componentes';
import { Layout } from './ui/Layout';

export function App() {
  const [erro, setErro] = useState<string | null>(null);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    garantirBancasPadrao()
      .then(() => setPronto(true))
      .catch((e) => setErro(e instanceof Error ? e.message : String(e)));
  }, []);

  if (erro) {
    return (
      <div className="p-8">
        <Aviso tipo="erro">Não foi possível abrir o banco de dados local: {erro}. Verifique se o navegador permite armazenamento (modo anônimo pode bloquear).</Aviso>
      </div>
    );
  }
  if (!pronto) return null;

  // HashRouter funciona igual no navegador, no PWA e no app desktop (arquivos locais).
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<DashboardPagina />} />
          <Route path="concursos" element={<ConcursosPagina />} />
          <Route path="edital" element={<EditalPagina />} />
          <Route path="edital/importar" element={<ImportarEditalPagina />} />
          <Route path="ciclo" element={<CicloPagina />} />
          <Route path="cronometro" element={<CronometroPagina />} />
          <Route path="horas" element={<HorasPagina />} />
          <Route path="questoes" element={<QuestoesPagina />} />
          <Route path="erros" element={<ErrosPagina />} />
          <Route path="revisoes" element={<RevisoesPagina />} />
          <Route path="simulados" element={<SimuladosPagina />} />
          <Route path="metas" element={<MetasPagina />} />
          <Route path="diario" element={<DiarioPagina />} />
          <Route path="desempenho" element={<DesempenhoPagina />} />
          <Route path="configuracoes" element={<ConfiguracoesPagina />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
