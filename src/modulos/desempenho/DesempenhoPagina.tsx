import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatarData } from '../../core/calculos/datas';
import { AMOSTRA_MINIMA } from '../../core/calculos/desempenho';
import {
  AMOSTRA_INDICE_QUESTOES, DESCRICAO_COMPONENTE, LIMITE_FRACO, PESOS_PADRAO, REGRAS_RECOMENDACAO, ROTULO_RECOMENDACAO,
  type ComponenteIndice, type Recomendacao, type TipoRecomendacao,
} from '../../core/calculos/diagnostico';
import { formatarHoras } from '../../core/calculos/progresso';
import { db } from '../../core/dados/db';
import { carregarDiagnostico, historicoIndice, registrarIndiceDoDia, salvarPesos } from '../../core/dados/diagnostico';
import { Aviso, Botao, Card, cx, Entrada, Etiqueta, TituloPagina, Vazio } from '../../ui/componentes';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Colunas } from '../../ui/graficos';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { IncidenciaAba } from './IncidenciaAba';

const ABAS = [
  { id: 'agora', rotulo: 'O que estudar agora' },
  { id: 'diagnostico', rotulo: 'Diagnóstico' },
  { id: 'incidencia', rotulo: 'Incidência da banca' },
  { id: 'indice', rotulo: 'Índice de Preparação' },
] as const;

export const COR_RECOMENDACAO: Record<TipoRecomendacao, 'negativo' | 'alerta' | 'info' | 'neutro' | 'positivo'> = {
  revisar: 'negativo', reforcar: 'alerta', continuar: 'info', praticar: 'info', iniciar: 'neutro',
};

export const DESTINO_RECOMENDACAO: Record<TipoRecomendacao, string> = {
  revisar: '/revisoes', reforcar: '/questoes', continuar: '/cronometro', praticar: '/questoes', iniciar: '/cronometro',
};

export function DesempenhoPagina() {
  const ativo = useConcursoAtivo();
  const [params, setParams] = useSearchParams();
  const aba = (ABAS.find((a) => a.id === params.get('aba'))?.id ?? 'agora');
  const banca = useLiveQuery(async () => (ativo ? db.bancas.get(ativo.banca_id) : undefined), [ativo?.banca_id]);

  if (ativo === undefined) return null;
  if (!ativo) return (<><TituloPagina titulo="Desempenho" /><Vazio titulo="Selecione um concurso" /></>);

  return (
    <>
      <TituloPagina titulo="Desempenho" descricao={`${ativo.nome} · diagnóstico calculado só com os seus registros e as provas que você classificou`} />
      <div role="tablist" aria-label="Seções de desempenho" className="mb-5 flex gap-1 overflow-x-auto border-b border-borda">
        {ABAS.map((a) => (
          <button key={a.id} role="tab" type="button" aria-selected={aba === a.id} onClick={() => setParams({ aba: a.id })}
            className={cx('-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm', aba === a.id ? 'border-info font-medium text-texto' : 'border-transparent text-suave hover:text-texto')}>
            {a.rotulo}
          </button>
        ))}
      </div>
      {aba === 'incidencia' ? <IncidenciaAba concursoId={ativo.id} bancaPadrao={banca?.nome ?? ''} /> : <AbasCalculadas concursoId={ativo.id} aba={aba} />}
    </>
  );
}

function AbasCalculadas({ concursoId, aba }: { concursoId: string; aba: 'agora' | 'diagnostico' | 'indice' }) {
  const dg = useLiveQuery(() => carregarDiagnostico(concursoId), [concursoId]);
  useEffect(() => { if (dg) void registrarIndiceDoDia(concursoId, dg.indice, dg.pesos); }, [dg?.indice.valor, concursoId]);
  if (!dg) return null;
  if (!dg.topicos.length) return <Vazio titulo="Cadastre o edital primeiro" texto="O diagnóstico usa os tópicos do edital verticalizado." acao={<Link to="/edital/importar"><Botao variante="primario">Importar edital</Botao></Link>} />;
  if (aba === 'agora') return <AbaAgora lista={dg.recomendacoes} />;
  if (aba === 'diagnostico') return <AbaDiagnostico dg={dg} />;
  return <AbaIndice concursoId={concursoId} dg={dg} />;
}

export function ItemRecomendacao({ r, compacto }: { r: Recomendacao; compacto?: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm sm:flex-nowrap">
      <span className="w-28 shrink-0"><Etiqueta cor={COR_RECOMENDACAO[r.tipo]}>{ROTULO_RECOMENDACAO[r.tipo]}</Etiqueta></span>
      <div className="min-w-0 flex-1 basis-56">
        <p><span className="mr-1 font-mono text-xs text-suave">{r.topico.codigo}</span>{r.topico.titulo}</p>
        <p className="text-xs text-suave">{r.motivo}{compacto ? '' : ` · ${r.incidencia}`}</p>
      </div>
      {!compacto && <Link to={DESTINO_RECOMENDACAO[r.tipo]} className="shrink-0 text-xs text-info hover:underline">ir para {DESTINO_RECOMENDACAO[r.tipo] === '/revisoes' ? 'revisões' : DESTINO_RECOMENDACAO[r.tipo] === '/questoes' ? 'questões' : 'cronômetro'}</Link>}
    </li>
  );
}

function AbaAgora({ lista }: { lista: Recomendacao[] }) {
  const [n, setN] = useState(10);
  return (
    <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
      <Card>
        <h2 className="font-semibold">O que preciso estudar agora?</h2>
        <p className="mb-2 text-xs text-suave">{lista.length} assuntos com alguma pendência, em ordem de prioridade.</p>
        {!lista.length ? <p className="text-sm text-suave">Nada pendente: todos os assuntos estão estudados, praticados e com revisões em dia.</p> : (
          <ul className="divide-y divide-borda">{lista.slice(0, n).map((r) => <ItemRecomendacao key={r.topico.id} r={r} />)}</ul>
        )}
        {lista.length > n && <Botao className="mt-3" onClick={() => setN((x) => x + 20)}>Mostrar mais</Botao>}
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Como a lista é montada</h2>
        <ol className="list-inside list-decimal space-y-1.5 text-sm text-suave">{REGRAS_RECOMENDACAO.map((r) => <li key={r}>{r}</li>)}</ol>
      </Card>
    </div>
  );
}

type Diag = Awaited<ReturnType<typeof carregarDiagnostico>>;

function AbaDiagnostico({ dg }: { dg: Diag }) {
  const contagem = (tipo: TipoRecomendacao) => dg.recomendacoes.filter((r) => r.tipo === tipo).length;
  const raizesDe = (discId: string) => dg.topicos.filter((t) => !t.parent_id && t.disciplina_id === discId);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {(['revisar', 'reforcar', 'continuar', 'praticar', 'iniciar'] as TipoRecomendacao[]).map((t) => (
          <Card key={t}><p className="text-sm text-suave">{{ revisar: 'Revisões vencidas', reforcar: 'Pontos fracos', continuar: 'Em andamento', praticar: 'Pouca prática', iniciar: 'Não iniciados' }[t]}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{contagem(t)}</p></Card>
        ))}
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">Por disciplina</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-xs text-suave">
              <th className="py-1 font-normal">Disciplina</th><th className="py-1 pl-3 font-normal">Edital estudado</th><th className="py-1 pl-3 text-right font-normal">Horas</th>
              <th className="py-1 pl-3 text-right font-normal">Questões</th><th className="py-1 pl-3 text-right font-normal">Acertos</th><th className="py-1 pl-3 text-right font-normal">Incidência</th>
            </tr></thead>
            <tbody>
              {dg.disciplinas.map((d) => {
                const raizes = raizesDe(d.id).map((t) => dg.metricas.get(t.id)!);
                const folhas = raizes.reduce((a, m) => a + m.folhas, 0);
                const feitas = raizes.reduce((a, m) => a + m.folhasConcluidas, 0);
                const seg = dg.sessoes.filter((s) => s.disciplina_id === d.id).reduce((a, s) => a + s.duracao_efetiva_seg, 0);
                const qs = dg.questoes.filter((q) => q.disciplina_id === d.id);
                const total = qs.reduce((a, q) => a + q.total, 0);
                const acertos = qs.reduce((a, q) => a + q.acertos, 0);
                const pct = total ? (acertos / total) * 100 : null;
                const inc = dg.incidencia.porDisciplina.get(d.id);
                return (
                  <tr key={d.id} className="border-t border-borda">
                    <td className="py-2 pr-2">{d.nome}</td>
                    <td className="py-2 pl-3"><div className="flex items-center gap-2"><BarraProgresso valor={folhas ? (feitas / folhas) * 100 : 0} rotulo={`${d.nome}: edital estudado`} className="w-24" /><span className="text-xs tabular-nums text-suave">{feitas}/{folhas}</span></div></td>
                    <td className="py-2 pl-3 text-right tabular-nums">{formatarHoras(seg)}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">{total || '—'}</td>
                    <td className={cx('py-2 pl-3 text-right tabular-nums', total >= AMOSTRA_MINIMA && pct !== null && (pct >= 80 ? 'text-positivo' : pct < LIMITE_FRACO ? 'text-negativo' : 'text-alerta'))}>
                      {pct === null ? '—' : `${pct.toFixed(0)}%`}{total > 0 && total < AMOSTRA_MINIMA && <span className="ml-1 text-xs text-suave">poucos dados</span>}
                    </td>
                    <td className="py-2 pl-3 text-right text-xs tabular-nums text-suave">{!dg.incidencia.totalClassificado ? 'sem provas' : inc?.pct != null ? `${inc.pct.toFixed(1).replace('.', ',')}%` : `${inc?.itens ?? 0} itens${dg.incidencia.suficiente ? '' : ' (insuf.)'}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Pontos fracos</h2>
          <p className="mb-2 text-xs text-suave">Assuntos com {AMOSTRA_MINIMA}+ questões e menos de {LIMITE_FRACO}% de acertos.</p>
          {!dg.pontosFracos.length ? <p className="text-sm text-suave">{dg.questoes.length ? 'Nenhum ponto fraco com amostra suficiente.' : 'Sem questões registradas por tópico.'}</p> : (
            <ul className="divide-y divide-borda text-sm">
              {dg.pontosFracos.slice(0, 15).map((p) => (
                <li key={p.topico.id} className="flex gap-2 py-1.5"><span className="flex-1"><span className="mr-1 font-mono text-xs text-suave">{p.topico.codigo}</span>{p.topico.titulo}</span><span className="tabular-nums text-negativo">{p.pct.toFixed(0)}%</span><span className="w-20 text-right text-xs tabular-nums text-suave">{p.questoes} questões</span></li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold">Revisões vencidas</h2>
          <p className="mb-2 text-xs text-suave">Da mais atrasada para a mais recente.</p>
          {!contagem('revisar') ? <p className="text-sm text-suave">Nenhuma revisão vencida.</p> : (
            <ul className="divide-y divide-borda">{dg.recomendacoes.filter((r) => r.tipo === 'revisar').slice(0, 15).map((r) => <ItemRecomendacao key={r.topico.id} r={r} compacto />)}</ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function AbaIndice({ concursoId, dg }: { concursoId: string; dg: Diag }) {
  const historico = useLiveQuery(() => historicoIndice(concursoId), [concursoId]);
  const [pesos, setPesos] = useState<Record<ComponenteIndice, string>>(() => Object.fromEntries(Object.entries(dg.pesos).map(([k, v]) => [k, String(v)])) as Record<ComponenteIndice, string>);
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const { indice } = dg;
  const chaves = Object.keys(PESOS_PADRAO) as ComponenteIndice[];

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await salvarPesos(concursoId, Object.fromEntries(chaves.map((k) => [k, Number(pesos[k].replace(',', '.'))])) as Record<ComponenteIndice, number>);
      setMsg({ tipo: 'sucesso', texto: 'Pesos salvos.' });
    } catch (x) { setMsg({ tipo: 'erro', texto: x instanceof Error ? x.message : 'Erro' }); }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
      <Card>
        <p className="text-sm text-suave">Índice de Preparação</p>
        {indice.valor === null ? (
          <><p className="mt-1 text-2xl font-semibold">Dados insuficientes</p><p className="mt-1 text-sm text-suave">{indice.motivo}</p></>
        ) : (
          <><p className="mt-1 text-5xl font-semibold tabular-nums">{indice.valor.toFixed(0)}<span className="text-lg font-normal text-suave"> / 100</span></p>
            <BarraProgresso valor={indice.valor} rotulo="Índice de Preparação" className="mt-3" /></>
        )}
        <p className="mt-3 text-xs text-suave">Indicador interno de acompanhamento, calculado com os seus registros. Não é previsão de nota nem de aprovação.</p>
        <h3 className="mb-2 mt-6 text-sm font-medium">Histórico (um valor por dia em que o app foi aberto)</h3>
        {historico && historico.length > 1 ? (
          <Colunas titulo="Histórico do Índice de Preparação" escalaMax={100} formatar={(v) => v.toFixed(0)} rotularACada={Math.ceil(historico.length / 8)}
            itens={historico.slice(-30).map((h) => ({ chave: h.id, rotulo: formatarData(h.data).slice(0, 5), valor: h.valor, dica: `${formatarData(h.data)}: ${h.valor.toFixed(0)}` }))} />
        ) : <p className="text-sm text-suave">O histórico aparece a partir do segundo dia com índice calculado.</p>}
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Componentes</h2>
        <form onSubmit={salvar}>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Componente</th><th className="py-1 pl-3 text-right font-normal">Valor</th><th className="py-1 pl-3 text-right font-normal">Peso</th><th className="py-1 pl-3 text-right font-normal">Peso usado</th></tr></thead>
            <tbody>
              {chaves.map((k) => (
                <tr key={k} className="border-t border-borda align-top">
                  <td className="py-2 pr-2"><p>{DESCRICAO_COMPONENTE[k].nome}</p><p className="text-xs text-suave">{DESCRICAO_COMPONENTE[k].regra}</p></td>
                  <td className="py-2 pl-3 text-right tabular-nums">{indice.componentes[k] === null ? <span className="text-xs text-suave">sem dados</span> : indice.componentes[k]!.toFixed(0)}</td>
                  <td className="py-2 pl-3 text-right"><Entrada aria-label={`Peso de ${DESCRICAO_COMPONENTE[k].nome}`} className="w-16 px-2 py-1 text-right" inputMode="numeric" value={pesos[k]} onChange={(e) => setPesos({ ...pesos, [k]: e.target.value })} /></td>
                  <td className="py-2 pl-3 text-right tabular-nums text-suave">{indice.pesosUsados[k] != null ? `${indice.pesosUsados[k]!.toFixed(0)}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-suave">Componentes sem dados ficam fora e os pesos dos demais são reescalados. O desempenho em questões só entra com {AMOSTRA_INDICE_QUESTOES} questões ou mais.</p>
          {msg && <div className="mt-3"><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></div>}
          <div className="mt-3 flex gap-2">
            <Botao type="submit" variante="primario">Salvar pesos</Botao>
            <Botao onClick={() => setPesos(Object.fromEntries(chaves.map((k) => [k, String(PESOS_PADRAO[k])])) as Record<ComponenteIndice, string>)}>Restaurar padrão</Botao>
          </div>
        </form>
      </Card>
    </div>
  );
}
