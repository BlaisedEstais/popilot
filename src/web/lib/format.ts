/**
 * French formats of the figures shown (dollars, durations, dates, tokens). The dates follow the
 * one format of the app (`src/core/dates.ts`): « 27 nov. », « 27 nov., 08:47 ».
 */
import { frenchDay, frenchDayTime, frenchTime, frenchWeekday } from '@popilot/core/dates.ts';

const usdSmall = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});
const usdLarge = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat('fr-FR');

/** Dollars: four decimals under a dollar (the costs of a call are tiny), two above. */
export function formatUsd(usd: number): string {
  return usd !== 0 && Math.abs(usd) < 1 ? usdSmall.format(usd) : usdLarge.format(usd);
}

/** A duration: « 850 ms », « 2,4 s », « 1 min 05 s ». */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
}

/** A whole number with French thousands separators. */
export function formatInt(n: number): string {
  return integer.format(n);
}

/** An instant: « 27 nov., 08:47 » (Paris time). */
export function formatDateTime(iso: string): string {
  return frenchDayTime(iso);
}

/** A day (`AAAA-MM-JJ` or an instant): « 27 nov. », « 15 janv. 2027 ». */
export function formatDate(value: string): string {
  return frenchDay(value);
}

/** A time of day: « 08:47 ». */
export function formatTime(iso: string): string {
  return frenchTime(iso);
}

/** A day with its weekday, for the title of the brief: « vendredi 27 nov. ». */
export function formatWeekday(day: string): string {
  return frenchWeekday(day);
}

/** « Claude Haiku 5.5 » for `claude-haiku-5-5`: the one place that names the models (`src/core/models.ts`). */
export { modelName } from '@popilot/core/models.ts';
