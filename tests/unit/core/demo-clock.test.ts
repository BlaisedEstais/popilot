import { demoClock, demoDayStart, latestDateOn, parisOffsetOn } from '@popilot/core/demo-clock.ts';
import { describe, expect, it } from 'vitest';

describe('l’horloge de la démo', () => {
  it('part de 8 h, heure de Paris, le jour de la démo, et avance avec le temps réel', () => {
    let real = Date.parse('2026-11-19T04:00:00Z');
    const clock = demoClock('2026-11-27', { now: () => real });
    expect(clock().toISOString()).toBe('2026-11-27T07:00:00.000Z');
    real += 90_000;
    expect(clock().toISOString()).toBe('2026-11-27T07:01:30.000Z');
    // In summer, 8 a.m. in Paris is 6 a.m. UTC.
    expect(parisOffsetOn('2026-07-01')).toBe('+02:00');
    expect(new Date(demoDayStart('2026-07-01')).toISOString()).toBe('2026-07-01T06:00:00.000Z');
  });

  it('ne revient jamais avant la dernière date que l’état garde ce jour-là', () => {
    const state = JSON.stringify({
      analyzedAt: '2026-11-27T07:12:18.666Z',
      receivedAt: '2026-11-27T08:47:00+01:00',
      seededAt: '2026-11-19T04:15:00.000Z',
      nextDay: '2026-11-28T09:00:00Z',
    });
    const latest = latestDateOn('2026-11-27', [state]);
    expect(new Date(latest ?? 0).toISOString()).toBe('2026-11-27T07:47:00.000Z');
    const clock = demoClock('2026-11-27', { notBefore: latest, now: () => 0 });
    expect(clock().toISOString()).toBe('2026-11-27T07:48:00.000Z');
    // Nothing that day: 8 a.m.
    expect(latestDateOn('2026-11-27', ['{"at":"2026-11-19T04:15:00Z"}'])).toBeNull();
  });
});
