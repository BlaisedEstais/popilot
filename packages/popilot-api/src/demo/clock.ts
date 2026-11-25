/**
 * The demo's clock: the world's calendar (Friday 27/11/2026, Paris, UTC+1 all along: no change of
 * hour between the dates of the demo), moved by the real time at `speed` (1 in the screens, more
 * in the tests). Never the real date in the data.
 */

const PARIS_OFFSET_MS = 3_600_000;

/** `2026-11-27T11:00:20+01:00` for an instant (milliseconds since 1970). */
export function worldIso(ms: number): string {
  const d = new Date(ms + PARIS_OFFSET_MS);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+01:00`;
}

/** The instant of an ISO date of the world. */
export function worldMs(iso: string): number {
  return Date.parse(iso);
}

/** « 11:00:20 » in Paris. */
export function worldClockTime(ms: number): string {
  return worldIso(ms).slice(11, 19);
}

export class DemoClock {
  private base: number;
  private startedAt: number;
  readonly speed: number;
  private readonly realNow: () => number;

  constructor(start: string, speed: number, realNow: () => number = () => Date.now()) {
    this.base = worldMs(start);
    this.speed = speed;
    this.realNow = realNow;
    this.startedAt = realNow();
  }

  /** The world's instant now. */
  now(): number {
    return this.base + (this.realNow() - this.startedAt) * this.speed;
  }

  iso(): string {
    return worldIso(this.now());
  }

  /** Moves the world's clock to an instant (the start of a scenario). */
  set(iso: string): void {
    this.base = worldMs(iso);
    this.startedAt = this.realNow();
  }

  /** Real milliseconds for a duration of the world (a step of 1,1 s, the 10 s between arrivals). */
  real(worldDurationMs: number): number {
    return Math.max(0, Math.round(worldDurationMs / this.speed));
  }
}
