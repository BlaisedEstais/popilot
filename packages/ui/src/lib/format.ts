/**
 * French formats of the figures every POpilot app shows: euros, dollars (the model's costs),
 * counts, percentages, durations and moments. Pure, no dependency: the apps and the workers can
 * share them. Dates are shown in Paris time, the time of the demo.
 */

const TIME_ZONE = 'Europe/Paris';

const integer = new Intl.NumberFormat('fr-FR');
const eur = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const usd = (min: number, max: number) =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: min,
    maximumFractionDigits: max,
  });
const usdTiny = usd(4, 4);
const usdSmall = usd(2, 3);
const usdLarge = usd(2, 2);
const day = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: TIME_ZONE,
});
const weekday = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: TIME_ZONE,
});
const time = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: TIME_ZONE,
});
const timeSeconds = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: TIME_ZONE,
});

/**
 * The thousands separator of the screens: a no-break space (U+00A0). `Intl` writes a narrow one
 * (U+202F), that the interface's font, Instrument Sans, draws about 1 px wide: « 1 920 € » read
 * « 1920 € » (25/11). Same width as a plain space, and the amount still never breaks.
 */
function wideGroups(text: string): string {
  return text.replace(/\u202f/g, '\u00a0');
}

/** A whole number with French thousands separators: « 1 060 ». */
export function formatInt(n: number): string {
  return wideGroups(integer.format(n));
}

/** Euros, no cents: « 117 504 € ». */
export function formatEur(n: number): string {
  return wideGroups(eur.format(n));
}

/** Euros in short form for tight places: « 117 k€ », « 5,2 M€ ». */
export function formatEurShort(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) {
    return `${(n / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M€`;
  }
  if (abs >= 1000) return `${Math.round(n / 1000).toLocaleString('fr-FR')} k€`;
  return formatEur(n);
}

/**
 * Dollars, « 0,42 $ »: four decimals under a cent (a call costs a fraction of a cent: « 0,0009 $ »),
 * up to three under a dollar (« 0,062 $ »), two above (« 1,80 $ »).
 */
export function formatUsd(amount: number): string {
  const abs = Math.abs(amount);
  if (abs !== 0 && abs < 0.01) return usdTiny.format(amount);
  if (abs < 1) return usdSmall.format(amount);
  return usdLarge.format(amount);
}

/** A share: « 64 % » (the narrow no-break space comes from `Intl`). */
export function formatPercent(ratio: number, digits = 0): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'percent',
    maximumFractionDigits: digits,
  }).format(ratio);
}

/** A duration: « 850 ms », « 2,4 s », « 1 min 05 s ». */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
}

/** A day: « 27 nov. ». */
export function formatDay(iso: string | Date): string {
  return day.format(new Date(iso));
}

/** A day with its weekday: « vendredi 27 novembre ». */
export function formatWeekday(iso: string | Date): string {
  return weekday.format(new Date(iso));
}

/** A time of day: « 14:32 », or « 14:32:05 » with the seconds. */
export function formatTime(iso: string | Date, seconds = false): string {
  return (seconds ? timeSeconds : time).format(new Date(iso));
}

/** How long ago, in words: « à l'instant », « il y a 4 min », « il y a 2 h », « hier ». */
export function formatAgo(iso: string | Date, now: Date = new Date()): string {
  const s = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 45) return 'à l’instant';
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86_400) return `il y a ${Math.round(s / 3600)} h`;
  if (s < 172_800) return 'hier';
  return `le ${formatDay(iso)}`;
}

/** « 1 demande », « 3 demandes »: a count with its noun, the plural taken from `plural` or an « s ». */
export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${formatInt(n)} ${Math.abs(n) >= 2 ? pluralForm : singular}`;
}
