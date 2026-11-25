/**
 * The V1's `Store` (`@popilot/core/store.ts`) on the SQLite of `AgentWorld`, one per world and
 * generation (docs/v2/architecture.md § 9): the collections of the V1 kept by `SqlCollections`
 * (feedbacks, analyses, needs, stories and briefs one row per element; the others one row each).
 * The first access of a generation seeds the state of the V1 demo (`data/demo/etat`, validated at
 * build time and served from the Worker's static files) without parsing it in JavaScript.
 * « Réinitialiser » makes a new generation, so a new object: `reset()` only serves the V1's own
 * « Revenir au matin de la démo ».
 */
import type { StoreInfo } from '@popilot/core/api.ts';
import {
  COLLECTIONS,
  type CollectionName,
  type CollectionValue,
  SEEDABLE,
  type Store,
  StoreError,
} from '@popilot/core/store.ts';
import type { Sql } from '@popilot/platform/sql';
import { CollectionError, type CollectionLayout, SqlCollections } from './sql-collections.ts';

/** How each collection of the V1 is kept (an array: one row per element, by this field). */
export const V1_LAYOUTS: Record<CollectionName, CollectionLayout> = {
  workspace: { kind: 'object' },
  feedbacks: { kind: 'rows', key: 'id' },
  analyses: { kind: 'rows', key: 'feedbackId' },
  needs: { kind: 'rows', key: 'id' },
  comprendre: { kind: 'object' },
  prioritization: { kind: 'object' },
  stories: { kind: 'rows', key: 'id' },
  courrier: { kind: 'object' },
  briefs: { kind: 'rows', key: 'id' },
  meta: { kind: 'object' },
};

/** The V1's collections, as `SqlCollections` declares them. */
export const V1_COLLECTIONS = Object.fromEntries(
  (Object.keys(COLLECTIONS) as CollectionName[]).map((name) => [
    name,
    { schema: COLLECTIONS[name].schema, layout: V1_LAYOUTS[name] },
  ]),
) as Record<
  CollectionName,
  { schema: (typeof COLLECTIONS)[CollectionName]['schema']; layout: CollectionLayout }
>;

/** The seed: the JSON text of the workspace and of each pre-filled collection, already validated. */
export interface SeedTexts {
  readonly source: 'demo' | 'fixture';
  readonly workspace: string;
  readonly collections: Partial<Record<CollectionName, string>>;
}

/** The V1 state on SQL. */
export class SqlStore implements Store {
  readonly collections: SqlCollections<typeof V1_COLLECTIONS>;
  private readonly loadSeed: () => Promise<SeedTexts>;
  private readonly clock: () => Date;
  private ready: Promise<void> | undefined;
  private readonly locks = new Map<CollectionName, Promise<unknown>>();

  constructor(sql: Sql, options: { seed: () => Promise<SeedTexts>; clock?: () => Date }) {
    this.collections = new SqlCollections(sql, V1_COLLECTIONS);
    this.loadSeed = options.seed;
    this.clock = options.clock ?? (() => new Date());
  }

  private ensureReady(): Promise<void> {
    this.ready ??= this.seedIfNeeded().catch((error: unknown) => {
      this.ready = undefined;
      throw error;
    });
    return this.ready;
  }

  private async seedIfNeeded(): Promise<void> {
    if (this.collections.has('meta')) return;
    const seed = await this.loadSeed();
    // Everything written without an await in between: committed at once, or not at all.
    this.collections.clear();
    this.collections.seed('workspace', seed.workspace);
    for (const name of SEEDABLE) {
      const text = seed.collections[name];
      if (text !== undefined) this.collections.seed(name, text);
    }
    const meta: CollectionValue<'meta'> = {
      version: 1,
      seededAt: this.clock().toISOString(),
      seedSource: seed.source,
      lastVisitAt: null,
    };
    this.collections.write('meta', meta);
  }

  async get<K extends CollectionName>(name: K): Promise<CollectionValue<K>> {
    await this.ensureReady();
    const raw = this.collections.read(name);
    if (raw === undefined) {
      const { initial } = COLLECTIONS[name];
      if (initial === null) throw new StoreError(`Collection absente : ${name}`);
      return initial() as CollectionValue<K>;
    }
    return raw as CollectionValue<K>;
  }

  async set<K extends CollectionName>(name: K, value: CollectionValue<K>): Promise<void> {
    await this.ensureReady();
    try {
      this.collections.write(name, value);
    } catch (error) {
      if (error instanceof CollectionError) throw new StoreError(error.message);
      throw error;
    }
  }

  update<K extends CollectionName>(
    name: K,
    change: (current: CollectionValue<K>) => CollectionValue<K> | Promise<CollectionValue<K>>,
  ): Promise<CollectionValue<K>> {
    const previous = this.locks.get(name) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(async () => {
        const updated = await change(await this.get(name));
        await this.set(name, updated);
        return updated;
      });
    this.locks.set(name, next);
    return next;
  }

  async info(): Promise<StoreInfo> {
    await this.ensureReady();
    const meta = this.collections.read('meta') as CollectionValue<'meta'>;
    const workspace = this.collections.read('workspace') as CollectionValue<'workspace'>;
    return {
      initialized: true,
      seedSource: meta.seedSource,
      seededAt: meta.seededAt,
      demoToday: workspace.demoToday,
    };
  }

  /** « Revenir au matin de la démo » of the V1: the state seeded again (the ledger is elsewhere). */
  async reset(): Promise<StoreInfo> {
    await Promise.allSettled(this.locks.values());
    this.collections.clear();
    this.ready = undefined;
    return this.info();
  }
}
