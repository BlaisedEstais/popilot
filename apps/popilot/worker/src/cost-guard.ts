/**
 * `CostGuard`, one Durable Object for the whole demo (`idFromName('global')`): the cost ledger of
 * `cost-ledger.ts`, reached by RPC from the AI layer of any world. A Durable Object runs one call at
 * a time between awaits, so two worlds can never both take the last dollars of a cap. Its alarm
 * expires forgotten reservations and sends the mails a sender could not send yet.
 */

import { DurableObject } from 'cloudflare:workers';
import { capsFromVars } from '@popilot/platform/costs';
import {
  CostLedger,
  type GuardStatus,
  type ReserveRequest,
  type ReserveResult,
} from './cost-ledger.ts';
import type { Env } from './env.ts';
import { mailerFromEnv } from './mailer.ts';

/** The name of the single guard. */
export const COST_GUARD_NAME = 'global';

/** How long before the guard tries again a mail that could not be sent. */
const MAIL_RETRY_MS = 10 * 60 * 1000;

export class CostGuard extends DurableObject<Env> {
  private readonly ledger: CostLedger;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ledger = new CostLedger(ctx.storage.sql, capsFromVars(env));
  }

  async reserve(request: ReserveRequest): Promise<ReserveResult> {
    const result = this.ledger.reserve(request);
    await this.afterChange();
    return result;
  }

  async settle(
    id: string,
    actualUsd: number,
    meta: { provider?: string; model?: string } = {},
  ): Promise<GuardStatus> {
    const status = this.ledger.settle(id, actualUsd, meta);
    await this.afterChange();
    return status;
  }

  async cancel(id: string): Promise<GuardStatus> {
    const status = this.ledger.cancel(id);
    await this.afterChange();
    return status;
  }

  /** Dollars spent this month (UTC) with a provider: the OpenAI backup's cap reads it. */
  async providerMonthUsd(provider: string, month: string): Promise<number> {
    return this.ledger.providerMonthUsd(provider, month);
  }

  /** End of Anthropic's pause after a 402, or null. */
  async anthropicPausedUntil(): Promise<string | null> {
    return this.ledger.anthropicPausedUntil();
  }

  /** Leaves Anthropic aside for 6 hours after a 402. */
  async pauseAnthropic(reason: string): Promise<string> {
    return this.ledger.pauseAnthropic(reason);
  }

  async resumeAnthropic(): Promise<void> {
    this.ledger.resumeAnthropic();
  }

  /**
   * An exact counter per key and fixed window (vague 3, 🔥 13): the access code's tries, the live
   * tests. The platform's rate-limit binding is approximate (per location, eventually consistent);
   * this single object counts every request. Returns whether one more is allowed; with
   * `count: false`, only says it (a live test is counted once it has started, not when refused).
   */
  async hit(
    key: string,
    limit: number,
    windowSec: number,
    count = true,
  ): Promise<{ ok: boolean; count: number; retryAfterSec: number }> {
    const sql = this.ctx.storage.sql;
    sql.exec(
      'CREATE TABLE IF NOT EXISTS limits (key TEXT NOT NULL, win INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (key, win))',
    );
    const now = Math.floor(Date.now() / 1000);
    const win = Math.floor(now / windowSec);
    sql.exec('DELETE FROM limits WHERE key = ? AND win < ?', key, win);
    const row = sql
      .exec<{ count: number }>('SELECT count FROM limits WHERE key = ? AND win = ?', key, win)
      .toArray()[0];
    const next = (row?.count ?? 0) + 1;
    if (next > limit)
      return { ok: false, count: next - 1, retryAfterSec: (win + 1) * windowSec - now };
    if (!count) return { ok: true, count: next - 1, retryAfterSec: 0 };
    sql.exec(
      'INSERT INTO limits (key, win, count) VALUES (?, ?, ?) ON CONFLICT (key, win) DO UPDATE SET count = excluded.count',
      key,
      win,
      next,
    );
    return { ok: true, count: next, retryAfterSec: 0 };
  }

  async status(): Promise<GuardStatus> {
    this.ledger.expireStale();
    return this.ledger.status();
  }

  override async alarm(): Promise<void> {
    this.ledger.expireStale();
    await this.flush();
    await this.schedule();
  }

  /** After a change: mails to send now, and the next alarm. */
  private async afterChange(): Promise<void> {
    if (this.ledger.unsentAlerts().length > 0) this.ctx.waitUntil(this.flush());
    await this.schedule();
  }

  /** Sends what waits in the outbox, when a sender is configured (`MAIL`); else it waits there. */
  private async flush(): Promise<void> {
    const mailer = mailerFromEnv(this.env);
    if (mailer === null) return;
    for (const alert of this.ledger.unsentAlerts()) {
      try {
        await mailer.send(alert);
        this.ledger.markSent(alert.key);
      } catch (error) {
        const code = error instanceof Error ? error.message : String(error);
        this.ledger.markFailed(alert.key, code);
        console.error('cost guard mail', alert.key, code);
      }
    }
  }

  /** The alarm: at the first reservation to expire, or to retry an unsent mail. */
  private async schedule(): Promise<void> {
    const times: number[] = [];
    const expiry = this.ledger.nextExpiry();
    if (expiry !== null) times.push(expiry.getTime());
    if (this.ledger.unsentAlerts().length > 0 && mailerFromEnv(this.env) !== null)
      times.push(Date.now() + MAIL_RETRY_MS);
    if (times.length === 0) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(Math.min(...times));
  }
}
