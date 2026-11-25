/**
 * The SQL that a Durable Object's storage speaks (`ctx.storage.sql`, SQLite), as a small interface:
 * the Durable Objects of the apps write their queries against it, and the tests run the same code on
 * Node's own SQLite (`packages/platform/test/helpers/sqlite.ts`). Plus versioned migrations: a
 * Durable Object applies the steps it has not seen yet, once, when it starts.
 */

/** A value SQLite stores. */
export type SqlValue = string | number | null | ArrayBuffer;

/** The rows of a query. */
export interface SqlCursor<T> extends Iterable<T> {
  toArray(): T[];
  /** The only row (throws when there is none or more than one). */
  one(): T;
  readonly rowsWritten: number;
}

/** What `ctx.storage.sql` offers (the part the apps use). */
export interface Sql {
  exec<T extends Record<string, SqlValue>>(query: string, ...bindings: SqlValue[]): SqlCursor<T>;
}

/**
 * Applies the migrations a database has not seen yet, in order, and records the version reached.
 * A step is never edited once deployed: a change is a new step at the end.
 */
export function migrate(sql: Sql, steps: readonly string[]): number {
  sql.exec(
    'CREATE TABLE IF NOT EXISTS _schema (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL)',
  );
  const row = sql
    .exec<{ version: number }>('SELECT version FROM _schema WHERE id = 1')
    .toArray()[0];
  let version = row?.version ?? 0;
  for (; version < steps.length; version++) sql.exec(steps[version] as string);
  sql.exec(
    'INSERT INTO _schema (id, version) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET version = excluded.version',
    version,
  );
  return version;
}
