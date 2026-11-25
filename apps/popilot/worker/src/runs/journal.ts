/**
 * The world's journal (docs/v2/architecture.md § 8): a numbered log of what POpilot did in this
 * world (tasks started and ended, each step with its cost, the lines of their logs), kept in
 * `AgentWorld` and sent as it happens on the dashboard's WebSocket. A page that lost its
 * connection asks again from the last number it saw (`since`). Only the last entries are kept.
 */
import type { Sql } from '@popilot/platform/sql';

/** Table of the journal (a migration step of `AgentWorld`). */
export const JOURNAL_TABLE = `CREATE TABLE journal (
     seq INTEGER PRIMARY KEY AUTOINCREMENT,
     at TEXT NOT NULL,
     run_id TEXT,
     type TEXT NOT NULL,
     json TEXT NOT NULL
   );`;

/** Entries kept (older ones are deleted, a hundred at a time). */
export const JOURNAL_KEEP = 500;

/** What happened. */
export type JournalType =
  | 'run.queued'
  | 'run.started'
  | 'run.step'
  | 'run.log'
  | 'run.ended'
  /** Free for the chantiers to come (arrivals, triggers…): `type` in their own words. */
  | (string & {});

/** One entry. */
export interface JournalEntry {
  readonly seq: number;
  readonly at: string;
  readonly runId: string | null;
  readonly type: JournalType;
  readonly data: unknown;
}

/** The journal of one world. */
export class Journal {
  private readonly sql: Sql;
  private readonly now: () => Date;
  private readonly onEntry: (entry: JournalEntry) => void;
  private appended = 0;

  constructor(sql: Sql, options: { now?: () => Date; onEntry?: (entry: JournalEntry) => void }) {
    this.sql = sql;
    this.now = options.now ?? (() => new Date());
    this.onEntry = options.onEntry ?? (() => undefined);
  }

  /** Writes an entry and sends it to the open dashboards. */
  append(type: JournalType, runId: string | null, data: unknown): JournalEntry {
    const at = this.now().toISOString();
    const json = JSON.stringify(data ?? null);
    const seq = this.sql
      .exec<{ seq: number }>(
        'INSERT INTO journal (at, run_id, type, json) VALUES (?, ?, ?, ?) RETURNING seq',
        at,
        runId,
        type,
        json,
      )
      .one().seq;
    const entry: JournalEntry = { seq, at, runId, type, data: data ?? null };
    this.appended++;
    if (this.appended % 100 === 0)
      this.sql.exec('DELETE FROM journal WHERE seq <= ?', seq - JOURNAL_KEEP);
    this.onEntry(entry);
    return entry;
  }

  /** The entries after `seq`, oldest first (at most `limit`). */
  since(seq: number, limit = 200): JournalEntry[] {
    return this.sql
      .exec<{ seq: number; at: string; run_id: string | null; type: string; json: string }>(
        'SELECT seq, at, run_id, type, json FROM journal WHERE seq > ? ORDER BY seq LIMIT ?',
        seq,
        limit,
      )
      .toArray()
      .map((r) => ({
        seq: r.seq,
        at: r.at,
        runId: r.run_id,
        type: r.type,
        data: JSON.parse(r.json) as unknown,
      }));
  }

  /** The last number written (0 when empty). */
  last(): number {
    return (
      this.sql.exec<{ seq: number | null }>('SELECT MAX(seq) AS seq FROM journal').one().seq ?? 0
    );
  }
}
