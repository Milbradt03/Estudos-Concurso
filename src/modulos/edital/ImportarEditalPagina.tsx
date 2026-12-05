import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, FileUp, IndentDecrease, IndentIncrease, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../../core/dados/db';
import { disciplinasDoConcurso, salvarConteudoProgramatico } from '../../core/dados/edital';
import { ativos } from '../../core/dados/repositorio';
import { interpretarEdital, type ResultadoExtracao } from '../../core/edital/parser';
import { Aviso, AreaTexto, Botao, Card, Entrada, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import {
  novaDisciplina, novaLinha, paraArvore, paraConferencia, type DisciplinaConferencia, type LinhaConferencia, type SecaoConferencia,
} from './conferencia';

type Etapa = { tipo: 'escolher' } | { tipo: 'lendo' } | { tipo: 'conferir' };

export function ImportarEditalPagina() {
  const ativo = useConcursoAtivo();
  const navegar = useNavigate();
  const entrada = useRef<HTMLInputElement>(null);
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'escolher' });
  const [erro, setErro] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<{ nome: string; bytes: Uint8Array } | null>(null);
  const [textoCompleto, setTextoCompleto] = useState('');
  const [trecho, setTrecho] = useState('');
  const [resultado, setResultado] = useState<ResultadoExtracao | null>(null);
  const [secoes, setSecoes] = useState<SecaoConferencia[]>([]);
  const [modo, setModo] = useState<'adicionar' | 'substituir'>('substituir');
  const [salvando, setSalvando] = useState(false);

  const dados = useLiveQuery(async () => {
    if (!ativo) return null;
    const provas = ativos(await db.provas_config.where('concurso_id').equals(ativo.id).toArray()).sort((a, b) => a.ordem - b.ordem);
    const existentes = (await disciplinasDoConcurso(ativo.id)).length;
    return { provas, existentes };
  }, [ativo?.id]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) {
    return <Vazio titulo="Selecione um concurso" texto="A importação grava o conteúdo no concurso selecionado no topo da tela." />;
  }

  const interpretar = (texto: string) => {
    const r = interpretarEdital(texto);
    setResultado(r);
    setSecoes(paraConferencia(r, dados.provas));
    return r;
  };

  const aoEscolher = async (f: File | undefined) => {
    if (!f) return;
    setErro(null);
    setEtapa({ tipo: 'lendo' });
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { extrairTextoDoArquivo } = await import('../../core/edital/pdfNavegador');
      const texto = await extrairTextoDoArquivo(bytes);
      if (texto.replace(/\s/g, '').length < 200) {
        throw new Error('O PDF quase não tem texto selecionável (pode ser digitalizado como imagem). Cole o conteúdo programático manualmente.');
      }
      setArquivo({ nome: f.name, bytes });
      setTextoCompleto(texto);
      const r = interpretar(texto);
      setTrecho(r.trechoUsado);
      setEtapa({ tipo: 'conferir' });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível ler o PDF.');
      setEtapa({ tipo: 'escolher' });
    } finally {
      if (entrada.current) entrada.current.value = '';
    }
  };

  const usarTextoColado = () => {
    const r = interpretar(trecho);
    setTextoCompleto(trecho);
    setTrecho(r.trechoUsado || trecho);
    setEtapa({ tipo: 'conferir' });
  };

  const mudaSecao = (i: number, f: (s: SecaoConferencia) => SecaoConferencia) => setSecoes((ss) => ss.map((s, j) => (j === i ? f(s) : s)));
  const mudaDisc = (i: number, k: number, f: (d: DisciplinaConferencia) => DisciplinaConferencia) =>
    mudaSecao(i, (s) => ({ ...s, disciplinas: s.disciplinas.map((d, j) => (j === k ? f(d) : d)) }));
  const mudaLinha = (i: number, k: number, n: number, mud: Partial<LinhaConferencia>) =>
    mudaDisc(i, k, (d) => ({ ...d, linhas: d.linhas.map((l, j) => (j === n ? { ...l, ...mud } : l)) }));

  const totalDisciplinas = secoes.reduce((a, s) => a + s.disciplinas.length, 0);
  const totalTopicos = secoes.reduce((a, s) => a + s.disciplinas.reduce((b, d) => b + d.linhas.filter((l) => l.titulo.trim()).length, 0), 0);

  const salvar = async () => {
    setErro(null);
    setSalvando(true);
    try {
      const disciplinas = secoes.flatMap((s) =>
        s.disciplinas.map((d) => ({ nome: d.nome, prova_config_id: s.prova_config_id, topicos: paraArvore(d.linhas) })),
      );
      await salvarConteudoProgramatico(
        ativo.id,
        disciplinas,
        dados.existentes ? modo : 'adicionar',
        arquivo ? { nome_arquivo: arquivo.nome, bytes: arquivo.bytes, texto_extraido: textoCompleto } : undefined,
      );
      navegar('/edital');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <TituloPagina
        titulo="Importar edital"
        descricao={`Concurso: ${ativo.nome}${ativo.cargo ? ` – ${ativo.cargo}` : ''}`}
        acoes={<Link to="/edital"><Botao><ArrowLeft size={16} /> Voltar</Botao></Link>}
      />
      {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}

      {etapa.tipo !== 'conferir' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="font-semibold">1. Enviar o PDF do edital</h2>
            <p className="mt-1 text-sm text-suave">
              O arquivo é lido neste aparelho, sem envio para a internet. O sistema localiza o conteúdo programático,
              separa disciplinas, tópicos e subtópicos e mostra tudo para você conferir antes de salvar.
            </p>
            <Botao variante="primario" className="mt-4" disabled={etapa.tipo === 'lendo'} onClick={() => entrada.current?.click()}>
              <FileUp size={16} /> {etapa.tipo === 'lendo' ? 'Lendo o PDF…' : 'Escolher PDF'}
            </Botao>
            <input ref={entrada} type="file" accept="application/pdf,.pdf" className="hidden" aria-label="Arquivo PDF do edital" onChange={(e) => aoEscolher(e.target.files?.[0])} />
          </Card>
          <Card>
            <h2 className="font-semibold">Ou colar o texto</h2>
            <p className="mt-1 text-sm text-suave">Útil para editais digitalizados ou quando quiser importar só uma parte.</p>
            <AreaTexto className="mt-3 font-mono text-xs" rows={6} aria-label="Texto do conteúdo programático" value={trecho} onChange={(e) => setTrecho(e.target.value)} placeholder="LÍNGUA PORTUGUESA: 1 Compreensão e interpretação de textos. 2 ..." />
            <Botao className="mt-3" disabled={!trecho.trim()} onClick={usarTextoColado}>Interpretar texto</Botao>
          </Card>
        </div>
      )}

      {etapa.tipo === 'conferir' && resultado && (
        <div className="space-y-4">
          <Aviso tipo={resultado.avisos.length ? 'alerta' : 'sucesso'}>
            <p>
              Encontrei <strong>{totalDisciplinas} disciplinas</strong> e <strong>{totalTopicos} tópicos e subtópicos</strong>
              {arquivo ? ` em ${arquivo.nome}` : ''}. Confira, corrija o que for preciso e salve.
            </p>
            {resultado.avisos.length > 0 && (
              <ul className="mt-2 list-disc pl-5">
                {resultado.avisos.map((a) => <li key={a}>{a}</li>)}
              </ul>
            )}
          </Aviso>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Card className="xl:sticky xl:top-0 xl:self-start">
              <h2 className="font-semibold">Texto original do conteúdo programático</h2>
              <p className="mt-1 text-xs text-suave">Se algo saiu errado, corrija aqui e clique em reinterpretar (descarta as edições ao lado).</p>
              <AreaTexto className="mt-3 h-[55vh] font-mono text-xs" aria-label="Texto original" value={trecho} onChange={(e) => setTrecho(e.target.value)} />
              <Botao className="mt-3" onClick={() => interpretar(trecho)}><RefreshCw size={16} /> Reinterpretar</Botao>
            </Card>

            <div className="space-y-4">
              {secoes.map((s, i) => (
                <Card key={s.chave}>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <h2 className="text-lg font-semibold">{s.nome}</h2>
                    <label className="text-sm">
                      <span className="mr-2 text-suave">Prova:</span>
                      <Selecao className="w-auto" aria-label={`Prova de ${s.nome}`} value={s.prova_config_id ?? ''} onChange={(e) => mudaSecao(i, (x) => ({ ...x, prova_config_id: e.target.value || null }))}>
                        <option value="">Sem prova</option>
                        {dados.provas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                      </Selecao>
                    </label>
                  </div>
                  <div className="mt-4 space-y-5">
                    {s.disciplinas.map((d, k) => (
                      <div key={d.chave} className="rounded-lg border border-borda p-3">
                        <div className="flex gap-2">
                          <Entrada aria-label="Nome da disciplina" className="font-medium" value={d.nome} onChange={(e) => mudaDisc(i, k, (x) => ({ ...x, nome: e.target.value }))} />
                          <Botao variante="fantasma" className="px-2 text-negativo" aria-label={`Remover disciplina ${d.nome}`} onClick={() => mudaSecao(i, (x) => ({ ...x, disciplinas: x.disciplinas.filter((_, j) => j !== k) }))}>
                            <Trash2 size={16} />
                          </Botao>
                        </div>
                        <ul className="mt-3 space-y-1.5">
                          {d.linhas.map((l, n) => (
                            <li key={l.chave} className="flex items-start gap-1.5" style={{ paddingLeft: (l.nivel - 1) * 20 }}>
                              <Entrada aria-label="Numeração" className="w-16 shrink-0 px-2 font-mono text-xs" value={l.codigo} onChange={(e) => mudaLinha(i, k, n, { codigo: e.target.value })} />
                              <AreaTexto aria-label="Texto do tópico" rows={l.titulo.length > 90 ? 2 : 1} className="min-h-0 py-1.5 text-sm" value={l.titulo} onChange={(e) => mudaLinha(i, k, n, { titulo: e.target.value })} />
                              <Botao variante="fantasma" className="px-1.5" title="Diminuir nível" aria-label="Diminuir nível" disabled={l.nivel === 1} onClick={() => mudaLinha(i, k, n, { nivel: l.nivel - 1 })}><IndentDecrease size={15} /></Botao>
                              <Botao variante="fantasma" className="px-1.5" title="Aumentar nível" aria-label="Aumentar nível" disabled={n === 0 || l.nivel > d.linhas[n - 1].nivel} onClick={() => mudaLinha(i, k, n, { nivel: l.nivel + 1 })}><IndentIncrease size={15} /></Botao>
                              <Botao variante="fantasma" className="px-1.5" title="Inserir tópico abaixo" aria-label="Inserir tópico abaixo" onClick={() => mudaDisc(i, k, (x) => ({ ...x, linhas: [...x.linhas.slice(0, n + 1), novaLinha(l.nivel), ...x.linhas.slice(n + 1)] }))}><Plus size={15} /></Botao>
                              <Botao variante="fantasma" className="px-1.5 text-negativo" title="Remover tópico" aria-label="Remover tópico" onClick={() => mudaDisc(i, k, (x) => ({ ...x, linhas: x.linhas.filter((_, j) => j !== n) }))}><Trash2 size={15} /></Botao>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    <Botao onClick={() => mudaSecao(i, (x) => ({ ...x, disciplinas: [...x.disciplinas, novaDisciplina()] }))}><Plus size={16} /> Adicionar disciplina</Botao>
                  </div>
                </Card>
              ))}

              <Card>
                {dados.existentes > 0 && (
                  <fieldset className="mb-4 space-y-2 text-sm">
                    <legend className="mb-1 font-medium">Este concurso já tem {dados.existentes} disciplinas cadastradas.</legend>
                    <label className="flex gap-2"><input type="radio" name="modo" checked={modo === 'substituir'} onChange={() => setModo('substituir')} /> Substituir o conteúdo atual (o anterior fica guardado no backup)</label>
                    <label className="flex gap-2"><input type="radio" name="modo" checked={modo === 'adicionar'} onChange={() => setModo('adicionar')} /> Adicionar ao conteúdo atual</label>
                  </fieldset>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Botao onClick={() => { setEtapa({ tipo: 'escolher' }); setResultado(null); }}>Recomeçar</Botao>
                  <Botao variante="primario" disabled={salvando || !totalTopicos} onClick={salvar}>
                    {salvando ? 'Salvando…' : `Salvar ${totalDisciplinas} disciplinas e ${totalTopicos} tópicos`}
                  </Botao>
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

