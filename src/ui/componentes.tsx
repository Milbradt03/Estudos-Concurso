import { X } from 'lucide-react';
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl border border-borda bg-superficie p-5', className)}>{children}</div>;
}

export function TituloPagina({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-suave">{descricao}</p>}
      </div>
      {acoes && <div className="flex gap-2">{acoes}</div>}
    </div>
  );
}

type Variante = 'primario' | 'secundario' | 'perigo' | 'fantasma';

export function Botao({ variante = 'secundario', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  const estilos: Record<Variante, string> = {
    primario: 'bg-info text-white hover:opacity-90 dark:text-gray-950',
    secundario: 'border border-borda bg-superficie hover:bg-borda/40',
    perigo: 'bg-negativo text-white hover:opacity-90 dark:text-gray-950',
    fantasma: 'hover:bg-borda/40',
  };
  return (
    <button
      type="button"
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        estilos[variante],
        className,
      )}
    />
  );
}

const campoBase =
  'rounded-lg border border-borda bg-fundo px-3 py-2 text-sm outline-none focus:border-info focus:ring-2 focus:ring-info/30';

/** Largura total por padrão, a menos que a classe informada defina outra largura. */
function classeCampo(extra?: string) {
  return cx(campoBase, !/(^|\s)(\w+:)?w-/.test(extra ?? '') && 'w-full', extra);
}

export function Campo({ rotulo, erro, children, dica }: { rotulo: string; erro?: string; dica?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{rotulo}</span>
      {children}
      {dica && !erro && <span className="mt-1 block text-xs text-suave">{dica}</span>}
      {erro && <span className="mt-1 block text-xs text-negativo">{erro}</span>}
    </label>
  );
}

export function Entrada(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={classeCampo(p.className)} />;
}

export function Selecao(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={classeCampo(p.className)} />;
}

export function AreaTexto(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={classeCampo(p.className)} />;
}

export function Modal({ aberto, titulo, aoFechar, children, largura = 'max-w-2xl' }: {
  aberto: boolean; titulo: string; aoFechar: () => void; children: ReactNode; largura?: string;
}) {
  useEffect(() => {
    if (!aberto) return;
    const f = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [aberto, aoFechar]);
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 pt-[8vh]" onMouseDown={aoFechar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={cx('w-full rounded-xl border border-borda bg-superficie shadow-2xl', largura)}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-borda px-5 py-3">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <Botao variante="fantasma" aria-label="Fechar" onClick={aoFechar} className="px-2">
            <X size={18} />
          </Botao>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'alerta' | 'erro' | 'sucesso'; children: ReactNode }) {
  const cor = { info: 'border-info/40 bg-info/10', alerta: 'border-alerta/40 bg-alerta/10', erro: 'border-negativo/40 bg-negativo/10', sucesso: 'border-positivo/40 bg-positivo/10' }[tipo];
  return <div role={tipo === 'erro' ? 'alert' : 'status'} className={cx('rounded-lg border px-4 py-3 text-sm', cor)}>{children}</div>;
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center py-12 text-center">
      <p className="text-lg font-medium">{titulo}</p>
      {texto && <p className="mt-2 max-w-md text-sm text-suave">{texto}</p>}
      {acao && <div className="mt-5">{acao}</div>}
    </Card>
  );
}

export function Etiqueta({ cor = 'info', children }: { cor?: 'info' | 'positivo' | 'negativo' | 'alerta' | 'neutro'; children: ReactNode }) {
  const c = {
    info: 'bg-info/15 text-info', positivo: 'bg-positivo/15 text-positivo', negativo: 'bg-negativo/15 text-negativo',
    alerta: 'bg-alerta/15 text-alerta', neutro: 'bg-borda text-suave',
  }[cor];
  return <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', c)}>{children}</span>;
}
