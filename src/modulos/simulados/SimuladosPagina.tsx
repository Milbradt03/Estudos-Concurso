import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarClock, ChevronDown, ChevronRight, ClipboardCheck, Pencil, Plus, Trash2, XCircle } from 'lucide-react';
import { Fragment, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { formatarData, hojeIso } from '../../core/calculos/datas';
import { pontuacaoLiquida } from '../../core/calculos/pontuacao';
import { diasEntre } from '../../core/calculos/revisoes';
import { db } from '../../core/dados/db';
import { disciplinasDoConcurso } from '../../core/dados/edital';
import { ativos } from '../../core/dados/repositorio';
import {
  adiarSimulado, agendarSimulado, calcularResultado, cancelarSimulado, editarAgenda, excluirSimulado, registrarResultado,
  simuladosDoConcurso, type ItemResultado,
} from '../../core/dados/simulados';
import type { Disciplina, ProvaConfig, RegraPontuacao, Simulado, SimuladoItem } from '../../core/dados/tipos';
import { AreaTexto, Aviso, Botao, Campo, Card, cx, Entrada, Etiqueta, Modal, TituloPagina, Vazio } from '../../ui/componentes';
import { Colunas } from '../../ui/graficos';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';

type Dialogo =
  | { tipo: 'agendar' }
  | { tipo: 'editar'; s: Simulado }
  | { tipo: 'adiar'; s: Simulado }
  | { tipo: 'resultado'; s: Simulado }
  | { tipo: 'excluir'; s: Simulado };

const sinal = (n: number) => (n > 0 ? `+${n}` : String(n));

export function SimuladosPagina() {
  const ativo = useConcursoAtivo();
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);

  const dados = useLiveQuery(async () => {
    if (!ativo) return null;
    const [simulados, disciplinas, banca, regraGeral] = await Promise.all([
      simuladosDoConcurso(ativo.id), disciplinasDoConcurso(ativo.id), db.bancas.get(ativo.banca_id),
      db.concurso_regras.where('concurso_id').equals(ativo.id).first(),
    ]);
    const provas = ativos(await db.provas_config.where('concurso_id').equals(ativo.id).toArray()).sort((a, b) => a.ordem - b.ordem);
    const itens = ativos(await db.simulado_itens.where('simulado_id').anyOf(simulados.map((s) => s.id)).toArray());
    return { simulados, disciplinas, banca, provas, itens, minimoTotal: regraGeral?.nota_minima_total ?? null };
  }, [ativo?.id]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) return (<><TituloPagina titulo="Simulados" /><Vazio titulo="Selecione um concurso" /></>);

  const regra: RegraPontuacao = dados.banca?.regra_pontuacao ?? { acerto: 1, erro: 0, branco: 0 };
  const hoje = hojeIso();
  const itensDe = (id: string) => dados.itens.filter((i) => i.simulado_id === id);
  const resultado = (s: Simulado) => calcularResultado(itensDe(s.id), dados.disciplinas, dados.provas, regra, dados.minimoTotal);
  const agendados = dados.simulados.filter((s) => s.status === 'agendado' || s.status === 'adiado').sort((a, b) => a.data_prevista.localeCompare(b.data_prevista));
  const realizados = dados.simulados.filter((s) => s.status === 'realizado').sort((a, b) => (b.data_realizada ?? '').localeCompare(a.data_realizada ?? ''));
  const cancelados = dados.simulados.filter((s) => s.status === 'cancelado');
  const ultimo = realizados[0];
  const melhor = realizados.reduce<Simulado | null>((m, s) => (!m || resultado(s).nota > resultado(m).nota ? s : m), null);
  const evolucao = [...realizados].reverse().slice(-12);

  return (
    <>
      <TituloPagina titulo="Simulados" descricao={`${ativo.nome} · nota líquida pela regra ${dados.banca?.nome ?? ''} (${regra.erro < 0 ? 'um erro anula um acerto' : 'erro não desconta'})`}
        acoes={<Botao variante="primario" onClick={() => setDialogo({ tipo: 'agendar' })}><Plus size={16} /> Agendar simulado</Botao>} />

      {!dados.disciplinas.length && <div className="mb-4"><Aviso tipo="alerta">Cadastre o edital para registrar resultados por disciplina. <Link className="underline" to="/edital/importar">Importar edital</Link></Aviso></div>}

      {!dados.simulados.length ? (
        <Vazio titulo="Nenhum simulado agendado" texto="Agende um simulado (por exemplo, todo sábado) e registre o resultado por disciplina: o sistema calcula a nota líquida de cada prova e confere os mínimos do edital."
          acao={<Botao variante="primario" onClick={() => setDialogo({ tipo: 'agendar' })}>Agendar simulado</Botao>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Card><p className="text-sm text-suave">Próximo</p><p className="mt-1 text-2xl font-semibold">{agendados[0] ? formatarData(agendados[0].data_prevista).slice(0, 5) : '—'}</p>
              <p className="mt-1 truncate text-xs text-suave">{agendados[0]?.nome ?? 'nenhum agendado'}</p></Card>
            <Card><p className="text-sm text-suave">Realizados</p><p className="mt-1 text-2xl font-semibold tabular-nums">{realizados.length}</p>
              <p className="mt-1 text-xs text-suave">{cancelados.length} cancelados</p></Card>
            <Card><p className="text-sm text-suave">Última nota</p><p className="mt-1 text-2xl font-semibold tabular-nums">{ultimo ? resultado(ultimo).nota : '—'}</p>
              <p className="mt-1 text-xs text-suave">{ultimo ? `${ultimo.total} itens · ${formatarData(ultimo.data_realizada!)}` : 'sem resultados'}</p></Card>
            <Card><p className="text-sm text-suave">Melhor nota</p><p className="mt-1 text-2xl font-semibold tabular-nums">{melhor ? resultado(melhor).nota : '—'}</p>
              <p className="mt-1 truncate text-xs text-suave">{melhor?.nome ?? '—'}</p></Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Card>
              <h2 className="mb-2 font-semibold">Agendados</h2>
              {!agendados.length ? <p className="text-sm text-suave">Nenhum simulado agendado.</p> : (
                <ul className="divide-y divide-borda">
                  {agendados.map((s) => {
                    const atraso = diasEntre(s.data_prevista, hoje);
                    return (
                      <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-sm sm:flex-nowrap">
                        <span className="w-20 shrink-0 tabular-nums text-suave">{formatarData(s.data_prevista)}</span>
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="font-medium">{s.nome}</p>
                          <p className="text-xs text-suave">{[s.banca, s.status === 'adiado' && 'adiado', s.observacao].filter(Boolean).join(' · ')}</p>
                        </div>
                        {atraso > 0 && <Etiqueta cor="alerta">há {atraso} {atraso === 1 ? 'dia' : 'dias'}</Etiqueta>}
                        {atraso === 0 && <Etiqueta cor="info">hoje</Etiqueta>}
                        <div className="flex shrink-0 gap-1">
                          <Botao variante="primario" className="py-1" disabled={!dados.disciplinas.length} onClick={() => setDialogo({ tipo: 'resultado', s })}><ClipboardCheck size={15} /> Resultado</Botao>
                          <Botao variante="fantasma" className="px-1.5 py-1" aria-label={`Adiar ${s.nome}`} title="Adiar" onClick={() => setDialogo({ tipo: 'adiar', s })}><CalendarClock size={15} /></Botao>
                          <Botao variante="fantasma" className="px-1.5 py-1" aria-label={`Editar ${s.nome}`} title="Editar" onClick={() => setDialogo({ tipo: 'editar', s })}><Pencil size={15} /></Botao>
                          <Botao variante="fantasma" className="px-1.5 py-1" aria-label={`Cancelar ${s.nome}`} title="Cancelar" onClick={() => cancelarSimulado(s.id)}><XCircle size={15} /></Botao>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            <Card>
              <h2 className="font-semibold">Evolução do percentual de acertos</h2>
              <p className="mb-4 text-xs text-suave">Últimos 12 simulados realizados, escala de 0 a 100%. Passe o mouse para ver a nota líquida.</p>
              {evolucao.length ? (
                <Colunas titulo="Percentual de acertos por simulado" escalaMax={100} formatar={(v) => `${v.toFixed(0)}%`}
                  itens={evolucao.map((s) => ({ chave: s.id, rotulo: formatarData(s.data_realizada!).slice(0, 5), valor: (s.acertos / s.total) * 100, dica: `${s.nome}: ${((s.acertos / s.total) * 100).toFixed(0)}% de acertos, nota líquida ${resultado(s).nota} em ${s.total} itens` }))} />
              ) : <p className="text-sm text-suave">Registre o resultado de um simulado para ver a evolução.</p>}
            </Card>
          </div>

          <Card className="mt-4">
            <h2 className="mb-2 font-semibold">Resultados</h2>
            {!realizados.length ? <p className="text-sm text-suave">Nenhum resultado registrado.</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-suave">
                  <th className="py-1 font-normal">Data</th><th className="py-1 font-normal">Simulado</th>
                  <th className="hidden py-1 pl-3 text-right font-normal sm:table-cell">Itens</th><th className="py-1 pl-3 text-right font-normal">Acertos</th>
                  <th className="py-1 pl-3 text-right font-normal">Nota</th><th className="py-1 pl-3 font-normal">Mínimos</th><th />
                </tr></thead>
                <tbody>
                  {realizados.map((s) => {
                    const r = resultado(s);
                    const exp = aberto === s.id;
                    return (
                      <Fragment key={s.id}>
                        <tr className="cursor-pointer border-t border-borda hover:bg-borda/30" onClick={() => setAberto(exp ? null : s.id)}>
                          <td className="py-2 pr-2 tabular-nums">{formatarData(s.data_realizada!)}</td>
                          <td className="py-2 pr-2"><span className="inline-flex items-center gap-1">{exp ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{s.nome}</span></td>
                          <td className="hidden py-2 pl-3 text-right tabular-nums sm:table-cell">{s.total}</td>
                          <td className="py-2 pl-3 text-right tabular-nums">{((s.acertos / s.total) * 100).toFixed(0)}%</td>
                          <td className="py-2 pl-3 text-right font-semibold tabular-nums">{r.nota}</td>
                          <td className="py-2 pl-3">{r.minimos ? (r.minimos.aprovado ? <Etiqueta cor="positivo">atingidos</Etiqueta> : <Etiqueta cor="negativo">abaixo</Etiqueta>) : <span className="text-xs text-suave" title="Os mínimos só são conferidos quando o simulado tem o mesmo número de itens de cada prova">não se aplica</span>}</td>
                          <td className="py-2 text-right" onClick={(e) => e.stopPropagation()}>
                            <Botao variante="fantasma" className="px-1.5 py-0.5" aria-label={`Corrigir resultado de ${s.nome}`} onClick={() => setDialogo({ tipo: 'resultado', s })}><Pencil size={14} /></Botao>
                            <Botao variante="fantasma" className="px-1.5 py-0.5 text-negativo" aria-label={`Excluir ${s.nome}`} onClick={() => setDialogo({ tipo: 'excluir', s })}><Trash2 size={14} /></Botao>
                          </td>
                        </tr>
                        {exp && (
                          <tr className="bg-fundo/40"><td colSpan={7} className="px-2 py-3">
                            <DetalheResultado r={r} observacao={s.observacao} />
                          </td></tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}

      <Modal aberto={dialogo?.tipo === 'agendar' || dialogo?.tipo === 'editar'} titulo={dialogo?.tipo === 'editar' ? 'Editar simulado' : 'Agendar simulado'} aoFechar={() => setDialogo(null)} largura="max-w-lg">
        {(dialogo?.tipo === 'agendar' || dialogo?.tipo === 'editar') && (
          <FormAgenda key={dialogo.tipo === 'editar' ? dialogo.s.id : 'novo'} simulado={dialogo.tipo === 'editar' ? dialogo.s : null} banca={dados.banca?.nome ?? ''}
            aoCancelar={() => setDialogo(null)}
            aoSalvar={async (a, semanas) => {
              if (dialogo.tipo === 'editar') await editarAgenda(dialogo.s.id, a);
              else await agendarSimulado({ ...a, concurso_id: ativo.id }, { semanas });
              setDialogo(null);
            }} />
        )}
      </Modal>
      <Modal aberto={dialogo?.tipo === 'adiar'} titulo="Adiar simulado" aoFechar={() => setDialogo(null)} largura="max-w-sm">
        {dialogo?.tipo === 'adiar' && <FormAdiar s={dialogo.s} aoFechar={() => setDialogo(null)} />}
      </Modal>
      <Modal aberto={dialogo?.tipo === 'resultado'} titulo={dialogo?.tipo === 'resultado' ? `Resultado: ${dialogo.s.nome}` : ''} aoFechar={() => setDialogo(null)}>
        {dialogo?.tipo === 'resultado' && (
          <FormResultado s={dialogo.s} itens={itensDe(dialogo.s.id)} disciplinas={dados.disciplinas} provas={dados.provas} regra={regra} aoFechar={() => setDialogo(null)} />
        )}
      </Modal>
      <Modal aberto={dialogo?.tipo === 'excluir'} titulo="Excluir simulado" aoFechar={() => setDialogo(null)} largura="max-w-md">
        <p className="text-sm">Excluir “{dialogo?.tipo === 'excluir' ? dialogo.s.nome : ''}” e o resultado dele? O registro continua no backup.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setDialogo(null)}>Cancelar</Botao>
          <Botao variante="perigo" onClick={async () => { if (dialogo?.tipo === 'excluir') await excluirSimulado(dialogo.s.id); setDialogo(null); }}>Excluir</Botao>
        </div>
      </Modal>
    </>
  );
}

function DetalheResultado({ r, observacao }: { r: ReturnType<typeof calcularResultado>; observacao: string }) {
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-3">
        {r.porProva.map((p) => (
          <div key={p.nome} className="rounded-md border border-borda px-3 py-2">
            <p className="text-xs text-suave">{p.nome}</p>
            <p className="font-semibold tabular-nums">{p.nota} pts
              {p.nota_minima !== null && r.minimos && <span className={cx('ml-2 text-xs font-normal', p.nota >= p.nota_minima ? 'text-positivo' : 'text-negativo')}>mínimo {p.nota_minima}</span>}
            </p>
            <p className="text-xs text-suave">{p.acertos} certos · {p.erros} errados · {p.brancos} em branco · {p.total}{p.itens_prova ? ` de ${p.itens_prova}` : ''} itens</p>
          </div>
        ))}
      </div>
      {r.minimos && !r.minimos.aprovado && <ul className="list-inside list-disc text-xs text-negativo">{r.minimos.motivos.map((m) => <li key={m}>{m}</li>)}</ul>}
      {!r.tamanhoReal && <p className="text-xs text-suave">Os mínimos do edital só são conferidos quando o simulado tem o mesmo número de itens de cada prova.</p>}
      <table className="w-full max-w-xl text-xs">
        <thead><tr className="text-left text-suave"><th className="py-0.5 font-normal">Disciplina</th><th className="pl-3 text-right font-normal">C</th><th className="pl-3 text-right font-normal">E</th><th className="pl-3 text-right font-normal">B</th><th className="pl-3 text-right font-normal">Nota</th></tr></thead>
        <tbody>{r.porDisciplina.map((d) => (
          <tr key={d.disciplina.id} className="border-t border-borda"><td className="py-0.5">{d.disciplina.nome}</td><td className="pl-3 text-right tabular-nums">{d.acertos}</td><td className="pl-3 text-right tabular-nums">{d.erros}</td><td className="pl-3 text-right tabular-nums">{d.brancos}</td><td className="pl-3 text-right font-medium tabular-nums">{sinal(d.nota)}</td></tr>
        ))}</tbody>
      </table>
      {observacao && <p className="text-xs italic text-suave">{observacao}</p>}
    </div>
  );
}

function FormAgenda({ simulado, banca, aoSalvar, aoCancelar }: {
  simulado: Simulado | null; banca: string; aoSalvar: (a: { nome: string; banca: string; data_prevista: string; observacao: string }, semanas: number) => Promise<void>; aoCancelar: () => void;
}) {
  const [a, setA] = useState({ nome: simulado?.nome ?? 'Simulado', banca: simulado?.banca ?? banca, data_prevista: simulado?.data_prevista ?? hojeIso(), observacao: simulado?.observacao ?? '' });
  const [semanas, setSemanas] = useState(1);
  const [erro, setErro] = useState<string | null>(null);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    try { await aoSalvar(a, semanas); } catch (x) { setErro(x instanceof Error ? x.message : 'Não foi possível salvar.'); }
  };
  return (
    <form onSubmit={enviar} className="space-y-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Nome"><Entrada value={a.nome} onChange={(e) => setA({ ...a, nome: e.target.value })} /></Campo>
        <Campo rotulo="Banca"><Entrada value={a.banca} onChange={(e) => setA({ ...a, banca: e.target.value })} /></Campo>
        <Campo rotulo="Data"><Entrada type="date" value={a.data_prevista} onChange={(e) => setA({ ...a, data_prevista: e.target.value })} /></Campo>
        {!simulado && (
          <Campo rotulo="Repetir por quantas semanas" dica="1 = só esta data. Ex.: 8 cria um por semana, no mesmo dia, numerados.">
            <Entrada type="number" min={1} max={52} value={semanas} onChange={(e) => setSemanas(Math.max(1, Math.min(52, Math.floor(Number(e.target.value) || 1))))} />
          </Campo>
        )}
      </div>
      <Campo rotulo="Observação"><AreaTexto rows={2} value={a.observacao} onChange={(e) => setA({ ...a, observacao: e.target.value })} /></Campo>
      <div className="flex justify-end gap-2">
        <Botao onClick={aoCancelar}>Cancelar</Botao>
        <Botao type="submit" variante="primario">{simulado ? 'Salvar' : semanas > 1 ? `Agendar ${semanas} simulados` : 'Agendar'}</Botao>
      </div>
    </form>
  );
}

function FormAdiar({ s, aoFechar }: { s: Simulado; aoFechar: () => void }) {
  const [data, setData] = useState(s.data_prevista);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      try { await adiarSimulado(s.id, data); aoFechar(); } catch (x) { setErro(x instanceof Error ? x.message : 'Erro'); }
    }}>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo rotulo="Nova data"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
      <div className="flex justify-end gap-2"><Botao onClick={aoFechar}>Cancelar</Botao><Botao type="submit" variante="primario">Adiar</Botao></div>
    </form>
  );
}

function FormResultado({ s, itens, disciplinas, provas, regra, aoFechar }: {
  s: Simulado; itens: SimuladoItem[]; disciplinas: Disciplina[]; provas: ProvaConfig[]; regra: RegraPontuacao; aoFechar: () => void;
}) {
  const [data, setData] = useState(s.data_realizada ?? (s.data_prevista <= hojeIso() ? s.data_prevista : hojeIso()));
  const [obs, setObs] = useState(s.observacao);
  const [valores, setValores] = useState<Record<string, ItemResultado>>(() => Object.fromEntries(disciplinas.map((d) => {
    const i = itens.find((x) => x.disciplina_id === d.id);
    return [d.id, { disciplina_id: d.id, acertos: i?.acertos ?? 0, erros: i?.erros ?? 0, brancos: i?.brancos ?? 0 }];
  })));
  const [erro, setErro] = useState<string | null>(null);
  const num = (v: string) => (v === '' ? 0 : Math.max(0, Math.floor(Number(v))));
  const muda = (id: string, k: 'acertos' | 'erros' | 'brancos', v: string) => setValores((x) => ({ ...x, [id]: { ...x[id], [k]: num(v) } }));
  const grupos = [...provas.map((p) => ({ prova: p as ProvaConfig | null, discs: disciplinas.filter((d) => d.prova_config_id === p.id) })),
    { prova: null, discs: disciplinas.filter((d) => !provas.some((p) => p.id === d.prova_config_id)) }].filter((g) => g.discs.length);
  const totalGrupo = (ds: Disciplina[]) => ds.reduce((a, d) => {
    const v = valores[d.id];
    const t = v.acertos + v.erros + v.brancos;
    return { itens: a.itens + t, nota: a.nota + pontuacaoLiquida({ total: t, ...{ acertos: v.acertos, erros: v.erros, brancos: v.brancos } }, regra) };
  }, { itens: 0, nota: 0 });
  const geral = totalGrupo(disciplinas);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    try { await registrarResultado(s.id, data, Object.values(valores), obs); aoFechar(); } catch (x) { setErro(x instanceof Error ? x.message : 'Não foi possível salvar.'); }
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo rotulo="Data em que fez o simulado"><Entrada type="date" className="w-44" max={hojeIso()} value={data} onChange={(e) => setData(e.target.value)} /></Campo>
      <p className="text-xs text-suave">Preencha só as disciplinas que caíram no simulado. Certos, errados e em branco.</p>
      {grupos.map(({ prova, discs }) => {
        const t = totalGrupo(discs);
        return (
          <fieldset key={prova?.id ?? 'sem'} className="rounded-md border border-borda p-3">
            <legend className="px-1 text-sm font-medium">{prova?.nome ?? 'Sem prova definida'}</legend>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-suave"><th className="font-normal">Disciplina</th><th className="w-20 pl-2 font-normal">Certos</th><th className="w-20 pl-2 font-normal">Errados</th><th className="w-20 pl-2 font-normal">Branco</th></tr></thead>
              <tbody>
                {discs.map((d) => (
                  <tr key={d.id}>
                    <td className="py-1 pr-2">{d.nome}</td>
                    {(['acertos', 'erros', 'brancos'] as const).map((k) => (
                      <td key={k} className="py-1 pl-2">
                        <Entrada type="number" min={0} className="w-full px-2 py-1" aria-label={`${d.nome}: ${k === 'acertos' ? 'certos' : k === 'erros' ? 'errados' : 'em branco'}`}
                          value={valores[d.id][k] || ''} onChange={(e) => muda(d.id, k, e.target.value)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-right text-xs text-suave">{t.itens}{prova ? ` de ${prova.num_itens}` : ''} itens · nota <strong className="text-texto">{t.nota}</strong>{prova?.nota_minima != null ? ` (mínimo ${prova.nota_minima} na prova real)` : ''}</p>
          </fieldset>
        );
      })}
      <p className="text-right text-sm">Total: {geral.itens} itens · nota líquida <strong aria-label="Nota líquida total">{geral.nota}</strong></p>
      <Campo rotulo="Observações (tempo, cansaço, o que errou por desatenção…)"><AreaTexto rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
      <div className="flex justify-end gap-2"><Botao onClick={aoFechar}>Cancelar</Botao><Botao type="submit" variante="primario">Salvar resultado</Botao></div>
    </form>
  );
}
