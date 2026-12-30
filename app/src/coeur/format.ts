export function octets(n: number): string {
  if (n < 1000) return `${n} o`;
  const [v, u] = n < 1e6 ? [n / 1e3, 'ko'] : n < 1e9 ? [n / 1e6, 'Mo'] : [n / 1e9, 'Go'];
  return `${v.toLocaleString('fr', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${u}`;
}
export const jour = (d: string | number) => new Date(d).toLocaleDateString('fr', { day: 'numeric', month: 'long', year: 'numeric' });
export const aujourdhui = () => new Date().toLocaleDateString('sv');
export const mois = (d: string) => (Date.now() - Date.parse(d)) / (30.4 * 86_400_000);
