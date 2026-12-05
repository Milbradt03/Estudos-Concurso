import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { db } from '../../core/dados/db';
import { modeloInss2022, type ConcursoEntrada } from '../../core/dados/concursos';
import { ativos } from '../../core/dados/repositorio';
import { AreaTexto, Aviso, Botao, Campo, Entrada, Selecao } from '../../ui/componentes';

export function entradaVazia(): ConcursoEntrada {
  return {
    nome: '', instituicao: '', cargo: '', banca_id: 'banca-cebraspe', data_prova: null, cor: '#3b82f6',
    observacoes: '', provas: [{ nome: 'Prova objetiva', num_itens: 100, nota_minima: null }], nota_minima_total: null,
  };
}

function numeroOuNulo(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function FormConcurso({ inicial, novo, aoSalvar, aoCancelar }: {
  inicial: ConcursoEntrada;
  novo: boolean;
  aoSalvar: (e: ConcursoEntrada) => Promise<void>;
  aoCancelar: () => void;
}) {
  const [e, setE] = useState<ConcursoEntrada>(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const bancas = useLiveQuery(async () => ativos(await db.bancas.toArray()), []);
  const banca = bancas?.find((b) => b.id === e.banca_id);

  const muda = <K extends keyof ConcursoEntrada>(k: K, v: ConcursoEntrada[K]) => setE((x) => ({ ...x, [k]: v }));
  const mudaProva = (i: number, campo: 'nome' | 'num_itens' | 'nota_minima', v: string) =>
    setE((x) => ({
      ...x,
      provas: x.provas.map((p, j) =>
        j !== i ? p : { ...p, [campo]: campo === 'nome' ? v : campo === 'num_itens' ? Number(v) : numeroOuNulo(v) },
      ),
    }));

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      await aoSalvar(e);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  };

  const totalItens = e.provas.reduce((a, p) => a + (Number.isFinite(p.num_itens) ? p.num_itens : 0), 0);

  return (
    <form onSubmit={enviar} className="space-y-5">
      {novo && (
        <Aviso>
          Vai cadastrar o INSS?{' '}
          <button type="button" className="font-medium text-info underline" onClick={() => setE(modeloInss2022())}>
            Preencher com as regras do edital de 2022
          </button>{' '}
          (Técnico do Seguro Social, CEBRASPE, P1 com 50 itens e P2 com 70 itens).
        </Aviso>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome do concurso *">
          <Entrada value={e.nome} onChange={(x) => muda('nome', x.target.value)} placeholder="Ex.: INSS" autoFocus />
        </Campo>
        <Campo rotulo="Instituição">
          <Entrada value={e.instituicao} onChange={(x) => muda('instituicao', x.target.value)} />
        </Campo>
        <Campo rotulo="Cargo">
          <Entrada value={e.cargo} onChange={(x) => muda('cargo', x.target.value)} />
        </Campo>
        <Campo
          rotulo="Banca *"
          dica={banca ? `Pontuação: acerto ${banca.regra_pontuacao.acerto}, erro ${banca.regra_pontuacao.erro}, em branco ${banca.regra_pontuacao.branco}` : undefined}
        >
          <Selecao value={e.banca_id} onChange={(x) => muda('banca_id', x.target.value)}>
            {bancas?.map((b) => (
              <option key={b.id} value={b.id}>{b.nome}</option>
            ))}
          </Selecao>
        </Campo>
        <Campo rotulo="Data da prova" dica="Deixe em branco se ainda não foi divulgada.">
          <Entrada type="date" value={e.data_prova ?? ''} onChange={(x) => muda('data_prova', x.target.value || null)} />
        </Campo>
        <Campo rotulo="Cor de identificação">
          <Entrada type="color" className="h-10 p-1" value={e.cor} onChange={(x) => muda('cor', x.target.value)} />
        </Campo>
      </div>

      <fieldset className="rounded-lg border border-borda p-4">
        <legend className="px-1 text-sm font-medium">Provas objetivas ({totalItens} itens no total)</legend>
        <div className="space-y-3">
          {e.provas.map((p, i) => (
            <div key={p.id ?? `nova-${i}`} className="grid grid-cols-[1fr_6rem_7rem_auto] items-end gap-2">
              <Campo rotulo={i === 0 ? 'Nome' : ''}>
                <Entrada aria-label={`Nome da prova ${i + 1}`} value={p.nome} onChange={(x) => mudaProva(i, 'nome', x.target.value)} />
              </Campo>
              <Campo rotulo={i === 0 ? 'Itens' : ''}>
                <Entrada aria-label={`Itens da prova ${i + 1}`} type="number" min={1} value={Number.isFinite(p.num_itens) ? p.num_itens : ''} onChange={(x) => mudaProva(i, 'num_itens', x.target.value)} />
              </Campo>
              <Campo rotulo={i === 0 ? 'Nota mínima' : ''}>
                <Entrada aria-label={`Nota mínima da prova ${i + 1}`} type="number" step="0.01" value={p.nota_minima ?? ''} onChange={(x) => mudaProva(i, 'nota_minima', x.target.value)} />
              </Campo>
              <Botao
                variante="fantasma"
                aria-label={`Remover prova ${i + 1}`}
                className="px-2"
                disabled={e.provas.length === 1}
                onClick={() => muda('provas', e.provas.filter((_, j) => j !== i))}
              >
                <Trash2 size={16} />
              </Botao>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <Botao onClick={() => muda('provas', [...e.provas, { nome: '', num_itens: 10, nota_minima: null }])}>
            <Plus size={16} /> Adicionar prova
          </Botao>
          <div className="w-48">
            <Campo rotulo="Nota mínima no conjunto">
              <Entrada type="number" step="0.01" value={e.nota_minima_total ?? ''} onChange={(x) => muda('nota_minima_total', numeroOuNulo(x.target.value))} />
            </Campo>
          </div>
        </div>
      </fieldset>

      <Campo rotulo="Observações">
        <AreaTexto rows={2} value={e.observacoes} onChange={(x) => muda('observacoes', x.target.value)} />
      </Campo>

      <div className="flex justify-end gap-2">
        <Botao onClick={aoCancelar}>Cancelar</Botao>
        <Botao type="submit" variante="primario" disabled={salvando}>
          {salvando ? 'Salvando…' : novo ? 'Cadastrar concurso' : 'Salvar alterações'}
        </Botao>
      </div>
    </form>
  );
}
