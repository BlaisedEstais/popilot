/**
 * Calendar days of the demo. An occurrence counts on its day in Paris time (Jalon is a French
 * company, `demoToday` is a Paris date), whatever the offset written in the source.
 * Pure: `Intl` only, runs in the browser and on the server.
 */

/** Time zone of the demo company. */
export const DEMO_TIME_ZONE = 'Europe/Paris';

const parisDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: DEMO_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const shortDay = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const DAY_MS = 86_400_000;

/** The Paris calendar day (`AAAA-MM-JJ`) of an ISO date-time. */
export function parisDayOf(isoDateTime: string): string {
  return parisDay.format(new Date(isoDateTime));
}

/** A calendar day moved by `days` (negative to go back). */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Number of days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);
}

/** A day in short French (« 21 nov. »). */
export function formatShortDay(day: string): string {
  return shortDay.format(new Date(`${day}T12:00:00Z`));
}

/** A number in French, at most two decimals (« 0,75 », « 11 »). */
export function formatNumberFr(n: number): string {
  return n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}
