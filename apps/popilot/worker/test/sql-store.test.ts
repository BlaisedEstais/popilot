import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type CollectionValue, validateCollection } from '@popilot/core/store.ts';
import { describe, expect, it } from 'vitest';
import { SqlCollections } from '../src/store/sql-collections.ts';
import { type SeedTexts, SqlStore, V1_COLLECTIONS } from '../src/store/sql-store.ts';
import { ROOT, repoFiles, worldSql } from './helpers.ts';

const files = repoFiles();

async function demoSeed(): Promise<SeedTexts> {
  const meta = JSON.parse((await files('_v1/meta.json')) ?? '{}') as { seeded: string[] };
  const collections: Record<string, string> = {};
  for (const name of meta.seeded) collections[name] = (await files(`_v1/seed/${name}.json`)) ?? '';
  return {
    source: 'demo',
    workspace: (await files('_v1/seed/workspace.json')) ?? '',
    collections,
  };
}

function demoState<K extends 'feedbacks' | 'analyses' | 'prioritization'>(
  name: K,
): CollectionValue<K> {
  const raw = JSON.parse(
    readFileSync(path.join(ROOT, 'data', 'demo', 'etat', `${name}.json`), 'utf8'),
  );
  return validateCollection(name, raw, 'test');
}

function rowsOf(sql: ReturnType<typeof worldSql>) {
  return sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM docs').one().n;
}

describe('SqlStore, le Store de la V1 sur le SQLite d’AgentWorld', () => {
  it('s’amorce depuis l’état de démo de la V1, sans le revalider, et rend les mêmes valeurs', async () => {
    const sql = worldSql();
    const store = new SqlStore(sql, {
      seed: demoSeed,
      clock: () => new Date('2026-11-27T08:00:00Z'),
    });
    expect(await store.get('feedbacks')).toEqual(demoState('feedbacks'));
    expect(await store.get('analyses')).toEqual(demoState('analyses'));
    expect(await store.get('prioritization')).toEqual(demoState('prioritization'));
    const info = await store.info();
    expect(info).toMatchObject({ initialized: true, seedSource: 'demo', demoToday: '2026-11-27' });
    // One row per feedback, analysis, need, story and brief; the rest one row each.
    const feedbacks = demoState('feedbacks').length;
    expect(rowsOf(sql)).toBeGreaterThan(feedbacks * 2);
    expect(rowsOf(sql)).toBeLessThan(500);
  });

  it('n’écrit que les éléments changés, validés un par un', () => {
    const sql = worldSql();
    const collections = new SqlCollections(sql, V1_COLLECTIONS);
    const all = demoState('feedbacks');
    expect(collections.write('feedbacks', all).report).toEqual({
      inserted: all.length,
      updated: 0,
      deleted: 0,
    });
    // The same array again: nothing written.
    expect(collections.write('feedbacks', all).report).toEqual({
      inserted: 0,
      updated: 0,
      deleted: 0,
    });
    // One changed, one removed at the end, one added at the end.
    const changed = all
      .slice(0, -1)
      .map((f, i) => (i === 3 ? { ...f, text: `${f.text} (modifié)` } : f));
    const extra = { ...(all[0] as (typeof all)[number]), id: 'FB-9999', sourceId: 'manuel-001' };
    const report = collections.write('feedbacks', [...changed, extra]).report;
    expect(report).toEqual({ inserted: 1, updated: 1, deleted: 1 });
    const back = collections.read('feedbacks') as typeof all;
    expect(back).toHaveLength(all.length);
    expect(back[3]?.text).toMatch(/modifié/);
    expect(back.at(-1)?.id).toBe('FB-9999');
  });

  it('refuse une écriture invalide sans rien changer', async () => {
    const sql = worldSql();
    const store = new SqlStore(sql, { seed: demoSeed });
    const before = await store.get('feedbacks');
    const broken = before.map((f, i) => (i === 5 ? { ...f, receivedAt: 'hier' } : f));
    await expect(store.set('feedbacks', broken)).rejects.toThrow(/feedbacks\.5/);
    expect(await store.get('feedbacks')).toEqual(before);
    await expect(
      store.set('feedbacks', [...before, before[0] as (typeof before)[number]]),
    ).rejects.toThrow(/en double/);
  });

  it('met à jour une collection à la fois, et « Revenir au matin » amorce de nouveau', async () => {
    const sql = worldSql();
    const store = new SqlStore(sql, { seed: demoSeed });
    await Promise.all(
      ['N-901', 'N-902', 'N-903'].map((id) =>
        store.update('needs', async (needs) => {
          await new Promise((resolve) => setTimeout(resolve, 1));
          const first = needs[0];
          if (!first) throw new Error('aucun besoin');
          return [...needs, { ...first, id }];
        }),
      ),
    );
    const needs = await store.get('needs');
    expect(needs.slice(-3).map((n) => n.id)).toEqual(['N-901', 'N-902', 'N-903']);
    await store.reset();
    expect((await store.get('needs')).some((n) => n.id === 'N-901')).toBe(false);
  });
});
