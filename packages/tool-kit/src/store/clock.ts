/**
 * The demo's clock, per tool and per world. The world lives on Friday 27/11/2026 (`DEMO_TODAY` of
 * `@popilot/world-data`), never at the real time (docs/chantiers/v2-vague-2.md, « Déterminisme »).
 * A tool's « now » is the latest moment it holds: the last ticket, mail or comment it received.
 * An arrival keeps its own date (the scenario's); a write made by a person or by POpilot (a reply,
 * a note, a status) comes one minute after the latest moment. So the same actions in the same
 * order always give the same dates, and a reply is never older than what it answers.
 * Pure: runs in Workers and in Node (tests).
 */
import type { Sql } from '@popilot/platform/sql';

/** The day of the demo. */
export const DEMO_DAY = '2026-11-27';
/**
 * The clock of a new world, before any arrival: the « now » POpilot shows in a new world (its world
 * clock starts at 10:58:30, `apps/popilot/worker/src/orchestration/store.ts`), so that a tool and
 * POpilot tell the same time (jury review of 24/11/2026, m6). The state « avant » ends at 9:00, when
 * Camille validated everything; the first scenario (« Petit ») arrives at 11:00.
 */
export const DEMO_MORNING = '2026-11-27T10:58:30+01:00';

const PARIS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** A moment as the world's dates are written: Paris time with its offset (`2026-11-27T10:05:00+01:00`). */
export function parisIso(ms: number): string {
  const whole = Math.floor(ms / 1000) * 1000;
  const parts: Record<string, string> = {};
  for (const p of PARIS.formatToParts(new Date(whole))) parts[p.type] = p.value;
  const local = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  const offset = Math.round((local - whole) / 60_000);
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** The later of two moments (compared as instants: `+01:00` and `+02:00` dates mix). */
export function later(a: string, b: string): string {
  return Date.parse(b) > Date.parse(a) ? b : a;
}

/** The latest of many moments, or the fallback when there is none. */
export function latest(dates: Iterable<string>, fallback = DEMO_MORNING): string {
  let out = fallback;
  for (const d of dates) out = later(out, d);
  return out;
}

/** Key/value table of a tool's object (created by `TOOL_BASE_MIGRATION`). */
export class Meta {
  readonly #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  get(key: string): string | null {
    return (
      this.#sql.exec<{ value: string }>('SELECT value FROM meta WHERE key = ?', key).toArray()[0]
        ?.value ?? null
    );
  }

  set(key: string, value: string): void {
    this.#sql.exec(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      key,
      value,
    );
  }
}

/** The tool's clock (kept in `meta`, key `clock`). */
export class DemoClock {
  readonly #meta: Meta;

  constructor(meta: Meta) {
    this.#meta = meta;
  }

  /** The latest moment the tool holds. */
  now(): string {
    return this.#meta.get('clock') ?? DEMO_MORNING;
  }

  /** Something dated arrived (a scenario's ticket): the clock moves to it if it is later. */
  observe(at: string): void {
    const now = this.now();
    const next = later(now, at);
    if (next !== now || this.#meta.get('clock') === null) this.#meta.set('clock', next);
  }

  /**
   * A write POpilot makes on validation, with its world's time (seconde revue du 25/11, m6: a reply
   * posted in Support at 11:01 while POpilot said 11:10): that time when it is later than the tool's
   * « now », so both tell the same hour; else one minute after the latest moment (never back).
   */
  stamp(at?: string | null): string {
    if (at && Date.parse(at) > Date.parse(this.now())) {
      const next = parisIso(Date.parse(at));
      this.#meta.set('clock', next);
      return next;
    }
    return this.tick();
  }

  /** A write without a date of its own: one minute after the latest moment, which it becomes. */
  tick(): string {
    const next = parisIso(Date.parse(this.now()) + 60_000);
    this.#meta.set('clock', next);
    return next;
  }
}
