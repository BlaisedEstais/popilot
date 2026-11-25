/**
 * The pure side of a source tool (Support, Boîte mail, Retours clients): its base (SQL,
 * transactions, key/value table), its demo clock and its change feed, on the `Sql` interface of
 * `@popilot/platform/sql` (a Durable Object's SQLite, or Node's in the tests).
 */
export * from './base.ts';
export * from './clock.ts';
export * from './feed.ts';
export * from './tx.ts';
