import { BookOpen, ChevronLeft, ChevronRight, ClipboardList, Clock, Flame, ListChecks, Lock, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '../../ui/componentes';
import type { Conquista, FaixaAcerto } from '../../core/calculos/painel';

/** Cabeçalho de seção do painel, com ícone, título e ações à direita. */
export function CabecalhoSecao({ icone, titulo, extra }: { icone: ReactNode; titulo: string; extra?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 font-semibold"><span className="text-info">{icone}</span>{titulo}</h2>
      {extra && <div className="flex items-center gap-2">{extra}</div>}
    </div>
  );
}

export const COR_FAIXA: Record<FaixaAcerto, { texto: string; fundo: string; traco: string }> = {
  sem_dados: { texto: 'text-suave', fundo: 'bg-borda/60', traco: 'stroke-borda' },
  poucos_dados: { texto: 'text-suave', fundo: 'bg-borda/60', traco: 'stroke-suave' },
  fraco: { texto: 'text-negativo', fundo: 'bg-negativo/15', traco: 'stroke-negativo' },
  regular: { texto: 'text-alerta', fundo: 'bg-alerta/15', traco: 'stroke-alerta' },
  bom: { texto: 'text-positivo', fundo: 'bg-positivo/15', traco: 'stroke-positivo' },
};

/** Anel de progresso (0 a 100) com o valor no centro. */
export function Anel({ valor, rotulo, traco = 'stroke-info', tamanho = 60 }: { valor: number | null; rotulo: string; traco?: string; tamanho?: number }) {
  const r = (tamanho - 8) / 2;
  const c = 2 * Math.PI * r;
  const v = valor === null ? 0 : Math.max(0, Math.min(100, valor));
  return (
    <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} role="img" aria-label={`${rotulo}: ${valor === null ? 'sem dados' : `${Math.round(v)}%`}`} className="shrink-0">
      <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" strokeWidth={6} className="stroke-borda" />
      {v > 0 && (
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" strokeWidth={6} strokeLinecap="round" className={traco}
          strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`} />
      )}
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="fill-texto text-[13px] font-semibold">
        {valor === null ? '—' : `${Math.round(v)}%`}
      </text>
    </svg>
  );
}

/** Pílula de % de acerto com cor pela faixa (o texto sempre acompanha a cor). */
export function PilulaAcerto({ acertos, total, faixa }: { acertos: number; total: number; faixa: FaixaAcerto }) {
  if (!total) return <span className="text-suave">—</span>;
  const c = COR_FAIXA[faixa];
  return (
    <span className={cx('inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', c.fundo, c.texto)}
      title={faixa === 'poucos_dados' ? 'Poucos dados: menos de 10 questões' : undefined}>
      {((acertos / total) * 100).toFixed(0)}%
    </span>
  );
}

export function NavegarSemana({ rotulo, deslocamento, aoMudar }: { rotulo: string; deslocamento: number; aoMudar: (n: number) => void }) {
  const cls = 'rounded-md border border-borda p-1 hover:bg-borda/40 disabled:opacity-40';
  return (
    <div className="flex items-center gap-1 text-xs">
      <button type="button" className={cls} aria-label="Semana anterior" onClick={() => aoMudar(deslocamento - 1)}><ChevronLeft size={16} /></button>
      <button type="button" className={cx('rounded-md border border-borda px-2 py-1 tabular-nums', deslocamento === 0 ? 'text-texto' : 'text-info hover:bg-borda/40')}
        onClick={() => aoMudar(0)} title="Voltar para esta semana">{rotulo}</button>
      <button type="button" className={cls} aria-label="Próxima semana" disabled={deslocamento >= 0} onClick={() => aoMudar(deslocamento + 1)}><ChevronRight size={16} /></button>
    </div>
  );
}

export const ICONE_GRUPO: Record<Conquista['grupo'], typeof Clock> = {
  estudo: Clock, constancia: Flame, questoes: ListChecks, revisoes: RotateCcw, edital: BookOpen, simulados: ClipboardList,
};

function formatarAlvo(c: Conquista): string {
  const n = (x: number) => (c.grupo === 'estudo' && c.id.startsWith('horas') ? x.toFixed(1).replace('.', ',') : Math.floor(x).toLocaleString('pt-BR'));
  const suf = c.grupo === 'edital' ? '%' : '';
  return `${n(Math.min(c.atual, c.alvo))}${suf} de ${c.alvo.toLocaleString('pt-BR')}${suf}`;
}

export function Medalha({ c }: { c: Conquista }) {
  const Icone = c.obtida ? ICONE_GRUPO[c.grupo] : Lock;
  const pct = Math.min(100, (c.atual / c.alvo) * 100);
  return (
    <li className={cx('flex flex-col items-center gap-1 rounded-lg border p-2 text-center', c.obtida ? 'border-info/40 bg-info/10' : 'border-borda')}
      title={`${c.descricao}${c.obtida ? ' · conquistada' : ` · ${formatarAlvo(c)}`}`}>
      <span className={cx('grid size-10 place-items-center rounded-full', c.obtida ? 'bg-info text-white dark:text-gray-950' : 'bg-borda/60 text-suave')}>
        <Icone size={18} aria-hidden />
      </span>
      <span className={cx('text-[11px] leading-tight font-medium', !c.obtida && 'text-suave')}>{c.nome}</span>
      {!c.obtida && (
        <span className="h-1 w-full overflow-hidden rounded-full bg-borda" aria-hidden><span className="block h-full bg-suave" style={{ width: `${pct}%` }} /></span>
      )}
      <span className="sr-only">{c.obtida ? 'conquistada' : `bloqueada, ${formatarAlvo(c)}`}</span>
    </li>
  );
}
