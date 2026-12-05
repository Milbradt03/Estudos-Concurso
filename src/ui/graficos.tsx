import { useState, type ReactNode } from 'react';
import { cx } from './componentes';

/**
 * Gráficos simples em HTML/CSS, leves e acessíveis: série única em azul (informação),
 * rótulos de texto nas cores de texto, dica ao passar o mouse e tabela equivalente
 * disponível para leitores de tela.
 */

export interface ItemGrafico {
  chave: string;
  rotulo: string;
  valor: number;
  dica?: string;
}

function Dica({ texto, children }: { texto?: string; children: ReactNode }) {
  const [ver, setVer] = useState(false);
  return (
    <div className="relative" onMouseEnter={() => setVer(true)} onMouseLeave={() => setVer(false)} onFocus={() => setVer(true)} onBlur={() => setVer(false)}>
      {children}
      {ver && texto && (
        <div role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 rounded-md border border-borda bg-superficie px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg">
          {texto}
        </div>
      )}
    </div>
  );
}

/** Barras horizontais ordenadas: comparar magnitudes entre categorias (ex.: disciplinas). */
export function BarrasHorizontais({ itens, formatar, titulo }: { itens: ItemGrafico[]; formatar: (v: number) => string; titulo: string }) {
  const max = Math.max(...itens.map((i) => i.valor), 0);
  return (
    <figure aria-label={titulo}>
      <ul className="space-y-2">
        {itens.map((i) => (
          <li key={i.chave} className="grid grid-cols-[minmax(0,10rem)_1fr_4rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,14rem)_1fr_4.5rem]">
            <span className="truncate" title={i.rotulo}>{i.rotulo}</span>
            <Dica texto={i.dica ?? `${i.rotulo}: ${formatar(i.valor)}`}>
              <div className="h-5 w-full rounded-r bg-borda/30" tabIndex={0}>
                <div className="h-full rounded-r-[4px] bg-info transition-all hover:opacity-80" style={{ width: max ? `${(i.valor / max) * 100}%` : 0, minWidth: i.valor > 0 ? 2 : 0 }} />
              </div>
            </Dica>
            <span className="text-right tabular-nums text-suave">{formatar(i.valor)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** Colunas verticais para séries no tempo (dias, meses) ou dias da semana. */
export function Colunas({ itens, formatar, titulo, altura = 160, rotularACada = 1, escalaMax }: {
  itens: ItemGrafico[]; formatar: (v: number) => string; titulo: string; altura?: number; rotularACada?: number;
  /** Topo fixo da escala (ex.: 100 para percentuais); sem ele, o maior valor ocupa a altura toda. */
  escalaMax?: number;
}) {
  const max = escalaMax ?? Math.max(...itens.map((i) => i.valor), 0);
  const destaque = itens.reduce<ItemGrafico | null>((m, i) => (i.valor > (m?.valor ?? 0) ? i : m), null);
  return (
    <figure aria-label={titulo}>
      <div className="flex items-end gap-[2px] border-b border-borda" style={{ height: altura }}>
        {itens.map((i) => (
          <div key={i.chave} className="flex h-full flex-1 flex-col justify-end">
            <Dica texto={i.dica ?? `${i.rotulo}: ${formatar(i.valor)}`}>
              <div tabIndex={0} className="flex h-full cursor-default items-end" style={{ height: altura }}>
                <div className="mx-auto w-full max-w-12 rounded-t-[4px] bg-info transition-all hover:opacity-80" style={{ height: max ? `${(i.valor / max) * 100}%` : 0, minHeight: i.valor > 0 ? 2 : 0 }} />
              </div>
            </Dica>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-[11px] text-suave">
        {itens.map((i, n) => (
          <span key={i.chave} className="flex flex-1 justify-center overflow-visible whitespace-nowrap">
            {n % rotularACada === 0 || (n === itens.length - 1 && n % rotularACada >= rotularACada / 2) ? i.rotulo : ''}
          </span>
        ))}
      </div>
      {destaque && <figcaption className="mt-2 text-xs text-suave">Maior: {destaque.rotulo} ({formatar(destaque.valor)})</figcaption>}
    </figure>
  );
}

export interface ItemComparado {
  chave: string;
  rotulo: string;
  a: number;
  b: number;
}

/** Duas barras por categoria (período atual × anterior), com legenda e valores. */
export function BarrasComparadas({ itens, formatar, rotuloA, rotuloB, titulo }: {
  itens: ItemComparado[]; formatar: (v: number) => string; rotuloA: string; rotuloB: string; titulo: string;
}) {
  const max = Math.max(...itens.flatMap((i) => [i.a, i.b]), 0);
  const barra = (v: number, cor: string, rotulo: string, nome: string) => (
    <Dica texto={`${nome} – ${rotulo}: ${formatar(v)}`}>
      <div className="flex items-center gap-2" tabIndex={0}>
        <div className={cx('h-3 rounded-r-[4px]', cor)} style={{ width: max ? `${(v / max) * 85}%` : 0, minWidth: v > 0 ? 2 : 0 }} />
        <span className="text-xs tabular-nums text-suave">{formatar(v)}</span>
      </div>
    </Dica>
  );
  return (
    <figure aria-label={titulo}>
      <div className="mb-3 flex gap-4 text-xs text-suave">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-info" /> {rotuloA}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-suave/60" /> {rotuloB}</span>
      </div>
      <ul className="space-y-3">
        {itens.map((i) => (
          <li key={i.chave} className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,14rem)_1fr]">
            <span className="truncate" title={i.rotulo}>{i.rotulo}</span>
            <div className="space-y-[2px]">
              {barra(i.a, 'bg-info', rotuloA, i.rotulo)}
              {barra(i.b, 'bg-suave/60', rotuloB, i.rotulo)}
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}
