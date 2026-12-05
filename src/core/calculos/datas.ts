/** Data local de hoje no formato AAAA-MM-DD. */
export function hojeIso(agora = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
}

/** Dias corridos de hoje até a data (negativo se já passou). Usa datas locais, sem fuso. */
export function diasAte(dataIso: string, agora = new Date()): number {
  const [a, m, d] = dataIso.split('-').map(Number);
  const alvo = Date.UTC(a, m - 1, d);
  const hoje = Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate());
  return Math.round((alvo - hoje) / 86_400_000);
}

export function formatarData(dataIso: string): string {
  const [a, m, d] = dataIso.split('-');
  return `${d}/${m}/${a}`;
}
