import { analytics } from '@popilot/world-data/analytics';
import { backoffice } from '@popilot/world-data/backoffice';
import { describe, expect, it } from 'vitest';
import {
  accountUsage,
  featureDetail,
  featureList,
  funnelWithRates,
  lastFullWeek,
  overview,
  retention,
} from '../src/views.ts';

describe('the analytics', () => {
  it('know the last complete week (the current one is partial)', () => {
    expect(lastFullWeek(analytics)).toBe('2026-11-16');
  });

  it('list the 15 features with their week and their series', () => {
    const list = featureList(analytics);
    expect(list).toHaveLength(15);
    const gantt = list.find((f) => f.key === 'gantt');
    expect(gantt?.activeAccounts).toBe(394);
    expect(gantt?.series).toHaveLength(analytics.weeks.length);
  });

  it('show the Gantt’s metrics and funnel with the feature', () => {
    const d = featureDetail(analytics, 'gantt');
    expect(d?.metrics.map((m) => m.key)).toContain('gantt.openP95.gt1000');
    expect(d?.funnels.map((f) => f.id)).toEqual(['FUN-GANTT']);
    expect(featureDetail(analytics, 'nothing')).toBeNull();
  });

  it('compute the funnels’ rates', () => {
    const f = analytics.funnels.find((x) => x.id === 'FUN-ACTIVATION');
    if (!f) throw new Error('FUN-ACTIVATION');
    const rates = funnelWithRates(f);
    expect(rates.segments[0]?.conversionPct).toBe(38.1);
    expect(rates.segments[0]?.steps[1]?.ofPreviousPct).toBe(77.2);
  });

  it('index the retention on the first week, and flag the Gantt’s jump', () => {
    const r = retention(analytics);
    const gantt = r.features.find((f) => f.key === 'gantt');
    expect(gantt?.index[0]?.value).toBe(100);
    const o = overview(analytics);
    expect(o.jumps.map((j) => j.key)).toContain('gantt.openP95.gt1000');
  });

  it('give an account’s usage, the base’s next to it', () => {
    const u = accountUsage(analytics, backoffice, 'ACC-001');
    const gantt = u?.features.find((f) => f.key === 'gantt');
    expect(gantt?.pct).toBe(88);
    expect(gantt?.basePct).toBeGreaterThan(0);
    expect(u?.features.find((f) => f.key === 'export')?.pct).toBeNull();
    expect(accountUsage(analytics, backoffice, 'ACC-999')).toBeNull();
  });
});
