/**
 * The one date format of the app (screens, and texts written by code for the screens): a day is
 * « 27 nov. » (« 1er déc. »), with its year only when it is not the year of reference
 * (« 15 janv. 2027 »), and an instant is « 27 nov., 08:47 », in Paris time. The texts sent to the
 * model keep their own words (`src/core/brief/format.ts`, `src/core/needs/dates.ts`): changing
 * them would change the fingerprints of the recorded answers.
 * Pure (`Intl` only): the server and the browser write the same dates.
 */

const TIME_ZONE = 'Europe/Paris';

const parts = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: TIME_ZONE,
});
const clock = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: TIME_ZONE,
});
const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: TIME_ZONE });

/** A calendar day (`AAAA-MM-JJ`) or an instant (ISO 8601), as a date. */
function toDate(value: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
}

/**
 * « 27 nov. », « 1er déc. », « 15 janv. 2027 »: the year is written when it differs from `year`
 * (the current year by default; the texts of the brief pass the year of the demo).
 */
export function frenchDay(value: string, year: number = new Date().getFullYear()): string {
  const p = parts.formatToParts(toDate(value));
  const get = (type: Intl.DateTimeFormatPartTypes) => p.find((x) => x.type === type)?.value ?? '';
  const day = get('day') === '1' ? '1er' : get('day');
  const y = get('year');
  return `${day} ${get('month')}${y && Number(y) !== year ? ` ${y}` : ''}`;
}

/** « 27 nov., 08:47 ». */
export function frenchDayTime(value: string, year?: number): string {
  return `${frenchDay(value, year)}, ${frenchTime(value)}`;
}

/** « 08:47 ». */
export function frenchTime(value: string): string {
  return clock.format(toDate(value));
}

/** « vendredi 27 nov. ». */
export function frenchWeekday(value: string, year?: number): string {
  return `${weekday.format(toDate(value))} ${frenchDay(value, year)}`;
}
