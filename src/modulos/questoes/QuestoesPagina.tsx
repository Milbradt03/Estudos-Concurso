import { useLiveQuery } from 'dexie-react-hooks';
import { NotebookText, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AMOSTRA_MINIMA, agrupar, evolucaoSemanal, resumir, type Resumo } from '../../core/calculos/desempenho';
import { formatarData, hojeIso } from '../../core/calculos/datas';
import { db } from '../../core/dados/db';
import { disciplinasDoConcurso, topicosDoConcurso } from '../../core/dados/edital';
import { corrigirQuestoes, excluirQuestoes, lancarQuestoes, questoesDoConcurso, type EntradaQuestoes } from '../../core/dados/questoes';
import type { LancamentoQuestoes, RegraPontuacao } from '../../core/dados/tipos';
import { AreaTexto, Aviso, Botao, Campo, Card, cx, Entrada, Etiqueta, Modal, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { Colunas } from '../../ui/graficos';
import { SeletorAssunto } from '../../ui/SeletorAssunto';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import type { Assunto } from '../../ui/SeletorAssunto';
import { ModalAnotarErro } from '../erros/FormErro';

const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(0)}%`);

function corDesempenho(r: Resumo) {
  if (!r.amostraSuficiente || r.pctAcertos === null) return '';
  if (r.pctAcertos >= 80) return 'text-positivo';
  if (r.pctAcertos < 60) return 'text-negativo';
  return 'text-alerta';
}

export function QuestoesPagina() {
  const ativo = useConcursoAtivo();
  const [form, setForm] = useState<{ id: string | null; entrada: EntradaQuestoes } | null>(null);
  const [excluindo, setExcluindo] = useState<LancamentoQuestoes | null>(null);
  const [filtroDisc, setFiltroDisc] = useState('');
  const [ordemTopicos, setOrdemTopicos] = useState<'pior' | 'mais'>('pior');
  const [limite, setLimite] = useState(30);
  const [ultimoComErro, setUltimoComErro] = useState<(Assunto & { erros: number }) | null>(null);
  const [anotando, setAnotando] = useState<Assunto | null>(null);

  const dados = useLiveQuery(async () => {
    if (!ativo) return null;
    const [lista, disciplinas, topicos, banca] = await Promise.all([
      questoesDoConcurso(ativo.id), disciplinasDoConcurso(ativo.id), topicosDoConcurso(ativo.id), db.bancas.get(ativo.banca_id),
    ]);
    return { lista, disciplinas, topicos, banca };
  }, [ativo?.id]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) return (<><TituloPagina titulo="Questões" /><Vazio titulo="Selecione um concurso" /></>);

  const regra: RegraPontuacao = dados.banca?.regra_pontuacao ?? { acerto: 1, erro: 0, branco: 0 };
  const novo = (): EntradaQuestoes => ({
    concurso_id: ativo.id, disciplina_id: '', topico_id: null, banca: dados.banca?.nome ?? '', origem: '', data: hojeIso(),
    acertos: 0, erros: 0, brancos: 0, observacao: '',
  });
  const nomeDisc = new Map(dados.disciplinas.map((d) => [d.id, d.nome]));
  const topicoPorId = new Map(dados.topicos.map((t) => [t.id, t]));
  const geral = resumir(dados.lista, regra);
  const porDisc = agrupar(dados.lista, (q) => q.disciplina_id);
  const porTopico = agrupar(dados.lista.filter((q) => !filtroDisc || q.disciplina_id === filtroDisc), (q) => q.topico_id);
  const linhasTopicos = [...porTopico.entries()].filter(([id]) => topicoPorId.has(id))
    .map(([id, l]) => ({ topico: topicoPorId.get(id)!, r: resumir(l, regra) }))
    .sort((a, b) => ordemTopicos === 'mais' ? b.r.total - a.r.total
      : (Number(b.r.amostraSuficiente) - Number(a.r.amostraSuficiente)) || ((a.r.pctAcertos ?? 0) - (b.r.pctAcertos ?? 0)));
  const evolucao = evolucaoSemanal(dados.lista, regra).slice(-12);
  const historico = [...dados.lista].sort((a, b) => b.data.localeCompare(a.data) || b.criado_em.localeCompare(a.criado_em));

  return (
    <>
      <TituloPagina
        titulo="Questões"
        descricao={`${ativo.nome} · banca ${dados.banca?.nome ?? '—'} (${regra.erro < 0 ? 'um erro anula um acerto' : 'erro não desconta'})`}
        acoes={dados.disciplinas.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Botao onClick={() => setAnotando({ disciplina_id: '', topico_id: null })}><NotebookText size={16} /> Anotar erro</Botao>
            <Botao variante="primario" onClick={() => setForm({ id: null, entrada: novo() })}><Plus size={16} /> Lançar questões</Botao>
          </div>
        )}
      />
      {ultimoComErro && (
        <div className="mb-4"><Aviso tipo="info">
          <span className="flex flex-wrap items-center gap-2">
            Lançamento salvo com {ultimoComErro.erros} {ultimoComErro.erros === 1 ? 'erro' : 'erros'}. Anote agora as regras que você errou:
            <Botao className="py-1" onClick={() => { setAnotando(ultimoComErro); setUltimoComErro(null); }}><NotebookText size={15} /> Anotar no caderno de erros</Botao>
            <Botao variante="fantasma" className="py-1" onClick={() => setUltimoComErro(null)}>Agora não</Botao>
          </span>
        </Aviso></div>
      )}

      {!dados.disciplinas.length ? (
        <Vazio titulo="Cadastre o edital primeiro" texto="Os lançamentos são vinculados às disciplinas e tópicos do edital." acao={<Link to="/edital/importar"><Botao variante="primario">Importar edital</Botao></Link>} />
      ) : !dados.lista.length ? (
        <Vazio titulo="Nenhuma questão registrada" texto="Registre as baterias de questões que você resolver: o sistema calcula acertos, erros e aproveitamento por disciplina e tópico." acao={<Botao variante="primario" onClick={() => setForm({ id: null, entrada: novo() })}>Lançar questões</Botao>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Card><p className="text-sm text-suave">Questões resolvidas</p><p className="mt-1 text-2xl font-semibold tabular-nums">{geral.total}</p><p className="mt-1 text-xs text-suave">{geral.brancos} em branco</p></Card>
            <Card><p className="text-sm text-suave">Acertos</p><p className="mt-1 text-2xl font-semibold tabular-nums text-positivo">{pct(geral.pctAcertos)}</p><p className="mt-1 text-xs text-suave">{geral.acertos} questões</p></Card>
            <Card><p className="text-sm text-suave">Erros</p><p className="mt-1 text-2xl font-semibold tabular-nums text-negativo">{pct(geral.pctErros)}</p><p className="mt-1 text-xs text-suave">{geral.erros} questões</p></Card>
            <Card>
              <p className="text-sm text-suave">Aproveitamento líquido</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{pct(geral.aproveitamento)}</p>
              <p className="mt-1 text-xs text-suave">pontuação líquida ÷ máximo ({regra.erro < 0 ? 'acertos − erros' : 'só acertos'})</p>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-semibold">Aproveitamento por disciplina</h2>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Disciplina</th><th className="py-1 pl-3 text-right font-normal">Questões</th><th className="py-1 pl-3 text-right font-normal">Acertos</th><th className="py-1 pl-3 text-right font-normal">Líquido</th></tr></thead>
                <tbody>
                  {dados.disciplinas.map((d) => {
                    const r = resumir(porDisc.get(d.id) ?? [], regra);
                    return (
                      <tr key={d.id} className="border-t border-borda">
                        <td className="py-1.5 pr-2">{d.nome}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.total || '—'}</td>
                        <td className={cx('py-1.5 text-right tabular-nums', corDesempenho(r))}>{pct(r.pctAcertos)}{r.total > 0 && !r.amostraSuficiente && <span className="ml-1 text-xs text-suave">*</span>}</td>
                        <td className="py-1.5 text-right tabular-nums text-suave">{pct(r.aproveitamento)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-suave">* menos de {AMOSTRA_MINIMA} questões: poucos dados para avaliar. Cores: verde ≥ 80%, amarelo 60–79%, vermelho &lt; 60%.</p>
            </Card>

            <Card>
              <h2 className="font-semibold">Evolução semanal do percentual de acertos</h2>
              <p className="mb-4 text-xs text-suave">Semanas com questões registradas (até 12), escala de 0 a 100%. Passe o mouse para ver a quantidade.</p>
              <Colunas titulo="Percentual de acertos por semana" escalaMax={100} formatar={(v) => `${v.toFixed(0)}%`}
                itens={evolucao.map((e) => ({ chave: e.semana, rotulo: formatarData(e.semana).slice(0, 5), valor: e.resumo.pctAcertos ?? 0, dica: `Semana de ${formatarData(e.semana)}: ${pct(e.resumo.pctAcertos)} de acertos em ${e.resumo.total} questões` }))} />
            </Card>
          </div>

          <Card className="mt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Aproveitamento por tópico</h2>
              <div className="flex gap-2">
                <Selecao aria-label="Filtrar disciplina" className="w-auto" value={filtroDisc} onChange={(e) => setFiltroDisc(e.target.value)}>
                  <option value="">Todas as disciplinas</option>
                  {dados.disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
                </Selecao>
                <Selecao aria-label="Ordenar tópicos" className="w-auto" value={ordemTopicos} onChange={(e) => setOrdemTopicos(e.target.value as 'pior' | 'mais')}>
                  <option value="pior">Menor % de acertos</option>
                  <option value="mais">Mais questões</option>
                </Selecao>
              </div>
            </div>
            {linhasTopicos.length ? (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Tópico</th><th className="py-1 pl-3 text-right font-normal">Questões</th><th className="py-1 pl-3 text-right font-normal">Acertos</th><th className="py-1 pl-3 text-right font-normal">Erros</th><th className="hidden py-1 pl-3 text-right font-normal sm:table-cell">Líquido</th></tr></thead>
                <tbody>
                  {linhasTopicos.map(({ topico: t, r }) => (
                    <tr key={t.id} className="border-t border-borda">
                      <td className="py-1.5 pr-2">
                        <span className="mr-1 font-mono text-xs text-suave">{t.codigo}</span>{t.titulo}
                        <span className="ml-2 text-xs text-suave">{nomeDisc.get(t.disciplina_id)}</span>
                        {!r.amostraSuficiente && <span className="ml-2"><Etiqueta cor="neutro">poucos dados</Etiqueta></span>}
                      </td>
                      <td className="py-1.5 pl-3 text-right tabular-nums">{r.total}</td>
                      <td className={cx('py-1.5 pl-3 text-right tabular-nums', corDesempenho(r))}>{pct(r.pctAcertos)}</td>
                      <td className="py-1.5 pl-3 text-right tabular-nums text-suave">{pct(r.pctErros)}</td>
                      <td className="hidden py-1.5 pl-3 text-right tabular-nums text-suave sm:table-cell">{pct(r.aproveitamento)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-sm text-suave">Nenhum lançamento com tópico específico{filtroDisc ? ' nesta disciplina' : ''}.</p>}
          </Card>

          <Card className="mt-4">
            <h2 className="mb-2 font-semibold">Lançamentos</h2>
            <ul className="divide-y divide-borda">
              {historico.slice(0, limite).map((q) => {
                const t = q.topico_id ? topicoPorId.get(q.topico_id) : null;
                return (
                  <li key={q.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
                    <span className="w-20 shrink-0 tabular-nums text-suave">{formatarData(q.data)}</span>
                    <div className="min-w-[12rem] flex-1">
                      <p className="font-medium">{nomeDisc.get(q.disciplina_id) ?? '—'}</p>
                      <p className="text-xs text-suave">{t ? `${t.codigo} ${t.titulo}` : 'Vários tópicos'} · {[q.banca, q.origem].filter(Boolean).join(' · ')}</p>
                      {q.observacao && <p className="mt-1 text-xs italic text-suave">{q.observacao}</p>}
                    </div>
                    <span className="tabular-nums"><span className="text-positivo">{q.acertos}</span> / <span className="text-negativo">{q.erros}</span> / <span className="text-suave">{q.brancos}</span></span>
                    <span className="w-24 text-right font-semibold tabular-nums">{q.total} · {pct((q.acertos / q.total) * 100)}</span>
                    <Botao variante="fantasma" className="px-1.5 py-1" aria-label="Corrigir lançamento" onClick={() => setForm({ id: q.id, entrada: { ...q } })}><Pencil size={15} /></Botao>
                    <Botao variante="fantasma" className="px-1.5 py-1 text-negativo" aria-label="Excluir lançamento" onClick={() => setExcluindo(q)}><Trash2 size={15} /></Botao>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-suave">Acertos / erros / em branco.</p>
            {historico.length > limite && <Botao className="mt-3" onClick={() => setLimite((n) => n + 30)}>Mostrar mais</Botao>}
          </Card>
        </>
      )}

      <Modal aberto={!!form} titulo={form?.id ? 'Corrigir lançamento' : 'Lançar questões'} aoFechar={() => setForm(null)}>
        {form && (
          <FormQuestoes key={form.id ?? 'novo'} inicial={form.entrada} rotulo={form.id ? 'Salvar correção' : 'Lançar'} aoCancelar={() => setForm(null)}
            aoSalvar={async (e) => {
              if (form.id) await corrigirQuestoes(form.id, e);
              else {
                await lancarQuestoes(e);
                setUltimoComErro(e.erros > 0 ? { disciplina_id: e.disciplina_id, topico_id: e.topico_id, erros: e.erros } : null);
              }
              setForm(null);
            }} />
        )}
      </Modal>
      <ModalAnotarErro concursoId={ativo.id} assunto={anotando ?? undefined} aberto={!!anotando} aoFechar={() => setAnotando(null)} />
      <Modal aberto={!!excluindo} titulo="Excluir lançamento" aoFechar={() => setExcluindo(null)} largura="max-w-md">
        <p className="text-sm">Excluir este lançamento de {excluindo?.total} questões? Ele deixa de contar nas estatísticas; o registro continua no backup.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setExcluindo(null)}>Cancelar</Botao>
          <Botao variante="perigo" onClick={async () => { if (excluindo) await excluirQuestoes(excluindo.id); setExcluindo(null); }}>Excluir</Botao>
        </div>
      </Modal>
    </>
  );
}

function FormQuestoes({ inicial, rotulo, aoSalvar, aoCancelar }: {
  inicial: EntradaQuestoes; rotulo: string; aoSalvar: (e: EntradaQuestoes) => Promise<void>; aoCancelar: () => void;
}) {
  const [e, setE] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const origens = useLiveQuery(async () => [...new Set((await questoesDoConcurso(inicial.concurso_id)).map((q) => q.origem).filter(Boolean))].sort(), [inicial.concurso_id]);
  const muda = <K extends keyof EntradaQuestoes>(k: K, v: EntradaQuestoes[K]) => setE((x) => ({ ...x, [k]: v }));
  const num = (v: string) => (v === '' ? 0 : Math.max(0, Math.floor(Number(v))));
  const total = e.acertos + e.erros + e.brancos;

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro(null);
    if (!e.disciplina_id) return setErro('Selecione a disciplina.');
    try {
      await aoSalvar(e);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <SeletorAssunto concursoId={e.concurso_id} valor={e} topicoOpcional aoMudar={(a) => setE((x) => ({ ...x, ...a }))} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Banca"><Entrada value={e.banca} onChange={(x) => muda('banca', x.target.value)} /></Campo>
        <Campo rotulo="Origem" dica="Ex.: QConcursos, prova INSS 2016, livro">
          <Entrada list="origens-questoes" value={e.origem} onChange={(x) => muda('origem', x.target.value)} />
          <datalist id="origens-questoes">{origens?.map((o) => <option key={o} value={o} />)}</datalist>
        </Campo>
        <Campo rotulo="Data"><Entrada type="date" max={hojeIso()} value={e.data} onChange={(x) => muda('data', x.target.value)} /></Campo>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Campo rotulo="Acertos"><Entrada type="number" min={0} value={e.acertos || ''} onChange={(x) => muda('acertos', num(x.target.value))} /></Campo>
        <Campo rotulo="Erros"><Entrada type="number" min={0} value={e.erros || ''} onChange={(x) => muda('erros', num(x.target.value))} /></Campo>
        <Campo rotulo="Em branco"><Entrada type="number" min={0} value={e.brancos || ''} onChange={(x) => muda('brancos', num(x.target.value))} /></Campo>
        <div>
          <span className="mb-1 block text-sm font-medium">Total</span>
          <p className="py-2 text-lg font-semibold tabular-nums" aria-label="Total de questões">{total}</p>
        </div>
      </div>
      <Campo rotulo="Observações e dificuldades"><AreaTexto rows={2} value={e.observacao} onChange={(x) => muda('observacao', x.target.value)} /></Campo>
      <div className="flex justify-end gap-2">
        <Botao onClick={aoCancelar}>Cancelar</Botao>
        <Botao type="submit" variante="primario">{rotulo}</Botao>
      </div>
    </form>
  );
}
