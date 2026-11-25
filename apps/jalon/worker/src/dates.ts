/**
 * Calendar dates (`AAAA-MM-JJ`) as day numbers, for the planning: adding days, skipping weekends,
 * comparing with the demo's day. Pure: no time zone involved (a date is a day, not an instant).
 */

/** The demo's day: Friday 27/11/2026 (`DEMO_TODAY` of `@popilot/world-data`). */
export const TODAY = '2026-11-27';

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 of a calendar date. */
export function toDay(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / DAY_MS);
}

/** The calendar date of a day number. */
export function fromDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** A date plus some days. */
export function addDays(date: string, days: number): string {
  return fromDay(toDay(date) + days);
}

/** Days from `a` to `b` (negative when `b` is earlier). */
export function daysBetween(a: string, b: string): number {
  return toDay(b) - toDay(a);
}

/** Day of the week, Monday 0 … Sunday 6. */
export function weekday(date: string): number {
  // 1970-01-01 was a Thursday (3 with Monday = 0).
  return (((toDay(date) + 3) % 7) + 7) % 7;
}

/** The same date, or the next Monday when it falls on a weekend. */
export function nextWorkingDay(date: string): string {
  const wd = weekday(date);
  return wd === 5 ? addDays(date, 2) : wd === 6 ? addDays(date, 1) : date;
}

/** The working day after `date` (Friday → Monday). */
export function workingDayAfter(date: string): string {
  return nextWorkingDay(addDays(date, 1));
}

/** The status of a task from its dates, seen on the demo's day. */
export function statusOn(
  startDate: string,
  endDate: string,
  today = TODAY,
): 'todo' | 'in_progress' | 'done' {
  if (endDate < today) return 'done';
  if (startDate <= today) return 'in_progress';
  return 'todo';
}

const FR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const FR_YEAR = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** A date in French words, for the summaries: « 27 novembre », « 4 janvier 2027 ». */
export function frenchDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return date.startsWith('2026') ? FR.format(d) : FR_YEAR.format(d);
}

/** The Monday of a date's week. */
export function mondayOf(date: string): string {
  return addDays(date, -weekday(date));
}
