/**
 * The product as POpilot's prompts describe it (from `@popilot/world-data/popilot`: the product
 * documentation, the roadmap's horizons), and small helpers shared by the orchestration: the staff's
 * names, the plans, the world's dates (Paris, the demo's calendar), money in French. Pure.
 */
import type { ProductContext } from '@popilot/ai/pipelines/orchestration/context.ts';
import { backoffice } from '@popilot/world-data/backoffice';
import { COST_BY_POINTS } from '@popilot/world-data/common';
import { popilot } from '@popilot/world-data/popilot';

export const DEMO_TODAY = popilot.state.demoToday;

/** The context every prompt shares (stable: the same for every world, so the same fingerprints). */
export const PRODUCT: ProductContext = {
  company: 'Jalon',
  today: DEMO_TODAY,
  description:
    'Jalon (jalon.app) est un SaaS français de gestion de projet (Nantes, 85 salariés, environ 1 060 comptes clients, 5,2 M€ d’ARR) : projets et tâches, planning Gantt, Kanban, temps passés, vue Charge, rapports, appli mobile, intégrations et API. Ses clients sont des PME et des grands comptes du BTP, de l’ingénierie, des agences et des services ; plans Free, Pro, Business et Enterprise. Les comptes Enterprise et les Business à 10 000 € d’ARR ou plus ont un chargé de compte (AM) ; les autres sont en self-serve.',
  docs: popilot.docs.map((d) => ({ id: d.id, title: d.title, content: d.content })),
  horizons: popilot.roadmap.horizons.map((h) => `${h.label} (${h.id}) : ${h.period}. ${h.rules}`),
};

const staff = new Map(backoffice.staff.map((e) => [e.id, e]));

/** An employee's name, or null. */
export function staffName(id: string | null | undefined): string | null {
  return id ? (staff.get(id)?.name ?? null) : null;
}

/** An employee by id. */
export function employee(id: string | null | undefined) {
  return id ? (staff.get(id) ?? null) : null;
}

/** The head of support (regles-brouillons.md, rule 6) and marketing (rule 9). */
export const HEAD_OF_SUPPORT = backoffice.staff.find((e) => e.name === 'Manon Delcourt') ?? null;
export const MARKETING = backoffice.staff.find((e) => e.name === 'Bérénice Caron') ?? null;

/** An employee by e-mail (a colleague who forwards). */
export function employeeByEmail(email: string | null | undefined) {
  if (!email) return null;
  return backoffice.staff.find((e) => e.email.toLowerCase() === email.toLowerCase()) ?? null;
}

export const PLAN_LABELS: Record<string, string> = {
  free: 'Free',
  pro: 'Pro',
  business: 'Business',
  enterprise: 'Enterprise',
};

const eur = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** « 153 600 € ». */
export function euros(n: number): string {
  return `${eur.format(n).replace(/ | /g, ' ')} €`;
}

/** The Claude cost of a version, from its points (DOC-12). */
export function claudeCost(points: number): number {
  return COST_BY_POINTS[points] ?? Math.round(points * 5.5 * 10) / 10;
}

/** The scale DOC-12, in words, for the prompts. */
export const COST_SCALE = Object.entries(COST_BY_POINTS)
  .map(([p, usd]) => `${p} pts ≈ ${usd} $`)
  .join(' ; ');

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A world instant as an ISO date with the Paris offset (`2026-11-27T11:00:00+01:00`). The demo lives
 * in November (no summer time): +01:00.
 */
export function parisIso(ms: number): string {
  const d = new Date(ms + 3_600_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+01:00`;
}

/** An ISO date of the world plus some minutes. */
export function plusMinutes(iso: string, minutes: number): string {
  return parisIso(Date.parse(iso) + minutes * 60_000);
}

/** The later of two ISO dates. */
export function later(a: string, b: string): string {
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

/** « 27/11 à 11 h 00 ». */
export function shortDate(iso: string): string {
  const d = new Date(Date.parse(iso) + 3_600_000);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} à ${d.getUTCHours()} h ${pad(d.getUTCMinutes())}`;
}

/** The reference tickets (delivered, measured), the anchors of an estimation. */
export const ANCHORS = popilot.tickets
  .filter((t) => t.isReference && t.storyPoints !== null)
  .map((t) => ({ id: t.id, title: t.title, points: t.storyPoints as number }));

/** The cycle's capacity (short horizon) and its DSDM limits. */
export function cycleLimits(): { total: number; must: number; mustShould: number } {
  const short = popilot.roadmap.horizons.find((h) => h.id === 'short');
  const total = short?.capacityPoints ?? 64;
  return {
    total,
    must: Math.round(total * 0.6 * 10) / 10,
    mustShould: Math.round(total * 0.8 * 10) / 10,
  };
}

// ─── words for the PO (vague 3: no English leaking, plurals right) ──────────────────────────────

export const HORIZON_LABELS: Record<string, string> = {
  short: 'court terme',
  medium: 'moyen terme',
  long: 'long terme',
};

export const MOSCOW_LABELS: Record<string, string> = {
  must: 'Must',
  should: 'Should',
  could: 'Could',
  wont: 'Won’t',
};

export const PRIORITY_LABELS: Record<number, string> = {
  4: '4 💣 Bloquant',
  3: '3 🔥 Urgent',
  2: '2 ✢ Important',
  1: '1 — Pour plus tard',
};

export const KIND_LABELS: Record<string, string> = {
  bug: 'bug',
  feature: 'fonctionnalité',
  improvement: 'amélioration',
  tech_debt: 'dette technique',
  to_clarify: 'à préciser',
};

/** « 1 demande », « 3 demandes » (the plural given when it is not just an « s »). */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n > 1 ? many : one}`;
}

/** « 4,50 $ » (French decimals). */
export function dollars(n: number): string {
  return `${n.toLocaleString('fr-FR', { minimumFractionDigits: n < 10 && n % 1 !== 0 ? 2 : 0, maximumFractionDigits: 2 })} $`;
}

/** « 174 k€ » (or « 9 600 € » under 10 000 €). */
export function kEuros(n: number): string {
  return n >= 10_000 ? `${Math.round(n / 1000).toLocaleString('fr-FR')} k€` : euros(n);
}

/**
 * The accounts behind something, one definition everywhere (🔥 4): customers and their ARR, then
 * prospects and their potential ARR, apart. « 2 clients (174 k€ d’ARR) + 3 prospects (333 k€
 * potentiels) », « aucun compte retrouvé ».
 */
export function accountsPhrase(
  customers: number,
  arrEur: number,
  prospects: number,
  prospectArrEur: number,
): string {
  const parts: string[] = [];
  if (customers > 0) parts.push(`${plural(customers, 'client')} (${kEuros(arrEur)} d’ARR)`);
  if (prospects > 0)
    parts.push(`${plural(prospects, 'prospect')} (${kEuros(prospectArrEur)} potentiels)`);
  return parts.length > 0 ? parts.join(' + ') : 'aucun compte retrouvé';
}

/** « 27/11 » from an ISO date or datetime. */
export function dayMonth(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** A value that is only a date or a moment (a field, not a text): left as it is. */
const ISO_VALUE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/**
 * Dates in a text written for a reader, the French way (seconde revue du 25/11, n7: « la mise en
 * production du 2026-11-26 », « renouvellement le 2027-06-30 », « (2026.11.26) »): `2026-11-26` and
 * `2026.11.26` become `26/11/2026`. The model copies them from the journals and the back-office; the
 * texts are rewritten when they are shown or delivered, never in what the prompts are given (the
 * recorded answers keep their fingerprints). A value that is only a date stays ISO (a field).
 */
export function frenchDates(text: string): string {
  if (ISO_VALUE.test(text)) return text;
  return text.replace(
    /(?<![\d/.-])(20\d{2})[-.](0[1-9]|1[0-2])[-.](0[1-9]|[12]\d|3[01])(?![\d-]|\.\d|T\d)/g,
    (_, y: string, m: string, d: string) => `${d}/${m}/${y}`,
  );
}

/** `frenchDates` on every text of a view (its date fields, ISO values, are left as they are). */
export function frenchDatesDeep<T>(value: T): T {
  if (typeof value === 'string') return frenchDates(value) as T;
  if (Array.isArray(value)) return value.map((v) => frenchDatesDeep(v)) as T;
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, frenchDatesDeep(v)]),
    ) as T;
  return value;
}
