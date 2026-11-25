import { describe, expect, it } from 'vitest';
import {
  canSpend,
  capReachedAlert,
  capsFromVars,
  DEFAULT_CAPS,
  formatUsd,
  type PeriodTotals,
  parisDay,
  parisWeek,
  warningsCrossed,
} from '../src/costs.ts';

const totals = (
  dayUsd: number,
  weekUsd: number,
  day = '2026-11-23',
  week = '2026-W48',
): PeriodTotals => ({
  day,
  week,
  dayUsd,
  weekUsd,
});

describe('Paris days and weeks', () => {
  it('turn at midnight Paris time, not UTC', () => {
    expect(parisDay(new Date('2026-11-23T22:59:00Z'))).toBe('2026-11-23');
    expect(parisDay(new Date('2026-11-23T23:00:00Z'))).toBe('2026-11-24'); // winter: UTC+1
    expect(parisDay(new Date('2026-07-14T21:59:00Z'))).toBe('2026-07-14');
    expect(parisDay(new Date('2026-07-14T22:00:00Z'))).toBe('2026-07-15'); // summer: UTC+2
  });

  it('follow ISO weeks, Monday first, across a new year', () => {
    expect(parisWeek(new Date('2026-11-23T08:00:00Z'))).toBe('2026-W48'); // a Monday
    expect(parisWeek(new Date('2026-11-29T22:30:00Z'))).toBe('2026-W48'); // Sunday 23:30 in Paris
    expect(parisWeek(new Date('2026-11-29T23:30:00Z'))).toBe('2026-W49'); // Monday 00:30 in Paris
    expect(parisWeek(new Date('2026-12-31T12:00:00Z'))).toBe('2026-W53');
    expect(parisWeek(new Date('2027-01-01T12:00:00Z'))).toBe('2026-W53');
    expect(parisWeek(new Date('2027-01-04T12:00:00Z'))).toBe('2027-W01');
  });
});

describe('the caps', () => {
  it('are Blaise’s by default, and the variables can only lower them', () => {
    expect(DEFAULT_CAPS).toEqual({ dayUsd: 20, weekUsd: 50, warnRatio: 0.6 });
    expect(capsFromVars({})).toEqual(DEFAULT_CAPS);
    expect(capsFromVars({ COST_DAY_USD: '5', COST_WEEK_USD: '10' })).toMatchObject({
      dayUsd: 5,
      weekUsd: 10,
    });
    expect(capsFromVars({ COST_DAY_USD: '500', COST_WEEK_USD: 'beaucoup' })).toMatchObject({
      dayUsd: 20,
      weekUsd: 50,
    });
    expect(capsFromVars({ COST_DAY_USD: '-1', COST_WARN_RATIO: '2' })).toMatchObject({
      dayUsd: 20,
      warnRatio: 0.6,
    });
  });

  it('refuse a call that would pass the day or the week', () => {
    expect(canSpend(totals(19.5, 30), 0.4, DEFAULT_CAPS)).toEqual({ ok: true });
    expect(canSpend(totals(19.5, 30), 0.6, DEFAULT_CAPS)).toEqual({ ok: false, reason: 'day_cap' });
    expect(canSpend(totals(2, 49.9), 0.2, DEFAULT_CAPS)).toEqual({ ok: false, reason: 'week_cap' });
    expect(canSpend(totals(20, 49), 0, DEFAULT_CAPS)).toEqual({ ok: true }); // a replayed call costs nothing
  });
});

describe('the warning at 60 %', () => {
  it('goes once, when a change crosses the line', () => {
    const crossed = warningsCrossed(totals(11.9, 20), totals(12.1, 20.2), DEFAULT_CAPS);
    expect(crossed.map((a) => a.key)).toEqual(['day:2026-11-23:warn']);
    expect(crossed[0]?.subject).toBe(
      '[Cloudflare · POpilot] 60 % du plafond du jour (2026-11-23) : 12,10 $ sur 20,00 $',
    );
    expect(warningsCrossed(totals(12.1, 20), totals(13, 21), DEFAULT_CAPS)).toEqual([]);
  });

  it('watches the week too, and counts a new period from zero', () => {
    const keys = (a: PeriodTotals, b: PeriodTotals) =>
      warningsCrossed(a, b, DEFAULT_CAPS).map((x) => x.key);
    expect(keys(totals(5, 29.9), totals(5.2, 30.1))).toEqual(['week:2026-W48:warn']);
    expect(keys(totals(19, 40, '2026-11-23'), totals(12.5, 41, '2026-11-24'))).toEqual([
      'day:2026-11-24:warn',
    ]);
  });

  it('says who sends it and what to do', () => {
    const [alert] = warningsCrossed(totals(0, 0), totals(13, 13), DEFAULT_CAPS);
    expect(alert?.body).toContain('Worker popilot-agent');
    expect(alert?.body).toContain('À faire');
  });
});

describe('the cap mail', () => {
  it('names the period that stopped the call', () => {
    const day = capReachedAlert(totals(19.9, 30), 'day_cap', DEFAULT_CAPS);
    expect(day.key).toBe('day:2026-11-23:cap');
    expect(day.subject).toContain('Plafond du jour (2026-11-23) atteint');
    const week = capReachedAlert(totals(3, 49.95), 'week_cap', DEFAULT_CAPS);
    expect(week.key).toBe('week:2026-W48:cap');
    expect(week.body).toContain('49,95 $');
  });

  it('writes dollars the French way', () => {
    expect(formatUsd(12.345)).toMatch(/^12,3[45] \$$/);
    expect(formatUsd(0)).toBe('0,00 $');
  });
});
