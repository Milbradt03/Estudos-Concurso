import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { formatarData, hojeIso, somarDias } from '../../core/calculos/datas';
import { diasEntre, situacaoRevisao } from '../../core/calculos/revisoes';
import { db } from '../../core/dados/db';
import { disciplinasDoConcurso, topicosDoConcurso } from '../../core/dados/edital';
import { ativos } from '../../core/dados/repositorio';
import { atualizarStatusPorRevisoes, concluirRevisao, planoDoConcurso, reabrirRevisao } from '../../core/dados/revisoes';
import type { Revisao, Topico } from '../../core/dados/tipos';
import { AreaTexto, Aviso, Botao, Campo, Card, cx, Entrada, Etiqueta, Modal, TituloPagina, Vazio } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { useResumoRevisoes } from '../../ui/useResumoRevisoes';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function RevisoesPagina() {
  const ativo = useConcursoAtivo();
  const [concluindo, setConcluindo] = useState<Revisao | null>(null);
  const [mes, setMes] = useState(() => hojeIso().slice(0, 7));
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null);
  const [limite, setLimite] = useState(20);
  const resumo = useResumoRevisoes(ativo?.id ?? undefined);

  useEffect(() => { if (ativo) void atualizarStatusPorRevisoes(ativo.id); }, [ativo?.id]);

  const dados = useLiveQuery(async () => {
    if (!ativo) return null;
    const [revisoes, topicos, disciplinas, plano] = await Promise.all([
      db.revisoes.where('concurso_id').equals(ativo.id).toArray().then(ativos), topicosDoConcurso(ativo.id), disciplinasDoConcurso(ativo.id), planoDoConcurso(ativo.id),
    ]);
    return { revisoes, topicos, disciplinas, plano };
  }, [ativo?.id]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) return (<><TituloPagina titulo="Revisões" /><Vazio titulo="Selecione um concurso" /></>);

  const hoje = hojeIso();
  const topicoPorId = new Map(dados.topicos.map((t) => [t.id, t]));
  const nomeDisc = new Map(dados.disciplinas.map((d) => [d.id, d.nome]));
  const validas = dados.revisoes.filter((r) => r.status !== 'cancelada' && topicoPorId.has(r.topico_id));
  const pendentes = validas.filter((r) => r.status === 'pendente').sort((a, b) => a.data_prevista.localeCompare(b.data_prevista) || a.numero - b.numero);
  const atrasadas = pendentes.filter((r) => situacaoRevisao(r, hoje) === 'atrasada');
  const deHoje = pendentes.filter((r) => r.data_prevista === hoje);
  const limite7 = somarDias(hoje, 7);
  const proximas = pendentes.filter((r) => r.data_prevista > hoje && r.data_prevista <= limite7);
  const concluidas = validas.filter((r) => r.status === 'concluida').sort((a, b) => (b.data_realizada ?? '').localeCompare(a.data_realizada ?? ''));
  const comAtraso = concluidas.filter((r) => r.data_realizada! > r.data_prevista).length;
  const totalPorTopico = new Map<string, number>();
  for (const r of validas) totalPorTopico.set(r.topico_id, Math.max(totalPorTopico.get(r.topico_id) ?? 0, r.numero));

  const linha = (r: Revisao, acao = true) => {
    const t = topicoPorId.get(r.topico_id)!;
    const atraso = diasEntre(r.data_prevista, hoje);
    return (
      <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-sm sm:flex-nowrap">
        <span className="w-20 shrink-0 tabular-nums text-suave">{formatarData(r.data_prevista)}</span>
        <div className="min-w-0 flex-1 basis-48">
          <p><span className="mr-1 font-mono text-xs text-suave">{t.codigo}</span>{t.titulo}</p>
          <p className="text-xs text-suave">{nomeDisc.get(t.disciplina_id)} · revisão {r.numero} de {totalPorTopico.get(r.topico_id)}</p>
        </div>
        {atraso > 0 && <span className="shrink-0"><Etiqueta cor="negativo">{atraso} {atraso === 1 ? 'dia' : 'dias'} de atraso</Etiqueta></span>}
        {acao && <Botao variante="primario" className="shrink-0 py-1" onClick={() => setConcluindo(r)}><CheckCircle2 size={15} /> Concluir</Botao>}
      </li>
    );
  };

  // Calendário do mês
  const [ano, m] = mes.split('-').map(Number);
  const primeiro = `${mes}-01`;
  const deslocInicio = (new Date(ano, m - 1, 1).getDay() + 6) % 7; // semana começa na segunda
  const diasNoMes = new Date(ano, m, 0).getDate();
  const porDia = new Map<string, Revisao[]>();
  for (const r of validas) {
    const dia = r.status === 'concluida' ? r.data_realizada! : r.data_prevista;
    if (!dia.startsWith(mes)) continue;
    porDia.set(dia, [...(porDia.get(dia) ?? []), r]);
  }
  const mudarMes = (d: number) => {
    const x = new Date(ano, m - 1 + d, 1);
    setMes(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
    setDiaSelecionado(null);
  };

  return (
    <>
      <TituloPagina titulo="Revisões" descricao={`${ativo.nome} · intervalos: ${dados.plano.join(', ')} dias após o primeiro estudo de cada tópico`}
        acoes={<Link to="/configuracoes#revisoes"><Botao>Alterar intervalos</Botao></Link>} />
      {(resumo?.erros ?? 0) > 0 && (
        <div className="mb-4"><Aviso tipo="alerta">
          <span className="flex flex-wrap items-center gap-2">
            Caderno de erros: {resumo!.erros} {resumo!.erros === 1 ? 'regra para reler' : 'regras para reler'} hoje.
            <Link to="/erros"><Botao className="py-1">Reler agora</Botao></Link>
          </span>
        </Aviso></div>
      )}

      {!validas.length ? (
        <Vazio titulo="Nenhuma revisão agendada"
          texto="As revisões são criadas automaticamente quando você estuda um tópico (pelo cronômetro, por lançamento manual ou ao marcá-lo como Estudado no edital)."
          acao={<Link to="/cronometro"><Botao variante="primario">Ir para o cronômetro</Botao></Link>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Card><p className="text-sm text-suave">Atrasadas</p><p className={cx('mt-1 text-2xl font-semibold tabular-nums', atrasadas.length > 0 && 'text-negativo')}>{atrasadas.length}</p></Card>
            <Card><p className="text-sm text-suave">Para hoje</p><p className={cx('mt-1 text-2xl font-semibold tabular-nums', deHoje.length > 0 && 'text-alerta')}>{deHoje.length}</p></Card>
            <Card><p className="text-sm text-suave">Próximos 7 dias</p><p className="mt-1 text-2xl font-semibold tabular-nums">{proximas.length}</p></Card>
            <Card><p className="text-sm text-suave">Concluídas</p><p className="mt-1 text-2xl font-semibold tabular-nums text-positivo">{concluidas.length}</p>
              <p className="mt-1 text-xs text-suave">{comAtraso} {comAtraso === 1 ? 'feita' : 'feitas'} com atraso</p></Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Card>
              <h2 className="font-semibold">Fazer agora</h2>
              {atrasadas.length + deHoje.length === 0
                ? <p className="mt-2 text-sm text-suave">Nenhuma revisão atrasada ou para hoje.</p>
                : <ul className="divide-y divide-borda">{[...atrasadas, ...deHoje].map((r) => linha(r))}</ul>}
              <h2 className="mt-5 font-semibold">Próximos 7 dias</h2>
              {proximas.length === 0
                ? <p className="mt-2 text-sm text-suave">Nenhuma revisão prevista.</p>
                : <ul className="divide-y divide-borda">{proximas.map((r) => linha(r))}</ul>}
            </Card>

            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">{MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)} de {ano}</h2>
                <div className="flex gap-1">
                  <Botao variante="fantasma" className="px-1.5 py-1" aria-label="Mês anterior" onClick={() => mudarMes(-1)}><ChevronLeft size={16} /></Botao>
                  <Botao variante="fantasma" className="px-2 py-1 text-xs" onClick={() => { setMes(hoje.slice(0, 7)); setDiaSelecionado(null); }}>Hoje</Botao>
                  <Botao variante="fantasma" className="px-1.5 py-1" aria-label="Próximo mês" onClick={() => mudarMes(1)}><ChevronRight size={16} /></Botao>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs" role="grid" aria-label="Calendário de revisões">
                {['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((d) => <span key={d} className="pb-1 text-suave">{d}</span>)}
                {Array.from({ length: deslocInicio }, (_, i) => <span key={`v${i}`} />)}
                {Array.from({ length: diasNoMes }, (_, i) => {
                  const dia = somarDias(primeiro, i);
                  const lista = porDia.get(dia) ?? [];
                  const pend = lista.filter((r) => r.status === 'pendente').length;
                  const feitas = lista.length - pend;
                  const atrasado = pend > 0 && dia < hoje;
                  return (
                    <button key={dia} type="button" onClick={() => setDiaSelecionado(dia === diaSelecionado ? null : dia)}
                      aria-label={`${formatarData(dia)}: ${pend} pendentes, ${feitas} concluídas`}
                      className={cx('flex min-h-12 flex-col items-center rounded-md border p-1 transition-colors hover:bg-borda/40',
                        dia === hoje ? 'border-info' : 'border-transparent', dia === diaSelecionado && 'bg-borda/60')}>
                      <span className={cx('tabular-nums', dia === hoje && 'font-semibold')}>{i + 1}</span>
                      <span className="mt-0.5 flex gap-1">
                        {pend > 0 && <span className={cx('rounded px-1 text-[10px] font-semibold text-white', atrasado ? 'bg-negativo' : 'bg-info')}>{pend}</span>}
                        {feitas > 0 && <span className="rounded bg-positivo px-1 text-[10px] font-semibold text-white">{feitas}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-suave">
                <span className="mr-1 inline-block size-2 rounded-sm bg-info" />pendentes
                <span className="mx-1 ml-3 inline-block size-2 rounded-sm bg-negativo" />atrasadas
                <span className="mx-1 ml-3 inline-block size-2 rounded-sm bg-positivo" />concluídas (no dia em que foram feitas)
              </p>
              {diaSelecionado && (
                <div className="mt-3 border-t border-borda pt-2">
                  <p className="text-sm font-medium">{formatarData(diaSelecionado)}</p>
                  {(porDia.get(diaSelecionado) ?? []).length === 0
                    ? <p className="text-sm text-suave">Nenhuma revisão neste dia.</p>
                    : <ul className="divide-y divide-borda">{(porDia.get(diaSelecionado) ?? []).map((r) => linha(r, r.status === 'pendente'))}</ul>}
                </div>
              )}
            </Card>
          </div>

          <Card className="mt-4">
            <h2 className="mb-2 font-semibold">Histórico de revisões</h2>
            {concluidas.length === 0 ? <p className="text-sm text-suave">Nenhuma revisão concluída ainda.</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Feita em</th><th className="py-1 font-normal">Tópico</th><th className="py-1 text-right font-normal">Atraso</th><th className="py-1 text-right font-normal">Acertos</th><th className="py-1" /></tr></thead>
                <tbody>
                  {concluidas.slice(0, limite).map((r) => {
                    const t = topicoPorId.get(r.topico_id)!;
                    const atraso = diasEntre(r.data_prevista, r.data_realizada!);
                    return (
                      <tr key={r.id} className="border-t border-borda align-top">
                        <td className="py-1.5 pr-2 tabular-nums">{formatarData(r.data_realizada!)}</td>
                        <td className="py-1.5 pr-2">
                          <span className="mr-1 font-mono text-xs text-suave">{t.codigo}</span>{t.titulo}
                          <span className="ml-2 text-xs text-suave">revisão {r.numero}</span>
                          {r.observacao && <p className="text-xs italic text-suave">{r.observacao}</p>}
                        </td>
                        <td className={cx('py-1.5 text-right tabular-nums', atraso > 0 ? 'text-negativo' : 'text-suave')}>{atraso > 0 ? `${atraso} d` : 'no prazo'}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.desempenho_pct === null ? <span className="text-suave">—</span> : `${r.desempenho_pct.toFixed(0)}%`}</td>
                        <td className="py-1.5 text-right">
                          <Botao variante="fantasma" className="px-1.5 py-0.5" aria-label="Reabrir revisão" title="Reabrir (desfaz a conclusão)" onClick={() => reabrirRevisao(r.id)}><RotateCcw size={14} /></Botao>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {concluidas.length > limite && <Botao className="mt-3" onClick={() => setLimite((n) => n + 20)}>Mostrar mais</Botao>}
          </Card>
        </>
      )}

      <Modal aberto={!!concluindo} titulo="Concluir revisão" aoFechar={() => setConcluindo(null)} largura="max-w-lg">
        {concluindo && <FormConclusao key={concluindo.id} revisao={concluindo} topico={topicoPorId.get(concluindo.topico_id)!}
          anteriores={concluidas.filter((r) => r.topico_id === concluindo.topico_id)} aoFechar={() => setConcluindo(null)} />}
      </Modal>
    </>
  );
}

function FormConclusao({ revisao, topico, anteriores, aoFechar }: { revisao: Revisao; topico: Topico; anteriores: Revisao[]; aoFechar: () => void }) {
  const [data, setData] = useState(hojeIso());
  const [obs, setObs] = useState('');
  const [q, setQ] = useState({ acertos: 0, erros: 0, brancos: 0 });
  const [erro, setErro] = useState<string | null>(null);
  const total = q.acertos + q.erros + q.brancos;
  const num = (v: string) => (v === '' ? 0 : Math.max(0, Math.floor(Number(v))));
  const ultima = anteriores.find((r) => r.desempenho_pct !== null);

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro(null);
    try {
      await concluirRevisao(revisao.id, { data_realizada: data, observacao: obs, questoes: total > 0 ? q : null });
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir.');
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="text-sm">
        <p className="font-medium"><span className="mr-1 font-mono text-xs text-suave">{topico.codigo}</span>{topico.titulo}</p>
        <p className="text-suave">Revisão {revisao.numero}, prevista para {formatarData(revisao.data_prevista)}.
          {ultima ? ` Na revisão ${ultima.numero} você acertou ${ultima.desempenho_pct!.toFixed(0)}%.` : ''}</p>
      </div>
      <Campo rotulo="Data em que revisou"><Entrada type="date" max={hojeIso()} value={data} onChange={(e) => setData(e.target.value)} /></Campo>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Questões resolvidas na revisão (opcional)</legend>
        <div className="grid grid-cols-4 gap-3">
          <Campo rotulo="Acertos"><Entrada type="number" min={0} value={q.acertos || ''} onChange={(e) => setQ({ ...q, acertos: num(e.target.value) })} /></Campo>
          <Campo rotulo="Erros"><Entrada type="number" min={0} value={q.erros || ''} onChange={(e) => setQ({ ...q, erros: num(e.target.value) })} /></Campo>
          <Campo rotulo="Em branco"><Entrada type="number" min={0} value={q.brancos || ''} onChange={(e) => setQ({ ...q, brancos: num(e.target.value) })} /></Campo>
          <div><span className="mb-1 block text-sm font-medium">Total</span><p className="py-2 font-semibold tabular-nums">{total}</p></div>
        </div>
        <p className="mt-1 text-xs text-suave">Se preencher, as questões também entram na aba Questões (origem “Revisão {revisao.numero}”).</p>
      </fieldset>
      <Campo rotulo="Observações"><AreaTexto rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
      <div className="flex justify-end gap-2">
        <Botao onClick={aoFechar}>Cancelar</Botao>
        <Botao type="submit" variante="primario">Concluir revisão</Botao>
      </div>
    </form>
  );
}
