/**
 * A Durable Object's SQL (`ctx.storage.sql`) on Node's own SQLite, for the tests: the same
 * `exec(query, ...bindings)` with its cursor (`toArray`, `one`, `rowsWritten`). Several statements
 * in one query run like the Durable Object runs them (all of them, none bound).
 */
import { DatabaseSync } from 'node:sqlite';
import type { Sql, SqlCursor, SqlValue } from '../../src/sql.ts';

function cursor<T>(rows: T[], rowsWritten: number): SqlCursor<T> {
  return {
    toArray: () => rows,
    one: () => {
      if (rows.length !== 1) throw new Error(`Expected exactly one row, got ${rows.length}.`);
      return rows[0] as T;
    },
    rowsWritten,
    [Symbol.iterator]: () => rows[Symbol.iterator](),
  };
}

/** A fresh database in memory. */
export function memorySql(): Sql & { close(): void } {
  const db = new DatabaseSync(':memory:');
  return {
    exec<T extends Record<string, SqlValue>>(query: string, ...bindings: SqlValue[]): SqlCursor<T> {
      const statements = query
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s !== '');
      if (statements.length > 1) {
        if (bindings.length > 0) throw new Error('Bindings are for one statement at a time.');
        db.exec(query);
        return cursor<T>([], 0);
      }
      const statement = db.prepare(statements[0] ?? '');
      const values = bindings.map((b) => (b instanceof ArrayBuffer ? new Uint8Array(b) : b));
      if (statement.columns().length > 0) return cursor(statement.all(...values) as T[], 0);
      const result = statement.run(...values);
      return cursor<T>([], Number(result.changes));
    },
    close: () => db.close(),
  };
}
