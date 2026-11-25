/**
 * French formats of the figures written in the explanations, the prompts and the interface
 * (pure: `Intl` only, so the server and the browser write exactly the same sentences).
 */
import type { Moscow, RiceImpact } from '../prioritization.ts';

const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const parisDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const longDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** « 332 736 € ». */
export function euros(amount: number): string {
  return `${integer.format(Math.round(amount))} €`;
}

/** « 1 060 ». */
export function int(n: number): string {
  return integer.format(Math.round(n));
}

/** « 35,1 », « 4 ». */
export function dec1(n: number): string {
  return oneDecimal.format(n);
}

/** « 0,85 ». */
export function dec2(n: number): string {
  return twoDecimals.format(n);
}

/** « 80 % ». */
export function percent(share: number): string {
  return `${integer.format(Math.round(share * 100))} %`;
}

/** « 1 compte », « 9 comptes ». */
export function plural(n: number, one: string, many: string = `${one}s`): string {
  return `${int(n)} ${Math.abs(n) < 2 ? one : many}`;
}

/** « 0,6 point », « 38,4 points »: one decimal, and the singular below 2, as in French. */
export function pluralDec1(n: number, one: string, many: string = `${one}s`): string {
  return `${dec1(n)} ${Math.abs(Math.round(n * 10) / 10) < 2 ? one : many}`;
}

/** « aujourd’hui », « hier », « il y a 3 jours ». */
export function sinceText(days: number): string {
  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'hier';
  return `il y a ${int(days)} jours`;
}

/** The calendar day of an instant in Paris (`AAAA-MM-JJ`). */
export function parisDate(iso: string): string {
  return parisDay.format(new Date(iso));
}

/** Days from one calendar day to another (`AAAA-MM-JJ`), positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(
    Number(from.slice(0, 4)),
    Number(from.slice(5, 7)) - 1,
    Number(from.slice(8, 10)),
  );
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

/** A calendar day moved by some days (`AAAA-MM-JJ`). */
export function addDays(day: string, days: number): string {
  const t = Date.UTC(
    Number(day.slice(0, 4)),
    Number(day.slice(5, 7)) - 1,
    Number(day.slice(8, 10)),
  );
  return new Date(t + days * 86_400_000).toISOString().slice(0, 10);
}

/** « 17 novembre ». */
export function dayMonth(day: string): string {
  return longDate.format(new Date(`${day}T00:00:00Z`));
}

/** French names of the impact levels (Intercom). */
export const IMPACT_LABEL: Record<RiceImpact, string> = {
  3: 'massif',
  2: 'fort',
  1: 'moyen',
  0.5: 'faible',
  0.25: 'minime',
};

/** French names of the MoSCoW categories. */
export const MOSCOW_LABEL: Record<Moscow, string> = {
  must: 'Must',
  should: 'Should',
  could: 'Could',
  wont: 'Won’t',
};

/** « 1er », « 2e ». */
export function ordinal(rank: number): string {
  return rank === 1 ? '1er' : `${rank}e`;
}

/** A MoSCoW rule without its leading category (« Must : bloque des signatures » → « bloque des signatures »). */
export function ruleText(rule: string): string {
  return rule.replace(/^\s*(must|should|could|won['’]t)\s*:\s*/i, '').replace(/\.\s*$/, '');
}
