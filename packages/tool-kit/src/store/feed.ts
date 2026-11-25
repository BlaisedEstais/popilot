/**
 * A tool's change feed (docs/v2/architecture.md § 6, « le flux fait foi, le signal réveille »):
 * one line per change, written in the same transaction as the change itself, read by POpilot from
 * its cursor (`GET /api/changes?since=<seq>`), like the incremental export of a real help desk or a
 * mailbox's history. The state « avant » is not in the feed: POpilot read it before the demo starts.
 * Pure: runs in Workers and in Node (tests).
 */
import type { Sql } from '@popilot/platform/sql';

/**
 * Who made a change: someone outside the tool (a customer, a colleague who forwards a mail: an
 * arrival, played by POpilot's requester in a live test), the PO in the browser, POpilot (a reply
 * it sends after the PO validated it), the PO's Claude Code through the MCP, or the tool itself.
 * POpilot reads what comes from outside (and what the PO typed); it skips its own writes.
 */
export const ACTORS = ['outside', 'po', 'popilot', 'mcp', 'system'] as const;
export type Actor = (typeof ACTORS)[number];

/** One line of the feed, as `/api/changes` gives it. */
export interface Change {
  /** Increasing, no gap is promised (a cursor, not a count). */
  readonly seq: number;
  /** The demo's date of the change (never the real time). */
  readonly at: string;
  /** What changed: `ticket`, `thread`, `message`, `comment`… */
  readonly type: string;
  /** Its id in the tool (`48279`, `thr-mail-202`, `c-1088`). */
  readonly id: string;
  /** What happened: `created`, `message`, `note`, `status`, `reply`, `draft`… */
  readonly op: string;
  /** A sub-object, when there is one (the message of a ticket, the mail of a thread). */
  readonly ref: string | null;
  readonly actor: Actor;
  /** One line in French, for screens and logs (« Nouveau ticket #48279 · Néréis »). */
  readonly summary: string;
}

/** What a writer gives; `seq` is the feed's. */
export type NewChange = Omit<Change, 'seq' | 'ref'> & { readonly ref?: string | null };

/**
 * The tables every tool has, first step of its migrations: the feed and a key/value table (the
 * clock, the date it was seeded).
 */
export const TOOL_BASE_MIGRATION = `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE changes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  type TEXT NOT NULL,
  object_id TEXT NOT NULL,
  op TEXT NOT NULL,
  ref TEXT,
  actor TEXT NOT NULL,
  summary TEXT NOT NULL
);`;

type ChangeRow = {
  seq: number;
  at: string;
  type: string;
  object_id: string;
  op: string;
  ref: string | null;
  actor: string;
  summary: string;
};

function fromRow(row: ChangeRow): Change {
  return {
    seq: row.seq,
    at: row.at,
    type: row.type,
    id: row.object_id,
    op: row.op,
    ref: row.ref,
    actor: (ACTORS as readonly string[]).includes(row.actor) ? (row.actor as Actor) : 'system',
    summary: row.summary,
  };
}

/** A page of the feed. */
export interface ChangesPage {
  readonly since: number;
  /** The cursor to ask from next time (the last `seq` given, or `since` when nothing is new). */
  readonly next: number;
  readonly hasMore: boolean;
  readonly changes: Change[];
}

export class Feed {
  readonly #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  /** Appends a change; call it inside the transaction of the change itself. */
  record(change: NewChange): Change {
    const row = this.#sql
      .exec<ChangeRow>(
        'INSERT INTO changes (at, type, object_id, op, ref, actor, summary) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *',
        change.at,
        change.type,
        change.id,
        change.op,
        change.ref ?? null,
        change.actor,
        change.summary,
      )
      .one();
    return fromRow(row);
  }

  /** The changes after `since`, oldest first, at most `limit` (1 to 500). */
  since(since: number, limit = 100): ChangesPage {
    const max = Math.min(Math.max(Math.trunc(limit) || 100, 1), 500);
    const from = Math.max(Math.trunc(since) || 0, 0);
    const rows = this.#sql
      .exec<ChangeRow>('SELECT * FROM changes WHERE seq > ? ORDER BY seq LIMIT ?', from, max + 1)
      .toArray();
    const changes = rows.slice(0, max).map(fromRow);
    return {
      since: from,
      next: changes.at(-1)?.seq ?? from,
      hasMore: rows.length > max,
      changes,
    };
  }

  /** The latest `seq` (0 before any change). */
  head(): number {
    return (
      this.#sql.exec<{ seq: number | null }>('SELECT MAX(seq) AS seq FROM changes').toArray()[0]
        ?.seq ?? 0
    );
  }

  /** The latest changes, newest first (for a tool's « activité » panel). */
  recent(limit = 20): Change[] {
    return this.#sql
      .exec<ChangeRow>('SELECT * FROM changes ORDER BY seq DESC LIMIT ?', limit)
      .toArray()
      .map(fromRow);
  }
}
