import { Download, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  ErroBackup, gerarBackup, lerArquivoBackup, nomeArquivoBackup, restaurarBackup,
  type ArquivoBackup, type ModoRestauracao,
} from '../../core/backup/backup';
import { aplicarTema, temaAtual, type Tema } from '../../ui/tema';
import { Aviso, Botao, Card, Modal, TituloPagina } from '../../ui/componentes';
import { ConfigRevisoes } from './ConfigRevisoes';
import { ExportarRelatorios } from './ExportarRelatorios';
import { ConfigNuvem } from './ConfigNuvem';
import { salvarArquivo } from '../../ui/arquivos';

/** Gera o backup e entrega o arquivo; devolve o caminho quando salvo pelo app de computador. */
async function baixarBackupAtual(): Promise<string | null> {
  return salvarArquivo(JSON.stringify(await gerarBackup()), nomeArquivoBackup(), 'application/json');
}

export function ConfiguracoesPagina() {
  const [tema, setTema] = useState<Tema>(temaAtual());
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [pendente, setPendente] = useState<{ arquivo: ArquivoBackup; nome: string } | null>(null);
  const [modo, setModo] = useState<ModoRestauracao>('mesclar');
  const [persistente, setPersistente] = useState<boolean | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistente).catch(() => setPersistente(null));
  }, []);

  const escolherTema = (t: Tema) => {
    aplicarTema(t);
    setTema(t);
  };

  const aoEscolherArquivo = async (f: File | undefined) => {
    if (!f) return;
    setMensagem(null);
    try {
      setPendente({ arquivo: lerArquivoBackup(await f.text()), nome: f.name });
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: e instanceof ErroBackup ? e.message : 'Não foi possível ler o arquivo.' });
    } finally {
      if (entrada.current) entrada.current.value = '';
    }
  };

  const confirmarRestauracao = async () => {
    if (!pendente) return;
    try {
      // Cópia de segurança do estado atual antes de qualquer restauração.
      const copia = await baixarBackupAtual();
      const r = await restaurarBackup(pendente.arquivo, modo);
      setMensagem({
        tipo: 'sucesso',
        texto: `Backup restaurado: ${r.inseridos} registros inseridos, ${r.atualizados} atualizados, ${r.ignorados} mantidos como estavam. Uma cópia do estado anterior foi ${copia ? `salva em ${copia}` : 'baixada'}.`,
      });
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: `Falha ao restaurar: ${e instanceof Error ? e.message : String(e)}. Nada foi alterado.` });
    } finally {
      setPendente(null);
    }
  };

  const pedirPersistencia = async () => {
    const ok = await navigator.storage?.persist?.();
    setPersistente(!!ok);
  };

  return (
    <>
      <TituloPagina titulo="Configurações" />
      <div className="space-y-6">
        {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}

        <Card>
          <h2 className="font-semibold">Aparência</h2>
          <p className="mt-1 text-sm text-suave">O tema escuro é o padrão.</p>
          <div className="mt-4 flex gap-2" role="radiogroup" aria-label="Tema">
            {(['escuro', 'claro'] as Tema[]).map((t) => (
              <Botao key={t} role="radio" aria-checked={tema === t} variante={tema === t ? 'primario' : 'secundario'} onClick={() => escolherTema(t)}>
                Tema {t}
              </Botao>
            ))}
          </div>
        </Card>

        <ConfigNuvem />

        <ConfigRevisoes />

        <ExportarRelatorios />

        <Card>
          <h2 className="font-semibold">Backup e restauração</h2>
          <p className="mt-1 text-sm text-suave">
            O backup é um arquivo com todos os seus dados: concursos, editais (incluindo o PDF), sessões, questões,
            revisões, simulados, diário, configurações e o histórico de alterações. Guarde-o fora do computador
            (pendrive, Google Drive etc.).
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Botao variante="primario" onClick={async () => {
              try {
                const c = await baixarBackupAtual();
                setMensagem({ tipo: 'sucesso', texto: c ? `Backup salvo em ${c}` : 'Backup gerado e baixado.' });
              } catch (e) {
                setMensagem({ tipo: 'erro', texto: `Não foi possível salvar o backup: ${e instanceof Error ? e.message : String(e)}` });
              }
            }}>
              <Download size={16} /> Fazer backup agora
            </Botao>
            <Botao onClick={() => entrada.current?.click()}>
              <Upload size={16} /> Restaurar backup…
            </Botao>
            <input ref={entrada} type="file" accept="application/json,.json" className="hidden" aria-label="Arquivo de backup" onChange={(e) => aoEscolherArquivo(e.target.files?.[0])} />
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold">Armazenamento neste aparelho</h2>
          <p className="mt-1 text-sm text-suave">
            Os dados ficam gravados no navegador deste aparelho e funcionam sem internet. A sincronização com a nuvem
            entre aparelhos chega na etapa 7; até lá, use o backup para levar dados de um aparelho a outro.
          </p>
          <div className="mt-4 text-sm">
            {persistente === true && <Aviso tipo="sucesso">Armazenamento protegido: o navegador não apagará estes dados para liberar espaço.</Aviso>}
            {persistente === false && (
              <div className="space-y-2">
                <Aviso tipo="alerta">O navegador pode apagar os dados se o disco ficar cheio. Peça proteção permanente:</Aviso>
                <Botao onClick={pedirPersistencia}>Proteger armazenamento</Botao>
              </div>
            )}
          </div>
        </Card>
      </div>

      <Modal aberto={!!pendente} titulo="Restaurar backup" aoFechar={() => setPendente(null)} largura="max-w-lg">
        {pendente && (
          <div className="space-y-4 text-sm">
            <p>
              Arquivo <strong>{pendente.nome}</strong>, gerado em {new Date(pendente.arquivo.gerado_em).toLocaleString('pt-BR')}.
            </p>
            <fieldset className="space-y-2">
              <label className="flex gap-2">
                <input type="radio" name="modo" checked={modo === 'mesclar'} onChange={() => setModo('mesclar')} />
                <span><strong>Mesclar</strong> (recomendado): mantém seus dados atuais e acrescenta os do backup. Para o mesmo registro, fica a versão mais recente.</span>
              </label>
              <label className="flex gap-2">
                <input type="radio" name="modo" checked={modo === 'substituir'} onChange={() => setModo('substituir')} />
                <span><strong>Substituir tudo</strong>: apaga os dados atuais e deixa exatamente como no backup.</span>
              </label>
            </fieldset>
            <Aviso>Antes de restaurar, uma cópia do estado atual será baixada automaticamente.</Aviso>
            <div className="flex justify-end gap-2">
              <Botao onClick={() => setPendente(null)}>Cancelar</Botao>
              <Botao variante={modo === 'substituir' ? 'perigo' : 'primario'} onClick={confirmarRestauracao}>Restaurar</Botao>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
