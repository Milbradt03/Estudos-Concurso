import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { validarIntervalos } from '../../core/calculos/revisoes';
import { INTERVALOS_REVISAO_PADRAO } from '../../core/dados/concursos';
import { planoDoConcurso, salvarIntervalos } from '../../core/dados/revisoes';
import { Aviso, Botao, Campo, Card, Entrada } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { ativarNotificacoes, notificacoesAtivas, notificacoesSuportadas } from '../../ui/notificacoes';

export function ConfigRevisoes() {
  const ativo = useConcursoAtivo();
  const plano = useLiveQuery(async () => (ativo ? planoDoConcurso(ativo.id) : null), [ativo?.id]);
  const [texto, setTexto] = useState('');
  const [reagendar, setReagendar] = useState(true);
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [notif, setNotif] = useState(notificacoesAtivas());

  const { hash } = useLocation();
  useEffect(() => { if (hash === '#revisoes') document.getElementById('revisoes')?.scrollIntoView({ block: 'start' }); }, [hash]);
  useEffect(() => { if (plano) setTexto(plano.join(', ')); }, [plano?.join(',')]);

  const intervalos = texto.split(/[,;\s]+/).filter(Boolean).map(Number);
  const erro = texto.trim() ? validarIntervalos(intervalos) : 'Informe ao menos um intervalo.';

  const salvar = async () => {
    if (!ativo || erro) return;
    setMsg(null);
    try {
      await salvarIntervalos(ativo.id, intervalos, reagendar);
      setMsg({ tipo: 'sucesso', texto: reagendar ? 'Intervalos salvos e revisões pendentes reagendadas.' : 'Intervalos salvos. Valem para os tópicos estudados daqui em diante.' });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não foi possível salvar.' });
    }
  };

  return (
    <Card>
      <h2 id="revisoes" className="font-semibold">Revisões espaçadas</h2>
      {!ativo ? <p className="mt-2 text-sm text-suave">Selecione um concurso para configurar os intervalos.</p> : (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-suave">Dias contados a partir do primeiro estudo de cada tópico de <strong>{ativo.nome}</strong>. Uma revisão feita com atraso não empurra as seguintes.</p>
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
          <Campo rotulo="Intervalos (dias, separados por vírgula)" erro={texto && erro ? erro : undefined}>
            <Entrada value={texto} onChange={(e) => setTexto(e.target.value)} inputMode="numeric" />
          </Campo>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={reagendar} onChange={(e) => setReagendar(e.target.checked)} />
            Reagendar as revisões pendentes já criadas
          </label>
          <div className="flex flex-wrap gap-2">
            <Botao variante="primario" disabled={!!erro} onClick={salvar}>Salvar intervalos</Botao>
            <Botao onClick={() => setTexto(INTERVALOS_REVISAO_PADRAO.join(', '))}>Usar padrão ({INTERVALOS_REVISAO_PADRAO.join(', ')})</Botao>
          </div>
        </div>
      )}
      <div className="mt-5 border-t border-borda pt-4">
        <h3 className="text-sm font-medium">Avisos do navegador</h3>
        {notificacoesSuportadas() ? (
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={notif} onChange={async (e) => setNotif(await ativarNotificacoes(e.target.checked))} />
            Avisar uma vez por dia, ao abrir o app, quando houver revisões atrasadas ou para hoje
          </label>
        ) : <p className="mt-1 text-sm text-suave">Este navegador não oferece notificações. O aviso continua no menu e no painel.</p>}
      </div>
    </Card>
  );
}
