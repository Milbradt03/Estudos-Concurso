import { useLiveQuery } from 'dexie-react-hooks';
import { Award, BarChart3, BookOpen, CalendarDays, CircleCheck, Clock, Flame, Layers, Pause, Play, Plus, RefreshCcw, Square, Target, Timer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../core/dados/db';
import { ativos } from '../../core/dados/repositorio';
import { diasAte, formatarData, hojeIso } from '../../core/calculos/datas';
import { periodoSemana } from '../../core/calculos/horas';
import { formatarHoras } from '../../core/calculos/progresso';
import { duracaoEfetiva, formatarRelogio } from '../../core/calculos/cronometro';
import {
  calcularConquistas, calcularSequencia, controlePorDisciplina, diasComEstudo, faixaAcerto, resumoPorDia, ROTULO_FAIXA, totalDisciplinas,
} from '../../core/calculos/painel';
import { simuladosDoConcurso, proximoSimulado } from '../../core/dados/simulados';
import { progressoMetas, ROTULO_META } from '../../core/dados/metas';
import { carregarDiagnostico, registrarIndiceDoDia } from '../../core/dados/diagnostico';
import { disciplinasDoConcurso } from '../../core/dados/edital';
import { continuarSessao, finalizarSessao, iniciarSessao, lancarSessaoManual, pausarSessao } from '../../core/dados/sessoes';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Colunas } from '../../ui/graficos';
import { Aviso, Botao, Card, cx, Modal, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { useAgora } from '../../ui/useAgora';
import { ItemRecomendacao } from '../desempenho/DesempenhoPagina';
import { FormSessao, sessaoManualVazia } from '../cronometro/FormSessao';
import { useSessaoAberta } from '../cronometro/useSessaoAberta';
import { BlocoAtual } from '../ciclo/CicloPagina';
import { useCiclo } from '../ciclo/useCiclo';
import { Anel, CabecalhoSecao, COR_FAIXA, Medalha, NavegarSemana, PilulaAcerto } from './PartesPainel';

const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const ddmm = (d: string) => formatarData(d).slice(0, 5);
const num = (n: number) => n.toLocaleString('pt-BR');

export function DashboardPagina() {
  const ativo = useConcursoAtivo();
  const [semana, setSemana] = useState(0);
  const [registrando, setRegistrando] = useState(false);
  const [todasConquistas, setTodasConquistas] = useState(false);
  const ciclo = useCiclo(ativo?.id ?? undefined);

  const base = useLiveQuery(async () => {
    if (!ativo) return null;
    const [dg, banca, revisoes, simulados] = await Promise.all([
      carregarDiagnostico(ativo.id),
      db.bancas.get(ativo.banca_id),
      db.revisoes.where('concurso_id').equals(ativo.id).toArray().then(ativos),
      simuladosDoConcurso(ativo.id),
    ]);
    return { dg, banca, revisoes, simulados };
  }, [ativo?.id, ativo?.versao]);

  const periodo = periodoSemana(hojeIso(), semana);
  const metas = useLiveQuery(async () => (ativo ? progressoMetas(ativo.id, periodo) : []), [ativo?.id, periodo.inicio]);

  const dg = base?.dg;
  useEffect(() => { if (ativo && dg) void registrarIndiceDoDia(ativo.id, dg.indice, dg.pesos); }, [ativo?.id, dg?.indice.valor]);

  const calc = useMemo(() => {
    if (!base) return null;
    const { dg, revisoes, simulados } = base;
    const hoje = hojeIso();
    const sequencia = calcularSequencia(diasComEstudo(dg.sessoes, dg.questoes), hoje);
    const idsTopicos = new Set(dg.topicos.map((t) => t.id));
    const revisoesValidas = revisoes.filter((r) => idsTopicos.has(r.topico_id));
    const linhas = controlePorDisciplina({ disciplinas: dg.disciplinas, topicos: dg.topicos, metricas: dg.metricas, sessoes: dg.sessoes, questoes: dg.questoes, revisoes: revisoesValidas, hoje });
    return {
      sequencia,
      linhas,
      total: totalDisciplinas(linhas),
      conquistas: calcularConquistas({ sessoes: dg.sessoes, questoes: dg.questoes, revisoes: revisoesValidas, simulados, maiorSequencia: sequencia.maior, conclusaoEdital: dg.edital?.conclusao ?? null }),
      proximo: proximoSimulado(simulados),
    };
  }, [base]);

  const dias = useMemo(() => (dg ? resumoPorDia(dg.sessoes, dg.questoes, periodo) : []), [dg, periodo.inicio]);

  if (ativo === undefined) return null;
  if (ativo === null) {
    return (
      <>
        <TituloPagina titulo="Painel" />
        <Vazio
          titulo="Cadastre seu primeiro concurso"
          texto="O painel mostra os indicadores do concurso selecionado. Comece pelo INSS."
          acao={<Link to="/concursos"><Botao variante="primario">Ir para Meus concursos</Botao></Link>}
        />
      </>
    );
  }

  const diasProva = ativo.data_prova ? diasAte(ativo.data_prova) : null;
  const rq = dg?.resumoQuestoes;
  const faixaGeral = faixaAcerto(rq?.acertos ?? 0, rq?.total ?? 0);
  const seq = calc?.sequencia;
  const semanaTot = dias.reduce((a, d) => ({ s: a.s + d.segundos, ac: a.ac + d.acertos, er: a.er + d.erros, t: a.t + d.total }), { s: 0, ac: 0, er: 0, t: 0 });
  const rotuloSemana = `${ddmm(periodo.inicio)}–${ddmm(periodo.fim)}`;
  const ordemMeta = ['horas', 'questoes', 'revisoes', 'simulados'];
  const metasGerais = (metas ?? []).filter((m) => !m.meta.disciplina_id).sort((a, b) => ordemMeta.indexOf(a.meta.tipo) - ordemMeta.indexOf(b.meta.tipo));

  return (
    <>
      <h1 className="sr-only">Painel</h1>

      {/* Barra do topo */}
      <Card className="flex flex-wrap items-center gap-x-5 gap-y-3 py-3">
        <div className="flex items-baseline gap-2">
          <span className={cx('text-3xl font-bold tabular-nums', diasProva === null ? 'text-suave' : 'text-alerta')}>{diasProva === null ? '?' : diasProva >= 0 ? diasProva : '✓'}</span>
          <span className="text-xs leading-tight text-suave">{diasProva === null ? <>prova sem<br />data definida</> : diasProva >= 0 ? <>{diasProva === 1 ? 'dia' : 'dias'} até<br />a prova</> : <>prova<br />realizada</>}</span>
        </div>
        <div className="min-w-0">
          <p className="truncate font-medium">{ativo.nome}</p>
          <p className="truncate text-xs text-suave">{ativo.cargo}</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="flex items-center gap-1 rounded-md border border-borda px-2 py-1"><Layers size={14} className="text-suave" /> Banca: <strong>{base?.banca?.nome ?? '—'}</strong></span>
          <span className="flex items-center gap-1 rounded-md border border-borda px-2 py-1"><CalendarDays size={14} className="text-suave" /> Prova: <strong>{ativo.data_prova ? formatarData(ativo.data_prova) : 'a definir'}</strong></span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {seq && (
            <div className="flex items-center gap-3 rounded-lg border border-alerta/40 bg-alerta/10 px-3 py-1.5" title={`Maior sequência: ${seq.maior} ${seq.maior === 1 ? 'dia' : 'dias'}`}>
              <Flame size={20} className={seq.atual ? 'text-alerta' : 'text-suave'} aria-hidden />
              <div className="leading-tight">
                <p className="font-semibold">{seq.atual} {seq.atual === 1 ? 'dia' : 'dias'}</p>
                <p className="text-[11px] text-suave">{seq.estudouHoje ? 'sequência mantida hoje' : seq.atual ? 'estude hoje para manter' : 'comece uma sequência hoje'}</p>
              </div>
              <ol className="flex gap-1" aria-label="Últimos 7 dias">
                {seq.ultimos7.map((d, i) => (
                  <li key={d.dia} title={`${formatarData(d.dia)}: ${d.estudou ? 'estudou' : 'sem estudo'}`}
                    className={cx('size-2.5 rounded-full', d.estudou ? 'bg-alerta' : 'bg-borda', i === 6 && 'ring-1 ring-alerta ring-offset-1 ring-offset-superficie')}>
                    <span className="sr-only">{formatarData(d.dia)}: {d.estudou ? 'estudou' : 'sem estudo'}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <Botao variante="primario" onClick={() => setRegistrando(true)}><Plus size={16} /> Registrar estudo</Botao>
        </div>
      </Card>

      {/* Ciclo de estudos */}
      {ciclo && (ciclo.ciclo ? (
        <Card className="mt-4 border-info/50">
          <CabecalhoSecao icone={<RefreshCcw size={18} />} titulo="Ciclo de estudos: onde você parou" />
          <BlocoAtual dados={ciclo} compacto />
        </Card>
      ) : ciclo.disciplinas.length > 0 && (
        <p className="mt-3 text-sm text-suave">Estuda por ciclo? <Link className="text-info underline" to="/ciclo">Monte o seu ciclo de estudos</Link> e o painel mostra sempre onde você parou.</p>
      ))}

      {/* Cartões */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="py-4">
          <p className="flex items-center gap-1.5 text-sm text-suave"><Clock size={15} /> Tempo de estudo</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatarHoras(dg ? dg.sessoes.reduce((a, s) => a + s.duracao_efetiva_seg, 0) : 0) || '0min'}</p>
          <p className="text-xs text-suave">{num(dg?.sessoes.length ?? 0)} {dg?.sessoes.length === 1 ? 'sessão' : 'sessões'} · <Link className="text-info underline" to="/horas">detalhes</Link></p>
        </Card>
        <Card className="flex items-center justify-between gap-3 py-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm text-suave"><CircleCheck size={15} /> Questões</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{num(rq?.total ?? 0)}</p>
            <p className="text-xs text-suave"><span className="text-positivo">{num(rq?.acertos ?? 0)} acertos</span> · <span className="text-negativo">{num(rq?.erros ?? 0)} erros</span></p>
          </div>
          <div className="flex flex-col items-center">
            <Anel valor={rq?.pctAcertos ?? null} rotulo="Acertos" traco={COR_FAIXA[faixaGeral].traco} />
            <span className={cx('text-[11px] font-medium', COR_FAIXA[faixaGeral].texto)}>{ROTULO_FAIXA[faixaGeral]}</span>
          </div>
        </Card>
        <Card className="flex items-center justify-between gap-3 py-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm text-suave"><BookOpen size={15} /> Edital concluído</p>
            {dg?.edital ? (
              <>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{dg.edital.folhasConcluidas} <span className="text-base font-normal text-suave">de {dg.edital.folhas}</span></p>
                <p className="text-xs text-suave">assuntos · {dg.edital.folhas - dg.edital.folhasConcluidas} restantes</p>
              </>
            ) : <p className="mt-1 text-sm text-suave"><Link className="text-info underline" to="/edital/importar">Importar edital</Link></p>}
          </div>
          <Anel valor={dg?.edital ? dg.edital.conclusao : null} rotulo="Edital concluído" />
        </Card>
        <CronometroRapido concursoId={ativo.id} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {/* Controle por disciplina */}
        <Card className="min-w-0">
          <CabecalhoSecao icone={<Layers size={18} />} titulo="Controle por disciplina"
            extra={<Link to="/revisoes"><Botao className="py-1 text-xs"><CalendarDays size={14} /> Abrir fila de revisões</Botao></Link>} />
          {calc && calc.linhas.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-suave">
                  <tr className="border-b border-borda">
                    <th rowSpan={2} className="py-1.5 pr-2 text-left font-medium">Disciplina</th>
                    <th colSpan={2} className="border-l border-borda px-2 font-medium">Revisões</th>
                    <th className="border-l border-borda px-2 font-medium">Estudo</th>
                    <th colSpan={4} className="border-l border-borda px-2 font-medium">Questões</th>
                    <th className="border-l border-borda px-2 font-medium">Edital</th>
                  </tr>
                  <tr className="border-b border-borda">
                    <th className="border-l border-borda px-2 py-1 font-normal">Hoje</th>
                    <th className="px-2 font-normal">Atras.</th>
                    <th className="border-l border-borda px-2 font-normal">Tempo</th>
                    <th className="border-l border-borda px-2 font-normal">Acertos</th>
                    <th className="px-2 font-normal">Erros</th>
                    <th className="px-2 font-normal">Total</th>
                    <th className="px-2 font-normal">% acerto</th>
                    <th className="border-l border-borda px-2 font-normal">Tópicos</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {calc.linhas.map((l) => (
                    <tr key={l.disciplina.id} className={cx('border-b border-borda/60', l.segundos || l.total ? '' : 'text-suave')}>
                      <td className="max-w-56 truncate py-1.5 pr-2 text-left" title={l.disciplina.nome}>{l.disciplina.nome}</td>
                      <td className="text-center">{l.revisoesHoje || '—'}</td>
                      <td className={cx('text-center', l.revisoesAtrasadas > 0 && 'font-semibold text-negativo')}>{l.revisoesAtrasadas || '—'}</td>
                      <td className="text-center whitespace-nowrap">{l.segundos ? formatarHoras(l.segundos) : 'sem estudo'}</td>
                      <td className={cx('text-center', l.acertos > 0 && 'text-positivo')}>{l.acertos}</td>
                      <td className={cx('text-center', l.erros > 0 && 'text-negativo')}>{l.erros}</td>
                      <td className="text-center">{l.total}</td>
                      <td className="text-center"><PilulaAcerto acertos={l.acertos} total={l.total} faixa={faixaAcerto(l.acertos, l.total)} /></td>
                      <td className="text-center">{l.topicosConcluidos}/{l.topicos}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="font-semibold tabular-nums">
                  <tr>
                    <td className="py-2 pr-2 text-left">Total</td>
                    <td className="text-center">{calc.total.revisoesHoje || '—'}</td>
                    <td className={cx('text-center', calc.total.revisoesAtrasadas > 0 && 'text-negativo')}>{calc.total.revisoesAtrasadas || '—'}</td>
                    <td className="text-center whitespace-nowrap">{formatarHoras(calc.total.segundos) || '0min'}</td>
                    <td className="text-center text-positivo">{calc.total.acertos}</td>
                    <td className="text-center text-negativo">{calc.total.erros}</td>
                    <td className="text-center">{calc.total.total}</td>
                    <td className="text-center"><PilulaAcerto acertos={calc.total.acertos} total={calc.total.total} faixa={faixaAcerto(calc.total.acertos, calc.total.total)} /></td>
                    <td className="text-center">{calc.total.topicosConcluidos}/{calc.total.topicos}</td>
                  </tr>
                </tfoot>
              </table>
              <p className="mt-2 text-xs text-suave">% acerto: vermelho abaixo de 60%, amarelo de 60% a 79%, verde a partir de 80%. Cinza quando há menos de 10 questões.</p>
            </div>
          ) : (
            <p className="text-sm text-suave">O edital ainda não foi cadastrado. <Link className="text-info underline" to="/edital/importar">Importar o PDF do edital</Link></p>
          )}
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          {/* Metas da semana */}
          <Card>
            <CabecalhoSecao icone={<Target size={18} />} titulo="Metas da semana"
              extra={<><NavegarSemana rotulo={rotuloSemana} deslocamento={semana} aoMudar={setSemana} /><Link to="/metas"><Botao className="py-1 text-xs">Definir metas</Botao></Link></>} />
            {metasGerais.length ? (
              <ul className="space-y-3">
                {metasGerais.map((m) => {
                  const r = ROTULO_META[m.meta.tipo];
                  const falta = Math.max(0, m.meta.valor - m.realizado);
                  const faltaTxt = m.meta.tipo === 'horas' ? formatarHoras(Math.round(falta * 3600)) : `${num(Math.ceil(falta))} ${r.unidade}`;
                  return (
                    <li key={m.meta.id}>
                      <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span><strong>{r.nome}</strong> <span className={m.pct >= 100 ? 'text-positivo' : 'text-info'}>{m.pct.toFixed(0)}%</span></span>
                        <span className="text-suave">{m.pct >= 100 ? 'Cumprida' : `Faltam ${faltaTxt}`}</span>
                      </div>
                      <BarraProgresso valor={m.pct} rotulo={r.nome} />
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-suave">Nenhuma meta geral definida. <Link className="text-info underline" to="/metas">Definir metas</Link></p>}
          </Card>

          {/* Resumo da semana */}
          <Card>
            <CabecalhoSecao icone={<BarChart3 size={18} />} titulo="Resumo da semana" extra={<span className="text-xs text-suave tabular-nums">{rotuloSemana}</span>} />
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-suave">
                <tr className="border-b border-borda">
                  <th className="py-1 text-left font-normal">Dia</th>
                  <th className="text-left font-normal">Data</th>
                  <th className="text-right font-normal">Tempo</th>
                  <th className="text-right font-normal">Acertos</th>
                  <th className="text-right font-normal">Erros</th>
                  <th className="text-right font-normal">% acerto</th>
                </tr>
              </thead>
              <tbody>
                {dias.map((d, i) => (
                  <tr key={d.dia} className={cx('border-b border-borda/50', d.dia === hojeIso() && 'bg-info/10', !d.segundos && !d.total && 'text-suave')}>
                    <td className="py-1 pl-1 font-medium">{DIAS[i]}</td>
                    <td>{ddmm(d.dia)}</td>
                    <td className="text-right">{formatarRelogio(d.segundos)}</td>
                    <td className={cx('text-right', d.acertos > 0 && 'text-positivo')}>{d.acertos}</td>
                    <td className={cx('text-right', d.erros > 0 && 'text-negativo')}>{d.erros}</td>
                    <td className="text-right"><PilulaAcerto acertos={d.acertos} total={d.total} faixa={faixaAcerto(d.acertos, d.total)} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={2} className="pt-2">Total da semana</td>
                  <td className="pt-2 text-right">{formatarRelogio(semanaTot.s)}</td>
                  <td className="pt-2 text-right text-positivo">{semanaTot.ac}</td>
                  <td className="pt-2 text-right text-negativo">{semanaTot.er}</td>
                  <td className="pt-2 text-right"><PilulaAcerto acertos={semanaTot.ac} total={semanaTot.t} faixa={faixaAcerto(semanaTot.ac, semanaTot.t)} /></td>
                </tr>
                <tr className="text-suave">
                  <td colSpan={2}>Média por dia</td>
                  <td className="text-right">{formatarRelogio(Math.round(semanaTot.s / 7))}</td>
                  <td colSpan={3} className="text-right">{(semanaTot.t / 7).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} questões</td>
                </tr>
              </tfoot>
            </table>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {/* Ritmo */}
        <Card className="min-w-0">
          <CabecalhoSecao icone={<BarChart3 size={18} />} titulo="Ritmo da semana" extra={<span className="text-xs text-suave tabular-nums">{rotuloSemana}</span>} />
          {semanaTot.s ? (
            <Colunas titulo="Horas estudadas por dia da semana" altura={170} formatar={(s) => formatarHoras(s) || '0min'}
              itens={dias.map((d, i) => ({ chave: d.dia, rotulo: DIAS[i], valor: d.segundos, dica: `${DIAS[i]} ${ddmm(d.dia)}: ${formatarHoras(d.segundos) || 'sem estudo'}` }))} />
          ) : <p className="text-sm text-suave">Nenhuma hora registrada nesta semana.</p>}
        </Card>

        {/* Conquistas */}
        <Card className="min-w-0">
          <CabecalhoSecao icone={<Award size={18} />} titulo="Conquistas"
            extra={calc && <>
              <span className="text-xs text-suave">{calc.conquistas.filter((c) => c.obtida).length} de {calc.conquistas.length}</span>
              <Botao className="py-1 text-xs" onClick={() => setTodasConquistas((v) => !v)}>{todasConquistas ? 'Ver menos' : 'Ver todas'}</Botao>
            </>} />
          {calc && (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {[...calc.conquistas].sort((a, b) => Number(b.obtida) - Number(a.obtida) || b.atual / b.alvo - a.atual / a.alvo)
                .slice(0, todasConquistas ? undefined : 8).map((c) => <Medalha key={c.id} c={c} />)}
            </ul>
          )}
        </Card>
      </div>

      {dg && dg.topicos.length > 0 && (
        <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Card className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">O que preciso estudar agora?</h2>
              <Link className="text-xs text-info underline" to="/desempenho?aba=agora">ver lista completa</Link>
            </div>
            {dg.recomendacoes.length ? (
              <ul className="divide-y divide-borda">{dg.recomendacoes.slice(0, 5).map((r) => <ItemRecomendacao key={r.topico.id} r={r} compacto />)}</ul>
            ) : <p className="mt-2 text-sm text-suave">Nada pendente: assuntos estudados, praticados e revisões em dia.</p>}
          </Card>
          <Card>
            <p className="text-sm text-suave">Índice de Preparação</p>
            {dg.indice.valor === null ? (
              <><p className="mt-1 text-xl font-semibold">Dados insuficientes</p><p className="mt-1 text-xs text-suave">{dg.indice.motivo}</p></>
            ) : (
              <><p className="mt-1 text-4xl font-semibold tabular-nums">{dg.indice.valor.toFixed(0)}<span className="text-base font-normal text-suave"> / 100</span></p>
                <BarraProgresso valor={dg.indice.valor} rotulo="Índice de Preparação" className="mt-2" /></>
            )}
            <p className="mt-2 text-xs text-suave">Indicador interno, não é previsão de aprovação. <Link className="text-info underline" to="/desempenho?aba=indice">ver componentes</Link></p>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-borda pt-3">
              <div>
                <p className="text-sm text-suave">Pontos fracos</p>
                <p className="text-2xl font-semibold tabular-nums">{dg.pontosFracos.length}</p>
                <Link className="text-xs text-info underline" to="/desempenho?aba=diagnostico">diagnóstico</Link>
              </div>
              <div>
                <p className="text-sm text-suave">Próximo simulado</p>
                {calc?.proximo ? (
                  <><p className="text-2xl font-semibold tabular-nums">{ddmm(calc.proximo.data_prevista)}</p>
                    <Link className="text-xs text-info underline" to="/simulados">{calc.proximo.data_prevista < hojeIso() ? 'atrasado · abrir' : 'abrir'}</Link></>
                ) : <p className="mt-1 text-xs text-suave">Nenhum agendado. <Link className="text-info underline" to="/simulados">Agendar</Link></p>}
              </div>
            </div>
          </Card>
        </div>
      )}

      <Modal aberto={registrando} titulo="Registrar estudo" aoFechar={() => setRegistrando(false)}>
        {registrando && (
          <FormSessao inicial={sessaoManualVazia(ativo.id)} rotulo="Registrar" aoCancelar={() => setRegistrando(false)}
            aoSalvar={async (m) => { await lancarSessaoManual(m); setRegistrando(false); }} />
        )}
      </Modal>
    </>
  );
}

/** Cronômetro compacto: inicia por disciplina e controla a sessão aberta sem sair do painel. */
function CronometroRapido({ concursoId }: { concursoId: string }) {
  const aberta = useSessaoAberta();
  const rodando = aberta?.sessao.estado === 'em_andamento';
  const agora = useAgora(!!rodando);
  const disciplinas = useLiveQuery(() => disciplinasDoConcurso(concursoId), [concursoId]);
  const [disc, setDisc] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const executar = async (f: () => Promise<unknown>) => {
    setErro(null);
    try { await f(); } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível concluir.'); }
  };
  const segundos = aberta ? duracaoEfetiva(aberta.eventos, agora) : 0;
  return (
    <Card className="py-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm text-suave"><Timer size={15} /> Cronômetro</p>
        <Link className="text-xs text-info underline" to="/cronometro">abrir</Link>
      </div>
      <p className={cx('mt-1 font-mono text-2xl font-semibold tabular-nums', rodando ? 'text-info' : aberta ? 'text-alerta' : '')} role="timer" aria-label="Cronômetro rápido">{formatarRelogio(segundos)}</p>
      {aberta ? (
        <>
          <p className="truncate text-xs text-suave" title={aberta.disciplina}>{aberta.disciplina}{rodando ? '' : ' · pausado'}</p>
          <div className="mt-2 flex gap-2">
            {rodando
              ? <Botao className="py-1 text-xs" onClick={() => executar(() => pausarSessao(aberta.sessao.id))}><Pause size={14} /> Pausar</Botao>
              : <Botao variante="primario" className="py-1 text-xs" onClick={() => executar(() => continuarSessao(aberta.sessao.id))}><Play size={14} /> Continuar</Botao>}
            <Botao variante="primario" className="py-1 text-xs" onClick={() => executar(() => finalizarSessao(aberta.sessao.id))}><Square size={12} /> Finalizar</Botao>
          </div>
        </>
      ) : (
        <div className="mt-2 flex gap-2">
          <Selecao aria-label="Disciplina do cronômetro" className="min-w-0 flex-1 py-1 text-xs" value={disc} onChange={(e) => setDisc(e.target.value)}>
            <option value="">Disciplina…</option>
            {disciplinas?.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </Selecao>
          <Botao variante="primario" className="py-1 text-xs" disabled={!disc}
            onClick={() => executar(() => iniciarSessao({ concurso_id: concursoId, disciplina_id: disc, topico_id: null }))}><Play size={14} /> Iniciar</Botao>
        </div>
      )}
      {erro && <div className="mt-2"><Aviso tipo="erro">{erro}</Aviso></div>}
    </Card>
  );
}
