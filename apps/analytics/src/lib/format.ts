/** The analytics' formats. */
const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const int = (n: number) => n.toLocaleString('fr-FR');
/** « 16 nov. ». */
export const week = (d: string) => DAY.format(new Date(`${d}T00:00:00Z`));
/** « +3,2 % ». */
export function pct(n: number | null): string {
  if (n === null) return '—';
  return `${n > 0 ? '+' : ''}${n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
}
export const UNIT: Record<string, string> = { s: 's', nombre: '', '%': '%' };
