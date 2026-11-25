/**
 * The demo's clock. A tool never writes the real time in its data (docs/chantiers/v2-vague-2.md,
 * « Déterminisme »): a change made by hand in a world (a task moved in Jalon, a note added in the
 * back-office) is dated on the demo's calendar, from Friday 27/11/2026 at 10:58:30 (Paris), the
 * « now » of a new world in POpilot and in the other tools (`DEMO_MORNING` of `@popilot/tool-kit`,
 * jury review of 24/11/2026, m6), one minute further for each change of that tool's world. Two worlds playing the same moves get the
 * same dates; a replay finds the same data. Writes that bring their own date (the scenarios'
 * arrivals) keep it.
 */

/** The demo's day (`DEMO_TODAY` of `@popilot/world-data`). */
export const DEMO_DAY = '2026-11-27';

/** Where the clock of hand-made changes starts: 27/11/2026, 10:58:30 in Paris (UTC+1 in November). */
const START_UTC_MS = Date.UTC(2026, 10, 27, 9, 58, 30);

/** Paris is at UTC+1 for the whole demo calendar used by the clock (November and December). */
const PARIS_OFFSET_MINUTES = 60;

/** The date of the n-th hand-made change of a tool's world (n from 1): `2026-11-27T10:59:30+01:00`. */
export function demoTime(n: number): string {
  const local = new Date(START_UTC_MS + Math.max(0, n) * 60_000 + PARIS_OFFSET_MINUTES * 60_000);
  return `${local.toISOString().slice(0, 19)}+01:00`;
}
