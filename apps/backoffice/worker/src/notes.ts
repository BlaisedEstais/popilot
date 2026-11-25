/**
 * The one thing that changes in the back-office during the demo: the CRM notes. A salesperson's or
 * a CSM's note arrives (the requester plays « une note commerciale », scenario S3-02), or someone
 * writes one on an account's page. The notes of the state « avant » stay in memory; the world's
 * SQLite holds only the notes added (nothing to copy when a world starts), each one with its line
 * of the change feed, in the same transaction. Written on the `Sql` interface: tested on Node.
 */
import type { Sql } from '@popilot/platform/sql';
import { type Actor, type Change, Feed, TOOL_BASE_MIGRATION } from '@popilot/tool-kit/store';
import { demoTime } from '@popilot/worker-kit/clock';
import type { Backoffice } from '@popilot/world-data/backoffice';
import type { Note } from './views.ts';

/** The migrations of the back-office's world (never edit a deployed step: add one). */
export const MIGRATIONS: readonly string[] = [
  // The tables of every tool (key/value, change feed), shared with the source tools (`@popilot/tool-kit`).
  TOOL_BASE_MIGRATION,
  'CREATE TABLE notes (id TEXT PRIMARY KEY, position INTEGER NOT NULL, json TEXT NOT NULL)',
];

/** Ids given to the notes written by hand: from `note-50`, clear of the state « avant » and of the scenarios. */
export const FIRST_HAND_NOTE = 50;

/** A refusal, in French, with its HTTP status. */
export class NoteError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** A note as it is sent: complete (an arrival of a scenario), or only its author, target and text. */
export interface NoteInput {
  readonly id?: string;
  readonly at?: string;
  readonly authorId: string;
  readonly authorName?: string;
  readonly authorRole?: 'sales' | 'csm';
  readonly accountId?: string | null;
  readonly prospectId?: string | null;
  readonly text: string;
}

export class NotesStore {
  private readonly sql: Sql;
  private readonly data: Backoffice;
  private readonly feed: Feed;
  constructor(sql: Sql, data: Backoffice) {
    this.sql = sql;
    this.data = data;
    this.feed = new Feed(sql);
  }

  /** The notes added in this world, in their order of arrival. */
  added(): Note[] {
    return this.sql
      .exec<{ json: string }>('SELECT json FROM notes ORDER BY position')
      .toArray()
      .map((r) => JSON.parse(r.json) as Note);
  }

  /** Every note: the state « avant » and the added ones. */
  all(): Note[] {
    return [...this.data.notes, ...this.added()];
  }

  private nextHandId(): string {
    const taken = new Set(this.all().map((n) => n.id));
    for (let n = FIRST_HAND_NOTE; n < 100; n++) {
      const id = `note-${n}`;
      if (!taken.has(id)) return id;
    }
    throw new NoteError(
      409,
      'full',
      'Plus de place pour une nouvelle note dans ce monde (réinitialisez la démo).',
    );
  }

  /**
   * Adds a note. A note sent again with the same id and the same content is answered as it is
   * (`created: false`): a requester that retries creates nothing twice.
   */
  add(
    input: NoteInput,
    actor: Actor = 'po',
  ): { note: Note; created: boolean; change: Change | null } {
    const author = this.data.staff.find((s) => s.id === input.authorId);
    if (!author) throw new NoteError(400, 'invalid', `Aucun salarié « ${input.authorId} ».`);
    const role =
      input.authorRole ??
      (author.team === 'ventes' ? 'sales' : author.team === 'customer_success' ? 'csm' : null);
    if (role === null)
      throw new NoteError(
        400,
        'invalid',
        `${author.name} n’écrit pas de notes CRM (commerciaux et CSM seulement).`,
      );
    const accountId = input.accountId ?? null;
    const prospectId = input.prospectId ?? null;
    if (accountId !== null && !this.data.accounts.some((a) => a.id === accountId))
      throw new NoteError(400, 'invalid', `Aucun compte « ${accountId} ».`);
    if (prospectId !== null && !this.data.prospects.some((p) => p.id === prospectId))
      throw new NoteError(400, 'invalid', `Aucun prospect « ${prospectId} ».`);
    const text = input.text.trim();
    if (text.length === 0) throw new NoteError(400, 'invalid', 'La note est vide.');

    if (input.id !== undefined) {
      const existing = this.all().find((n) => n.id === input.id);
      if (existing) {
        if (
          existing.text === text &&
          existing.accountId === accountId &&
          existing.prospectId === prospectId
        )
          return { note: existing, created: false, change: null };
        throw new NoteError(
          409,
          'conflict',
          `La note ${input.id} existe déjà avec un autre contenu.`,
        );
      }
    }
    const seq = this.feed.head() + 1;
    const note: Note = {
      id: input.id ?? this.nextHandId(),
      at: input.at ?? demoTime(seq),
      authorId: author.id,
      authorName: input.authorName ?? author.name,
      authorRole: role,
      accountId,
      prospectId,
      text,
    };
    const position = Number(
      this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM notes').one().n,
    );
    this.sql.exec(
      'INSERT INTO notes (id, position, json) VALUES (?, ?, ?)',
      note.id,
      position,
      JSON.stringify(note),
    );
    const target =
      this.data.accounts.find((a) => a.id === accountId)?.name ??
      this.data.prospects.find((p) => p.id === prospectId)?.name ??
      'sans compte';
    const summary = `Note de ${note.authorName} (${target})`;
    const change = this.feed.record({
      at: note.at,
      type: 'note',
      id: note.id,
      op: 'created',
      actor,
      summary,
    });
    return { note, created: true, change };
  }

  changes(since: number, limit?: number) {
    return this.feed.since(since, limit);
  }
}
