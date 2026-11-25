/**
 * What a tool's store is built on: its SQL, its transactions, its key/value table, its feed and
 * its clock; plus its migrations (the base tables first) and its seeding (once per object).
 * Pure: the Durable Object gives its own SQL, the tests Node's.
 */
import type { Sql } from '@popilot/platform/sql';
import { DemoClock, Meta } from './clock.ts';
import { Feed, TOOL_BASE_MIGRATION } from './feed.ts';
import type { Transact } from './tx.ts';

export interface ToolBase {
  readonly sql: Sql;
  readonly transact: Transact;
  readonly meta: Meta;
  readonly feed: Feed;
  readonly clock: DemoClock;
}

/** Builds the base on any `Sql` (a Durable Object's, or Node's in the tests). */
export function toolBase(sql: Sql, transact: Transact): ToolBase {
  const meta = new Meta(sql);
  return { sql, transact, meta, feed: new Feed(sql), clock: new DemoClock(meta) };
}

/** The migrations of a tool: the base tables first, then its own steps (never edited once deployed). */
export function toolMigrations(own: readonly string[]): readonly string[] {
  return [TOOL_BASE_MIGRATION, ...own];
}

/** Seeds the store if it is new (in one transaction); true when it did. */
export function seedOnce(base: ToolBase, seed: () => void): boolean {
  if (base.meta.get('seeded') !== null) return false;
  base.transact(() => {
    seed();
    base.meta.set('seeded', base.clock.now());
  });
  return true;
}
