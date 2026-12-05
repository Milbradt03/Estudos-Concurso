import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { formatarData, hojeIso } from '../../core/calculos/datas';
import { anotacoesDoConcurso, criarAnotacao, editarAnotacao, excluirAnotacao, normalizar, TIPOS_DIARIO, type EntradaDiario } from '../../core/dados/diario';
import { disciplinasDoConcurso, topicosDoConcurso } from '../../core/dados/edital';
import type { Diario } from '../../core/dados/tipos';
import { AreaTexto, Aviso, Botao, Campo, Card, Entrada, Etiqueta, Modal, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { SeletorAssunto } from '../../ui/SeletorAssunto';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';

const COR_TIPO: Record<Diario['tipo'], 'info' | 'positivo' | 'negativo' | 'alerta' | 'neutro'> = {
  aprendi: 'positivo', dificil: 'negativo', duvida: 'alerta', reforcar: 'alerta', simulado: 'info', revisao: 'info', outro: 'neutro',
};

export function DiarioPagina() {
  const ativo = useConcursoAtivo();
  const [form, setForm] = useState<{ id: string | null; e: EntradaDiario } | null>(null);
  const [excluindo, setExcluindo] = useState<Diario | null>(null);
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [disc, setDisc] = useState('');
  const [limite, setLimite] = useState(50);

  const dados = useLiveQuery(async () => {
    if (!ativo) return null;
    const [lista, disciplinas, topicos] = await Promise.all([anotacoesDoConcurso(ativo.id), disciplinasDoConcurso(ativo.id), topicosDoConcurso(ativo.id)]);
    return { lista, disciplinas, topicos };
  }, [ativo?.id]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) return (<><TituloPagina titulo="Diário de estudos" /><Vazio titulo="Selecione um concurso" /></>);

  const nova = (): EntradaDiario => ({ concurso_id: ativo.id, disciplina_id: null, topico_id: null, data: hojeIso(), tipo: 'aprendi', texto: '' });
  const nomeDisc = new Map(dados.disciplinas.map((d) => [d.id, d.nome]));
  const topicoPorId = new Map(dados.topicos.map((t) => [t.id, t]));
  const termo = normalizar(busca.trim());
  const filtradas = dados.lista.filter((a) => (!tipo || a.tipo === tipo) && (!disc || a.disciplina_id === disc)
    && (!termo || normalizar(`${a.texto} ${topicoPorId.get(a.topico_id ?? '')?.titulo ?? ''}`).includes(termo)));
  const porDia = new Map<string, Diario[]>();
  for (const a of filtradas.slice(0, limite)) porDia.set(a.data, [...(porDia.get(a.data) ?? []), a]);

  return (
    <>
      <TituloPagina titulo="Diário de estudos" descricao={`${ativo.nome} · o que aprendeu, dúvidas e o que precisa reforçar`}
        acoes={<Botao variante="primario" onClick={() => setForm({ id: null, e: nova() })}><Plus size={16} /> Nova anotação</Botao>} />

      {!dados.lista.length ? (
        <Vazio titulo="Diário vazio" texto="Anote o que aprendeu, o que achou difícil, dúvidas e o que precisa reforçar. Cada anotação pode ser ligada a uma disciplina e tópico do edital."
          acao={<Botao variante="primario" onClick={() => setForm({ id: null, e: nova() })}>Escrever a primeira</Botao>} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <div className="relative min-w-56 flex-1">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave" />
              <Entrada aria-label="Buscar no diário" placeholder="Buscar nas anotações" className="w-full pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            <Selecao aria-label="Filtrar tipo" className="w-auto" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">Todos os tipos</option>
              {Object.entries(TIPOS_DIARIO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Selecao>
            <Selecao aria-label="Filtrar disciplina" className="w-auto max-w-64" value={disc} onChange={(e) => setDisc(e.target.value)}>
              <option value="">Todas as disciplinas</option>
              {dados.disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </Selecao>
          </div>
          <p className="mb-3 text-xs text-suave">{filtradas.length} de {dados.lista.length} anotações</p>
          {!filtradas.length ? <Card><p className="text-sm text-suave">Nenhuma anotação com esses filtros.</p></Card> : (
            <div className="space-y-4">
              {[...porDia.entries()].map(([dia, lista]) => (
                <Card key={dia}>
                  <h2 className="mb-2 text-sm font-semibold text-suave">{formatarData(dia)}</h2>
                  <ul className="divide-y divide-borda">
                    {lista.map((a) => {
                      const t = a.topico_id ? topicoPorId.get(a.topico_id) : null;
                      return (
                        <li key={a.id} className="flex gap-3 py-3 text-sm">
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex flex-wrap items-center gap-2">
                              <Etiqueta cor={COR_TIPO[a.tipo]}>{TIPOS_DIARIO[a.tipo]}</Etiqueta>
                              {a.disciplina_id && <span className="text-xs text-suave">{nomeDisc.get(a.disciplina_id)}{t ? ` · ${t.codigo} ${t.titulo}` : ''}</span>}
                            </div>
                            <p className="whitespace-pre-wrap">{a.texto}</p>
                          </div>
                          <div className="flex shrink-0 items-start">
                            <Botao variante="fantasma" className="px-1.5 py-1" aria-label="Editar anotação" onClick={() => setForm({ id: a.id, e: { concurso_id: a.concurso_id, disciplina_id: a.disciplina_id, topico_id: a.topico_id, data: a.data, tipo: a.tipo, texto: a.texto } })}><Pencil size={15} /></Botao>
                            <Botao variante="fantasma" className="px-1.5 py-1 text-negativo" aria-label="Excluir anotação" onClick={() => setExcluindo(a)}><Trash2 size={15} /></Botao>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              ))}
              {filtradas.length > limite && <Botao onClick={() => setLimite((n) => n + 50)}>Mostrar mais</Botao>}
            </div>
          )}
        </>
      )}

      <Modal aberto={!!form} titulo={form?.id ? 'Editar anotação' : 'Nova anotação'} aoFechar={() => setForm(null)}>
        {form && <FormAnotacao key={form.id ?? 'nova'} inicial={form.e} aoCancelar={() => setForm(null)}
          aoSalvar={async (e) => { if (form.id) await editarAnotacao(form.id, e); else await criarAnotacao(e); setForm(null); }} />}
      </Modal>
      <Modal aberto={!!excluindo} titulo="Excluir anotação" aoFechar={() => setExcluindo(null)} largura="max-w-md">
        <p className="text-sm">Excluir esta anotação? Ela continua no backup.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setExcluindo(null)}>Cancelar</Botao>
          <Botao variante="perigo" onClick={async () => { if (excluindo) await excluirAnotacao(excluindo.id); setExcluindo(null); }}>Excluir</Botao>
        </div>
      </Modal>
    </>
  );
}

function FormAnotacao({ inicial, aoSalvar, aoCancelar }: { inicial: EntradaDiario; aoSalvar: (e: EntradaDiario) => Promise<void>; aoCancelar: () => void }) {
  const [e, setE] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro(null);
    try { await aoSalvar(e); } catch (x) { setErro(x instanceof Error ? x.message : 'Não foi possível salvar.'); }
  };
  return (
    <form onSubmit={enviar} className="space-y-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Data"><Entrada type="date" max={hojeIso()} value={e.data} onChange={(x) => setE({ ...e, data: x.target.value })} /></Campo>
        <Campo rotulo="Tipo"><Selecao value={e.tipo} onChange={(x) => setE({ ...e, tipo: x.target.value as Diario['tipo'] })}>
          {Object.entries(TIPOS_DIARIO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Selecao></Campo>
      </div>
      <SeletorAssunto concursoId={e.concurso_id} disciplinaOpcional topicoOpcional valor={{ disciplina_id: e.disciplina_id ?? '', topico_id: e.topico_id }}
        aoMudar={(a) => setE({ ...e, disciplina_id: a.disciplina_id || null, topico_id: a.topico_id })} />
      <Campo rotulo="Anotação"><AreaTexto rows={5} value={e.texto} onChange={(x) => setE({ ...e, texto: x.target.value })} /></Campo>
      <div className="flex justify-end gap-2"><Botao onClick={aoCancelar}>Cancelar</Botao><Botao type="submit" variante="primario">Salvar</Botao></div>
    </form>
  );
}
