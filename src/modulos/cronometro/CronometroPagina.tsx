import { useLiveQuery } from 'dexie-react-hooks';
import { NotebookText, Pause, Play, Plus, Square, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { duracaoEfetiva, formatarRelogio } from '../../core/calculos/cronometro';
import { formatarHoras } from '../../core/calculos/progresso';
import { diaDaSessao, sessoesValidas, totalSegundos } from '../../core/calculos/horas';
import { hojeIso } from '../../core/calculos/datas';
import { db } from '../../core/dados/db';
import { disciplinasDoConcurso } from '../../core/dados/edital';
import {
  continuarSessao, descartarSessao, finalizarSessao, iniciarSessao, lancarSessaoManual, pausarSessao,
} from '../../core/dados/sessoes';
import { AreaTexto, Aviso, Botao, Campo, Card, Modal, TituloPagina, Vazio } from '../../ui/componentes';
import { SeletorAssunto, validarAssunto, type Assunto } from '../../ui/SeletorAssunto';
import { useAgora } from '../../ui/useAgora';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { FormSessao, sessaoManualVazia } from './FormSessao';
import { ListaSessoes } from './ListaSessoes';
import { useSessaoAberta } from './useSessaoAberta';
import { ModalAnotarErro } from '../erros/FormErro';
import { useCiclo } from '../ciclo/useCiclo';

export function CronometroPagina() {
  const ativo = useConcursoAtivo();
  const aberta = useSessaoAberta();
  const rodando = aberta?.sessao.estado === 'em_andamento';
  const agora = useAgora(!!rodando);
  const [assunto, setAssunto] = useState<Assunto>({ disciplina_id: '', topico_id: null });
  const [observacao, setObservacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [finalizando, setFinalizando] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [manual, setManual] = useState(false);
  const [terminada, setTerminada] = useState<Assunto | null>(null);
  const [anotando, setAnotando] = useState<Assunto | null>(null);
  const ciclo = useCiclo(ativo?.id ?? undefined);
  const blocoAtual = ciclo?.ciclo ? ciclo.ciclo.blocos[ciclo.ciclo.posicao] : undefined;
  // Sem disciplina escolhida, já sugere a do bloco atual do ciclo.
  useEffect(() => {
    if (blocoAtual && !aberta) setAssunto((a) => (a.disciplina_id ? a : { disciplina_id: blocoAtual.disciplina_id, topico_id: null }));
  }, [blocoAtual?.id, !!aberta]);

  const hoje = useLiveQuery(async () => {
    if (!ativo) return null;
    const [sessoes, disciplinas, topicos] = await Promise.all([
      db.sessoes_estudo.where('concurso_id').equals(ativo.id).toArray(),
      disciplinasDoConcurso(ativo.id),
      db.topicos.where('concurso_id').equals(ativo.id).toArray(),
    ]);
    const dia = hojeIso();
    const lista = sessoesValidas(sessoes).filter((s) => diaDaSessao(s) === dia).sort((a, b) => b.inicio.localeCompare(a.inicio));
    const nomeD = new Map(disciplinas.map((d) => [d.id, d.nome]));
    const nomeT = new Map(topicos.map((t) => [t.id, `${t.codigo} ${t.titulo}`]));
    return {
      total: totalSegundos(lista),
      itens: lista.map((s) => ({ sessao: s, disciplina: nomeD.get(s.disciplina_id) ?? '—', topico: s.topico_id ? (nomeT.get(s.topico_id) ?? null) : null })),
      temDisciplinas: disciplinas.length > 0,
    };
  }, [ativo?.id]);

  if (ativo === undefined || aberta === undefined) return null;

  const executar = async (f: () => Promise<unknown>) => {
    setErro(null);
    try {
      await f();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir a ação.');
    }
  };

  const iniciar = () =>
    executar(async () => {
      if (!ativo) throw new Error('Selecione um concurso no topo da tela.');
      const problema = await validarAssunto(ativo.id, assunto);
      if (problema) throw new Error(problema);
      await iniciarSessao({ concurso_id: ativo.id, ...assunto }, observacao);
      setObservacao('');
    });

  const segundos = aberta ? duracaoEfetiva(aberta.eventos, agora) : 0;

  return (
    <>
      <TituloPagina
        titulo="Cronômetro"
        descricao="O tempo fica gravado no aparelho a cada ação: funciona sem internet e continua se você fechar o navegador."
        acoes={ativo && <Botao onClick={() => setManual(true)}><Plus size={16} /> Lançar sessão manual</Botao>}
      />
      {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}
      {terminada && ativo && (
        <div className="mb-4"><Aviso tipo="sucesso">
          <span className="flex flex-wrap items-center gap-2">
            Sessão salva. Errou alguma questão neste bloco?
            <Botao className="py-1" onClick={() => { setAnotando(terminada); setTerminada(null); }}><NotebookText size={15} /> Anotar no caderno de erros</Botao>
            <Botao variante="fantasma" className="py-1" onClick={() => setTerminada(null)}>Agora não</Botao>
          </span>
        </Aviso></div>
      )}

      {aberta ? (
        <Card className="text-center">
          <p className="text-sm text-suave">{aberta.concurso} · {aberta.disciplina}</p>
          {aberta.topico && <p className="mt-1 text-sm">{aberta.topico}</p>}
          <p className={`my-6 font-mono text-6xl font-semibold tabular-nums sm:text-7xl ${rodando ? 'text-info' : 'text-alerta'}`} role="timer" aria-label="Tempo efetivo">
            {formatarRelogio(segundos)}
          </p>
          <p className="mb-6 text-sm text-suave">
            {rodando ? 'Em andamento' : 'Pausado: o tempo parado não é contado'} · iniciado às{' '}
            {new Date(aberta.sessao.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {rodando ? (
              <Botao variante="secundario" className="px-5" onClick={() => executar(() => pausarSessao(aberta.sessao.id))}><Pause size={18} /> Pausar</Botao>
            ) : (
              <Botao variante="primario" className="px-5" onClick={() => executar(() => continuarSessao(aberta.sessao.id))}><Play size={18} /> Continuar</Botao>
            )}
            <Botao variante="primario" className="px-5" onClick={() => { setObservacao(aberta.sessao.observacao); setFinalizando(true); }}><Square size={16} /> Finalizar</Botao>
            <Botao variante="fantasma" className="text-negativo" onClick={() => setDescartando(true)}><X size={16} /> Descartar</Botao>
          </div>
        </Card>
      ) : !ativo ? (
        <Vazio titulo="Selecione um concurso" texto="O cronômetro registra o tempo no concurso selecionado no topo da tela." />
      ) : hoje && !hoje.temDisciplinas ? (
        <Vazio titulo="Cadastre o edital primeiro" texto="O cronômetro é vinculado às disciplinas e tópicos do edital verticalizado." acao={<Link to="/edital/importar"><Botao variante="primario">Importar edital</Botao></Link>} />
      ) : (
        <Card>
          <p className="mb-4 text-sm text-suave">Concurso: <strong className="text-texto">{ativo.nome}</strong> (troque no topo da tela)</p>
          <SeletorAssunto concursoId={ativo.id} valor={assunto} aoMudar={setAssunto} />
          {blocoAtual && ciclo?.ciclo && assunto.disciplina_id && (
            <div className="mt-3">
              {assunto.disciplina_id === blocoAtual.disciplina_id
                ? <Aviso tipo="info">Conta no ciclo: bloco {ciclo.ciclo.posicao + 1} de {ciclo.ciclo.blocos.length}, {ciclo.nomeDisciplina(blocoAtual.disciplina_id)}.</Aviso>
                : (
                  <Aviso tipo="alerta">
                    <span className="flex flex-wrap items-center gap-2">
                      O bloco atual do ciclo é {ciclo.nomeDisciplina(blocoAtual.disciplina_id)}. Esta sessão conta nas horas estudadas, mas não no ciclo.
                      <Botao className="py-1" onClick={() => setAssunto({ disciplina_id: blocoAtual.disciplina_id, topico_id: null })}>Usar {ciclo.nomeDisciplina(blocoAtual.disciplina_id)}</Botao>
                    </span>
                  </Aviso>
                )}
            </div>
          )}
          <div className="mt-3"><Campo rotulo="Observação (opcional)"><AreaTexto rows={1} value={observacao} onChange={(e) => setObservacao(e.target.value)} /></Campo></div>
          <div className="mt-5 flex justify-center">
            <Botao variante="primario" className="px-8 py-3 text-base" onClick={iniciar}><Play size={20} /> Iniciar</Botao>
          </div>
        </Card>
      )}

      {hoje && (
        <Card className="mt-6">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-semibold">Sessões de hoje</h2>
            <span className="text-sm text-suave">Total: <strong className="text-texto">{formatarHoras(hoje.total)}</strong></span>
          </div>
          <ListaSessoes itens={hoje.itens} />
        </Card>
      )}

      <Modal aberto={finalizando} titulo="Finalizar sessão" aoFechar={() => setFinalizando(false)} largura="max-w-md">
        <p className="mb-3 text-sm">Tempo efetivo: <strong>{formatarRelogio(segundos)}</strong></p>
        <Campo rotulo="Observações (opcional)"><AreaTexto rows={3} value={observacao} onChange={(e) => setObservacao(e.target.value)} /></Campo>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setFinalizando(false)}>Voltar</Botao>
          <Botao variante="primario" onClick={() => executar(async () => { if (aberta) { await finalizarSessao(aberta.sessao.id, observacao); setTerminada({ disciplina_id: aberta.sessao.disciplina_id, topico_id: aberta.sessao.topico_id }); } setFinalizando(false); setObservacao(''); })}>Salvar sessão</Botao>
        </div>
      </Modal>
      <Modal aberto={descartando} titulo="Descartar sessão" aoFechar={() => setDescartando(false)} largura="max-w-md">
        <p className="text-sm">Descartar esta sessão? O tempo não será contado nas suas horas.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setDescartando(false)}>Voltar</Botao>
          <Botao variante="perigo" onClick={() => executar(async () => { if (aberta) await descartarSessao(aberta.sessao.id); setDescartando(false); })}>Descartar</Botao>
        </div>
      </Modal>
      <Modal aberto={manual} titulo="Lançar sessão manual" aoFechar={() => setManual(false)}>
        {ativo && manual && (
          <FormSessao inicial={sessaoManualVazia(ativo.id)} rotulo="Lançar sessão" aoCancelar={() => setManual(false)}
            aoSalvar={async (m) => { await lancarSessaoManual(m); setManual(false); }} />
        )}
      </Modal>
      {ativo && <ModalAnotarErro concursoId={ativo.id} assunto={anotando ?? undefined} aberto={!!anotando} aoFechar={() => setAnotando(null)} />}
    </>
  );
}

