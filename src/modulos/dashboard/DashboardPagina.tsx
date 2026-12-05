import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../../core/dados/db';
import { ativos } from '../../core/dados/repositorio';
import { diasAte, formatarData } from '../../core/calculos/datas';
import { calcularMetricas, somarMetricas } from '../../core/calculos/progresso';
import { topicosDoConcurso } from '../../core/dados/edital';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { noPeriodo, periodoSemana, sessoesValidas, totalSegundos } from '../../core/calculos/horas';
import { formatarHoras } from '../../core/calculos/progresso';
import { Botao, Card, TituloPagina, Vazio } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { resumir } from '../../core/calculos/desempenho';
import { questoesDoConcurso } from '../../core/dados/questoes';
import { hojeIso } from '../../core/calculos/datas';
import { somarDias } from '../../core/calculos/revisoes';
import { cx } from '../../ui/componentes';
import { proximoSimulado, simuladosDoConcurso } from '../../core/dados/simulados';
import { progressoMetas } from '../../core/dados/metas';
import { carregarDiagnostico, registrarIndiceDoDia } from '../../core/dados/diagnostico';
import { ItemRecomendacao } from '../desempenho/DesempenhoPagina';
import { useEffect } from 'react';

export function DashboardPagina() {
  const ativo = useConcursoAtivo();
  const detalhes = useLiveQuery(async () => {
    if (!ativo) return null;
    const banca = await db.bancas.get(ativo.banca_id);
    const provas = ativos(await db.provas_config.where('concurso_id').equals(ativo.id).toArray()).sort((a, b) => a.ordem - b.ordem);
    const regra = await db.concurso_regras.where('concurso_id').equals(ativo.id).first();
    const topicos = await topicosDoConcurso(ativo.id);
    const sessoes = sessoesValidas(await db.sessoes_estudo.where('concurso_id').equals(ativo.id).toArray());
    const revisoes = ativos(await db.revisoes.where('concurso_id').equals(ativo.id).toArray());
    const questoes = await questoesDoConcurso(ativo.id);
    const metricas = calcularMetricas({ topicos, sessoes, revisoes, questoes });
    const hoje = hojeIso();
    const idsTopicos = new Set(topicos.map((t) => t.id));
    const pend = revisoes.filter((r) => r.status === 'pendente' && idsTopicos.has(r.topico_id));
    const rev = { atrasadas: pend.filter((r) => r.data_prevista < hoje).length, hoje: pend.filter((r) => r.data_prevista === hoje).length, semana: pend.filter((r) => r.data_prevista > hoje && r.data_prevista <= somarDias(hoje, 7)).length };
    const desempenho = resumir(questoes, banca?.regra_pontuacao ?? { acerto: 1, erro: 0, branco: 0 });
    const horas = { total: totalSegundos(sessoes), semana: totalSegundos(sessoes.filter((s) => noPeriodo(s, periodoSemana()))) };
    const edital = topicos.length ? somarMetricas(topicos.filter((t) => !t.parent_id).map((t) => metricas.get(t.id)!)) : null;
    const simulados = await simuladosDoConcurso(ativo.id);
    const proximo = proximoSimulado(simulados);
    const metas = await progressoMetas(ativo.id, periodoSemana());
    return { banca, provas, regra, edital, horas, rev, desempenho, proximo, metas };
  }, [ativo?.id, ativo?.versao]);

  const dg = useLiveQuery(async () => (ativo ? carregarDiagnostico(ativo.id) : null), [ativo?.id]);
  useEffect(() => { if (ativo && dg) void registrarIndiceDoDia(ativo.id, dg.indice, dg.pesos); }, [ativo?.id, dg?.indice.valor]);

  if (ativo === undefined) return null;
  if (ativo === null) {
    return (
      <>
        <TituloPagina titulo="Dashboard" />
        <Vazio
          titulo="Cadastre seu primeiro concurso"
          texto="O painel mostra os indicadores do concurso selecionado. Comece pelo INSS."
          acao={<Link to="/concursos"><Botao variante="primario">Ir para Meus concursos</Botao></Link>}
        />
      </>
    );
  }

  const dias = ativo.data_prova ? diasAte(ativo.data_prova) : null;
  const totalItens = detalhes?.provas.reduce((a, p) => a + p.num_itens, 0) ?? 0;

  return (
    <>
      <TituloPagina titulo="Dashboard" descricao={[ativo.nome, ativo.cargo].filter(Boolean).join(' – ')} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-sm text-suave">Prova</p>
          <p className="mt-1 text-2xl font-semibold">{dias === null ? '—' : dias >= 0 ? `${dias} dias` : 'Realizada'}</p>
          <p className="mt-1 text-xs text-suave">{ativo.data_prova ? formatarData(ativo.data_prova) : 'Data ainda não divulgada'}</p>
        </Card>
        <Card>
          <p className="text-sm text-suave">Banca</p>
          <p className="mt-1 text-2xl font-semibold">{detalhes?.banca?.nome ?? '—'}</p>
          {detalhes?.banca && (
            <p className="mt-1 text-xs text-suave">
              {detalhes.banca.regra_pontuacao.erro < 0 ? 'Um erro anula um acerto' : 'Erro não desconta'}
            </p>
          )}
        </Card>
        <Card>
          <p className="text-sm text-suave">Itens na prova</p>
          <p className="mt-1 text-2xl font-semibold">{totalItens}</p>
          <p className="mt-1 text-xs text-suave">{detalhes?.provas.map((p) => `${p.nome.split(' ')[0]}: ${p.num_itens}`).join(' · ')}</p>
        </Card>
        <Card>
          <p className="text-sm text-suave">Mínimos para aprovação</p>
          <p className="mt-1 text-2xl font-semibold">{detalhes?.regra?.nota_minima_total ?? '—'} <span className="text-sm font-normal text-suave">pts no total</span></p>
          <p className="mt-1 text-xs text-suave">
            {detalhes?.provas.filter((p) => p.nota_minima !== null).map((p) => `${p.nome.split(' ')[0]} ≥ ${p.nota_minima}`).join(' · ') || 'Sem mínimo por prova'}
          </p>
        </Card>
      </div>

      {dg && dg.topicos.length > 0 && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
          <Card>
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
              <><p className="mt-1 text-2xl font-semibold">Dados insuficientes</p><p className="mt-1 text-xs text-suave">{dg.indice.motivo}</p></>
            ) : (
              <><p className="mt-1 text-4xl font-semibold tabular-nums">{dg.indice.valor.toFixed(0)}<span className="text-base font-normal text-suave"> / 100</span></p>
                <BarraProgresso valor={dg.indice.valor} rotulo="Índice de Preparação" className="mt-2" /></>
            )}
            <p className="mt-2 text-xs text-suave">Indicador interno, não é previsão de aprovação. <Link className="text-info underline" to="/desempenho?aba=indice">ver componentes</Link></p>
            <p className="mt-4 text-sm text-suave">Pontos fracos</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{dg.pontosFracos.length}</p>
            <p className="mt-1 text-xs text-suave">assuntos com 10+ questões e menos de 60% de acertos · <Link className="text-info underline" to="/desempenho?aba=diagnostico">diagnóstico</Link></p>
          </Card>
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-sm text-suave">Horas estudadas (total)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatarHoras(detalhes?.horas.total ?? 0)}</p>
          <p className="mt-1 text-xs text-suave"><Link className="text-info underline" to="/horas">ver detalhes</Link></p>
        </Card>
        <Card>
          <p className="text-sm text-suave">Horas nesta semana</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatarHoras(detalhes?.horas.semana ?? 0)}</p>
          <p className="mt-1 text-xs text-suave">semana de segunda a domingo · <Link className="text-info underline" to="/cronometro">abrir cronômetro</Link></p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-sm text-suave">Questões resolvidas</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{detalhes?.desempenho.total ?? 0}</p>
          <p className="mt-1 text-xs text-suave"><Link className="text-info underline" to="/questoes">lançar ou ver questões</Link></p>
        </Card>
        <Card>
          <p className="text-sm text-suave">Acertos</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{detalhes?.desempenho.pctAcertos == null ? '—' : `${detalhes.desempenho.pctAcertos.toFixed(0)}%`}</p>
          <p className="mt-1 text-xs text-suave">
            {!detalhes?.desempenho.total ? 'sem questões registradas'
              : `líquido ${detalhes.desempenho.aproveitamento?.toFixed(0) ?? '—'}%${detalhes.desempenho.amostraSuficiente ? '' : ' · poucos dados (menos de 10 questões)'}`}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-suave">Revisões pendentes</p>
          <p className={cx('mt-1 text-2xl font-semibold tabular-nums', (detalhes?.rev.atrasadas ?? 0) > 0 && 'text-negativo')}>{(detalhes?.rev.atrasadas ?? 0) + (detalhes?.rev.hoje ?? 0)}</p>
          <p className="mt-1 text-xs text-suave">{detalhes?.rev.atrasadas ?? 0} {detalhes?.rev.atrasadas === 1 ? 'atrasada' : 'atrasadas'} · {detalhes?.rev.hoje ?? 0} hoje · {detalhes?.rev.semana ?? 0} nos próximos 7 dias · <Link className="text-info underline" to="/revisoes">abrir</Link></p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-sm text-suave">Próximo simulado</p>
          {detalhes?.proximo ? (
            <>
              <p className="mt-1 text-2xl font-semibold">{formatarData(detalhes.proximo.data_prevista)}</p>
              <p className="mt-1 text-xs text-suave">{detalhes.proximo.nome}{detalhes.proximo.data_prevista < hojeIso() ? ' · atrasado' : ''} · <Link className="text-info underline" to="/simulados">abrir</Link></p>
            </>
          ) : <p className="mt-1 text-sm text-suave">Nenhum agendado. <Link className="text-info underline" to="/simulados">Agendar</Link></p>}
        </Card>
        <Card>
          <p className="text-sm text-suave">Metas da semana</p>
          {detalhes?.metas.length ? (
            <>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{detalhes.metas.filter((m) => m.pct >= 100).length} de {detalhes.metas.length}</p>
              <p className="mt-1 text-xs text-suave">cumpridas · média {(detalhes.metas.reduce((a, m) => a + m.pct, 0) / detalhes.metas.length).toFixed(0)}% · <Link className="text-info underline" to="/metas">abrir</Link></p>
            </>
          ) : <p className="mt-1 text-sm text-suave">Nenhuma meta definida. <Link className="text-info underline" to="/metas">Definir metas</Link></p>}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex items-baseline justify-between">
          <p className="font-medium">Conclusão do edital</p>
          {detalhes?.edital && <p className="text-2xl font-semibold">{detalhes.edital.conclusao.toFixed(0)}%</p>}
        </div>
        {detalhes?.edital ? (
          <>
            <BarraProgresso valor={detalhes.edital.conclusao} className="mt-2" rotulo="Conclusão do edital" />
            <p className="mt-2 text-xs text-suave">{detalhes.edital.folhasConcluidas} de {detalhes.edital.folhas} assuntos estudados · <Link className="text-info underline" to="/edital">abrir edital verticalizado</Link></p>
          </>
        ) : (
          <p className="mt-2 text-sm text-suave">O edital ainda não foi cadastrado. <Link className="text-info underline" to="/edital/importar">Importar o PDF do edital</Link></p>
        )}
      </Card>
    </>
  );
}
