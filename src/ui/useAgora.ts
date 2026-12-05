import { useEffect, useState } from 'react';

/** Re-renderiza a cada `intervalo` ms enquanto `ativo` for verdadeiro. */
export function useAgora(ativo: boolean, intervalo = 1000): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    setAgora(new Date());
    if (!ativo) return;
    const id = setInterval(() => setAgora(new Date()), intervalo);
    return () => clearInterval(id);
  }, [ativo, intervalo]);
  return agora;
}
