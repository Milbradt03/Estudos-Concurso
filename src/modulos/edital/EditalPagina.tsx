import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, FileUp, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../core/dados/db';
import {
  adicionarDisciplina, adicionarTopico, alterarStatus, disciplinasDoConcurso, editarDisciplina, editarTopico, excluirDisciplina,
  excluirTopico, topicosDoConcurso,
} from '../../core/dados/edital';
import { ativos } from '../../core/dados/repositorio';
import type { Disciplina, StatusTopico, Topico } from '../../core/dados/tipos';
import {
  calcularMetricas, concluido, formatarHoras, ORDEM_STATUS, ROTULO_STATUS, somarMetricas, type MetricasTopico,
} from '../../core/calculos/progresso';
import { formatarData } from '../../core/calculos/datas';
import { Aviso, Botao, Card, cx, Entrada, Etiqueta, Modal, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { calcularIncidenciaReferencia, type IncidenciaTopico } from '../../core/calculos/incidenciaReferencia';
import { ExplicacaoIncidencia, IncidenciaDaDisciplina, PilulaIncidencia } from './IncidenciaReferencia';

type Ordenacao = 'edital' | 'incidencia' | 'prioridade' | 'menos_horas' | 'situacao';

const COR_STATUS: Record<StatusTopico, 'neutro' | 'info' | 'positivo' | 'alerta'> = {
  nao_iniciado: 'neutro',
  em_andamento: 'info',
  estudado: 'positivo',
  revisao_pendente: 'alerta',
  revisado: 'positivo',
  dominado: 'positivo',
};

const ROTULO_PRIORIDADE: Record<number, string> = { 1: 'Alta', 2: 'Média', 3: 'Baixa' };

function normalizar(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function compararCodigo(a: string, b: string) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

type Dialogo =
  | { tipo: 'novaDisciplina' }
  | { tipo: 'editarDisciplina'; disciplina: Disciplina }
  | { tipo: 'novoTopico'; disciplina: Disciplina; pai: Topico | null }
  | { tipo: 'editarTopico'; topico: Topico }
  | { tipo: 'excluirTopico'; topico: Topico }
  | { tipo: 'excluirDisciplina'; disciplina: Disciplina }
  | { tipo: 'incidencia'; disciplina: Disciplina };

export function EditalPagina() {
  const ativo = useConcursoAtivo();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<StatusTopico | 'todos' | 'pendentes'>('todos');
  const [ordem, setOrdem] = useState<Ordenacao>('edital');
  /** Ordem escolhida dentro de cada disciplina; sem escolha, vale a ordem geral. */
  const [ordemDisc, setOrdemDisc] = useState<Record<string, Ordenacao>>({});
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);

  const dados = useLiveQuery(async () => {
    if (!ativo) return null;
    const [disciplinas, topicos, provas, sessoes, revisoes, questoes, banca] = await Promise.all([
      disciplinasDoConcurso(ativo.id),
      topicosDoConcurso(ativo.id),
      db.provas_config.where('concurso_id').equals(ativo.id).toArray(),
      db.sessoes_estudo.where('concurso_id').equals(ativo.id).toArray(),
      db.revisoes.where('concurso_id').equals(ativo.id).toArray(),
      db.lancamentos_questoes.where('concurso_id').equals(ativo.id).toArray(),
      db.bancas.get(ativo.banca_id),
    ]);
    // A referência de incidência vale só para concursos da Cebraspe (Cespe).
    const incidencia = banca && /cebraspe|cespe/i.test(banca.nome) ? calcularIncidenciaReferencia(disciplinas, topicos) : null;
    return { disciplinas, topicos, provas: ativos(provas), metricas: calcularMetricas({ topicos, sessoes, revisoes, questoes }), incidencia };
  }, [ativo?.id]);

  const filhos = useMemo(() => {
    const m = new Map<string, Topico[]>();
    for (const t of dados?.topicos ?? []) {
      const k = t.parent_id ?? `disc:${t.disciplina_id}`;
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return m;
  }, [dados?.topicos]);

  const filtrando = busca.trim() !== '' || filtro !== 'todos';

  /** Ids visíveis: tópicos que atendem ao filtro e seus ancestrais. */
  const visiveis = useMemo(() => {
    if (!dados || !filtrando) return null;
    const termo = normalizar(busca.trim());
    const porId = new Map(dados.topicos.map((t) => [t.id, t]));
    const ok = new Set<string>();
    for (const t of dados.topicos) {
      const casaTexto = !termo || normalizar(`${t.codigo} ${t.titulo}`).includes(termo);
      const casaStatus = filtro === 'todos' || (filtro === 'pendentes' ? !concluido(t.status) : t.status === filtro);
      if (casaTexto && casaStatus) {
        let atual: Topico | undefined = t;
        while (atual && !ok.has(atual.id)) {
          ok.add(atual.id);
          atual = atual.parent_id ? porId.get(atual.parent_id) : undefined;
        }
      }
    }
    return ok;
  }, [dados, busca, filtro, filtrando]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) {
    return (
      <>
        <TituloPagina titulo="Edital verticalizado" />
        <Vazio titulo="Selecione um concurso" texto="Cadastre ou selecione um concurso no topo da tela." acao={<Link to="/concursos"><Botao variante="primario">Meus concursos</Botao></Link>} />
      </>
    );
  }

  const ordenar = (lista: Topico[], ordem: Ordenacao) => {
    const m = dados.metricas;
    return [...lista].sort((a, b) => {
      if (ordem === 'incidencia') {
        const d = (dados.incidencia?.porTopico.get(b.id)?.pct ?? -1) - (dados.incidencia?.porTopico.get(a.id)?.pct ?? -1);
        if (Math.abs(d) > 1e-9) return d;
      } else if (ordem === 'prioridade') {
        const d = (a.prioridade_manual ?? 9) - (b.prioridade_manual ?? 9);
        if (d) return d;
      } else if (ordem === 'menos_horas') {
        const d = (m.get(a.id)?.segundos ?? 0) - (m.get(b.id)?.segundos ?? 0);
        if (d) return d;
      } else if (ordem === 'situacao') {
        const d = ORDEM_STATUS.indexOf(a.status) - ORDEM_STATUS.indexOf(b.status);
        if (d) return d;
      }
      return a.ordem - b.ordem || compararCodigo(a.codigo, b.codigo);
    });
  };

  const alternar = (id: string) =>
    setAbertos((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const expandirTudo = () => setAbertos(new Set([...dados.disciplinas.map((d) => d.id), ...dados.topicos.map((t) => t.id)]));
  const recolherTudo = () => setAbertos(new Set());

  const raizesDe = (d: Disciplina) => filhos.get(`disc:${d.id}`) ?? [];
  const metricasDisc = (d: Disciplina) => somarMetricas(raizesDe(d).map((t) => dados.metricas.get(t.id)!).filter(Boolean));
  const geral = somarMetricas(dados.disciplinas.map(metricasDisc));
  const nomeProva = (id: string | null) => dados.provas.find((p) => p.id === id)?.nome.split(' ')[0];

  const renderTopicos = (lista: Topico[], profundidade: number, ordemLista: Ordenacao): ReactNode[] =>
    ordenar(lista, ordemLista)
      .filter((t) => !visiveis || visiveis.has(t.id))
      .map((t) => {
        const subs = filhos.get(t.id) ?? [];
        const aberto = filtrando || abertos.has(t.id);
        return (
          <li key={t.id}>
            <LinhaTopico
              topico={t}
              metricas={dados.metricas.get(t.id)}
              incidencia={dados.incidencia ? (dados.incidencia.porTopico.get(t.id) ?? null) : undefined}
              fonteNaDisciplina={!!dados.incidencia?.porDisciplina.get(t.disciplina_id)}
              temFilhos={subs.length > 0}
              aberto={aberto}
              profundidade={profundidade}
              aoAlternar={() => alternar(t.id)}
              aoEditar={() => setDialogo({ tipo: 'editarTopico', topico: t })}
              aoAdicionar={() => {
                const disc = dados.disciplinas.find((d) => d.id === t.disciplina_id)!;
                setDialogo({ tipo: 'novoTopico', disciplina: disc, pai: t });
              }}
              aoExcluir={() => setDialogo({ tipo: 'excluirTopico', topico: t })}
            />
            {subs.length > 0 && aberto && <ul>{renderTopicos(subs, profundidade + 1, ordemLista)}</ul>}
          </li>
        );
      });

  return (
    <>
      <TituloPagina
        titulo="Edital verticalizado"
        descricao={`${ativo.nome}${ativo.cargo ? ` – ${ativo.cargo}` : ''}`}
        acoes={
          <>
            <Link to="/edital/importar"><Botao variante={dados.disciplinas.length ? 'secundario' : 'primario'}><FileUp size={16} /> Importar edital (PDF)</Botao></Link>
            <Botao onClick={() => setDialogo({ tipo: 'novaDisciplina' })}><Plus size={16} /> Disciplina</Botao>
          </>
        }
      />

      {dados.disciplinas.length === 0 ? (
        <Vazio
          titulo="O edital ainda não foi cadastrado"
          texto="Importe o PDF do edital para gerar o edital verticalizado automaticamente, ou adicione as disciplinas manualmente."
          acao={<Link to="/edital/importar"><Botao variante="primario"><FileUp size={16} /> Importar edital (PDF)</Botao></Link>}
        />
      ) : (
        <>
          <Card className="mb-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-medium">Conclusão do edital</p>
                  <p className="text-2xl font-semibold">{geral.conclusao.toFixed(0)}%</p>
                </div>
                <BarraProgresso valor={geral.conclusao} className="mt-2" rotulo="Conclusão do edital" />
                <p className="mt-2 text-xs text-suave">
                  {geral.folhasConcluidas} de {geral.folhas} assuntos estudados (contam a partir de “Estudado”).
                </p>
              </div>
              <dl className="grid grid-cols-3 gap-4 text-center text-sm sm:border-l sm:border-borda sm:pl-6">
                <div><dt className="text-suave">Horas</dt><dd className="text-lg font-semibold">{formatarHoras(geral.segundos)}</dd></div>
                <div><dt className="text-suave">Questões</dt><dd className="text-lg font-semibold">{geral.questoes}</dd></div>
                <div><dt className="text-suave">Acertos</dt><dd className="text-lg font-semibold">{geral.percentualAcertos === null ? '—' : `${geral.percentualAcertos.toFixed(0)}%`}</dd></div>
              </dl>
            </div>
          </Card>

          <div className="mb-4 flex flex-wrap gap-2">
            <div className="relative min-w-56 flex-1">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-suave" />
              <Entrada aria-label="Pesquisar assunto" placeholder="Pesquisar assunto…" className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            <Selecao aria-label="Filtrar por situação" className="w-auto" value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)}>
              <option value="todos">Todas as situações</option>
              <option value="pendentes">Ainda não estudados</option>
              {ORDEM_STATUS.map((s) => <option key={s} value={s}>{ROTULO_STATUS[s]}</option>)}
            </Selecao>
            <Selecao aria-label="Ordenar" className="w-auto" value={ordem} onChange={(e) => { setOrdem(e.target.value as Ordenacao); setOrdemDisc({}); }}>
              <option value="edital">Ordem do edital</option>
              {dados.incidencia && <option value="incidencia">Mais cobrados na banca</option>}
              <option value="prioridade">Prioridade</option>
              <option value="menos_horas">Menos horas estudadas</option>
              <option value="situacao">Situação</option>
            </Selecao>
            <Botao onClick={expandirTudo} title="Expandir tudo" aria-label="Expandir tudo"><ChevronsUpDown size={16} /></Botao>
            <Botao onClick={recolherTudo} title="Recolher tudo" aria-label="Recolher tudo"><ChevronsDownUp size={16} /></Botao>
          </div>
          {dados.incidencia && <ExplicacaoIncidencia />}

          <div className="space-y-3">
            {dados.disciplinas.map((d) => {
              const raizes = raizesDe(d);
              if (visiveis && !raizes.some((t) => visiveis.has(t.id))) return null;
              const m = metricasDisc(d);
              const aberto = filtrando || abertos.has(d.id);
              return (
                <Card key={d.id} className="p-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                    <button className="flex min-w-[12rem] flex-1 items-center gap-2 text-left" aria-expanded={aberto} onClick={() => alternar(d.id)}>
                      {aberto ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                      <span className="truncate font-semibold">{d.nome}</span>
                      {nomeProva(d.prova_config_id) && <Etiqueta cor="neutro">{nomeProva(d.prova_config_id)}</Etiqueta>}
                    </button>
                    <div className="hidden w-48 items-center gap-2 sm:flex">
                      <BarraProgresso valor={m.conclusao} rotulo={`Conclusão de ${d.nome}`} />
                      <span className="w-10 text-right text-sm tabular-nums">{m.conclusao.toFixed(0)}%</span>
                    </div>
                    <span className="hidden text-xs text-suave md:inline">{m.folhasConcluidas}/{m.folhas}</span>
                    {dados.incidencia?.porDisciplina.get(d.id) && (
                      <Botao variante="fantasma" className="px-2" title="Incidência dos assuntos na banca" aria-label={`Incidência dos assuntos de ${d.nome}`} onClick={() => setDialogo({ tipo: 'incidencia', disciplina: d })}><BarChart3 size={16} /></Botao>
                    )}
                    <Botao variante="fantasma" className="px-2" title="Adicionar tópico" aria-label={`Adicionar tópico em ${d.nome}`} onClick={() => setDialogo({ tipo: 'novoTopico', disciplina: d, pai: null })}><Plus size={16} /></Botao>
                    <Botao variante="fantasma" className="px-2" title="Editar disciplina" aria-label={`Editar ${d.nome}`} onClick={() => setDialogo({ tipo: 'editarDisciplina', disciplina: d })}><Pencil size={16} /></Botao>
                    <Botao variante="fantasma" className="px-2 text-negativo" title="Excluir disciplina" aria-label={`Excluir ${d.nome}`} onClick={() => setDialogo({ tipo: 'excluirDisciplina', disciplina: d })}><Trash2 size={16} /></Botao>
                  </div>
                  <div className="px-4 pb-1 sm:hidden"><BarraProgresso valor={m.conclusao} rotulo={`Conclusão de ${d.nome}`} /></div>
                  {aberto && dados.incidencia?.porDisciplina.get(d.id) && raizes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-borda px-4 py-2 text-xs">
                      <span className="text-suave">Ordenar {d.nome}:</span>
                      <div role="group" aria-label={`Ordem dos tópicos de ${d.nome}`} className="inline-flex overflow-hidden rounded-lg border border-borda">
                        {([['edital', 'Ordem do edital'], ['incidencia', 'Mais cobrados primeiro']] as const).map(([v, rotulo]) => {
                          const atual = (ordemDisc[d.id] ?? ordem) === v;
                          return (
                            <button key={v} type="button" aria-pressed={atual}
                              className={cx('px-3 py-1', atual ? 'bg-info text-white dark:text-gray-950' : 'hover:bg-borda/40')}
                              onClick={() => setOrdemDisc((o) => ({ ...o, [d.id]: v }))}>{rotulo}</button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {aberto && (
                    <ul className="border-t border-borda py-1">
                      {raizes.length ? renderTopicos(raizes, 0, ordemDisc[d.id] ?? ordem) : <li className="px-4 py-3 text-sm text-suave">Nenhum tópico. Use + para adicionar.</li>}
                    </ul>
                  )}
                </Card>
              );
            })}
            {visiveis && visiveis.size === 0 && <Vazio titulo="Nenhum assunto encontrado" texto="Ajuste a pesquisa ou o filtro." />}
          </div>
        </>
      )}

      <Modal aberto={dialogo?.tipo === 'incidencia'} titulo={dialogo?.tipo === 'incidencia' ? `Incidência na banca · ${dialogo.disciplina.nome}` : ''} aoFechar={() => setDialogo(null)}>
        {dialogo?.tipo === 'incidencia' && dados.incidencia?.porDisciplina.get(dialogo.disciplina.id) && (
          <IncidenciaDaDisciplina info={dados.incidencia.porDisciplina.get(dialogo.disciplina.id)!} />
        )}
      </Modal>
      <Dialogos dialogo={dialogo?.tipo === 'incidencia' ? null : dialogo} fechar={() => setDialogo(null)} concursoId={ativo.id} provas={dados.provas} aoCriarTopico={(paiId, discId) => setAbertos((s) => new Set([...s, discId, ...(paiId ? [paiId] : [])]))} />
    </>
  );
}

function LinhaTopico({ topico: t, metricas: m, incidencia, fonteNaDisciplina, temFilhos, aberto, profundidade, aoAlternar, aoEditar, aoAdicionar, aoExcluir }: {
  topico: Topico; metricas?: MetricasTopico; temFilhos: boolean; aberto: boolean; profundidade: number;
  /** undefined: banca sem referência; null: tópico sem dado. */
  incidencia?: IncidenciaTopico | null; fonteNaDisciplina?: boolean;
  aoAlternar: () => void; aoEditar: () => void; aoAdicionar: () => void; aoExcluir: () => void;
}) {
  const feito = concluido(t.status);
  return (
    <div className="group flex flex-wrap items-start gap-2 px-4 py-2 hover:bg-borda/20" style={{ paddingLeft: 16 + Math.min(profundidade, 4) * 22 }}>
      <button className={cx('mt-0.5 shrink-0 text-suave', !temFilhos && 'invisible')} aria-label={aberto ? `Recolher ${t.codigo}` : `Expandir ${t.codigo}`} aria-expanded={aberto} onClick={aoAlternar}>
        {aberto ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      {!temFilhos && (
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-positivo)]"
          aria-label={`Marcar ${t.codigo} como concluído`}
          checked={feito}
          onChange={(e) => alterarStatus(t.id, e.target.checked ? 'estudado' : 'nao_iniciado')}
        />
      )}
      <div className="min-w-[14rem] flex-1">
        <p className={cx('text-sm', feito && !temFilhos && 'text-suave')}>
          <span className="mr-1.5 font-mono text-xs text-suave">{t.codigo}</span>
          {t.titulo}
          {t.origem === 'manual' && <span className="ml-2 text-xs text-info">(manual)</span>}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-suave">
          {temFilhos && m && <span>{m.conclusao.toFixed(0)}% concluído</span>}
          {m?.primeiroEstudo && <span>1º estudo {formatarData(m.primeiroEstudo.slice(0, 10))}</span>}
          {m?.ultimaRevisao && <span>Últ. revisão {formatarData(m.ultimaRevisao)}</span>}
          {m?.proximaRevisao && <span>Próx. revisão {formatarData(m.proximaRevisao)}</span>}
          {m && m.segundos > 0 && <span>{formatarHoras(m.segundos)}</span>}
          {m && m.questoes > 0 && <span>{m.questoes} questões · {m.percentualAcertos!.toFixed(0)}% acertos</span>}
          {incidencia !== undefined && fonteNaDisciplina && <PilulaIncidencia incidencia={incidencia} />}
          {t.prioridade_manual && <Etiqueta cor={t.prioridade_manual === 1 ? 'negativo' : t.prioridade_manual === 2 ? 'alerta' : 'neutro'}>Prioridade {ROTULO_PRIORIDADE[t.prioridade_manual].toLowerCase()}</Etiqueta>}
        </div>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1">
      <Selecao
        aria-label={`Situação de ${t.codigo}`}
        className={cx('w-40 shrink-0 py-1 text-xs', { neutro: '', info: 'text-info', positivo: 'text-positivo', alerta: 'text-alerta' }[COR_STATUS[t.status]])}
        value={t.status}
        onChange={(e) => alterarStatus(t.id, e.target.value as StatusTopico)}
      >
        {ORDEM_STATUS.map((s) => <option key={s} value={s}>{ROTULO_STATUS[s]}</option>)}
      </Selecao>
      <div className="flex shrink-0 opacity-60 group-hover:opacity-100">
        <Botao variante="fantasma" className="px-1.5 py-1" title="Adicionar subtópico" aria-label={`Adicionar subtópico em ${t.codigo}`} onClick={aoAdicionar}><Plus size={15} /></Botao>
        <Botao variante="fantasma" className="px-1.5 py-1" title="Editar" aria-label={`Editar ${t.codigo}`} onClick={aoEditar}><Pencil size={15} /></Botao>
        <Botao variante="fantasma" className="px-1.5 py-1 text-negativo" title="Excluir" aria-label={`Excluir ${t.codigo}`} onClick={aoExcluir}><Trash2 size={15} /></Botao>
      </div>
      </div>
    </div>
  );
}

function Dialogos({ dialogo, fechar, concursoId, provas, aoCriarTopico }: {
  dialogo: Dialogo | null; fechar: () => void; concursoId: string; provas: { id: string; nome: string }[];
  aoCriarTopico: (paiId: string | null, discId: string) => void;
}) {
  const [texto, setTexto] = useState('');
  const [codigo, setCodigo] = useState('');
  const [prova, setProva] = useState<string>('');
  const [prioridade, setPrioridade] = useState<string>('');
  const [erro, setErro] = useState<string | null>(null);
  const [chaveAtual, setChaveAtual] = useState<Dialogo | null>(null);

  // Inicializa os campos quando um novo diálogo abre.
  if (dialogo !== chaveAtual) {
    setChaveAtual(dialogo);
    setErro(null);
    setTexto(dialogo?.tipo === 'editarTopico' ? dialogo.topico.titulo : dialogo?.tipo === 'editarDisciplina' ? dialogo.disciplina.nome : '');
    setCodigo(dialogo?.tipo === 'editarTopico' ? dialogo.topico.codigo : '');
    setProva(dialogo?.tipo === 'editarDisciplina' ? (dialogo.disciplina.prova_config_id ?? '') : (provas[0]?.id ?? ''));
    setPrioridade(dialogo?.tipo === 'editarTopico' && dialogo.topico.prioridade_manual ? String(dialogo.topico.prioridade_manual) : '');
  }
  if (!dialogo) return null;

  const executar = async (f: () => Promise<unknown>) => {
    try {
      await f();
      fechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
    }
  };

  const rodape = (rotulo: string, acao: () => Promise<unknown>, perigo = false) => (
    <div className="mt-5 flex justify-end gap-2">
      <Botao onClick={fechar}>Cancelar</Botao>
      <Botao variante={perigo ? 'perigo' : 'primario'} type="submit" onClick={(e) => { e.preventDefault(); executar(acao); }}>{rotulo}</Botao>
    </div>
  );

  const campoProva = (
    <label className="mt-3 block text-sm">
      <span className="mb-1 block font-medium">Prova</span>
      <Selecao value={prova} onChange={(e) => setProva(e.target.value)}>
        <option value="">Sem prova</option>
        {provas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </Selecao>
    </label>
  );

  switch (dialogo.tipo) {
    case 'novaDisciplina':
    case 'editarDisciplina': {
      const nova = dialogo.tipo === 'novaDisciplina';
      return (
        <Modal aberto titulo={nova ? 'Nova disciplina' : 'Editar disciplina'} aoFechar={fechar} largura="max-w-lg">
          <form>
            {erro && <div className="mb-3"><Aviso tipo="erro">{erro}</Aviso></div>}
            <label className="block text-sm"><span className="mb-1 block font-medium">Nome</span><Entrada autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
            {campoProva}
            {rodape(nova ? 'Adicionar' : 'Salvar', () =>
              nova ? adicionarDisciplina(concursoId, texto, prova || null) : editarDisciplina(dialogo.disciplina.id, { nome: texto, prova_config_id: prova || null }),
            )}
          </form>
        </Modal>
      );
    }
    case 'novoTopico':
      return (
        <Modal aberto titulo={dialogo.pai ? `Novo subtópico de ${dialogo.pai.codigo}` : `Novo tópico em ${dialogo.disciplina.nome}`} aoFechar={fechar} largura="max-w-lg">
          <form>
            {erro && <div className="mb-3"><Aviso tipo="erro">{erro}</Aviso></div>}
            <label className="block text-sm"><span className="mb-1 block font-medium">Assunto</span><Entrada autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
            {rodape('Adicionar', async () => {
              await adicionarTopico(dialogo.disciplina.id, dialogo.pai?.id ?? null, texto);
              aoCriarTopico(dialogo.pai?.id ?? null, dialogo.disciplina.id);
            })}
          </form>
        </Modal>
      );
    case 'editarTopico':
      return (
        <Modal aberto titulo="Editar tópico" aoFechar={fechar} largura="max-w-lg">
          <form>
            {erro && <div className="mb-3"><Aviso tipo="erro">{erro}</Aviso></div>}
            <div className="grid grid-cols-[6rem_1fr] gap-3">
              <label className="block text-sm"><span className="mb-1 block font-medium">Número</span><Entrada value={codigo} onChange={(e) => setCodigo(e.target.value)} /></label>
              <label className="block text-sm"><span className="mb-1 block font-medium">Prioridade</span>
                <Selecao value={prioridade} onChange={(e) => setPrioridade(e.target.value)}>
                  <option value="">Não definida</option>
                  <option value="1">Alta</option>
                  <option value="2">Média</option>
                  <option value="3">Baixa</option>
                </Selecao>
              </label>
            </div>
            <label className="mt-3 block text-sm"><span className="mb-1 block font-medium">Assunto</span><textarea className="w-full rounded-lg border border-borda bg-fundo px-3 py-2 text-sm" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
            {rodape('Salvar', () => editarTopico(dialogo.topico.id, { titulo: texto, codigo: codigo.trim() || dialogo.topico.codigo, prioridade_manual: prioridade ? Number(prioridade) : null }))}
          </form>
        </Modal>
      );
    case 'excluirTopico':
      return (
        <Modal aberto titulo="Excluir tópico" aoFechar={fechar} largura="max-w-md">
          <p className="text-sm">Excluir <strong>{dialogo.topico.codigo} {dialogo.topico.titulo}</strong> e todos os seus subtópicos? Os registros continuam guardados no backup.</p>
          {rodape('Excluir', () => excluirTopico(dialogo.topico.id), true)}
        </Modal>
      );
    case 'excluirDisciplina':
      return (
        <Modal aberto titulo="Excluir disciplina" aoFechar={fechar} largura="max-w-md">
          <p className="text-sm">Excluir <strong>{dialogo.disciplina.nome}</strong> e todos os seus tópicos? Os registros continuam guardados no backup.</p>
          {rodape('Excluir', () => excluirDisciplina(dialogo.disciplina.id), true)}
        </Modal>
      );
  }
}
