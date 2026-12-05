import { useLiveQuery } from 'dexie-react-hooks';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AMOSTRA_INCIDENCIA, calcularIncidencia } from '../../core/calculos/incidencia';
import { disciplinasDoConcurso, topicosDoConcurso } from '../../core/dados/edital';
import { criarFonte, definirIncidencia, editarFonte, excluirFonte, fontesIncidencia, itensDoConcurso, type EntradaFonte } from '../../core/dados/incidencia';
import type { FonteIncidencia } from '../../core/dados/tipos';
import { Aviso, Botao, Campo, Card, cx, Entrada, Modal, Selecao } from '../../ui/componentes';
import { topicosEmArvore } from '../../ui/SeletorAssunto';

const fmtPct = (v: number) => `${v.toFixed(1).replace('.', ',')}%`;

export function IncidenciaAba({ concursoId, bancaPadrao }: { concursoId: string; bancaPadrao: string }) {
  const [fonteSel, setFonteSel] = useState('');
  const [form, setForm] = useState<{ id: string | null; f: EntradaFonte } | null>(null);
  const [excluindo, setExcluindo] = useState<FonteIncidencia | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const dados = useLiveQuery(async () => {
    const [fontes, itens, topicos, disciplinas] = await Promise.all([fontesIncidencia(), itensDoConcurso(concursoId), topicosDoConcurso(concursoId), disciplinasDoConcurso(concursoId)]);
    return { fontes, itens, topicos, disciplinas, resumo: calcularIncidencia(topicos, itens, fontes) };
  }, [concursoId]);
  if (!dados) return null;

  const fonte = dados.fontes.find((f) => f.id === fonteSel) ?? null;
  const itensFonte = dados.itens.filter((i) => i.fonte_id === fonteSel);
  const qtdDe = (topicoId: string) => itensFonte.find((i) => i.topico_id === topicoId)?.qtd_itens ?? 0;
  const usados = itensFonte.reduce((a, i) => a + i.qtd_itens, 0);
  const r = dados.resumo;
  const nova = (): EntradaFonte => ({ banca: bancaPadrao, orgao: '', cargo: '', ano: new Date().getFullYear() - 1, url: '', total_itens: 120 });

  const salvarQtd = async (topicoId: string, valor: string) => {
    setErro(null);
    const n = valor.trim() === '' ? 0 : Number(valor);
    try { await definirIncidencia(fonteSel, topicoId, n); } catch (e) { setErro(e instanceof Error ? e.message : 'Erro'); }
  };

  return (
    <div className="space-y-4">
      <Aviso tipo="info">
        A incidência vem só de provas anteriores que você cadastra e classifica aqui, item por item, com o link da fonte.
        O sistema não usa estatísticas prontas nem estimativas. Com menos de {AMOSTRA_INCIDENCIA} itens classificados, aparecem apenas as contagens, marcadas como dados insuficientes.
      </Aviso>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Provas anteriores (fontes)</h2>
          <Botao variante="primario" onClick={() => setForm({ id: null, f: nova() })}><Plus size={16} /> Cadastrar prova</Botao>
        </div>
        {!dados.fontes.length ? <p className="text-sm text-suave">Nenhuma prova cadastrada. Cadastre uma prova anterior da banca (com o link do caderno ou do gabarito) para classificar os itens por tópico.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Prova</th><th className="py-1 pl-3 text-right font-normal">Itens</th><th className="py-1 pl-3 text-right font-normal">Classificados neste concurso</th><th /></tr></thead>
            <tbody>
              {dados.fontes.map((f) => {
                const n = dados.itens.filter((i) => i.fonte_id === f.id).reduce((a, i) => a + i.qtd_itens, 0);
                return (
                  <tr key={f.id} className={cx('border-t border-borda', f.id === fonteSel && 'bg-borda/30')}>
                    <td className="py-2 pr-2">
                      <button type="button" className="text-left hover:underline" onClick={() => setFonteSel(f.id)}>{f.banca} · {f.orgao} {f.ano}{f.cargo ? ` · ${f.cargo}` : ''}</button>
                      {f.url && <a href={f.url} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-0.5 text-xs text-info hover:underline">fonte <ExternalLink size={11} /></a>}
                    </td>
                    <td className="py-2 pl-3 text-right tabular-nums">{f.total_itens}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">{n}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <Botao variante="fantasma" className="px-1.5 py-0.5" onClick={() => setFonteSel(f.id)}>Classificar</Botao>
                      <Botao variante="fantasma" className="px-1.5 py-0.5" aria-label="Editar prova" onClick={() => setForm({ id: f.id, f: { banca: f.banca, orgao: f.orgao, cargo: f.cargo, ano: f.ano, url: f.url, total_itens: f.total_itens } })}><Pencil size={14} /></Botao>
                      <Botao variante="fantasma" className="px-1.5 py-0.5 text-negativo" aria-label="Excluir prova" onClick={() => setExcluindo(f)}><Trash2 size={14} /></Botao>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {fonte && (
        <Card>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Classificar: {fonte.banca} · {fonte.orgao} {fonte.ano}</h2>
            <span className={cx('text-sm tabular-nums', usados > fonte.total_itens ? 'text-negativo' : 'text-suave')}>{usados} de {fonte.total_itens} itens classificados</span>
          </div>
          <p className="mb-3 text-xs text-suave">Informe quantos itens da prova cobram cada assunto do edital. Classifique no nível mais específico possível; os tópicos acima somam os subtópicos. Os valores são gravados ao sair do campo.</p>
          {erro && <div className="mb-3"><Aviso tipo="erro">{erro}</Aviso></div>}
          <div className="space-y-4">
            {dados.disciplinas.map((d) => (
              <details key={d.id} className="rounded-md border border-borda" open={dados.disciplinas.length <= 2}>
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium">{d.nome} <span className="text-xs font-normal text-suave">· {itensFonte.filter((i) => dados.topicos.find((t) => t.id === i.topico_id)?.disciplina_id === d.id).reduce((a, i) => a + i.qtd_itens, 0)} itens</span></summary>
                <ul className="divide-y divide-borda border-t border-borda">
                  {topicosEmArvore(dados.topicos, d.id).map((t) => (
                    <li key={`${fonteSel}-${t.id}`} className="flex items-center gap-2 px-3 py-1.5 text-sm" style={{ paddingLeft: `${0.75 + (t.nivel - 1) * 1.25}rem` }}>
                      <span className="min-w-0 flex-1"><span className="mr-1 font-mono text-xs text-suave">{t.codigo}</span>{t.titulo}</span>
                      <Entrada type="number" min={0} className="w-20 px-2 py-1 text-right" aria-label={`Itens de ${t.codigo} ${t.titulo}`} defaultValue={qtdDe(t.id) || ''}
                        onBlur={(e) => { if (Number(e.target.value || 0) !== qtdDe(t.id)) void salvarQtd(t.id, e.target.value); }} />
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">Incidência por disciplina</h2>
        <p className="mb-3 text-xs text-suave">{r.totalClassificado ? `Base: ${r.totalClassificado} itens classificados em ${r.fontes} ${r.fontes === 1 ? 'prova' : 'provas'}.` : 'Nenhum item classificado ainda.'} {r.totalClassificado > 0 && !r.suficiente && `Dados insuficientes para percentuais (mínimo ${AMOSTRA_INCIDENCIA} itens).`}</p>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-suave"><th className="py-1 font-normal">Disciplina</th><th className="py-1 pl-3 text-right font-normal">Itens</th><th className="py-1 pl-3 text-right font-normal">Provas</th><th className="py-1 pl-3 text-right font-normal">% dos itens</th></tr></thead>
          <tbody>
            {dados.disciplinas.map((d) => {
              const i = r.porDisciplina.get(d.id);
              return (
                <tr key={d.id} className="border-t border-borda">
                  <td className="py-1.5 pr-2">{d.nome}</td>
                  <td className="py-1.5 pl-3 text-right tabular-nums">{i?.itens ?? 0}</td>
                  <td className="py-1.5 pl-3 text-right tabular-nums">{i?.provas ?? 0}</td>
                  <td className="py-1.5 pl-3 text-right tabular-nums">{!r.totalClassificado ? '—' : i?.pct != null ? fmtPct(i.pct) : !r.suficiente ? <span className="text-xs text-suave">dados insuficientes</span> : '0%'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {r.suficiente && (
          <>
            <h3 className="mb-2 mt-5 text-sm font-medium">Assuntos mais cobrados</h3>
            <ol className="space-y-1 text-sm">
              {[...r.porTopico.entries()].map(([id, i]) => ({ t: dados.topicos.find((x) => x.id === id)!, i })).filter((x) => x.t && !dados.topicos.some((y) => y.parent_id === x.t.id))
                .sort((a, b) => b.i.itens - a.i.itens).slice(0, 10).map(({ t, i }) => (
                  <li key={t.id} className="flex gap-2"><span className="flex-1"><span className="mr-1 font-mono text-xs text-suave">{t.codigo}</span>{t.titulo}</span><span className="tabular-nums text-suave">{i.itens} itens · {i.provas} {i.provas === 1 ? 'prova' : 'provas'} · {fmtPct(i.pct!)}</span></li>
                ))}
            </ol>
          </>
        )}
      </Card>

      <Modal aberto={!!form} titulo={form?.id ? 'Editar prova' : 'Cadastrar prova anterior'} aoFechar={() => setForm(null)} largura="max-w-lg">
        {form && <FormFonte inicial={form.f} aoCancelar={() => setForm(null)} aoSalvar={async (f) => {
          if (form.id) await editarFonte(form.id, f);
          else setFonteSel((await criarFonte(f)).id);
          setForm(null);
        }} />}
      </Modal>
      <Modal aberto={!!excluindo} titulo="Excluir prova" aoFechar={() => setExcluindo(null)} largura="max-w-md">
        <p className="text-sm">Excluir a prova e todas as classificações dela? O registro continua no backup.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setExcluindo(null)}>Cancelar</Botao>
          <Botao variante="perigo" onClick={async () => { if (excluindo) { await excluirFonte(excluindo.id); if (fonteSel === excluindo.id) setFonteSel(''); } setExcluindo(null); }}>Excluir</Botao>
        </div>
      </Modal>
    </div>
  );
}

function FormFonte({ inicial, aoSalvar, aoCancelar }: { inicial: EntradaFonte; aoSalvar: (f: EntradaFonte) => Promise<void>; aoCancelar: () => void }) {
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    try { await aoSalvar(f); } catch (x) { setErro(x instanceof Error ? x.message : 'Erro'); }
  };
  return (
    <form onSubmit={enviar} className="space-y-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Banca"><Selecao value={f.banca} onChange={(e) => setF({ ...f, banca: e.target.value })}>
          {['CEBRASPE', 'FGV', 'FCC', 'CESGRANRIO', 'VUNESP'].concat([f.banca]).filter((v, i, a) => v && a.indexOf(v) === i).map((b) => <option key={b}>{b}</option>)}
        </Selecao></Campo>
        <Campo rotulo="Órgão"><Entrada value={f.orgao} placeholder="INSS" onChange={(e) => setF({ ...f, orgao: e.target.value })} /></Campo>
        <Campo rotulo="Cargo"><Entrada value={f.cargo} placeholder="Técnico do Seguro Social" onChange={(e) => setF({ ...f, cargo: e.target.value })} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Ano"><Entrada type="number" value={f.ano} onChange={(e) => setF({ ...f, ano: Math.floor(Number(e.target.value)) })} /></Campo>
          <Campo rotulo="Total de itens"><Entrada type="number" min={1} value={f.total_itens} onChange={(e) => setF({ ...f, total_itens: Math.floor(Number(e.target.value)) })} /></Campo>
        </div>
      </div>
      <Campo rotulo="Link da fonte (caderno de prova ou gabarito)" dica="Ex.: página da banca com o caderno e o gabarito definitivo."><Entrada type="url" value={f.url} placeholder="https://" onChange={(e) => setF({ ...f, url: e.target.value })} /></Campo>
      <div className="flex justify-end gap-2"><Botao onClick={aoCancelar}>Cancelar</Botao><Botao type="submit" variante="primario">Salvar</Botao></div>
    </form>
  );
}
