/**
 * Transactions on the `Sql` interface. In a Durable Object, `ctx.storage.transactionSync(fn)`
 * (SQL `BEGIN` is refused there); in Node's tests, `BEGIN` and `COMMIT` around the function.
 * A store takes one of these so that a change and its line of the feed are written together.
 */
import type { Sql } from '@popilot/platform/sql';

export type Transact = <T>(fn: () => T) => T;

/** The transaction of a plain SQLite connection (the tests). */
export function sqlTransaction(sql: Sql): Transact {
  return <T>(fn: () => T): T => {
    sql.exec('BEGIN');
    try {
      const out = fn();
      sql.exec('COMMIT');
      return out;
    } catch (error) {
      sql.exec('ROLLBACK');
      throw error;
    }
  };
}
