import { MOSCOW_LIMITS } from '@popilot/core/prioritization.ts';
import { capacityCheck } from '@popilot/core/scoring/moscow.ts';
import { rankAll } from '@popilot/core/scoring/ranking.ts';
import { describe, expect, it } from 'vitest';
import { row, TEAM } from './helpers.ts';

const EQUAL = { demand: 3, value: 3, alignment: 3, urgency: 3, ease: 3 };
const check = (rows: ReturnType<typeof row>[]) =>
  capacityCheck(
    rows,
    rankAll(rows, { weights: EQUAL, objectiveFocus: null, team: TEAM }).moscow,
    TEAM,
  );

describe('le contrôle de capacité MoSCoW (DSDM)', () => {
  it('les plafonds : Must ≤ 60 % de l’effort du cycle, Must + Should ≤ 80 % (20 % gardés en Could)', () => {
    expect(MOSCOW_LIMITS).toMatchObject({ must: 0.6, couldReserve: 0.2, mustShould: 0.8 });
    const c = check([row('A', { moscow: 'must', effortPoints: 8 })]);
    expect(c.ceilings).toEqual({ must: 38.4, mustShould: 51.2 });
    expect(c.ok).toBe(true);
    expect(c.alerts).toHaveLength(1);
    expect(c.alerts[0]?.level).toBe('info');
  });

  it('tout en Must alerte et propose de repasser en Should les Must les moins bien classés', () => {
    // Les histoires 1 à 6 avec des estimations plausibles (assertion A12) : 8 + 13 + 8 + 8 + 8 + 13 = 58 points.
    const rows = [
      row('GANTT', { title: 'Gantt v2', moscow: 'must', effortPoints: 8, reach: 9, impact: 3 }),
      row('SSO', { title: 'SSO', moscow: 'must', effortPoints: 13, reach: 2, impact: 3 }),
      row('AUDIT', { title: 'Audit', moscow: 'must', effortPoints: 8, reach: 3, impact: 2 }),
      row('PARTAGE', { title: 'Partage', moscow: 'must', effortPoints: 8, reach: 13, impact: 2 }),
      row('CHARGE', { title: 'Vue Charge', moscow: 'must', effortPoints: 8, reach: 4, impact: 1 }),
      row('OFFLINE', {
        title: 'Hors-ligne',
        moscow: 'must',
        effortPoints: 13,
        reach: 8,
        impact: 2,
      }),
    ];
    const c = check(rows);
    expect(c.points.must).toBe(58);
    expect(c.ok).toBe(false);
    expect(c.alerts[0]).toMatchObject({ level: 'error' });
    expect(c.alerts[0]?.text).toContain('91 % du cycle');
    expect(c.demotion).not.toBeNull();
    expect(c.demotion?.mustPointsAfter).toBeLessThanOrEqual(38.4);
    // On retire par le bas du classement, jusqu'à passer sous le plafond.
    const order = rankAll(rows, { weights: EQUAL, objectiveFocus: null, team: TEAM }).moscow.order;
    expect(c.demotion?.itemIds[0]).toBe(order.at(-1));
  });

  it('Must + Should au-delà de 80 % : il ne reste plus la marge des Could', () => {
    const c = check([
      row('A', { moscow: 'must', effortPoints: 30 }),
      row('B', { moscow: 'should', effortPoints: 25 }),
    ]);
    expect(c.ok).toBe(false);
    expect(c.alerts.map((a) => a.level)).toEqual(['warning']);
    expect(c.alerts[0]?.text).toContain('moins de 20 % pour les Could');
  });

  it('au-delà de la capacité, les Could sont les premiers à sortir ; les items sans effort sont signalés', () => {
    const c = check([
      row('A', { moscow: 'must', effortPoints: 20 }),
      row('B', { moscow: 'should', effortPoints: 20 }),
      row('C', { moscow: 'could', effortPoints: 30 }),
      row('D', { moscow: 'should', effortPoints: null, title: 'Sans estimation' }),
    ]);
    expect(c.alerts.map((a) => a.level)).toEqual(['info', 'warning']);
    expect(c.alerts[1]?.text).toContain('« Sans estimation »');
    const fits = Object.fromEntries(c.slots.map((s) => [s.itemId, s.fits]));
    expect(fits).toEqual({ A: true, B: true, C: false, D: null });
  });

  it('Must + Should au-delà de la capacité : même sans Could, le cycle déborde', () => {
    const c = check([
      row('A', { moscow: 'must', effortPoints: 38 }),
      row('B', { moscow: 'should', effortPoints: 40 }),
    ]);
    expect(c.alerts[0]).toMatchObject({ level: 'error' });
    expect(c.alerts[0]?.text).toContain('déborde de 14 points');
  });
});
