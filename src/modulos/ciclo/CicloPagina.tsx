import { ArrowDown, ArrowUp, Check, ChevronLeft, Pencil, Play, Plus, RotateCcw, SkipForward, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ajustarTempoBloco, aplicarCicloSugerido, avancarBloco, blocosSugeridos, irParaBloco, ITENS_PROVA_INSS_2022, reiniciarCiclo,
  salvarCiclo, segueSugestao, voltarBloco,
} from '../../core/dados/ciclo';
import { novoId } from '../../core/dados/repositorio';
import { iniciarSessao } from '../../core/dados/sessoes';
import type { BlocoCiclo, Disciplina } from '../../core/dados/tipos';
import { duracaoTotalMin, formatarMinutos, lerDuracao, minutosPorDisciplina } from '../../core/calculos/ciclo';
import { formatarHoras } from '../../core/calculos/progresso';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { AreaTexto, Aviso, Botao, Campo, Card, cx, Entrada, Modal, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { useCiclo } from './useCiclo';
import { SeletorAssunto, type Assunto } from '../../ui/SeletorAssunto';
import { normalizarTexto } from '../../core/calculos/incidenciaReferencia';

type DadosCiclo = NonNullable<ReturnType<typeof useCiclo>>;

function useExecutar() {
  const [erro, setErro] = useState<string | null>(null);
  const executar = async (f: () => Promise<unknown>) => {
    setErro(null);
    try { await f(); } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível concluir.'); }
  };
  return { erro, executar };
}

/** Bloco atual do ciclo: onde parou, quanto falta e o que vem depois. Usado na página e no painel. */
export function BlocoAtual({ dados, compacto }: { dados: DadosCiclo; compacto?: boolean }) {
  const { ciclo, progresso, aberta, nomeDisciplina } = dados;
  const { erro, executar } = useExecutar();
  if (!ciclo || !progresso) return null;
  const b = ciclo.blocos[ciclo.posicao];
  const prox = ciclo.blocos[(ciclo.posicao + 1) % ciclo.blocos.length];
  const rodandoAqui = aberta && aberta.sessao.disciplina_id === b.disciplina_id;
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-suave">Bloco {ciclo.posicao + 1} de {ciclo.blocos.length} · volta {ciclo.voltas + 1}</p>
          <p className={cx('font-semibold', compacto ? 'text-lg' : 'text-2xl')}>{nomeDisciplina(b.disciplina_id)}</p>
          {b.observacao && <p className="text-sm text-alerta">{b.observacao}</p>}
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold tabular-nums">{formatarHoras(progresso.segundos) || '0min'} <span className="text-base font-normal text-suave">de {formatarMinutos(b.minutos)}</span></p>
          <p className={cx('text-xs', progresso.cumprido ? 'font-medium text-positivo' : 'text-suave')}>
            {progresso.cumprido ? 'Bloco cumprido: pode avançar' : `Faltam ${formatarHoras(progresso.faltam)}`}
          </p>
        </div>
      </div>
      <BarraProgresso valor={progresso.pct} rotulo={`Progresso do bloco ${ciclo.posicao + 1}`} className="mt-3" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!aberta && (
          <IniciarNoCiclo concursoId={ciclo.concurso_id} bloco={b} nomeDisciplina={nomeDisciplina} destaque={!progresso.cumprido} />
        )}
        {rodandoAqui && <Link to="/cronometro"><Botao>Cronômetro em andamento</Botao></Link>}
        <Botao variante={progresso.cumprido ? 'primario' : 'secundario'} onClick={() => executar(() => avancarBloco(ciclo.id))}>
          {progresso.cumprido ? <><Check size={16} /> Concluir e ir para o próximo</> : <><SkipForward size={16} /> Pular para o próximo</>}
        </Botao>
        {!compacto && <AjusteTempo cicloId={ciclo.id} />}
        {compacto && <Link className="text-xs text-info underline" to="/ciclo">ver o ciclo</Link>}
      </div>
      <p className="mt-2 text-xs text-suave">Depois: <strong className="text-texto">{nomeDisciplina(prox.disciplina_id)}</strong> ({formatarMinutos(prox.minutos)}{prox.observacao ? ` · ${prox.observacao}` : ''})</p>
      {erro && <div className="mt-2"><Aviso tipo="erro">{erro}</Aviso></div>}
    </div>
  );
}

/** Antes de iniciar o cronômetro pelo ciclo, pergunta o tópico e a observação (a mesma escolha da tela Cronômetro). */
function IniciarNoCiclo({ concursoId, bloco, nomeDisciplina, destaque }: {
  concursoId: string; bloco: BlocoCiclo; nomeDisciplina: (id: string) => string; destaque: boolean;
}) {
  const navegar = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [assunto, setAssunto] = useState<Assunto>({ disciplina_id: bloco.disciplina_id, topico_id: null });
  const [observacao, setObservacao] = useState('');
  const { erro, executar } = useExecutar();
  const abrir = () => { setAssunto({ disciplina_id: bloco.disciplina_id, topico_id: null }); setObservacao(''); setAberto(true); };
  const outra = assunto.disciplina_id !== '' && assunto.disciplina_id !== bloco.disciplina_id;
  return (
    <>
      <Botao variante={destaque ? 'primario' : 'secundario'} onClick={abrir}><Play size={16} /> Iniciar cronômetro</Botao>
      <Modal aberto={aberto} titulo="O que você vai estudar agora?" aoFechar={() => setAberto(false)}>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void executar(async () => { await iniciarSessao({ concurso_id: concursoId, ...assunto }, observacao); setAberto(false); navegar('/cronometro'); }); }}>
          <SeletorAssunto concursoId={concursoId} valor={assunto} aoMudar={setAssunto} />
          {outra && <Aviso tipo="alerta">O bloco atual do ciclo é {nomeDisciplina(bloco.disciplina_id)}. Com outra disciplina, a sessão conta nas horas estudadas, mas não no ciclo.</Aviso>}
          <Campo rotulo="Observação (opcional)"><AreaTexto rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} /></Campo>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <div className="flex justify-end gap-2">
            <Botao type="button" onClick={() => setAberto(false)}>Cancelar</Botao>
            <Botao type="submit" variante="primario"><Play size={16} /> Iniciar</Botao>
          </div>
        </form>
      </Modal>
    </>
  );
}

function AjusteTempo({ cicloId }: { cicloId: string }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const minutos = lerDuracao(texto);
  const lancar = async () => {
    setErro(null);
    if (minutos === null || minutos === 0) { setErro('Informe o tempo em horas e minutos, por exemplo 01:24.'); return; }
    try {
      await ajustarTempoBloco(cicloId, minutos);
      setAberto(false);
      setTexto('');
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível lançar.'); }
  };
  return (
    <>
      <Botao variante="fantasma" onClick={() => setAberto(true)}>Lançar tempo sem cronômetro</Botao>
      <Modal aberto={aberto} titulo="Lançar tempo no bloco atual" aoFechar={() => setAberto(false)} largura="max-w-md">
        <p className="mb-3 text-sm text-suave">Conta só para o ciclo e não entra nas horas estudadas. Para registrar também nas horas, use “Registrar estudo” no painel (sessão manual). Para descontar, comece com “-” (ex.: -0:15).</p>
        {erro && <div className="mb-3"><Aviso tipo="erro">{erro}</Aviso></div>}
        <form onSubmit={(e) => { e.preventDefault(); void lancar(); }}>
          <Campo rotulo="Tempo (horas:minutos)" dica={texto.trim() ? (minutos === null ? 'Use horas:minutos, por exemplo 01:24 ou 0:45.' : `${minutos < 0 ? 'Descontar' : 'Lançar'} ${formatarMinutos(Math.abs(minutos))} (${Math.abs(minutos)} min)`) : 'Ex.: 01:24 = 1 hora e 24 minutos. Também vale 1h24 ou só os minutos (90).'}>
            <Entrada inputMode="numeric" autoComplete="off" placeholder="00:00" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </Campo>
          <div className="mt-4 flex justify-end gap-2">
            <Botao onClick={() => setAberto(false)}>Cancelar</Botao>
            <Botao type="submit" variante="primario">Lançar</Botao>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function CicloPagina() {
  const ativo = useConcursoAtivo();
  const dados = useCiclo(ativo?.id);
  const [editando, setEditando] = useState(false);
  const { erro, executar } = useExecutar();

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) return <><TituloPagina titulo="Ciclo de estudos" /><Vazio titulo="Selecione um concurso" texto="O ciclo é montado com as disciplinas do concurso selecionado no topo da tela." /></>;
  const { ciclo, disciplinas, nomeDisciplina } = dados;

  if (!disciplinas.length) {
    return <><TituloPagina titulo="Ciclo de estudos" /><Vazio titulo="Cadastre o edital primeiro" texto="O ciclo usa as disciplinas do edital." acao={<Link to="/edital/importar"><Botao variante="primario">Importar edital</Botao></Link>} /></>;
  }

  if (!ciclo) {
    const sugeridos = blocosSugeridos(disciplinas);
    return (
      <>
        <TituloPagina titulo="Ciclo de estudos" descricao="Em vez de dias fixos, você segue uma sequência de blocos e retoma sempre de onde parou." />
        {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}
        <Vazio
          titulo="Monte o seu ciclo"
          texto={sugeridos.length ? `Comece pelo ciclo sugerido para o INSS (${sugeridos.length} blocos, ${formatarMinutos(duracaoTotalMin({ blocos: sugeridos }))}) e ajuste depois, ou monte do zero.` : 'Escolha as disciplinas e a duração de cada bloco.'}
          acao={
            <div className="flex flex-wrap justify-center gap-2">
              {sugeridos.length > 0 && <Botao variante="primario" onClick={() => executar(() => salvarCiclo(ativo.id, sugeridos))}>Usar o ciclo sugerido</Botao>}
              <Botao onClick={() => setEditando(true)}>Montar do zero</Botao>
            </div>
          }
        />
        <EditorCiclo aberto={editando} fechar={() => setEditando(false)} concursoId={ativo.id} disciplinas={disciplinas} inicial={[]} />
      </>
    );
  }

  const total = duracaoTotalMin(ciclo);
  return (
    <>
      <TituloPagina
        titulo="Ciclo de estudos"
        descricao="Siga a sequência. Ao terminar o último bloco, o ciclo recomeça do primeiro."
        acoes={<Botao onClick={() => setEditando(true)}><Pencil size={16} /> Editar ciclo</Botao>}
      />
      {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}

      <Card className="border-info/50">
        <p className="mb-2 text-sm font-medium text-info">Onde você parou</p>
        <BlocoAtual dados={dados} />
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Sequência do ciclo</h2>
            <div className="flex gap-2">
              <Botao className="py-1 text-xs" onClick={() => executar(() => voltarBloco(ciclo.id))} disabled={ciclo.posicao === 0 && ciclo.voltas === 0}><ChevronLeft size={14} /> Voltar um bloco</Botao>
              <Botao className="py-1 text-xs" onClick={() => executar(() => reiniciarCiclo(ciclo.id))}><RotateCcw size={14} /> Recomeçar</Botao>
            </div>
          </div>
          <ol className="divide-y divide-borda">
            {ciclo.blocos.map((b, i) => {
              const estado = i < ciclo.posicao ? 'feito' : i === ciclo.posicao ? 'atual' : 'depois';
              return (
                <li key={b.id} aria-current={estado === 'atual' ? 'step' : undefined}
                  className={cx('flex items-center gap-3 px-2 py-2 text-sm', estado === 'atual' && 'rounded-lg bg-info/10', estado === 'feito' && 'text-suave')}>
                  <span className={cx('grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold',
                    estado === 'feito' ? 'bg-positivo/20 text-positivo' : estado === 'atual' ? 'bg-info text-white dark:text-gray-950' : 'bg-borda text-suave')}>
                    {estado === 'feito' ? <Check size={14} aria-label="feito" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx(estado === 'atual' && 'font-semibold')}>{nomeDisciplina(b.disciplina_id)}</span>
                    {b.observacao && <span className="ml-2 text-xs text-alerta">{b.observacao}</span>}
                    {estado === 'atual' && <span className="ml-2 text-xs font-medium text-info">você está aqui</span>}
                  </span>
                  <span className="tabular-nums text-suave">{formatarMinutos(b.minutos)}</span>
                  {estado !== 'atual' && (
                    <Botao variante="fantasma" className="px-2 py-0.5 text-xs" aria-label={`Ir para o bloco ${i + 1}`} onClick={() => executar(() => irParaBloco(ciclo.id, i))}>ir</Botao>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-xs text-suave">Os blocos com ✓ já foram feitos nesta volta. O tempo conta pelas sessões do cronômetro (ou lançadas à mão) da disciplina do bloco atual.</p>
        </Card>
        <Card>
          <h2 className="font-semibold">Resumo</h2>
          <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-suave">Duração do ciclo</dt><dd className="text-xl font-semibold">{formatarMinutos(total)}</dd></div>
            <div><dt className="text-suave">Voltas completas</dt><dd className="text-xl font-semibold">{ciclo.voltas}</dd></div>
          </dl>
          <h3 className="mt-4 mb-2 text-sm text-suave">Tempo por disciplina em cada volta</h3>
          <ul className="space-y-2 text-sm">
            {minutosPorDisciplina(ciclo).map((d) => (
              <li key={d.disciplina_id}>
                <div className="flex justify-between gap-2"><span className="truncate">{nomeDisciplina(d.disciplina_id)}</span><span className="shrink-0 whitespace-nowrap tabular-nums text-suave">{formatarMinutos(d.minutos)} · {((d.minutos / total) * 100).toFixed(0)}%</span></div>
                <BarraProgresso valor={(d.minutos / total) * 100} rotulo={`Parte de ${nomeDisciplina(d.disciplina_id)}`} className="mt-1 h-1.5" />
              </li>
            ))}
          </ul>
          <DistribuicaoSugerida concursoId={ativo.id} disciplinas={disciplinas} blocos={ciclo.blocos} executar={executar} />
        </Card>
      </div>

      <EditorCiclo aberto={editando} fechar={() => setEditando(false)} concursoId={ativo.id} disciplinas={disciplinas} inicial={ciclo.blocos} />
    </>
  );
}

/** Mostra o peso de cada matéria na última prova e oferece trocar o ciclo pela distribuição sugerida. */
function DistribuicaoSugerida({ concursoId, disciplinas, blocos, executar }: {
  concursoId: string; disciplinas: Disciplina[]; blocos: BlocoCiclo[]; executar: (f: () => Promise<unknown>) => Promise<void>;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const sugeridos = blocosSugeridos(disciplinas);
  if (!sugeridos.length) return null;
  const linhas = ITENS_PROVA_INSS_2022.map((m) => {
    const d = disciplinas.find((x) => m.disciplina.test(normalizarTexto(x.nome)));
    const minutos = d ? sugeridos.filter((b) => b.disciplina_id === d.id).reduce((s, b) => s + b.minutos, 0) : 0;
    return { ...m, minutos, existe: !!d };
  }).filter((l) => l.existe);
  const igual = segueSugestao(blocos, sugeridos);
  return (
    <div className="mt-5 border-t border-borda pt-4">
      <h3 className="mb-2 text-sm font-semibold">Distribuição pela última prova (INSS 2022)</h3>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-suave"><tr><th className="font-normal">Matéria</th><th className="pl-3 text-right font-normal">Itens</th><th className="whitespace-nowrap pl-3 text-right font-normal">No ciclo</th></tr></thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.nome}><td className="py-0.5">{l.nome}</td><td className="pl-3 text-right tabular-nums">{l.itens}</td><td className="pl-3 text-right tabular-nums">{formatarMinutos(l.minutos)}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-suave">Itens contados no caderno da prova de Técnico do Seguro Social (Cebraspe, 2022, 120 itens). O tempo é proporcional, com pelo menos 1 h por matéria.</p>
      {igual
        ? <p className="mt-2 text-xs font-medium text-positivo">Seu ciclo já segue esta distribuição.</p>
        : <Botao className="mt-3 w-full" onClick={() => setConfirmando(true)}>Aplicar nova distribuição</Botao>}
      <Modal aberto={confirmando} titulo="Aplicar nova distribuição?" aoFechar={() => setConfirmando(false)}>
        <p className="text-sm">Os blocos do seu ciclo serão trocados pela sequência sugerida ({sugeridos.length} blocos, {formatarMinutos(duracaoTotalMin({ blocos: sugeridos }))}). O ciclo recomeça do bloco 1 e as voltas já feitas continuam contadas. As horas estudadas não mudam.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Botao onClick={() => setConfirmando(false)}>Cancelar</Botao>
          <Botao variante="primario" onClick={() => { setConfirmando(false); void executar(() => aplicarCicloSugerido(concursoId, sugeridos)); }}>Aplicar</Botao>
        </div>
      </Modal>
    </div>
  );
}

function EditorCiclo({ aberto, fechar, concursoId, disciplinas, inicial }: {
  aberto: boolean; fechar: () => void; concursoId: string; disciplinas: Disciplina[]; inicial: BlocoCiclo[];
}) {
  return (
    <Modal aberto={aberto} titulo="Editar ciclo" aoFechar={fechar} largura="max-w-3xl">
      {aberto && <FormCiclo concursoId={concursoId} disciplinas={disciplinas} inicial={inicial} fechar={fechar} />}
    </Modal>
  );
}

function FormCiclo({ concursoId, disciplinas, inicial, fechar }: { concursoId: string; disciplinas: Disciplina[]; inicial: BlocoCiclo[]; fechar: () => void }) {
  const [blocos, setBlocos] = useState<BlocoCiclo[]>(inicial.length ? inicial : [{ id: novoId(), disciplina_id: '', minutos: 60, observacao: '' }]);
  const { erro, executar } = useExecutar();
  const muda = (i: number, m: Partial<BlocoCiclo>) => setBlocos((l) => l.map((b, j) => (j === i ? { ...b, ...m } : b)));
  const mover = (i: number, d: number) => setBlocos((l) => {
    const n = [...l];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    return n;
  });
  return (
    <div className="space-y-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <ol className="space-y-2">
        {blocos.map((b, i) => (
          <li key={b.id} className="grid grid-cols-[1.5rem_1fr_5.5rem] items-center gap-2 sm:grid-cols-[1.5rem_1fr_5.5rem_10rem_auto]">
            <span className="text-right text-xs text-suave">{i + 1}</span>
            <Selecao aria-label={`Disciplina do bloco ${i + 1}`} value={b.disciplina_id} onChange={(e) => muda(i, { disciplina_id: e.target.value })}>
              <option value="">Disciplina…</option>
              {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </Selecao>
            <Entrada type="number" min={5} max={600} step={5} aria-label={`Minutos do bloco ${i + 1}`} value={b.minutos} onChange={(e) => muda(i, { minutos: Number(e.target.value) })} />
            <Entrada aria-label={`Observação do bloco ${i + 1}`} placeholder="Obs. (ex.: só questões)" className="col-span-2 sm:col-span-1" value={b.observacao} onChange={(e) => muda(i, { observacao: e.target.value })} />
            <div className="flex">
              <Botao variante="fantasma" className="px-1.5" aria-label={`Subir bloco ${i + 1}`} disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp size={15} /></Botao>
              <Botao variante="fantasma" className="px-1.5" aria-label={`Descer bloco ${i + 1}`} disabled={i === blocos.length - 1} onClick={() => mover(i, 1)}><ArrowDown size={15} /></Botao>
              <Botao variante="fantasma" className="px-1.5 text-negativo" aria-label={`Remover bloco ${i + 1}`} disabled={blocos.length === 1} onClick={() => setBlocos((l) => l.filter((_, j) => j !== i))}><Trash2 size={15} /></Botao>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Botao onClick={() => setBlocos((l) => [...l, { id: novoId(), disciplina_id: '', minutos: 60, observacao: '' }])}><Plus size={16} /> Bloco</Botao>
        <span className="text-sm text-suave">Total: <strong className="text-texto">{formatarMinutos(blocos.reduce((s, b) => s + (Number(b.minutos) || 0), 0))}</strong> · minutos por bloco</span>
      </div>
      <div className="flex justify-end gap-2 border-t border-borda pt-3">
        <Botao onClick={fechar}>Cancelar</Botao>
        <Botao variante="primario" onClick={() => executar(async () => { await salvarCiclo(concursoId, blocos); fechar(); })}>Salvar ciclo</Botao>
      </div>
    </div>
  );
}
