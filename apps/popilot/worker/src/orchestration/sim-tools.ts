/**
 * The tools' fakes (`SimTools`): the same interfaces as their APIs (`tools.ts`), kept in the SQL of
 * POpilot's object for one world. Used by the tests (under Node), and online when a tool is not
 * deployed yet (its `/api/changes` does not answer): the dashboard then says « outil simulé ». The
 * state « avant » comes from `@popilot/world-data` (in memory), what arrives or is written is kept
 * in two tables, with a change feed like a real tool's (the state « avant » is not in the feed).
 */
import type { Sql } from '@popilot/platform/sql';
import { backoffice, type Note } from '@popilot/world-data/backoffice';
import { feedback } from '@popilot/world-data/feedback';
import { inbox, type MailMessage } from '@popilot/world-data/inbox';
import { type SupportTicket, support } from '@popilot/world-data/support';
import type { FeedTool } from './sources.ts';
import {
  type AccountInfo,
  accountInfo,
  type BackofficeApi,
  type ChangesPage,
  type FeedbackApi,
  type FeedbackRecord,
  type InboxApi,
  type Log,
  type Lookup,
  type ProspectInfo,
  prospectInfo,
  type SupportApi,
  type ToolChange,
} from './tools.ts';

/** Tables of the fakes (a migration step of `AgentWorld`). */
export const SIM_TABLES = `CREATE TABLE sim_items (
     tool TEXT NOT NULL,
     id TEXT NOT NULL,
     kind TEXT NOT NULL,
     json TEXT NOT NULL,
     PRIMARY KEY (tool, id)
   ) WITHOUT ROWID;
   CREATE TABLE sim_changes (
     seq INTEGER PRIMARY KEY AUTOINCREMENT,
     tool TEXT NOT NULL,
     at TEXT NOT NULL,
     type TEXT NOT NULL,
     object_id TEXT NOT NULL,
     op TEXT NOT NULL,
     ref TEXT,
     actor TEXT NOT NULL,
     summary TEXT NOT NULL
   );`;

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** The fakes of one world. */
export class SimTools {
  private readonly sql: Sql;

  constructor(sql: Sql) {
    this.sql = sql;
  }

  private stored<T>(tool: FeedTool, id: string): { kind: string; value: T } | null {
    const row = this.sql
      .exec<{ kind: string; json: string }>(
        'SELECT kind, json FROM sim_items WHERE tool = ? AND id = ?',
        tool,
        id,
      )
      .toArray()[0];
    return row ? { kind: row.kind, value: JSON.parse(row.json) as T } : null;
  }

  private put(tool: FeedTool, id: string, kind: string, value: unknown): boolean {
    const exists = this.stored(tool, id) !== null;
    if (exists) return false;
    this.sql.exec(
      'INSERT INTO sim_items (tool, id, kind, json) VALUES (?, ?, ?, ?)',
      tool,
      id,
      kind,
      JSON.stringify(value),
    );
    return true;
  }

  private record(tool: FeedTool, change: Omit<ToolChange, 'seq'>): void {
    this.sql.exec(
      'INSERT INTO sim_changes (tool, at, type, object_id, op, ref, actor, summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      tool,
      change.at,
      change.type,
      change.id,
      change.op,
      change.ref,
      change.actor,
      change.summary,
    );
  }

  private nextId(tool: FeedTool, prefix: string): string {
    const n =
      this.sql
        .exec<{ n: number }>(
          "SELECT COUNT(*) AS n FROM sim_items WHERE tool = ? AND kind LIKE 'popilot-%'",
          tool,
        )
        .one().n + 1;
    return `${prefix}${String(n).padStart(3, '0')}`;
  }

  changes(tool: FeedTool, since: number): ChangesPage {
    const rows = this.sql
      .exec<{
        seq: number;
        at: string;
        type: string;
        object_id: string;
        op: string;
        ref: string | null;
        actor: string;
        summary: string;
      }>('SELECT * FROM sim_changes WHERE tool = ? AND seq > ? ORDER BY seq LIMIT 101', tool, since)
      .toArray();
    const page = rows.slice(0, 100).map((r) => ({
      seq: r.seq,
      at: r.at,
      type: r.type,
      id: r.object_id,
      op: r.op,
      ref: r.ref,
      actor: r.actor,
      summary: r.summary,
    }));
    return { next: page.at(-1)?.seq ?? since, hasMore: rows.length > 100, changes: page };
  }

  /** What was written in a tool by POpilot (replies, notes, drafts), oldest first. */
  written(tool?: FeedTool): Array<{ tool: string; kind: string; value: unknown }> {
    return this.sql
      .exec<{ tool: string; kind: string; json: string }>(
        tool
          ? "SELECT tool, kind, json FROM sim_items WHERE kind LIKE 'popilot-%' AND tool = ?"
          : "SELECT tool, kind, json FROM sim_items WHERE kind LIKE 'popilot-%'",
        ...(tool ? [tool] : []),
      )
      .toArray()
      .map((r) => ({ tool: r.tool, kind: r.kind, value: JSON.parse(r.json) as unknown }));
  }

  support(): SupportApi {
    return {
      changes: async (since) => this.changes('support', since),
      ticket: async (id) =>
        this.stored<SupportTicket>('support', id)?.value ??
        support.tickets.find((t) => t.id === id) ??
        null,
      createTicket: async (ticket) => {
        const created = this.put('support', ticket.id, 'ticket', ticket);
        if (created)
          this.record('support', {
            at: ticket.createdAt,
            type: 'ticket',
            id: ticket.id,
            op: 'created',
            ref: ticket.messages[0]?.id ?? null,
            actor: 'outside',
            summary: `Nouveau ticket #${ticket.id} · ${ticket.organization.name}`,
          });
        return { created };
      },
      addMessage: async (ticketId, body, isPublic) => {
        const id = this.nextId('support', 'sim-msg-');
        this.put('support', id, 'popilot-message', { ticketId, body, public: isPublic });
        this.record('support', {
          at: '2026-11-27T00:00:00+01:00',
          type: 'ticket',
          id: ticketId,
          op: isPublic ? 'reply' : 'note',
          ref: id,
          actor: 'popilot',
          summary: isPublic
            ? `Réponse de POpilot sur #${ticketId}`
            : `Note de POpilot sur #${ticketId}`,
        });
        return {
          id,
          label: isPublic
            ? `Réponse publique sur le ticket #${ticketId}`
            : `Note interne sur le ticket #${ticketId}`,
        };
      },
    };
  }

  inbox(): InboxApi {
    return {
      changes: async (since) => this.changes('inbox', since),
      message: async (id) =>
        this.stored<MailMessage>('inbox', id)?.value ??
        inbox.messages.find((m) => m.id === id) ??
        null,
      postMessage: async (message, attached) => {
        for (const a of attached) this.put('inbox', a.id, 'message', a);
        const created = this.put('inbox', message.id, 'message', message);
        if (created)
          this.record('inbox', {
            at: message.date,
            type: 'message',
            id: message.id,
            op: 'created',
            ref: message.threadId,
            actor: 'outside',
            summary: `Nouveau mail · ${message.subject}`,
          });
        return { created };
      },
      createDraft: async (draft) => {
        const id = this.nextId('inbox', 'sim-draft-');
        this.put('inbox', id, 'popilot-draft', draft);
        this.record('inbox', {
          at: '2026-11-27T00:00:00+01:00',
          type: 'draft',
          id,
          op: 'saved',
          ref: draft.threadId,
          actor: 'popilot',
          summary: `Brouillon de POpilot · ${draft.subject}`,
        });
        return {
          id,
          label: draft.threadId ? 'Brouillon dans le fil de mail' : 'Brouillon de mail',
        };
      },
      sendMail: async (mail) => {
        const id = this.nextId('inbox', 'sim-sent-');
        this.put('inbox', id, 'popilot-sent', mail);
        this.record('inbox', {
          at: '2026-11-27T00:00:00+01:00',
          type: 'message',
          id,
          op: 'sent',
          ref: mail.threadId,
          actor: 'popilot',
          summary: `Mail de POpilot envoyé · ${mail.subject}`,
        });
        return { id, label: mail.threadId ? 'Mail envoyé dans le fil' : 'Mail envoyé' };
      },
    };
  }

  feedback(): FeedbackApi {
    const base = (id: string): FeedbackRecord | null => {
      const c = feedback.comments.find((x) => x.id === id);
      if (c) return { kind: 'comment', record: c };
      const n = feedback.npsResponses.find((x) => x.id === id);
      if (n) return { kind: 'nps', record: n };
      const f = feedback.formResponses.find((x) => x.id === id);
      if (f) return { kind: 'form', record: f };
      const m = feedback.mentions.find((x) => x.id === id);
      if (m) return { kind: 'mention', record: m };
      return null;
    };
    return {
      changes: async (since) => this.changes('feedback', since),
      item: async (id) => {
        const s = this.stored<FeedbackRecord['record']>('feedback', id);
        return s ? ({ kind: s.kind, record: s.value } as FeedbackRecord) : base(id);
      },
      post: async (item) => {
        const created = this.put('feedback', item.record.id, item.kind, item.record);
        if (created) {
          const at =
            'createdAt' in item.record
              ? item.record.createdAt
              : 'submittedAt' in item.record
                ? item.record.submittedAt
                : item.record.publishedAt;
          this.record('feedback', {
            at,
            type: item.kind,
            id: item.record.id,
            op: 'created',
            ref: null,
            actor: 'outside',
            summary: `Nouveau retour ${item.record.id}`,
          });
        }
        return { created };
      },
      reply: async (itemId, body) => {
        const id = this.nextId('feedback', 'sim-r-');
        this.put('feedback', id, 'popilot-reply', { itemId, body });
        this.record('feedback', {
          at: '2026-11-27T00:00:00+01:00',
          type: 'comment',
          id: itemId,
          op: 'reply',
          ref: id,
          actor: 'popilot',
          summary: `Réponse de POpilot à ${itemId}`,
        });
        return { id, label: 'Réponse au retour, par son canal' };
      },
    };
  }

  backoffice(): BackofficeApi {
    return {
      changes: async (since) => this.changes('backoffice', since),
      note: async (id) =>
        this.stored<Note>('backoffice', id)?.value ??
        backoffice.notes.find((n) => n.id === id) ??
        null,
      postNote: async (note) => {
        const created = this.put('backoffice', note.id, 'note', note);
        if (created)
          this.record('backoffice', {
            at: note.at,
            type: 'note',
            id: note.id,
            op: 'created',
            ref: note.accountId ?? note.prospectId,
            actor: 'outside',
            summary: `Nouvelle note de ${note.authorName}`,
          });
        return { created };
      },
      lookup: async (query) => lookupInMemory(query),
      account: async (id) => accountFromMemory(id),
      prospect: async (id) => prospectFromMemory(id),
      logs: async (query) => logsFromMemory(query),
    };
  }
}

/** The back-office's search, on its data in memory (the same rules as its API). */
export function lookupInMemory(query: { email?: string; domain?: string; name?: string }): Lookup {
  const email = query.email?.trim().toLowerCase();
  const domain = (query.domain ?? email?.split('@')[1] ?? '').trim().toLowerCase();
  const name = query.name ? fold(query.name) : '';
  const byContact = (
    list: ReadonlyArray<{ id: string; contacts: ReadonlyArray<{ email: string }> }>,
  ) =>
    email ? list.find((x) => x.contacts.some((c) => c.email.toLowerCase() === email)) : undefined;
  let account = byContact(backoffice.accounts);
  let prospect = account ? undefined : byContact(backoffice.prospects);
  let match: Lookup['match'] = account || prospect ? 'contact' : null;
  if (!match && domain) {
    account = backoffice.accounts.find((a) => a.domain === domain);
    prospect = account ? undefined : backoffice.prospects.find((p) => p.domain === domain);
    if (account || prospect) match = 'domain';
  }
  if (!match && name.length >= 3) {
    account = backoffice.accounts.find(
      (a) => fold(a.name).includes(name) || name.includes(fold(a.name)),
    );
    prospect = account ? undefined : backoffice.prospects.find((p) => fold(p.name).includes(name));
    if (account || prospect) match = 'name';
  }
  return { match, accountId: account?.id ?? null, prospectId: prospect?.id ?? null };
}

export function accountFromMemory(id: string): AccountInfo | null {
  const a = backoffice.accounts.find((x) => x.id === id);
  return a ? accountInfo(a as unknown as Record<string, unknown>) : null;
}

export function prospectFromMemory(id: string): ProspectInfo | null {
  const p = backoffice.prospects.find((x) => x.id === id);
  return p ? prospectInfo(p as unknown as Record<string, unknown>) : null;
}

export function logsFromMemory(query: { accountId?: string; category?: string }): Log[] {
  return backoffice.logs
    .filter(
      (l) =>
        (query.accountId === undefined || l.accountId === query.accountId) &&
        (query.category === undefined || l.category === query.category),
    )
    .sort((x, y) => (x.at < y.at ? 1 : -1));
}
