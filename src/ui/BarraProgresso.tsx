import { cx } from './componentes';

/** Barra de progresso: verde ao concluir, azul em andamento. */
export function BarraProgresso({ valor, rotulo, className }: { valor: number; rotulo: string; className?: string }) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div role="progressbar" aria-label={rotulo} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className={cx('h-2 w-full overflow-hidden rounded-full bg-borda', className)}>
      <div className={cx('h-full rounded-full transition-all', v >= 100 ? 'bg-positivo' : 'bg-info')} style={{ width: `${v}%` }} />
    </div>
  );
}
