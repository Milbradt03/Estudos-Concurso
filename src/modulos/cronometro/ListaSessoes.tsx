import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatarHoras } from '../../core/calculos/progresso';
import { corrigirSessao, excluirSessao, paraFormulario } from '../../core/dados/sessoes';
import type { SessaoEstudo } from '../../core/dados/tipos';
import { Botao, Etiqueta, Modal } from '../../ui/componentes';
import { FormSessao } from './FormSessao';

export interface SessaoListada {
  sessao: SessaoEstudo;
  disciplina: string;
  topico: string | null;
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

export function ListaSessoes({ itens, mostrarData = false }: { itens: SessaoListada[]; mostrarData?: boolean }) {
  const [editando, setEditando] = useState<SessaoEstudo | null>(null);
  const [excluindo, setExcluindo] = useState<SessaoEstudo | null>(null);
  if (!itens.length) return <p className="text-sm text-suave">Nenhuma sessão registrada.</p>;
  return (
    <>
      <ul className="divide-y divide-borda">
        {itens.map(({ sessao: s, disciplina, topico }) => (
          <li key={s.id} className="flex flex-wrap items-start gap-3 py-3">
            <div className="w-28 shrink-0 text-sm">
              {mostrarData && <p className="text-xs text-suave">{data(s.inicio)}</p>}
              <p className="tabular-nums">{hora(s.inicio)}–{s.fim ? hora(s.fim) : '…'}</p>
            </div>
            <div className="min-w-[12rem] flex-1">
              <p className="text-sm font-medium">{disciplina}</p>
              {topico && <p className="text-xs text-suave">{topico}</p>}
              {s.observacao && <p className="mt-1 text-xs italic text-suave">{s.observacao}</p>}
            </div>
            <div className="flex items-center gap-2">
              {s.origem === 'manual' && <Etiqueta cor="neutro">manual</Etiqueta>}
              <span className="w-14 text-right font-semibold tabular-nums">{formatarHoras(s.duracao_efetiva_seg)}</span>
              <Botao variante="fantasma" className="px-1.5 py-1" aria-label="Corrigir sessão" title="Corrigir" onClick={() => setEditando(s)}><Pencil size={15} /></Botao>
              <Botao variante="fantasma" className="px-1.5 py-1 text-negativo" aria-label="Excluir sessão" title="Excluir" onClick={() => setExcluindo(s)}><Trash2 size={15} /></Botao>
            </div>
          </li>
        ))}
      </ul>
      <Modal aberto={!!editando} titulo="Corrigir sessão" aoFechar={() => setEditando(null)}>
        {editando && (
          <FormSessao key={editando.id} inicial={paraFormulario(editando)} rotulo="Salvar correção" aoCancelar={() => setEditando(null)}
            aoSalvar={async (m) => { await corrigirSessao(editando.id, m); setEditando(null); }} />
        )}
      </Modal>
      <Modal aberto={!!excluindo} titulo="Excluir sessão" aoFechar={() => setExcluindo(null)} largura="max-w-md">
        <p className="text-sm">Excluir esta sessão de {excluindo ? formatarHoras(excluindo.duracao_efetiva_seg) : ''}? As horas deixam de ser contadas; o registro continua no backup.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setExcluindo(null)}>Cancelar</Botao>
          <Botao variante="perigo" onClick={async () => { if (excluindo) await excluirSessao(excluindo.id); setExcluindo(null); }}>Excluir</Botao>
        </div>
      </Modal>
    </>
  );
}
