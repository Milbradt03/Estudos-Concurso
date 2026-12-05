import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatarData, hojeIso } from '../../core/calculos/datas';
import {
  DIAS_SEMANA, noPeriodo, periodoHoje, periodoMes, periodoSemana, porDiaDaSemana, rotuloMes, serieDiaria, serieMensal, sessoesValidas,
  somarPor, totalSegundos, type Periodo,
} from '../../core/calculos/horas';
import { formatarHoras } from '../../core/calculos/progresso';
import { db } from '../../core/dados/db';
import { disciplinasDoConcurso, topicosDoConcurso } from '../../core/dados/edital';
import { ativos } from '../../core/dados/repositorio';
import { Botao, Card, cx, Entrada, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { BarrasComparadas, BarrasHorizontais, Colunas } from '../../ui/graficos';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { ListaSessoes } from '../cronometro/ListaSessoes';

type Comparacao = 'semana' | 'mes' | 'personalizado';

function somarDias(dia: string, n: number) {
  const [a, m, d] = dia.split('-').map(Number);
  return hojeIso(new Date(a, m - 1, d + n));
}

const rotuloPeriodo = (p: Periodo) => (p.inicio === p.fim ? formatarData(p.inicio) : `${formatarData(p.inicio)} a ${formatarData(p.fim)}`);

export function HorasPagina() {
  const ativo = useConcursoAtivo();
  const hoje = hojeIso();
  const [comparacao, setComparacao] = useState<Comparacao>('semana');
  const [personalA, setPersonalA] = useState<Periodo>(periodoMes(hoje));
  const [personalB, setPersonalB] = useState<Periodo>(periodoMes(hoje, -1));
  const [limiteHistorico, setLimiteHistorico] = useState(30);

  const dados = useLiveQuery(async () => {
    const todasSessoes = sessoesValidas(await db.sessoes_estudo.toArray());
    const concursos = ativos(await db.concursos.toArray());
    if (!ativo) return { concursos, todasSessoes, ativoDados: null };
    const [disciplinas, topicos] = await Promise.all([disciplinasDoConcurso(ativo.id), topicosDoConcurso(ativo.id)]);
    return { concursos, todasSessoes, ativoDados: { disciplinas, topicos, sessoes: todasSessoes.filter((s) => s.concurso_id === ativo.id) } };
  }, [ativo?.id]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados.ativoDados) {
    return (<><TituloPagina titulo="Horas estudadas" /><Vazio titulo="Selecione um concurso" texto="As horas são sempre contadas por concurso." /></>);
  }

  const { disciplinas, topicos, sessoes } = dados.ativoDados;
  const total = totalSegundos(sessoes);
  const em = (p: Periodo) => totalSegundos(sessoes.filter((s) => noPeriodo(s, p)));

  if (!sessoes.length) {
    return (
      <>
        <TituloPagina titulo="Horas estudadas" descricao={ativo.nome} />
        <Vazio titulo="Nenhuma sessão registrada ainda" texto="Use o cronômetro ou lance sessões manualmente para ver seus totais e gráficos." acao={<Link to="/cronometro"><Botao variante="primario">Abrir cronômetro</Botao></Link>} />
      </>
    );
  }

  // Por disciplina
  const porDisc = somarPor(sessoes, (s) => s.disciplina_id);
  const itensDisc = disciplinas.map((d) => ({ chave: d.id, rotulo: d.nome, valor: porDisc.get(d.id) ?? 0 })).sort((a, b) => b.valor - a.valor);
  const mais = itensDisc[0];
  const menos = itensDisc.at(-1);

  // Proporção do edital: número de assuntos (tópicos sem subtópicos) de cada disciplina.
  const comFilhos = new Set(topicos.map((t) => t.parent_id).filter(Boolean));
  const folhasPorDisc = somarContagem(topicos.filter((t) => !comFilhos.has(t.id)).map((t) => t.disciplina_id));
  const totalFolhas = [...folhasPorDisc.values()].reduce((a, b) => a + b, 0);

  // Tópicos
  const porTopico = somarPor(sessoes, (s) => s.topico_id);
  const nomeTopico = new Map(topicos.map((t) => [t.id, t]));
  const nomeDisc = new Map(disciplinas.map((d) => [d.id, d.nome]));
  const topicosEstudados = [...porTopico.entries()].filter(([id]) => nomeTopico.has(id)).sort((a, b) => b[1] - a[1]);
  const semEstudo = topicos.filter((t) => !comFilhos.has(t.id) && !porTopico.has(t.id)).length;

  // Comparação de períodos
  const [pa, pb] =
    comparacao === 'semana' ? [periodoSemana(hoje), periodoSemana(hoje, -1)]
      : comparacao === 'mes' ? [periodoMes(hoje), periodoMes(hoje, -1)]
        : [personalA, personalB];
  const somaA = somarPor(sessoes.filter((s) => noPeriodo(s, pa)), (s) => s.disciplina_id);
  const somaB = somarPor(sessoes.filter((s) => noPeriodo(s, pb)), (s) => s.disciplina_id);
  const itensComp = disciplinas.map((d) => ({ chave: d.id, rotulo: d.nome, a: somaA.get(d.id) ?? 0, b: somaB.get(d.id) ?? 0 })).filter((i) => i.a || i.b);
  const totA = em(pa);
  const totB = em(pb);

  const ultimos30 = { inicio: somarDias(hoje, -29), fim: hoje };
  const historico = [...sessoes].sort((a, b) => b.inicio.localeCompare(a.inicio));

  return (
    <>
      <TituloPagina titulo="Horas estudadas" descricao={`${ativo.nome} · só sessões finalizadas deste concurso`} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Hoje', em(periodoHoje(hoje))],
          ['Nesta semana', em(periodoSemana(hoje))],
          ['Neste mês', em(periodoMes(hoje))],
          ['Total acumulado', total],
        ].map(([r, v]) => (
          <Card key={r as string}>
            <p className="text-sm text-suave">{r}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatarHoras(v as number)}</p>
          </Card>
        ))}
      </div>

      {dados.concursos.length > 1 && (
        <Card className="mt-4">
          <h2 className="mb-3 font-semibold">Horas por concurso</h2>
          <p className="mb-3 text-xs text-suave">Cada concurso tem suas próprias horas; esta tabela só as coloca lado a lado.</p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-suave"><th className="py-1 font-normal">Concurso</th><th className="py-1 text-right font-normal">Semana</th><th className="py-1 text-right font-normal">Total</th></tr></thead>
            <tbody>
              {dados.concursos.map((c) => {
                const ss = dados.todasSessoes.filter((s) => s.concurso_id === c.id);
                return (
                  <tr key={c.id} className="border-t border-borda">
                    <td className="py-1.5">{c.nome}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatarHoras(totalSegundos(ss.filter((s) => noPeriodo(s, periodoSemana(hoje)))))}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatarHoras(totalSegundos(ss))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Horas por disciplina</h2>
          <p className="mb-4 text-xs text-suave">
            Mais estudada: <strong className="text-texto">{mais?.rotulo}</strong> ({formatarHoras(mais?.valor ?? 0)})
            {menos && menos !== mais && menos.valor > 0 && <> · menos estudada: <strong className="text-texto">{menos.rotulo}</strong> ({formatarHoras(menos.valor)})</>}
            {itensDisc.filter((i) => i.valor === 0).length > 0 && <> · <span className="text-alerta">{itensDisc.filter((i) => i.valor === 0).length} sem nenhuma hora</span></>}
          </p>
          <BarrasHorizontais titulo="Horas por disciplina" itens={itensDisc} formatar={formatarHoras} />
        </Card>

        <Card>
          <h2 className="font-semibold">Distribuição do tempo × tamanho do edital</h2>
          <p className="mb-3 text-xs text-suave">
            Compara a sua parcela de horas em cada disciplina com a parcela de assuntos que ela tem no edital ({totalFolhas} assuntos).
            É uma referência de tamanho, não de importância: a incidência na banca entra na etapa 6.
          </p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Disciplina</th><th className="py-1 text-right font-normal">% horas</th><th className="py-1 text-right font-normal">% edital</th><th className="py-1 text-right font-normal">Diferença</th></tr></thead>
            <tbody>
              {disciplinas.map((d) => {
                const ph = total ? ((porDisc.get(d.id) ?? 0) / total) * 100 : 0;
                const pe = totalFolhas ? ((folhasPorDisc.get(d.id) ?? 0) / totalFolhas) * 100 : 0;
                const dif = ph - pe;
                const forte = Math.abs(dif) >= 5;
                return (
                  <tr key={d.id} className="border-t border-borda">
                    <td className="py-1.5 pr-2">{d.nome}</td>
                    <td className="py-1.5 text-right tabular-nums">{ph.toFixed(0)}%</td>
                    <td className="py-1.5 text-right tabular-nums text-suave">{pe.toFixed(0)}%</td>
                    <td className={cx('py-1.5 text-right text-xs tabular-nums', forte && (dif < 0 ? 'text-alerta' : 'text-info'))}>
                      {dif >= 0 ? '+' : ''}{dif.toFixed(0)} p.p.{forte ? (dif < 0 ? ' abaixo' : ' acima') : ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold">Distribuição diária (últimos 30 dias)</h2>
          <Colunas titulo="Horas por dia nos últimos 30 dias" rotularACada={7} formatar={formatarHoras}
            itens={serieDiaria(sessoes, ultimos30).map((d) => ({ chave: d.dia, rotulo: formatarData(d.dia).slice(0, 5), valor: d.segundos }))} />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Distribuição por dia da semana</h2>
          <Colunas titulo="Horas por dia da semana (todo o período)" formatar={formatarHoras}
            itens={porDiaDaSemana(sessoes).map((v, i) => ({ chave: DIAS_SEMANA[i], rotulo: DIAS_SEMANA[i], valor: v }))} />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Evolução mensal (12 meses)</h2>
          <Colunas titulo="Horas por mês" formatar={formatarHoras} rotularACada={2}
            itens={serieMensal(sessoes, 12, hoje).map((m) => ({ chave: m.mes, rotulo: rotuloMes(m.mes), valor: m.segundos }))} />
        </Card>
        <Card>
          <h2 className="font-semibold">Dedicação por tópico</h2>
          <p className="mb-3 text-xs text-suave">{topicosEstudados.length} tópicos com horas registradas · {semEstudo} assuntos ainda sem nenhuma hora.</p>
          {topicosEstudados.length > 0 && (
            <>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-suave">Maior dedicação</p>
              <BarrasHorizontais titulo="Tópicos com mais horas" formatar={formatarHoras}
                itens={topicosEstudados.slice(0, 5).map(([id, v]) => ({ chave: id, rotulo: `${nomeTopico.get(id)!.codigo} ${nomeTopico.get(id)!.titulo}`, valor: v, dica: `${nomeDisc.get(nomeTopico.get(id)!.disciplina_id)} · ${formatarHoras(v)}` }))} />
              {topicosEstudados.length > 5 && (
                <>
                  <p className="mt-4 mb-2 text-xs font-medium uppercase tracking-wide text-suave">Menor dedicação (entre os estudados)</p>
                  <BarrasHorizontais titulo="Tópicos com menos horas" formatar={formatarHoras}
                    itens={topicosEstudados.slice(-5).reverse().map(([id, v]) => ({ chave: id, rotulo: `${nomeTopico.get(id)!.codigo} ${nomeTopico.get(id)!.titulo}`, valor: v, dica: `${nomeDisc.get(nomeTopico.get(id)!.disciplina_id)} · ${formatarHoras(v)}` }))} />
                </>
              )}
            </>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Comparar períodos</h2>
          <Selecao aria-label="Períodos comparados" className="w-auto" value={comparacao} onChange={(e) => setComparacao(e.target.value as Comparacao)}>
            <option value="semana">Esta semana × semana anterior</option>
            <option value="mes">Este mês × mês anterior</option>
            <option value="personalizado">Períodos personalizados</option>
          </Selecao>
        </div>
        {comparacao === 'personalizado' && (
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            {([['Período A', personalA, setPersonalA], ['Período B', personalB, setPersonalB]] as const).map(([r, p, set]) => (
              <fieldset key={r} className="flex items-center gap-2 text-sm">
                <legend className="sr-only">{r}</legend>
                <span className="w-20 text-suave">{r}</span>
                <Entrada type="date" aria-label={`${r} início`} value={p.inicio} onChange={(e) => set({ ...p, inicio: e.target.value })} />
                <Entrada type="date" aria-label={`${r} fim`} value={p.fim} onChange={(e) => set({ ...p, fim: e.target.value })} />
              </fieldset>
            ))}
          </div>
        )}
        <p className="mb-4 text-sm">
          <span className="text-info">{rotuloPeriodo(pa)}</span>: <strong className="tabular-nums">{formatarHoras(totA)}</strong>
          <span className="mx-2 text-suave">×</span>
          <span className="text-suave">{rotuloPeriodo(pb)}</span>: <strong className="tabular-nums">{formatarHoras(totB)}</strong>
          {totB > 0 && <span className={cx('ml-2 text-xs', totA >= totB ? 'text-positivo' : 'text-alerta')}>({totA >= totB ? '+' : ''}{(((totA - totB) / totB) * 100).toFixed(0)}%)</span>}
        </p>
        {itensComp.length ? (
          <BarrasComparadas titulo="Horas por disciplina nos dois períodos" itens={itensComp} formatar={formatarHoras} rotuloA={rotuloPeriodo(pa)} rotuloB={rotuloPeriodo(pb)} />
        ) : (
          <p className="text-sm text-suave">Nenhuma hora registrada nesses períodos.</p>
        )}
      </Card>

      <Card className="mt-4">
        <h2 className="mb-2 font-semibold">Histórico de sessões</h2>
        <ListaSessoes mostrarData itens={historico.slice(0, limiteHistorico).map((s) => ({
          sessao: s, disciplina: nomeDisc.get(s.disciplina_id) ?? '—',
          topico: s.topico_id && nomeTopico.get(s.topico_id) ? `${nomeTopico.get(s.topico_id)!.codigo} ${nomeTopico.get(s.topico_id)!.titulo}` : null,
        }))} />
        {historico.length > limiteHistorico && <Botao className="mt-3" onClick={() => setLimiteHistorico((n) => n + 30)}>Mostrar mais</Botao>}
      </Card>
    </>
  );
}

function somarContagem(chaves: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const k of chaves) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}
