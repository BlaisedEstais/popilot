import { describe, expect, it } from 'vitest';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import {
  RESET_LIMIT,
  resetLimitMessage,
  SEEN_GRANULARITY_MS,
  WorldRegistry,
} from '../src/world-registry.ts';

function clock(start: string) {
  let now = new Date(start).getTime();
  return {
    now: () => new Date(now),
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('WorldRegistry', () => {
  it('knows no world until one is made, then makes it once', () => {
    const c = clock('2026-11-23T10:00:00Z');
    const registry = new WorldRegistry(memorySql(), c.now);
    expect(registry.info()).toBeNull();
    expect(registry.touch()).toBeNull();
    const made = registry.create('wfirst');
    expect(made).toEqual({
      world: 'wfirst',
      generation: 1,
      createdAt: '2026-11-23T10:00:00.000Z',
      lastSeenAt: '2026-11-23T10:00:00.000Z',
      resets: 0,
    });
    expect(registry.create('wsecond')).toEqual(made);
  });

  it('notes a visit at most once an hour (rows written are counted)', () => {
    const c = clock('2026-11-23T10:00:00Z');
    const registry = new WorldRegistry(memorySql(), c.now);
    registry.create('w1');
    c.advance(SEEN_GRANULARITY_MS - 1);
    expect(registry.touch()?.lastSeenAt).toBe('2026-11-23T10:00:00.000Z');
    c.advance(1);
    expect(registry.touch()?.lastSeenAt).toBe('2026-11-23T11:00:00.000Z');
    expect(registry.info()?.lastSeenAt).toBe('2026-11-23T11:00:00.000Z');
  });

  it('raises the generation at each reset and keeps the history', () => {
    const c = clock('2026-11-23T10:00:00Z');
    const sql = memorySql();
    const registry = new WorldRegistry(sql, c.now);
    registry.create('w1');
    c.advance(60_000);
    expect(registry.reset()).toMatchObject({
      generation: 2,
      resets: 1,
      lastSeenAt: '2026-11-23T10:01:00.000Z',
    });
    expect(registry.reset()).toMatchObject({ generation: 3, resets: 2 });
    expect(
      sql
        .exec<{ generation: number }>('SELECT generation FROM resets ORDER BY generation')
        .toArray(),
    ).toEqual([{ generation: 2 }, { generation: 3 }]);
  });

  it('refuses to reset a world that does not exist', () => {
    expect(() => new WorldRegistry(memorySql()).reset()).toThrow();
  });

  it('keeps its data across a restart of the object (migrations applied once)', () => {
    const sql = memorySql();
    new WorldRegistry(sql).create('w1');
    const again = new WorldRegistry(sql);
    expect(again.info()?.world).toBe('w1');
  });

  it('is stale once unseen for the time given', () => {
    const c = clock('2026-11-23T10:00:00Z');
    const registry = new WorldRegistry(memorySql(), c.now);
    expect(registry.isStale(1000)).toBe(false);
    registry.create('w1');
    c.advance(999);
    expect(registry.isStale(1000)).toBe(false);
    c.advance(1);
    expect(registry.isStale(1000)).toBe(true);
  });

  it('keeps the hash of one MCP token at a time, notes its use, and revokes it', () => {
    const c = clock('2026-11-23T10:00:00Z');
    const registry = new WorldRegistry(memorySql(), c.now);
    registry.create('wfirst');
    expect(registry.mcpTokenInfo()).toBeNull();
    expect(registry.checkMcpToken('a'.repeat(64))).toBe(false);
    registry.setMcpToken('a'.repeat(64));
    expect(registry.checkMcpToken('b'.repeat(64))).toBe(false);
    c.advance(60_000);
    expect(registry.checkMcpToken('a'.repeat(64))).toBe(true);
    expect(registry.mcpTokenInfo()).toEqual({
      createdAt: '2026-11-23T10:00:00.000Z',
      lastUsedAt: '2026-11-23T10:01:00.000Z',
    });
    registry.setMcpToken('c'.repeat(64));
    expect(registry.checkMcpToken('a'.repeat(64))).toBe(false);
    registry.revokeMcpToken();
    expect(registry.checkMcpToken('c'.repeat(64))).toBe(false);
    expect(registry.mcpTokenInfo()).toBeNull();
  });

  it('allows 10 resets a minute per world, then says how long to wait (seconde revue, 🔥 13 b)', () => {
    const c = clock('2026-11-25T10:00:00Z');
    const registry = new WorldRegistry(memorySql(), c.now);
    registry.create('w1');
    expect(RESET_LIMIT).toEqual({ max: 10, windowMs: 60_000 });
    // 10 resets in 4.5 s, as a script would: all allowed.
    for (let n = 0; n < 10; n++) {
      expect(registry.resetWait()).toBe(0);
      registry.reset();
      c.advance(500);
    }
    // The 11th, 13th… within the minute: refused, with the wait until the first one leaves it.
    expect(registry.resetWait()).toBe(55_000);
    c.advance(1_000);
    expect(registry.resetWait()).toBe(54_000);
    expect(registry.info()?.generation).toBe(11);
    // One minute after the first, one more is allowed, and only one.
    c.advance(54_000);
    expect(registry.resetWait()).toBe(0);
    registry.reset();
    expect(registry.resetWait()).toBe(500);
    expect(registry.info()?.resets).toBe(11);
  });

  it('counts per world: another world resets freely', () => {
    const c = clock('2026-11-25T10:00:00Z');
    const a = new WorldRegistry(memorySql(), c.now);
    const b = new WorldRegistry(memorySql(), c.now);
    a.create('wa');
    b.create('wb');
    for (let n = 0; n < 10; n++) a.reset();
    expect(a.resetWait()).toBeGreaterThan(0);
    expect(b.resetWait()).toBe(0);
  });

  it('keeps the count across a restart of the object (it reads the history)', () => {
    const c = clock('2026-11-25T10:00:00Z');
    const sql = memorySql();
    const first = new WorldRegistry(sql, c.now);
    first.create('w1');
    for (let n = 0; n < 10; n++) first.reset();
    expect(new WorldRegistry(sql, c.now).resetWait()).toBe(60_000);
  });

  it('tells the visitor in French how long to wait', () => {
    expect(resetLimitMessage(42)).toBe(
      'Trop de réinitialisations : 10 par minute au plus pour une même démo. Réessayez dans 42 s.',
    );
  });
});
