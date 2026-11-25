import { DEFAULT_CAPS } from '@popilot/platform/costs';
import { describe, expect, it } from 'vitest';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import { CostLedger, RESERVATION_TTL_MS } from '../src/cost-ledger.ts';

function setup(start = '2026-11-23T09:00:00Z') {
  let now = new Date(start).getTime();
  let n = 0;
  const sql = memorySql();
  const ledger = new CostLedger(sql, DEFAULT_CAPS, {
    now: () => new Date(now),
    newId: () => `r${++n}`,
  });
  return {
    sql,
    ledger,
    advance: (ms: number) => {
      now += ms;
    },
    at: (iso: string) => {
      now = new Date(iso).getTime();
    },
  };
}

const call = (estimateUsd: number, task = 'analyze_feedback') => ({
  task,
  world: 'w1',
  estimateUsd,
});

describe('CostLedger', () => {
  it('starts empty, live, at Blaise’s caps', () => {
    const { ledger } = setup();
    expect(ledger.status()).toEqual({
      day: { key: '2026-11-23', spentUsd: 0, capUsd: 20, warnUsd: 12 },
      week: { key: '2026-W48', spentUsd: 0, capUsd: 50, warnUsd: 30 },
      mode: 'live',
      reason: null,
      unsentAlerts: 0,
    });
  });

  it('counts a reservation at its estimate, then at its real price', () => {
    const { ledger } = setup();
    const r = ledger.reserve(call(0.5));
    expect(r).toMatchObject({ ok: true, id: 'r1' });
    expect(ledger.totals()).toMatchObject({ dayUsd: 0.5, weekUsd: 0.5 });
    ledger.settle('r1', 0.123456, { provider: 'anthropic', model: 'claude-haiku-5-5' });
    expect(ledger.totals()).toMatchObject({ dayUsd: 0.123456, weekUsd: 0.123456 });
  });

  it('forgets a cancelled reservation (the call was not made)', () => {
    const { ledger } = setup();
    ledger.reserve(call(2));
    ledger.cancel('r1');
    expect(ledger.totals().dayUsd).toBe(0);
    // A settled reservation cannot be cancelled afterwards.
    ledger.reserve(call(1));
    ledger.settle('r2', 0.8);
    ledger.cancel('r2');
    expect(ledger.totals().dayUsd).toBe(0.8);
  });

  it('keeps counting a forgotten reservation at its estimate once it expires', () => {
    const { ledger, advance } = setup();
    ledger.reserve(call(1.5));
    expect(ledger.nextExpiry()?.toISOString()).toBe('2026-11-23T09:15:00.000Z');
    advance(RESERVATION_TTL_MS);
    expect(ledger.expireStale()).toBe(1);
    expect(ledger.totals().dayUsd).toBe(1.5);
    expect(ledger.nextExpiry()).toBeNull();
    // Its real price, arriving late, still replaces the estimate.
    ledger.settle('r1', 0.4);
    expect(ledger.totals().dayUsd).toBe(0.4);
  });

  it('refuses past the day cap, switches to replay for the rest of the day, and keeps one mail', () => {
    const { ledger, at } = setup();
    ledger.reserve(call(19));
    ledger.settle('r1', 19);
    const refused = ledger.reserve(call(1.5, 'write_story'));
    expect(refused).toMatchObject({ ok: false, reason: 'day_cap' });
    expect(refused.status).toMatchObject({ mode: 'replay', reason: 'day_cap' });
    ledger.reserve(call(1.5, 'write_story'));
    const keys = ledger.unsentAlerts().map((a) => a.key);
    expect(keys).toEqual(['day:2026-11-23:warn', 'day:2026-11-23:cap']);
    // Even a small call that would fit: the rest of the day is replayed, no flipping back.
    expect(ledger.reserve(call(0.1))).toMatchObject({ ok: false, reason: 'day_cap' });
    // The next day (Paris time) starts live again.
    at('2026-11-23T23:30:00Z');
    expect(ledger.status()).toMatchObject({
      mode: 'live',
      day: { key: '2026-11-24', spentUsd: 0 },
    });
  });

  it('refuses past the week cap even on a fresh day', () => {
    const { ledger, at } = setup('2026-11-23T09:00:00Z');
    for (const [i, day] of ['23', '24', '25'].entries()) {
      at(`2026-11-${day}T09:00:00Z`);
      ledger.reserve(call(16));
      ledger.settle(`r${i + 1}`, 16);
    }
    at('2026-11-26T09:00:00Z');
    expect(ledger.reserve(call(3))).toMatchObject({ ok: false, reason: 'week_cap' });
    expect(ledger.status()).toMatchObject({
      mode: 'replay',
      reason: 'week_cap',
      week: { spentUsd: 48 },
    });
    expect(ledger.unsentAlerts().map((a) => a.key)).toEqual([
      'day:2026-11-23:warn',
      'day:2026-11-24:warn',
      'week:2026-W48:warn',
      'day:2026-11-25:warn',
      'week:2026-W48:cap',
    ]);
    at('2026-11-30T09:00:00Z');
    expect(ledger.status()).toMatchObject({ mode: 'live', week: { key: '2026-W49', spentUsd: 0 } });
  });

  it('warns once at 60 % even when the real price crosses the line', () => {
    const { ledger } = setup();
    ledger.reserve(call(1));
    ledger.settle('r1', 12.5);
    ledger.reserve(call(1));
    ledger.settle('r2', 0.2);
    expect(ledger.unsentAlerts().map((a) => a.key)).toEqual(['day:2026-11-23:warn']);
  });

  it('marks a mail sent or failed', () => {
    const { ledger } = setup();
    ledger.reserve(call(13));
    expect(ledger.status().unsentAlerts).toBe(1);
    ledger.markFailed('day:2026-11-23:warn', 'gmail-401');
    expect(ledger.unsentAlerts()).toHaveLength(1);
    ledger.markSent('day:2026-11-23:warn');
    expect(ledger.unsentAlerts()).toHaveLength(0);
    expect(ledger.status().unsentAlerts).toBe(0);
  });

  it('refuses a meaningless price', () => {
    const { ledger } = setup();
    expect(() => ledger.reserve(call(-1))).toThrow();
    expect(() => ledger.reserve(call(Number.NaN))).toThrow();
    ledger.reserve(call(1));
    expect(() => ledger.settle('r1', Number.POSITIVE_INFINITY)).toThrow();
  });
});
