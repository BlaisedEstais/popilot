/**
 * The cost guard's rules (docs/v2/architecture.md § « La garde des coûts »): every paid model call
 * of the demo, all worlds together, first reserves its estimated price; the reservation is refused
 * when it would take the day past 20 $ or the week past 50 $ (Blaise's caps, docs/chantiers/
 * v2-cahier.md § 8), and the demo then replays recorded answers until the period ends. A mail warns
 * at 60 % of either cap, another when a cap stops a call. Days and weeks are Paris time (a day
 * starts at midnight, a week on Monday): the counters reset when Blaise expects them to.
 * Pure: the `CostGuard` Durable Object (apps/popilot/worker) stores the spending and calls these.
 */

/** The caps, in dollars, and the share of a cap that sends the warning. */
export interface CostCaps {
  readonly dayUsd: number;
  readonly weekUsd: number;
  readonly warnRatio: number;
}

/** Blaise's caps (23/11/2026): 20 $ a day, 50 $ a week, a mail at 60 %. */
export const DEFAULT_CAPS: CostCaps = { dayUsd: 20, weekUsd: 50, warnRatio: 0.6 };

/** Reads caps from the Worker's variables (`COST_DAY_USD`…), falling back to the defaults. */
export function capsFromVars(vars: {
  COST_DAY_USD?: string;
  COST_WEEK_USD?: string;
  COST_WARN_RATIO?: string;
}): CostCaps {
  const num = (value: string | undefined, fallback: number, max: number) => {
    const n = Number(value);
    return value !== undefined && Number.isFinite(n) && n > 0 && n <= max ? n : fallback;
  };
  return {
    // Never above Blaise's caps through a variable: raising them is a code change, reviewed.
    dayUsd: num(vars.COST_DAY_USD, DEFAULT_CAPS.dayUsd, DEFAULT_CAPS.dayUsd),
    weekUsd: num(vars.COST_WEEK_USD, DEFAULT_CAPS.weekUsd, DEFAULT_CAPS.weekUsd),
    warnRatio: num(vars.COST_WARN_RATIO, DEFAULT_CAPS.warnRatio, 1),
  };
}

const PARIS_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The Paris calendar day of an instant: `2026-11-23`. */
export function parisDay(at: Date): string {
  return PARIS_DATE.format(at);
}

/** The ISO week of the Paris day of an instant: `2026-W48` (weeks start on Monday). */
export function parisWeek(at: Date): string {
  const [y, m, d] = parisDay(at).split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.getUTCDay() || 7; // Monday 1 … Sunday 7
  date.setUTCDate(date.getUTCDate() + 4 - weekday); // the Thursday of that week names its year
  const year = date.getUTCFullYear();
  const week = Math.ceil(((date.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** What was spent (or reserved) in the current day and week. */
export interface PeriodTotals {
  readonly day: string;
  readonly week: string;
  readonly dayUsd: number;
  readonly weekUsd: number;
}

/** Why a call is refused. */
export type RefusalReason = 'day_cap' | 'week_cap';

/** Whether a call of this estimated price may go to the model now. */
export function canSpend(
  totals: PeriodTotals,
  estimateUsd: number,
  caps: CostCaps,
): { ok: true } | { ok: false; reason: RefusalReason } {
  if (totals.weekUsd + estimateUsd > caps.weekUsd) return { ok: false, reason: 'week_cap' };
  if (totals.dayUsd + estimateUsd > caps.dayUsd) return { ok: false, reason: 'day_cap' };
  return { ok: true };
}

/** A mail of the guard, kept in its outbox until it is sent. */
export interface CostAlert {
  /** Sent once per key: `day:2026-11-23:warn`, `week:2026-W48:cap`. */
  readonly key: string;
  readonly period: 'day' | 'week';
  readonly level: 'warn' | 'cap';
  readonly spentUsd: number;
  readonly capUsd: number;
  readonly subject: string;
  readonly body: string;
}

/** Dollars in French: `12,04 $`. */
export function formatUsd(usd: number): string {
  return `${usd.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
}

const SENDER =
  'Envoyé par le Worker popilot-agent (garde des coûts, apps/popilot/worker), dépôt popilot.';

function periodWords(period: 'day' | 'week', key: string): { the: string; until: string } {
  return period === 'day'
    ? { the: `du jour (${key})`, until: 'minuit, heure de Paris' }
    : { the: `de la semaine (${key})`, until: 'lundi 0 h, heure de Paris' };
}

/** The warning mails that a spending change crosses (none when nothing crosses 60 %). */
export function warningsCrossed(
  before: PeriodTotals,
  after: PeriodTotals,
  caps: CostCaps,
): CostAlert[] {
  const alerts: CostAlert[] = [];
  const check = (period: 'day' | 'week', key: string, was: number, now: number, cap: number) => {
    const line = cap * caps.warnRatio;
    if (was >= line || now < line) return;
    const words = periodWords(period, key);
    const pct = Math.round(caps.warnRatio * 100);
    alerts.push({
      key: `${period}:${key}:warn`,
      period,
      level: 'warn',
      spentUsd: now,
      capUsd: cap,
      subject: `[Cloudflare · POpilot] ${pct} % du plafond ${words.the} : ${formatUsd(now)} sur ${formatUsd(cap)}`,
      body: [
        `Les appels au modèle de la démo POpilot ont coûté ${formatUsd(now)} sur la période ${words.the}, soit plus de ${pct} % du plafond de ${formatUsd(cap)}.`,
        `Au plafond, la démo passe toute seule en rejeu (réponses enregistrées) jusqu'à ${words.until}, et le dit à l'écran.`,
        'À faire : rien si ce sont des visites attendues (le jury, des tests). Sinon, voir la page Coûts de POpilot et, en cas d’abus, retirer le code d’accès aux appels réels (secret ACCESS_CODES_SHA256 du Worker popilot-agent).',
        SENDER,
      ].join('\n\n'),
    });
  };
  if (before.day === after.day) check('day', after.day, before.dayUsd, after.dayUsd, caps.dayUsd);
  else check('day', after.day, 0, after.dayUsd, caps.dayUsd);
  if (before.week === after.week)
    check('week', after.week, before.weekUsd, after.weekUsd, caps.weekUsd);
  else check('week', after.week, 0, after.weekUsd, caps.weekUsd);
  return alerts;
}

/** The mail sent when a cap first stops a call in a period. */
export function capReachedAlert(
  totals: PeriodTotals,
  reason: RefusalReason,
  caps: CostCaps,
): CostAlert {
  const period = reason === 'day_cap' ? 'day' : 'week';
  const key = period === 'day' ? totals.day : totals.week;
  const spent = period === 'day' ? totals.dayUsd : totals.weekUsd;
  const cap = period === 'day' ? caps.dayUsd : caps.weekUsd;
  const words = periodWords(period, key);
  return {
    key: `${period}:${key}:cap`,
    period,
    level: 'cap',
    spentUsd: spent,
    capUsd: cap,
    subject: `[Cloudflare · POpilot] Plafond ${words.the} atteint : la démo passe en rejeu`,
    body: [
      `Un appel au modèle a été refusé : il aurait dépassé le plafond ${words.the} (${formatUsd(spent)} dépensés ou réservés sur ${formatUsd(cap)}).`,
      `Jusqu'à ${words.until}, la démo rejoue les réponses enregistrées et le dit à l'écran ; la génération libre est indisponible.`,
      'À faire : rien pour rester dans le budget. Pour le relever, c’est un changement de code relu (DEFAULT_CAPS, packages/platform/src/costs.ts) : les variables du Worker ne peuvent que le baisser.',
      SENDER,
    ].join('\n\n'),
  };
}
