import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatarData, hojeIso } from '../../core/calculos/datas';
import { DIAS_SEMANA, periodoSemana, serieDiaria, sessoesValidas } from '../../core/calculos/horas';
import { formatarHoras } from '../../core/calculos/progresso';
import { db } from '../../core/dados/db';
import { disciplinasDoConcurso } from '../../core/dados/edital';
import { excluirMeta, planoSemanal, progressoMetas, ROTULO_META, salvarMeta, salvarPlanoSemanal } from '../../core/dados/metas';
import type { Meta } from '../../core/dados/tipos';
import { Aviso, Botao, Campo, Card, cx, Entrada, Selecao, TituloPagina, Vazio } from '../../ui/componentes';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { BarrasComparadas } from '../../ui/graficos';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';

const formatarValor = (tipo: Meta['tipo'], v: number) => (tipo === 'horas' ? formatarHoras(Math.round(v * 3600)) : String(Math.round(v)));

export function MetasPagina() {
  const ativo = useConcursoAtivo();
  const [desloc, setDesloc] = useState(0);
  const semana = periodoSemana(hojeIso(), desloc);

  const dados = useLiveQuery(async () => {
    if (!ativo) return null;
    const [progresso, disciplinas, plano, sessoes] = await Promise.all([
      progressoMetas(ativo.id, semana), disciplinasDoConcurso(ativo.id), planoSemanal(ativo.id),
      db.sessoes_estudo.where('concurso_id').equals(ativo.id).toArray().then(sessoesValidas),
    ]);
    return { progresso, disciplinas, plano, feito: serieDiaria(sessoes, semana).map((d) => d.segundos / 3600) };
  }, [ativo?.id, semana.inicio]);

  if (ativo === undefined || dados === undefined) return null;
  if (!ativo || !dados) return (<><TituloPagina titulo="Metas e planejamento" /><Vazio titulo="Selecione um concurso" /></>);

  const nomeDisc = new Map(dados.disciplinas.map((d) => [d.id, d.nome]));
  const totalPlanejado = dados.plano.reduce((a, b) => a + b, 0);
  const totalFeito = dados.feito.reduce((a, b) => a + b, 0);
  const rotuloSemana = desloc === 0 ? 'Esta semana' : desloc === -1 ? 'Semana passada' : `Semana de ${formatarData(semana.inicio)}`;
  const cumpridas = dados.progresso.filter((p) => p.pct >= 100).length;

  return (
    <>
      <TituloPagina titulo="Metas e planejamento" descricao={`${ativo.nome} · metas semanais, de segunda a domingo`} />
      <div className="mb-4 flex items-center gap-2">
        <Botao variante="fantasma" className="px-1.5 py-1" aria-label="Semana anterior" onClick={() => setDesloc((d) => d - 1)}><ChevronLeft size={16} /></Botao>
        <span className="min-w-56 text-center text-sm font-medium">{rotuloSemana} · {formatarData(semana.inicio).slice(0, 5)} a {formatarData(semana.fim).slice(0, 5)}</span>
        <Botao variante="fantasma" className="px-1.5 py-1" aria-label="Próxima semana" disabled={desloc >= 0} onClick={() => setDesloc((d) => d + 1)}><ChevronRight size={16} /></Botao>
        {desloc !== 0 && <Botao variante="fantasma" className="px-2 py-1 text-xs" onClick={() => setDesloc(0)}>Voltar para esta semana</Botao>}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">Metas da semana</h2>
            {dados.progresso.length > 0 && <span className="text-sm text-suave">{cumpridas} de {dados.progresso.length} cumpridas</span>}
          </div>
          {!dados.progresso.length ? <p className="mt-2 text-sm text-suave">Nenhuma meta definida. Crie a primeira abaixo.</p> : (
            <ul className="mt-3 space-y-4">
              {dados.progresso.map(({ meta, realizado, pct }) => (
                <li key={meta.id}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span>{ROTULO_META[meta.tipo].nome}{meta.disciplina_id && <span className="text-suave"> · {nomeDisc.get(meta.disciplina_id) ?? 'disciplina removida'}</span>}</span>
                    <span className="flex items-center gap-1 tabular-nums">
                      <span className={cx(pct >= 100 && 'text-positivo')}>{formatarValor(meta.tipo, realizado)} de {formatarValor(meta.tipo, meta.valor)}{meta.tipo !== 'horas' ? ` ${ROTULO_META[meta.tipo].unidade}` : ''}</span>
                      <Botao variante="fantasma" className="px-1 py-0.5 text-suave" aria-label={`Excluir meta ${ROTULO_META[meta.tipo].nome}`} onClick={() => excluirMeta(meta.id)}><Trash2 size={13} /></Botao>
                    </span>
                  </div>
                  <BarraProgresso valor={pct} rotulo={`${ROTULO_META[meta.tipo].nome}: ${pct.toFixed(0)}%`} className="mt-1" />
                </li>
              ))}
            </ul>
          )}
          <FormMeta concursoId={ativo.id} disciplinas={dados.disciplinas.map((d) => ({ id: d.id, nome: d.nome }))} />
        </Card>

        <Card>
          <h2 className="font-semibold">Horas planejadas × estudadas</h2>
          <p className="mb-4 text-xs text-suave">{rotuloSemana}: {formatarHoras(Math.round(totalFeito * 3600))} estudadas de {formatarHoras(Math.round(totalPlanejado * 3600))} planejadas.</p>
          <BarrasComparadas titulo="Horas planejadas e estudadas por dia" rotuloA="Estudado" rotuloB="Planejado" formatar={(v) => formatarHoras(Math.round(v * 3600))}
            itens={DIAS_SEMANA.map((d, i) => ({ chave: d, rotulo: `${d} ${formatarData(serieDiaSemana(semana.inicio, i)).slice(0, 5)}`, a: dados.feito[i], b: dados.plano[i] }))} />
          <FormPlano concursoId={ativo.id} plano={dados.plano} />
        </Card>
      </div>
    </>
  );
}

function serieDiaSemana(inicio: string, i: number) {
  const [a, m, d] = inicio.split('-').map(Number);
  return hojeIso(new Date(a, m - 1, d + i));
}

function FormMeta({ concursoId, disciplinas }: { concursoId: string; disciplinas: { id: string; nome: string }[] }) {
  const [tipo, setTipo] = useState<Meta['tipo']>('horas');
  const [disc, setDisc] = useState('');
  const [valor, setValor] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    try {
      await salvarMeta({ concurso_id: concursoId, tipo, disciplina_id: tipo === 'simulados' ? null : disc || null, valor: Number(valor.replace(',', '.')) });
      setValor('');
    } catch (x) { setErro(x instanceof Error ? x.message : 'Erro'); }
  };
  return (
    <form onSubmit={enviar} className="mt-5 border-t border-borda pt-4">
      <h3 className="mb-2 text-sm font-medium">Nova meta semanal</h3>
      {erro && <div className="mb-2"><Aviso tipo="erro">{erro}</Aviso></div>}
      <div className="flex flex-wrap items-end gap-2">
        <Campo rotulo="Tipo"><Selecao className="w-auto" value={tipo} onChange={(e) => setTipo(e.target.value as Meta['tipo'])}>
          {Object.entries(ROTULO_META).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
        </Selecao></Campo>
        {tipo !== 'simulados' && <Campo rotulo="Disciplina"><Selecao className="w-auto max-w-56" value={disc} onChange={(e) => setDisc(e.target.value)}>
          <option value="">Todas (meta geral)</option>
          {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </Selecao></Campo>}
        <Campo rotulo={tipo === 'horas' ? 'Horas' : 'Quantidade'}><Entrada className="w-24" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></Campo>
        <Botao type="submit" variante="primario" disabled={!valor}>Salvar meta</Botao>
      </div>
      <p className="mt-1 text-xs text-suave">Se já existir meta do mesmo tipo e disciplina, o valor é atualizado.</p>
    </form>
  );
}

function FormPlano({ concursoId, plano }: { concursoId: string; plano: number[] }) {
  const [v, setV] = useState(plano.map(String));
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  useEffect(() => setV(plano.map(String)), [plano.join(',')]);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await salvarPlanoSemanal(concursoId, v.map((x) => Number(x.replace(',', '.')) || 0));
      setMsg({ tipo: 'sucesso', texto: 'Plano salvo.' });
    } catch (x) { setMsg({ tipo: 'erro', texto: x instanceof Error ? x.message : 'Erro' }); }
  };
  return (
    <form onSubmit={enviar} className="mt-5 border-t border-borda pt-4">
      <h3 className="mb-2 text-sm font-medium">Horas planejadas por dia</h3>
      {msg && <div className="mb-2"><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></div>}
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {DIAS_SEMANA.map((d, i) => (
          <Campo key={d} rotulo={d}><Entrada inputMode="decimal" value={v[i]} onChange={(e) => setV((x) => x.map((y, j) => (j === i ? e.target.value : y)))} /></Campo>
        ))}
      </div>
      <Botao type="submit" className="mt-3">Salvar plano</Botao>
    </form>
  );
}
