/**
 * The clock of the demo: one clock for the script that records the demo state
 * (`pnpm demo:enregistrer`), the server, the evals and the e2e tests. It is the day of the demo
 * (`workspace.demoToday`) from 8 a.m. in Paris, or from just after the latest date the state
 * already holds on that day (it never goes back), the time then running as the real one.
 *
 * Why one clock: the demo state is dated on the day of the demo (its analyses at 8 a.m. on the
 * 27/11). A server on the real clock dated the photo « Avant le courrier du jour » on the real day
 * (the 19/11): every morning feedback looked analyzed after it, and the brief written after the
 * courrier counted 60 new feedbacks instead of 6 (review of the 19/11, § 3.1); the facts, so the
 * fingerprint of the recorded brief, changed with the real date. On one clock that never goes
 * back, « after a photo » never depends on the day the demo is played, nor on a restart.
 *
 * The ledger keeps the real time: it counts real money (cost of the day, month of spending).
 */
import { parisDayOf } from './needs/dates.ts';

/** Hour of the demo day the clock starts at (Paris time). */
export const DEMO_DAY_START = '08:00';

/** Margin after the latest date of the state, when the clock starts after it. */
export const AFTER_STATE_MS = 60_000;

const parisOffset = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Paris',
  timeZoneName: 'longOffset',
});

/** Offset of Paris on a day (`+01:00` in winter, `+02:00` in summer). */
export function parisOffsetOn(day: string): string {
  const noon = new Date(`${day}T12:00:00Z`);
  const name = parisOffset.formatToParts(noon).find((p) => p.type === 'timeZoneName')?.value;
  const offset = name?.replace('GMT', '') ?? '';
  return offset === '' ? '+00:00' : offset;
}

/** The start of the demo day: 8 a.m. in Paris on `demoToday` (`AAAA-MM-JJ`), in milliseconds. */
export function demoDayStart(demoToday: string): number {
  const at = Date.parse(`${demoToday}T${DEMO_DAY_START}:00${parisOffsetOn(demoToday)}`);
  if (Number.isNaN(at)) throw new Error(`Jour de démo illisible : ${demoToday}`);
  return at;
}

const ISO_DATE_TIME =
  /"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))"/g;

/**
 * The latest date of a day (Paris time) written in these texts (the JSON files of a state), in
 * milliseconds, or null. Dates of other days are left out (the real dates of the metadata, the
 * past weeks of the feedbacks).
 */
export function latestDateOn(day: string, texts: Iterable<string>): number | null {
  let latest: number | null = null;
  for (const text of texts) {
    for (const match of text.matchAll(ISO_DATE_TIME)) {
      const iso = match[1] as string;
      const at = Date.parse(iso);
      if (Number.isNaN(at) || parisDayOf(iso) !== day) continue;
      if (latest === null || at > latest) latest = at;
    }
  }
  return latest;
}

/** Options of the clock. */
export interface DemoClockOptions {
  /** The latest date the state already holds (`latestDateOn`): the clock starts after it. */
  notBefore?: number | null;
  /** Real time in milliseconds (tests). */
  now?: () => number;
}

/**
 * The clock of the demo: 8 a.m. on the day of the demo when it is created (or one minute after
 * `notBefore`, when later), then the time runs as the real one.
 */
export function demoClock(demoToday: string, options: DemoClockOptions = {}): () => Date {
  const now = options.now ?? Date.now;
  const after = options.notBefore == null ? Number.NEGATIVE_INFINITY : options.notBefore;
  const start = Math.max(demoDayStart(demoToday), after + AFTER_STATE_MS);
  const startedAt = now();
  return () => new Date(start + (now() - startedAt));
}
