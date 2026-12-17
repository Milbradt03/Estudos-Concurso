import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Check, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatarData, hojeIso } from '../../core/calculos/datas';
import { normalizarTexto } from '../../core/calculos/incidenciaReferencia';
import { disciplinasDoConcurso, topicosDoConcurso } from '../../core/dados/edital';
import {
  anotarErro, DIAS_REVISAO_ERRO, editarErro, ehPrioridade, errarDeNovo, ERROS_PRIORIDADE, errosDoConcurso, errosParaRevisar,
  errosPorAssunto, excluirErro, MOTIVOS_ERRO, revisarErro, type EntradaErro,
} from '../../core/dados/erros';
import type { ErroCaderno } from '../../core/dados/tipos';
import { Aviso, Botao, Card, cx, Entrada, Etiqueta, Modal, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { erroVazio, FormErro } from './FormErro';

const paraEntrada = (e: ErroCaderno): EntradaErro => ({
  concurso_id: e.concurso_id, disciplina_id: e.disciplina_id, topico_id: e.topico_id, data: e.data,
  afirmacao: e.afirmacao, gabarito: e.gabarito, motivo: e.motivo, regra: e.regra,
});

export function ErrosPagina() {
  const ativo = useConcursoAtivo();
  const [form, setForm] = useState<{ id: string | null; e: EntradaErro } | null>(null);
  const [excluindo, setExcluindo] = useState<ErroCaderno | null>(null);
  const [busca, setBusca] = useState('');
  const [disc, setDisc] = useState('');
  const [limite, setLimite] = useState(50);
  const [erro, setErro] = useState<string | null>(null);

  const dados = useLiveQuery(async () => {
    if (!ativo) return null;
    const [lista, disciplinas, topicos] = await Promise.all([errosDoConcurso(ativo.id), disciplinasDoConcurso(ativo.id), topicosDoConcurso(ativo.id)]);
    return { lista, disciplinas, topicos };
  }, [ativo?.id]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) return (<><TituloPagina titulo="Caderno de erros" /><Vazio titulo="Selecione um concurso" /></>);

  const executar = async (f: () => Promise<unknown>) => {
    setErro(null);
    try { await f(); } catch (x) { setErro(x instanceof Error ? x.message : 'Não foi possível concluir.'); }
  };
  const hoje = hojeIso();
  const nomeDisc = new Map(dados.disciplinas.map((d) => [d.id, d.nome]));
  const topicoPorId = new Map(dados.topicos.map((t) => [t.id, t]));
  const assunto = (e: Pick<ErroCaderno, 'disciplina_id' | 'topico_id'>) => {
    const t = e.topico_id ? topicoPorId.get(e.topico_id) : null;
    return `${nomeDisc.get(e.disciplina_id) ?? 'Disciplina excluída'}${t ? ` · ${t.codigo} ${t.titulo}` : ''}`;
  };
  const revisar = errosParaRevisar(dados.lista, hoje).sort((a, b) => b.vezes - a.vezes || a.proxima_revisao!.localeCompare(b.proxima_revisao!));
  const prioridade = dados.lista.filter(ehPrioridade).sort((a, b) => b.vezes - a.vezes);
  const ranking = errosPorAssunto(dados.lista).slice(0, 8);
  const maxRanking = ranking[0]?.erros ?? 1;
  const termo = normalizarTexto(busca);
  const filtradas = dados.lista.filter((e) => (!disc || e.disciplina_id === disc)
    && (!termo || normalizarTexto(`${e.afirmacao} ${e.regra} ${assunto(e)}`).includes(termo)));
  const novo = () => setForm({ id: null, e: erroVazio(ativo.id) });

  const etapa = (e: ErroCaderno) => e.proxima_revisao === null
    ? 'releituras concluídas'
    : `releitura ${e.revisoes_feitas + 1} de ${DIAS_REVISAO_ERRO.length} em ${formatarData(e.proxima_revisao)}`;

  const regra = (e: ErroCaderno) => (
    <p className={cx('mt-1 rounded-md border-l-4 px-2 py-1 font-medium', ehPrioridade(e) ? 'border-negativo bg-negativo/10' : 'border-positivo bg-positivo/10')}>{e.regra}</p>
  );

  return (
    <>
      <TituloPagina titulo="Caderno de erros" descricao={`${ativo.nome} · cada erro vira uma regra para reler em ${DIAS_REVISAO_ERRO.join(', ')} dias`}
        acoes={<Botao variante="primario" onClick={novo}><Plus size={16} /> Anotar erro</Botao>} />
      {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}

      {!dados.lista.length ? (
        <Vazio titulo="Caderno vazio"
          texto="Anote cada questão errada e cada acerto no chute: a afirmação resumida, por que errou e a regra certa. O app agenda a releitura da regra em 1, 7 e 30 dias."
          acao={<Botao variante="primario" onClick={novo}>Anotar o primeiro erro</Botao>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            <Card><p className="text-sm text-suave">Para reler hoje</p><p className={cx('mt-1 text-2xl font-semibold tabular-nums', revisar.length > 0 && 'text-alerta')}>{revisar.length}</p></Card>
            <Card><p className="text-sm text-suave">Prioridade de teoria</p><p className={cx('mt-1 text-2xl font-semibold tabular-nums', prioridade.length > 0 && 'text-negativo')}>{prioridade.length}</p>
              <p className="mt-1 text-xs text-suave">regras erradas {ERROS_PRIORIDADE} vezes ou mais</p></Card>
            <Card><p className="text-sm text-suave">Anotações</p><p className="mt-1 text-2xl font-semibold tabular-nums">{dados.lista.length}</p>
              <p className="mt-1 text-xs text-suave">{dados.lista.reduce((s, e) => s + e.vezes, 0)} erros contando as repetições</p></Card>
          </div>

          <div className="mt-4 space-y-4">
            <Card>
              <h2 className="font-semibold">Reler agora</h2>
              <p className="text-xs text-suave">Leia a regra. Se lembrou, marque "Lembrei". Se errou de novo em questão, marque "Errei de novo".</p>
              {!revisar.length ? <p className="mt-3 text-sm text-suave">Nada para reler hoje.</p> : (
                <ul className="mt-2 divide-y divide-borda">
                  {revisar.map((e) => (
                    <li key={e.id} className="py-3 text-sm">
                      <p className="text-xs text-suave">{formatarData(e.data)} · {assunto(e)}{e.proxima_revisao! < hoje && <span className="ml-2 text-negativo">atrasada desde {formatarData(e.proxima_revisao!)}</span>}</p>
                      <p className="mt-1">"{e.afirmacao}" <Etiqueta cor={e.gabarito === 'certo' ? 'positivo' : 'negativo'}>{e.gabarito.toUpperCase()}</Etiqueta>{' '}
                        <Etiqueta cor="neutro">{MOTIVOS_ERRO[e.motivo]}</Etiqueta></p>
                      {regra(e)}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Botao variante="primario" className="py-1" onClick={() => executar(() => revisarErro(e.id))}><Check size={15} /> Lembrei</Botao>
                        <Botao className="py-1" onClick={() => executar(() => errarDeNovo(e.id))}><RotateCcw size={15} /> Errei de novo</Botao>
                        <span className="text-xs text-suave">releitura {e.revisoes_feitas + 1} de {DIAS_REVISAO_ERRO.length} · errou {e.vezes}×</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <Card className="min-w-0">
                <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle size={16} className="text-negativo" /> Prioridade de teoria</h2>
                {!prioridade.length ? <p className="mt-2 text-sm text-suave">Nenhuma regra errada {ERROS_PRIORIDADE} vezes. Quando acontecer, ela aparece aqui para você voltar à teoria.</p> : (
                  <ul className="mt-2 space-y-3 text-sm">
                    {prioridade.map((e) => (
                      <li key={e.id}><p className="text-xs text-suave">{assunto(e)} · errou {e.vezes}×</p>{regra(e)}</li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card className="min-w-0">
                <h2 className="font-semibold">Tópicos com mais erros</h2>
                <ul className="mt-2 space-y-2 text-sm">
                  {ranking.map((r) => (
                    <li key={r.topico_id ?? r.disciplina_id}>
                      <div className="flex justify-between gap-2"><span className="min-w-0 truncate">{assunto(r)}</span><span className="shrink-0 tabular-nums text-suave">{r.erros} {r.erros === 1 ? 'erro' : 'erros'}</span></div>
                      <BarraProgresso valor={(r.erros / maxRanking) * 100} rotulo={`Erros em ${assunto(r)}`} className="mt-1 h-1.5" />
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>

          <Card className="mt-4">
            <h2 className="mb-3 font-semibold">Todas as anotações</h2>
            <div className="mb-3 flex flex-wrap gap-2">
              <div className="relative min-w-56 flex-1">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave" />
                <Entrada aria-label="Buscar no caderno" placeholder="Buscar na afirmação, na regra ou no tópico" className="w-full pl-9" value={busca} onChange={(x) => setBusca(x.target.value)} />
              </div>
              <Selecao aria-label="Filtrar disciplina" className="w-auto max-w-64" value={disc} onChange={(x) => setDisc(x.target.value)}>
                <option value="">Todas as disciplinas</option>
                {dados.disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
              </Selecao>
            </div>
            {!filtradas.length ? <p className="text-sm text-suave">Nenhuma anotação com esses filtros.</p> : (
              <ul className="divide-y divide-borda">
                {filtradas.slice(0, limite).map((e) => (
                  <li key={e.id} className="flex gap-3 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-suave">{formatarData(e.data)} · {assunto(e)}</p>
                      <p className="mt-1">"{e.afirmacao}" <Etiqueta cor={e.gabarito === 'certo' ? 'positivo' : 'negativo'}>{e.gabarito.toUpperCase()}</Etiqueta>{' '}
                        <Etiqueta cor="neutro">{MOTIVOS_ERRO[e.motivo]}</Etiqueta>{e.vezes > 1 && <> <Etiqueta cor={ehPrioridade(e) ? 'negativo' : 'alerta'}>errou {e.vezes}×</Etiqueta></>}</p>
                      {regra(e)}
                      <p className="mt-1 text-xs text-suave">{etapa(e)}</p>
                    </div>
                    <div className="flex shrink-0 items-start">
                      <Botao variante="fantasma" className="px-1.5 py-1" aria-label="Editar anotação" onClick={() => setForm({ id: e.id, e: paraEntrada(e) })}><Pencil size={15} /></Botao>
                      <Botao variante="fantasma" className="px-1.5 py-1 text-negativo" aria-label="Excluir anotação" onClick={() => setExcluindo(e)}><Trash2 size={15} /></Botao>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {filtradas.length > limite && <Botao className="mt-3" onClick={() => setLimite((n) => n + 50)}>Mostrar mais</Botao>}
          </Card>
        </>
      )}

      <Modal aberto={!!form} titulo={form?.id ? 'Editar anotação' : 'Anotar erro'} aoFechar={() => setForm(null)}>
        {form && <FormErro key={form.id ?? 'novo'} inicial={form.e} aoCancelar={() => setForm(null)}
          aoSalvar={async (e) => { if (form.id) await editarErro(form.id, e); else await anotarErro(e); setForm(null); }}
          aoSalvarOutro={form.id ? undefined : async (e) => { await anotarErro(e); }} />}
      </Modal>
      <Modal aberto={!!excluindo} titulo="Excluir anotação" aoFechar={() => setExcluindo(null)} largura="max-w-md">
        <p className="text-sm">Excluir esta anotação do caderno? Ela continua no backup.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setExcluindo(null)}>Cancelar</Botao>
          <Botao variante="perigo" onClick={async () => { if (excluindo) await excluirErro(excluindo.id); setExcluindo(null); }}>Excluir</Botao>
        </div>
      </Modal>
    </>
  );
}
