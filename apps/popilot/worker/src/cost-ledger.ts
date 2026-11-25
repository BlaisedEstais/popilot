/**
 * The cost guard's ledger (docs/v2/architecture.md § « La garde des coûts »), kept by the
 * `CostGuard` Durable Object, a single one for the whole demo. Plain logic over SQL, tested on
 * Node's SQLite.
 *
 * A paid model call, from any world, goes: `reserve` (its estimated price, refused past a cap) →
 * the call → `settle` (its real price, from the provider's token counts) or `cancel` (not made).
 * A reservation never settled (a Worker stopped in the middle) expires after `ttlMs` and keeps
 * counting at its estimate: the provider may have billed it. The guard's mails wait in `outbox`,
 * one per key, until a sender is configured to send them.
 */
import {
  type CostAlert,
  type CostCaps,
  canSpend,
  capReachedAlert,
  type PeriodTotals,
  parisDay,
  parisWeek,
  type RefusalReason,
  warningsCrossed,
} from '@popilot/platform/costs';
import { migrate, type Sql } from '@popilot/platform/sql';

export const COST_MIGRATIONS: readonly string[] = [
  `CREATE TABLE spend (
     id TEXT PRIMARY KEY,
     at TEXT NOT NULL,
     day TEXT NOT NULL,
     week TEXT NOT NULL,
     world TEXT,
     task TEXT NOT NULL,
     estimate_usd REAL NOT NULL,
     actual_usd REAL,
     status TEXT NOT NULL CHECK (status IN ('reserved', 'settled', 'expired', 'cancelled')),
     expires_at TEXT NOT NULL,
     settled_at TEXT,
     provider TEXT,
     model TEXT
   );
   CREATE INDEX spend_day ON spend (day, status);
   CREATE INDEX spend_week ON spend (week, status);
   CREATE INDEX spend_open ON spend (status, expires_at);
   CREATE TABLE refusals (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     at TEXT NOT NULL,
     day TEXT NOT NULL,
     week TEXT NOT NULL,
     world TEXT,
     task TEXT NOT NULL,
     estimate_usd REAL NOT NULL,
     reason TEXT NOT NULL
   );
   CREATE INDEX refusals_day ON refusals (day, reason);
   CREATE INDEX refusals_week ON refusals (week, reason);
   CREATE TABLE outbox (
     key TEXT PRIMARY KEY,
     at TEXT NOT NULL,
     period TEXT NOT NULL,
     level TEXT NOT NULL,
     spent_usd REAL NOT NULL,
     cap_usd REAL NOT NULL,
     subject TEXT NOT NULL,
     body TEXT NOT NULL,
     sent_at TEXT,
     attempts INTEGER NOT NULL DEFAULT 0,
     last_error TEXT
   );`,
  // 23/11/2026, portage: the providers' state of the V1 (Anthropic paused 6 h after a 402),
  // global to the demo instead of a file per process; who a reservation is for, from the start.
  `CREATE TABLE providers (
     provider TEXT PRIMARY KEY,
     paused_until TEXT,
     paused_at TEXT,
     reason TEXT
   );
   CREATE INDEX spend_provider ON spend (provider, at);`,
];

/** How long Anthropic is left aside after a 402 (credits spent), as in the V1. */
export const ANTHROPIC_PAUSE_MS = 6 * 60 * 60 * 1000;

/** How long a reservation waits for its real price before it expires (a model call's time, and more). */
export const RESERVATION_TTL_MS = 15 * 60 * 1000;

/** A call to reserve. */
export interface ReserveRequest {
  /** The AI task (V1 names: `analyze_feedback`, `write_story`…). */
  readonly task: string;
  /** The world it is made for (null outside a world: a script, a test). */
  readonly world: string | null;
  /** Its estimated price: the prompt's tokens and the most output tokens it may write. */
  readonly estimateUsd: number;
  /** Who it is for (the monthly cap of the OpenAI backup reads it). */
  readonly provider?: string;
  readonly model?: string;
}

/** Where the demo stands for one period. */
export interface PeriodStatus {
  readonly key: string;
  readonly spentUsd: number;
  readonly capUsd: number;
  readonly warnUsd: number;
}

/** What the screens show (« Coûts » in POpilot) and what the AI layer reads before a call. */
export interface GuardStatus {
  readonly day: PeriodStatus;
  readonly week: PeriodStatus;
  /** `live`: real calls allowed; `replay`: a cap stopped a call in this period. */
  readonly mode: 'live' | 'replay';
  readonly reason: RefusalReason | null;
  /** Mails of the guard not sent yet. */
  readonly unsentAlerts: number;
}

export type ReserveResult =
  | { readonly ok: true; readonly id: string; readonly status: GuardStatus }
  | { readonly ok: false; readonly reason: RefusalReason; readonly status: GuardStatus };

const round = (usd: number) => Math.round(usd * 1_000_000) / 1_000_000;

/** The ledger of the whole demo. */
export class CostLedger {
  private readonly sql: Sql;
  private readonly caps: CostCaps;
  private readonly now: () => Date;
  private readonly newId: () => string;

  constructor(sql: Sql, caps: CostCaps, options: { now?: () => Date; newId?: () => string } = {}) {
    this.sql = sql;
    this.caps = caps;
    this.now = options.now ?? (() => new Date());
    this.newId = options.newId ?? (() => crypto.randomUUID());
    migrate(sql, COST_MIGRATIONS);
  }

  /** Spent and reserved in the current day and week (expired reservations count, cancelled ones not). */
  totals(): PeriodTotals {
    const now = this.now();
    const day = parisDay(now);
    const week = parisWeek(now);
    const sum = (column: 'day' | 'week', key: string) =>
      this.sql
        .exec<{ usd: number }>(
          `SELECT COALESCE(SUM(COALESCE(actual_usd, estimate_usd)), 0) AS usd FROM spend WHERE ${column} = ? AND status != 'cancelled'`,
          key,
        )
        .one().usd;
    return { day, week, dayUsd: round(sum('day', day)), weekUsd: round(sum('week', week)) };
  }

  /** Reservations past their time become `expired` (still counted, at their estimate). */
  expireStale(): number {
    return this.sql.exec(
      "UPDATE spend SET status = 'expired' WHERE status = 'reserved' AND expires_at <= ?",
      this.now().toISOString(),
    ).rowsWritten;
  }

  /** Asks to spend: a reservation, or a refusal that switches the demo to replay for the period. */
  reserve(request: ReserveRequest): ReserveResult {
    if (!Number.isFinite(request.estimateUsd) || request.estimateUsd < 0)
      throw new Error('The estimate must be a positive number of dollars.');
    this.expireStale();
    const before = this.totals();
    const now = this.now();
    // Once a cap has stopped a call, the rest of the period is replayed: no flipping back and forth
    // between real and replayed answers as small calls would still fit.
    const blocked = this.blockedReason(before);
    const decision: { ok: true } | { ok: false; reason: RefusalReason } =
      blocked === null
        ? canSpend(before, request.estimateUsd, this.caps)
        : { ok: false, reason: blocked };
    if (!decision.ok) {
      this.sql.exec(
        'INSERT INTO refusals (at, day, week, world, task, estimate_usd, reason) VALUES (?, ?, ?, ?, ?, ?, ?)',
        now.toISOString(),
        before.day,
        before.week,
        request.world,
        request.task,
        request.estimateUsd,
        decision.reason,
      );
      this.keep([capReachedAlert(before, decision.reason, this.caps)]);
      return { ok: false, reason: decision.reason, status: this.status() };
    }
    const id = this.newId();
    this.sql.exec(
      `INSERT INTO spend (id, at, day, week, world, task, estimate_usd, status, expires_at, provider, model)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'reserved', ?, ?, ?)`,
      id,
      now.toISOString(),
      before.day,
      before.week,
      request.world,
      request.task,
      request.estimateUsd,
      new Date(now.getTime() + RESERVATION_TTL_MS).toISOString(),
      request.provider ?? null,
      request.model ?? null,
    );
    this.keep(warningsCrossed(before, this.totals(), this.caps));
    return { ok: true, id, status: this.status() };
  }

  /** The real price of a reserved call (also accepted after it expired). */
  settle(
    id: string,
    actualUsd: number,
    meta: { provider?: string; model?: string } = {},
  ): GuardStatus {
    if (!Number.isFinite(actualUsd) || actualUsd < 0)
      throw new Error('The price must be a positive number of dollars.');
    const before = this.totals();
    this.sql.exec(
      `UPDATE spend SET status = 'settled', actual_usd = ?, settled_at = ?,
         provider = COALESCE(?, provider), model = COALESCE(?, model)
       WHERE id = ? AND status IN ('reserved', 'expired')`,
      actualUsd,
      this.now().toISOString(),
      meta.provider ?? null,
      meta.model ?? null,
      id,
    );
    this.keep(warningsCrossed(before, this.totals(), this.caps));
    return this.status();
  }

  /** A reservation whose call was not made (replayed after all, or failed before sending). */
  cancel(id: string): GuardStatus {
    this.sql.exec("UPDATE spend SET status = 'cancelled' WHERE id = ? AND status = 'reserved'", id);
    return this.status();
  }

  /** The cap that stopped a call in the current period, if any (the week's first). */
  private blockedReason(totals: PeriodTotals): RefusalReason | null {
    const reasons = this.sql
      .exec<{ reason: string }>(
        `SELECT DISTINCT reason FROM refusals
         WHERE (reason = 'day_cap' AND day = ?) OR (reason = 'week_cap' AND week = ?)`,
        totals.day,
        totals.week,
      )
      .toArray()
      .map((r) => r.reason);
    if (reasons.includes('week_cap')) return 'week_cap';
    if (reasons.includes('day_cap')) return 'day_cap';
    return null;
  }

  status(): GuardStatus {
    const totals = this.totals();
    const reason = this.blockedReason(totals);
    const unsent = this.sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM outbox WHERE sent_at IS NULL')
      .one().n;
    return {
      day: {
        key: totals.day,
        spentUsd: totals.dayUsd,
        capUsd: this.caps.dayUsd,
        warnUsd: round(this.caps.dayUsd * this.caps.warnRatio),
      },
      week: {
        key: totals.week,
        spentUsd: totals.weekUsd,
        capUsd: this.caps.weekUsd,
        warnUsd: round(this.caps.weekUsd * this.caps.warnRatio),
      },
      mode: reason === null ? 'live' : 'replay',
      reason,
      unsentAlerts: unsent,
    };
  }

  /**
   * Dollars spent with a provider in a calendar month (UTC, `2026-11`), reservations not settled
   * included at their estimate: the monthly cap of the OpenAI backup reads it.
   */
  providerMonthUsd(provider: string, month: string): number {
    return round(
      this.sql
        .exec<{ usd: number }>(
          `SELECT COALESCE(SUM(COALESCE(actual_usd, estimate_usd)), 0) AS usd FROM spend
           WHERE provider = ? AND substr(at, 1, 7) = ? AND status != 'cancelled'`,
          provider,
          month,
        )
        .one().usd,
    );
  }

  /** End of Anthropic's pause after a 402, or null when it is in use. */
  anthropicPausedUntil(): string | null {
    const row = this.sql
      .exec<{ paused_until: string | null }>(
        "SELECT paused_until FROM providers WHERE provider = 'anthropic'",
      )
      .toArray()[0];
    const until = row?.paused_until ?? null;
    return until !== null && Date.parse(until) > this.now().getTime() ? until : null;
  }

  /** Leaves Anthropic aside for 6 hours (a 402: credits spent); the OpenAI backup answers meanwhile. */
  pauseAnthropic(reason: string): string {
    const now = this.now();
    const until = new Date(now.getTime() + ANTHROPIC_PAUSE_MS).toISOString();
    this.sql.exec(
      `INSERT INTO providers (provider, paused_until, paused_at, reason) VALUES ('anthropic', ?, ?, ?)
       ON CONFLICT (provider) DO UPDATE SET paused_until = excluded.paused_until,
         paused_at = excluded.paused_at, reason = excluded.reason`,
      until,
      now.toISOString(),
      reason.slice(0, 300),
    );
    return until;
  }

  /** Ends Anthropic's pause. */
  resumeAnthropic(): void {
    this.sql.exec("DELETE FROM providers WHERE provider = 'anthropic'");
  }

  /** The guard's mails not sent yet, oldest first. */
  unsentAlerts(): CostAlert[] {
    return this.sql
      .exec<{
        key: string;
        period: string;
        level: string;
        spent_usd: number;
        cap_usd: number;
        subject: string;
        body: string;
      }>('SELECT * FROM outbox WHERE sent_at IS NULL ORDER BY rowid')
      .toArray()
      .map((r) => ({
        key: r.key,
        period: r.period as CostAlert['period'],
        level: r.level as CostAlert['level'],
        spentUsd: r.spent_usd,
        capUsd: r.cap_usd,
        subject: r.subject,
        body: r.body,
      }));
  }

  markSent(key: string): void {
    this.sql.exec(
      'UPDATE outbox SET sent_at = ?, attempts = attempts + 1, last_error = NULL WHERE key = ?',
      this.now().toISOString(),
      key,
    );
  }

  markFailed(key: string, error: string): void {
    this.sql.exec(
      'UPDATE outbox SET attempts = attempts + 1, last_error = ? WHERE key = ?',
      error.slice(0, 300),
      key,
    );
  }

  /** The earliest time a reservation expires (for the Durable Object's alarm), or null. */
  nextExpiry(): Date | null {
    const row = this.sql
      .exec<{ at: string | null }>(
        "SELECT MIN(expires_at) AS at FROM spend WHERE status = 'reserved'",
      )
      .one();
    return row.at === null ? null : new Date(row.at);
  }

  private keep(alerts: readonly CostAlert[]): void {
    const at = this.now().toISOString();
    for (const a of alerts)
      this.sql.exec(
        `INSERT INTO outbox (key, at, period, level, spent_usd, cap_usd, subject, body)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING`,
        a.key,
        at,
        a.period,
        a.level,
        a.spentUsd,
        a.capUsd,
        a.subject,
        a.body,
      );
  }
}
