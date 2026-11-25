/**
 * Camille's mailbox for one world: the mails (copied from `@popilot/world-data/inbox` at the first
 * access, one row each, the whole mail in JSON), the drafts, who wrote what since « avant », and
 * every change in the feed (same transaction). The mailbox itself (owner, lists, labels) never
 * changes: it stays in memory. Pure (the `Sql` interface): tested on Node's SQLite.
 *
 * The mails keep the schema of `@popilot/world-data/inbox` (`MailMessageSchema`): what the API
 * gives back is what a scenario's arrival sends. An original forwarded as an attachment
 * (`deliveredVia: 'attached'`) never shows in a list: it is read inside its forward.
 */
import { type Actor, type ToolBase, toolMigrations } from '@popilot/tool-kit/store';
import { inbox, type MailMessage, MailMessageSchema } from '@popilot/world-data/inbox';
import { z } from 'zod';

export const OWNER = inbox.mailbox.owner;

/**
 * The shared mailboxes Camille only reads (`mailbox.json`: « Lecture seule » for facturation@):
 * she may draft there, never send.
 */
export const READ_ONLY_LISTS: readonly string[] = ['facturation@jalon.example'];

/** Ids made by the mailbox itself: above the scenarios' mails (2xx, 3xx, 4xx). */
const FIRST_OWN_MAIL = 601;
const LAST_MAIL = 999;

export const MIGRATIONS = toolMigrations([
  `CREATE TABLE messages (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, json TEXT NOT NULL, origin TEXT NOT NULL);
   CREATE INDEX messages_thread ON messages (thread_id);
   CREATE TABLE drafts (id TEXT PRIMARY KEY, thread_id TEXT, json TEXT NOT NULL, actor TEXT NOT NULL);
   CREATE TABLE message_actors (message_id TEXT PRIMARY KEY, actor TEXT NOT NULL);`,
]);

/** A header's address (some list addresses have no display name). */
export const AddressSchema = z.strictObject({
  name: z.string().trim().min(1).max(120).nullable(),
  email: z.email(),
});
export type Address = z.infer<typeof AddressSchema>;

/** A draft: a reply in a thread, or a new mail (no thread yet). Never sent until « Envoyer ». */
export interface Draft {
  readonly id: string;
  readonly threadId: string | null;
  readonly to: Address[];
  readonly cc: Address[];
  readonly subject: string;
  readonly body: string;
  readonly inReplyTo: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Who wrote it: the PO, POpilot (a reply it proposes, to validate), Claude Code (MCP). */
  readonly actor: Actor;
}

export const FOLDERS = [
  { id: 'inbox', label: 'Boîte de réception' },
  { id: 'starred', label: 'Suivis' },
  { id: 'sent', label: 'Envoyés' },
  { id: 'drafts', label: 'Brouillons' },
  { id: 'all', label: 'Tous les messages' },
] as const;
export type FolderId = (typeof FOLDERS)[number]['id'];

/** A thread in a list: what the mailbox shows, without the bodies. */
export interface ThreadSummary {
  readonly id: string;
  readonly subject: string;
  /** The senders, oldest first, without duplicates (Camille included, shown as « moi »). */
  readonly participants: Address[];
  readonly count: number;
  readonly last: { at: string; from: Address; excerpt: string };
  readonly unread: boolean;
  readonly starred: boolean;
  readonly labels: string[];
  /** The shared mailbox it came through (support@…), if any. */
  readonly listAddress: string | null;
  readonly hasFile: boolean;
  /** A colleague forwarded a mail with its original attached. */
  readonly forward: boolean;
  readonly inInbox: boolean;
  readonly sent: boolean;
  readonly drafts: number;
  /** A draft written by POpilot waits in the thread. */
  readonly popilotDraft: boolean;
  readonly readOnly: boolean;
  /** A mail arrived (or was sent) since « avant ». */
  readonly isNew: boolean;
  /** A draft without a thread (a new mail): its summary stands for the draft. */
  readonly standaloneDraft?: boolean;
}

export interface ThreadFilter {
  readonly folder?: FolderId;
  readonly label?: string;
  readonly list?: string;
  readonly q?: string;
  readonly limit?: number;
}

/** Body of `POST /api/messages`: an arrival with its attached originals, or the mail alone. */
export const ArrivalSchema = z.union([
  z.strictObject({
    message: MailMessageSchema,
    attached: z.array(MailMessageSchema).max(10).default([]),
  }),
  MailMessageSchema,
]);
export type ArrivalInput = z.input<typeof ArrivalSchema>;

export const ReplySchema = z.strictObject({
  body: z.string().trim().min(1).max(20_000),
  to: z.array(AddressSchema).min(1).max(20).optional(),
  cc: z.array(AddressSchema).max(20).optional(),
});
export type ReplyInput = z.input<typeof ReplySchema>;

export const NewDraftSchema = z.strictObject({
  threadId: z
    .string()
    .regex(/^thr-[a-z0-9-]+$/)
    .nullable()
    .optional(),
  to: z.array(AddressSchema).max(20).optional(),
  cc: z.array(AddressSchema).max(20).optional(),
  subject: z.string().trim().min(1).max(200).optional(),
  body: z.string().max(20_000).default(''),
  /** POpilot's world time for a draft it writes on validation (m6, 25/11); else the box's clock. */
  at: z.iso.datetime({ offset: true }).optional(),
});
export type NewDraftInput = z.input<typeof NewDraftSchema>;

export const DraftPatchSchema = z
  .strictObject({
    to: z.array(AddressSchema).max(20).optional(),
    cc: z.array(AddressSchema).max(20).optional(),
    subject: z.string().trim().min(1).max(200).optional(),
    body: z.string().max(20_000).optional(),
  })
  .refine((p) => Object.keys(p).length > 0, 'rien à changer');
export type DraftPatch = z.input<typeof DraftPatchSchema>;

const LABEL_IDS = inbox.mailbox.labels.map((l) => l.id);

export const ThreadPatchSchema = z
  .strictObject({
    read: z.boolean().optional(),
    starred: z.boolean().optional(),
    archived: z.boolean().optional(),
    addLabels: z.array(z.string().min(1)).max(10).optional(),
    removeLabels: z.array(z.string().min(1)).max(10).optional(),
  })
  .refine((p) => Object.keys(p).length > 0, 'rien à changer');
export type ThreadPatch = z.input<typeof ThreadPatchSchema>;

/** A write the store refuses (`status` is the HTTP answer). */
export class InboxError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function excerpt(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function byDate(a: MailMessage, b: MailMessage): number {
  return Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id);
}

function isOwner(address: Address): boolean {
  return address.email.toLowerCase() === OWNER.email.toLowerCase();
}

/** `Re: x` once, never `Re: Re: x`. */
export function replySubject(subject: string): string {
  return /^(re|tr|fwd?)\s*:/i.test(subject)
    ? `Re: ${subject.replace(/^(re)\s*:\s*/i, '')}`
    : `Re: ${subject}`;
}

interface Row {
  readonly message: MailMessage;
  readonly origin: string;
}

export class InboxStore {
  readonly base: ToolBase;

  constructor(base: ToolBase) {
    this.base = base;
  }

  /** Copies the mails « avant » (one statement) and sets the clock to the latest of them. */
  seed(): void {
    this.base.sql.exec(
      `INSERT INTO messages (id, thread_id, json, origin)
       SELECT json_extract(value, '$.id'), json_extract(value, '$.threadId'), value, 'avant'
       FROM json_each(?)`,
      JSON.stringify(inbox.messages),
    );
    for (const m of inbox.messages) this.base.clock.observe(m.date);
  }

  #rows(where = '', ...bindings: string[]): Row[] {
    return this.base.sql
      .exec<{ json: string; origin: string }>(
        `SELECT json, origin FROM messages ${where}`,
        ...bindings,
      )
      .toArray()
      .map((r) => ({ message: JSON.parse(r.json) as MailMessage, origin: r.origin }));
  }

  get(id: string): MailMessage | null {
    return this.#rows('WHERE id = ?', id)[0]?.message ?? null;
  }

  #save(message: MailMessage): void {
    this.base.sql.exec(
      'UPDATE messages SET json = ? WHERE id = ?',
      JSON.stringify(MailMessageSchema.parse(message)),
      message.id,
    );
  }

  #insert(message: MailMessage, origin: string): void {
    this.base.sql.exec(
      'INSERT INTO messages (id, thread_id, json, origin) VALUES (?, ?, ?, ?)',
      message.id,
      message.threadId,
      JSON.stringify(MailMessageSchema.parse(message)),
      origin,
    );
  }

  /** Every draft, the most recent first. */
  drafts(threadId?: string | null): Draft[] {
    const rows =
      threadId === undefined
        ? this.base.sql.exec<{ json: string }>('SELECT json FROM drafts').toArray()
        : threadId === null
          ? this.base.sql
              .exec<{ json: string }>('SELECT json FROM drafts WHERE thread_id IS NULL')
              .toArray()
          : this.base.sql
              .exec<{ json: string }>('SELECT json FROM drafts WHERE thread_id = ?', threadId)
              .toArray();
    return rows
      .map((r) => JSON.parse(r.json) as Draft)
      .sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || b.id.localeCompare(a.id),
      );
  }

  draft(id: string): Draft | null {
    const row = this.base.sql
      .exec<{ json: string }>('SELECT json FROM drafts WHERE id = ?', id)
      .toArray()[0];
    return row ? (JSON.parse(row.json) as Draft) : null;
  }

  /** Who wrote the mails sent since « avant » (`po`, `popilot`, `mcp`). */
  actors(ids: readonly string[]): Record<string, Actor> {
    const out: Record<string, Actor> = {};
    for (const id of ids) {
      const row = this.base.sql
        .exec<{ actor: string }>('SELECT actor FROM message_actors WHERE message_id = ?', id)
        .toArray()[0];
      if (row) out[id] = row.actor as Actor;
    }
    return out;
  }

  /** The threads as the mailbox shows them (only what Camille sees: no attached original alone). */
  #threads(): Map<string, Row[]> {
    const threads = new Map<string, Row[]>();
    for (const row of this.#rows()) {
      if (row.message.deliveredVia === 'attached') continue;
      const list = threads.get(row.message.threadId) ?? [];
      list.push(row);
      threads.set(row.message.threadId, list);
    }
    for (const rows of threads.values()) rows.sort((a, b) => byDate(a.message, b.message));
    return threads;
  }

  #summarize(id: string, rows: readonly Row[], drafts: readonly Draft[]): ThreadSummary {
    const messages = rows.map((r) => r.message);
    const first = messages[0] as MailMessage;
    const last = messages.at(-1) as MailMessage;
    const participants: Address[] = [];
    for (const m of messages)
      if (!participants.some((p) => p.email === m.from.email)) participants.push(m.from);
    const labels = [...new Set(messages.flatMap((m) => m.labels))];
    const listAddress = messages.find((m) => m.listAddress !== null)?.listAddress ?? null;
    return {
      id,
      subject: first.subject,
      participants,
      count: messages.length,
      last: { at: last.date, from: last.from, excerpt: excerpt(last.body) },
      unread: messages.some((m) => !m.read),
      starred: messages.some((m) => m.starred),
      labels,
      listAddress,
      hasFile: messages.some((m) => m.attachments.some((a) => a.kind === 'file')),
      forward: messages.some((m) => m.attachments.some((a) => a.kind === 'message')),
      inInbox: labels.includes('INBOX'),
      sent: messages.some((m) => isOwner(m.from)),
      drafts: drafts.length,
      popilotDraft: drafts.some((d) => d.actor === 'popilot'),
      readOnly: listAddress !== null && READ_ONLY_LISTS.includes(listAddress),
      isNew: rows.some((r) => r.origin !== 'avant'),
    };
  }

  #draftSummary(d: Draft): ThreadSummary {
    return {
      id: d.id,
      subject: d.subject,
      participants: [{ name: OWNER.name, email: OWNER.email }],
      count: 0,
      last: {
        at: d.updatedAt,
        from: { name: OWNER.name, email: OWNER.email },
        excerpt: excerpt(d.body),
      },
      unread: false,
      starred: false,
      labels: [],
      listAddress: null,
      hasFile: false,
      forward: false,
      inInbox: false,
      sent: false,
      drafts: 1,
      popilotDraft: d.actor === 'popilot',
      readOnly: false,
      isNew: true,
      standaloneDraft: true,
    };
  }

  /** The threads of a folder, a label or a shared mailbox, the most recent first. */
  list(filter: ThreadFilter = {}): ThreadSummary[] {
    const drafts = this.drafts();
    const q = filter.q ? normalize(filter.q.trim()) : '';
    const folder = filter.folder ?? (filter.label || filter.list ? 'all' : 'inbox');
    const out: ThreadSummary[] = [];
    for (const [id, rows] of this.#threads()) {
      const summary = this.#summarize(
        id,
        rows,
        drafts.filter((d) => d.threadId === id),
      );
      if (folder === 'inbox' && !summary.inInbox) continue;
      if (folder === 'starred' && !summary.starred) continue;
      if (folder === 'sent' && !summary.sent) continue;
      if (folder === 'drafts' && summary.drafts === 0) continue;
      if (filter.label && !summary.labels.includes(filter.label)) continue;
      if (filter.list && !rows.some((r) => r.message.listAddress === filter.list)) continue;
      if (q !== '') {
        const hay = normalize(
          rows
            .flatMap((r) => [
              r.message.subject,
              r.message.from.name ?? '',
              r.message.from.email,
              r.message.body,
              ...this.#originals(r.message).map((o) => `${o.from.name ?? ''} ${o.body}`),
            ])
            .join(' '),
        );
        if (!q.split(/\s+/).every((w) => hay.includes(w))) continue;
      }
      out.push(summary);
    }
    if (folder === 'drafts' && !filter.label && !filter.list)
      for (const d of drafts.filter((x) => x.threadId === null))
        if (q === '' || normalize(`${d.subject} ${d.body}`).includes(q))
          out.push(this.#draftSummary(d));
    out.sort((a, b) => Date.parse(b.last.at) - Date.parse(a.last.at) || b.id.localeCompare(a.id));
    return filter.limit ? out.slice(0, filter.limit) : out;
  }

  /** The originals attached to a forward (read in it, never alone). */
  #originals(message: MailMessage): MailMessage[] {
    const out: MailMessage[] = [];
    for (const a of message.attachments)
      if (a.kind === 'message') {
        const original = this.get(a.messageRef);
        if (original) out.push(original);
      }
    return out;
  }

  /** How many threads each folder, label and shared mailbox holds, and how many are unread. */
  counts(): {
    folders: Record<FolderId, { total: number; unread: number }>;
    labels: Record<string, { total: number; unread: number }>;
    lists: Record<string, { total: number; unread: number }>;
  } {
    const all = this.list({ folder: 'all' });
    const tally = (items: ThreadSummary[]) => ({
      total: items.length,
      unread: items.filter((t) => t.unread).length,
    });
    const drafts = this.drafts();
    return {
      folders: {
        inbox: tally(all.filter((t) => t.inInbox)),
        starred: tally(all.filter((t) => t.starred)),
        sent: tally(all.filter((t) => t.sent)),
        drafts: { total: drafts.length, unread: 0 },
        all: tally(all),
      },
      labels: Object.fromEntries(
        LABEL_IDS.map((l) => [l, tally(all.filter((t) => t.labels.includes(l)))]),
      ),
      lists: Object.fromEntries(
        inbox.mailbox.lists.map((l) => [
          l.address,
          tally(this.list({ folder: 'all', list: l.address })),
        ]),
      ),
    };
  }

  /** A thread: its mails, the originals they carry, its drafts, who wrote what. */
  thread(id: string): {
    summary: ThreadSummary;
    messages: MailMessage[];
    attached: Record<string, MailMessage>;
    drafts: Draft[];
    actors: Record<string, Actor>;
  } | null {
    const rows = this.#threads().get(id);
    if (!rows || rows.length === 0) return null;
    const drafts = this.drafts(id);
    const messages = rows.map((r) => r.message);
    const attached: Record<string, MailMessage> = {};
    for (const m of messages) for (const o of this.#originals(m)) attached[o.id] = o;
    return {
      summary: this.#summarize(id, rows, drafts),
      messages,
      attached,
      drafts,
      actors: this.actors(messages.map((m) => m.id)),
    };
  }

  /**
   * A mail arrives (a scenario's, played by the requester): kept as it is, with the originals it
   * carries; an id already there is not written twice.
   */
  receive(raw: ArrivalInput, actor: Actor): { message: MailMessage; created: boolean } {
    const input = ArrivalSchema.parse(raw);
    const { message, attached } = 'message' in input ? input : { message: input, attached: [] };
    return this.base.transact(() => {
      const existing = this.get(message.id);
      if (existing) return { message: existing, created: false };
      for (const original of attached) {
        if (this.get(original.id)) continue;
        this.#insert(original, actor);
        this.base.clock.observe(original.date);
      }
      for (const a of message.attachments)
        if (a.kind === 'message' && !this.get(a.messageRef))
          throw new InboxError(
            400,
            'missing_original',
            `L’original joint ${a.messageRef} manque : envoyez-le dans « attached ».`,
          );
      this.#insert(message, actor);
      this.base.clock.observe(message.date);
      const sender = message.from.name ?? message.from.email;
      this.base.feed.record({
        at: message.date,
        type: 'message',
        id: message.id,
        op: 'created',
        ref: message.threadId,
        actor,
        summary: `Nouveau mail de ${sender} : ${message.subject}`,
      });
      return { message, created: true };
    });
  }

  #nextMailId(): string {
    let max = FIRST_OWN_MAIL - 1;
    for (const r of this.base.sql.exec<{ id: string }>('SELECT id FROM messages').toArray()) {
      const n = Number(r.id.slice(5));
      if (n >= FIRST_OWN_MAIL && n > max) max = n;
    }
    if (max + 1 > LAST_MAIL)
      throw new InboxError(
        409,
        'full',
        'La boîte de démonstration est pleine : réinitialisez la démo.',
      );
    return `mail-${max + 1}`;
  }

  #nextDraftId(): string {
    let max = 0;
    for (const r of this.base.sql.exec<{ id: string }>('SELECT id FROM drafts').toArray())
      max = Math.max(max, Number(r.id.slice(6)) || 0);
    const used = Number(this.base.meta.get('last_draft') ?? '0');
    const next = Math.max(max, used) + 1;
    this.base.meta.set('last_draft', String(next));
    return `draft-${String(next).padStart(3, '0')}`;
  }

  /** Who a reply in this thread goes to: the last person who wrote to Camille. */
  #replyTarget(messages: readonly MailMessage[]): { to: Address[]; last: MailMessage } {
    const last = messages.at(-1) as MailMessage;
    const incoming = [...messages].reverse().find((m) => !isOwner(m.from));
    return { to: incoming ? [incoming.from] : last.to, last };
  }

  #requireThread(threadId: string) {
    const thread = this.thread(threadId);
    if (!thread) throw new InboxError(404, 'not_found', `Fil ${threadId} introuvable.`);
    return thread;
  }

  /** Writes a mail from Camille (a reply, or a draft sent); nothing leaves the demo. */
  #send(
    threadId: string,
    content: {
      to: Address[];
      cc: Address[];
      subject: string;
      body: string;
      inReplyTo: string | null;
      references: string[];
    },
    actor: Actor,
  ): MailMessage {
    const at = this.base.clock.tick();
    const id = this.#nextMailId();
    const stamp = at.slice(0, 16).replace(/\D/g, '');
    const message: MailMessage = MailMessageSchema.parse({
      id,
      messageId: `<${stamp}.${id}@mail.jalon.example>`,
      threadId,
      from: { name: OWNER.name, email: OWNER.email },
      to: content.to,
      cc: content.cc,
      subject: content.subject,
      date: at,
      inReplyTo: content.inReplyTo,
      references: content.references,
      autoSubmitted: null,
      listUnsubscribe: false,
      body: content.body,
      attachments: [],
      labels: ['SENT'],
      read: true,
      starred: false,
      deliveredVia: 'direct',
      listAddress: null,
      embeddedIn: null,
    });
    this.#insert(message, actor);
    this.base.sql.exec('INSERT INTO message_actors (message_id, actor) VALUES (?, ?)', id, actor);
    const who = content.to.map((a) => a.name ?? a.email).join(', ');
    this.base.feed.record({
      at,
      type: 'message',
      id,
      op: 'sent',
      ref: threadId,
      actor,
      summary: `Réponse envoyée à ${who} : ${content.subject}`,
    });
    return message;
  }

  /** Camille answers in a thread (from the mailbox, the MCP, or POpilot after validation). */
  reply(threadId: string, raw: ReplyInput, actor: Actor): MailMessage {
    const input = ReplySchema.parse(raw);
    return this.base.transact(() => {
      const thread = this.#requireThread(threadId);
      if (thread.summary.readOnly)
        throw new InboxError(
          403,
          'read_only',
          `La boîte ${thread.summary.listAddress} est en lecture seule : préparez un brouillon pour l’équipe qui y répond.`,
        );
      const { to, last } = this.#replyTarget(thread.messages);
      return this.#send(
        threadId,
        {
          to: input.to ?? to,
          cc: input.cc ?? [],
          subject: replySubject(thread.summary.subject),
          body: input.body,
          inReplyTo: last.messageId,
          references: [...last.references, last.messageId],
        },
        actor,
      );
    });
  }

  /** A draft: in a thread (a reply), or a new mail (recipients and subject needed). */
  createDraft(raw: NewDraftInput, actor: Actor): Draft {
    const input = NewDraftSchema.parse(raw);
    return this.base.transact(() => {
      const threadId = input.threadId ?? null;
      let to = input.to;
      let subject = input.subject;
      let inReplyTo: string | null = null;
      if (threadId !== null) {
        const thread = this.#requireThread(threadId);
        const target = this.#replyTarget(thread.messages);
        to ??= target.to;
        subject ??= replySubject(thread.summary.subject);
        inReplyTo = target.last.messageId;
      }
      if (!to || to.length === 0)
        throw new InboxError(
          400,
          'invalid',
          'Un brouillon hors d’un fil a besoin de destinataires.',
        );
      if (!subject)
        throw new InboxError(400, 'invalid', 'Un brouillon hors d’un fil a besoin d’un objet.');
      const at = actor === 'popilot' ? this.base.clock.stamp(input.at) : this.base.clock.tick();
      const draft: Draft = {
        id: this.#nextDraftId(),
        threadId,
        to,
        cc: input.cc ?? [],
        subject,
        body: input.body,
        inReplyTo,
        createdAt: at,
        updatedAt: at,
        actor,
      };
      this.base.sql.exec(
        'INSERT INTO drafts (id, thread_id, json, actor) VALUES (?, ?, ?, ?)',
        draft.id,
        threadId,
        JSON.stringify(draft),
        actor,
      );
      this.base.feed.record({
        at,
        type: 'draft',
        id: draft.id,
        op: 'saved',
        ref: threadId,
        actor,
        summary: `Brouillon ${actor === 'popilot' ? 'de POpilot ' : ''}: ${subject}`,
      });
      return draft;
    });
  }

  updateDraft(id: string, raw: DraftPatch, actor: Actor): Draft {
    const patch = DraftPatchSchema.parse(raw);
    return this.base.transact(() => {
      const draft = this.draft(id);
      if (!draft) throw new InboxError(404, 'not_found', `Brouillon ${id} introuvable.`);
      const at = this.base.clock.tick();
      const next: Draft = { ...draft, ...patch, updatedAt: at };
      this.base.sql.exec('UPDATE drafts SET json = ? WHERE id = ?', JSON.stringify(next), id);
      this.base.feed.record({
        at,
        type: 'draft',
        id,
        op: 'saved',
        ref: draft.threadId,
        actor,
        summary: `Brouillon modifié : ${next.subject}`,
      });
      return next;
    });
  }

  deleteDraft(id: string, actor: Actor): void {
    this.base.transact(() => {
      const draft = this.draft(id);
      if (!draft) throw new InboxError(404, 'not_found', `Brouillon ${id} introuvable.`);
      this.base.sql.exec('DELETE FROM drafts WHERE id = ?', id);
      this.base.feed.record({
        at: this.base.clock.tick(),
        type: 'draft',
        id,
        op: 'deleted',
        ref: draft.threadId,
        actor,
        summary: `Brouillon supprimé : ${draft.subject}`,
      });
    });
  }

  /** Sends a draft: it becomes a mail from Camille in its thread (or a new thread). */
  sendDraft(id: string, actor: Actor): MailMessage {
    return this.base.transact(() => {
      const draft = this.draft(id);
      if (!draft) throw new InboxError(404, 'not_found', `Brouillon ${id} introuvable.`);
      if (draft.body.trim() === '')
        throw new InboxError(400, 'empty', 'Le brouillon est vide : rien à envoyer.');
      let references: string[] = [];
      let threadId = draft.threadId;
      if (threadId !== null) {
        const thread = this.#requireThread(threadId);
        if (thread.summary.readOnly)
          throw new InboxError(
            403,
            'read_only',
            `La boîte ${thread.summary.listAddress} est en lecture seule : ce brouillon ne part pas d’ici.`,
          );
        const last = thread.messages.at(-1) as MailMessage;
        references = [...last.references, last.messageId];
      }
      this.base.sql.exec('DELETE FROM drafts WHERE id = ?', id);
      threadId ??= `thr-${this.#nextMailId()}`;
      return this.#send(
        threadId,
        {
          to: draft.to,
          cc: draft.cc,
          subject: draft.subject,
          body: draft.body.trim(),
          inReplyTo: draft.inReplyTo,
          references,
        },
        actor,
      );
    });
  }

  /** Read, starred, archived, labels: on every mail of the thread (the star on the last one). */
  updateThread(id: string, raw: ThreadPatch, actor: Actor): ThreadSummary {
    const patch = ThreadPatchSchema.parse(raw);
    for (const l of [...(patch.addLabels ?? []), ...(patch.removeLabels ?? [])])
      if (!LABEL_IDS.includes(l) || l === 'INBOX')
        throw new InboxError(
          400,
          'invalid',
          `Libellé inconnu : ${l} (« archived » pour la boîte de réception).`,
        );
    return this.base.transact(() => {
      const thread = this.#requireThread(id);
      const parts: string[] = [];
      const messages = thread.messages.map((m) => ({ ...m, labels: [...m.labels] }));
      const changed = new Set<string>();
      const touch = (m: MailMessage) => changed.add(m.id);
      if (patch.read !== undefined)
        for (const m of messages)
          if (m.read !== patch.read) {
            m.read = patch.read;
            touch(m);
          }
      if (patch.read !== undefined && changed.size > 0) parts.push(patch.read ? 'lu' : 'non lu');
      if (patch.starred !== undefined) {
        const before = changed.size;
        if (patch.starred) {
          const last = messages.at(-1);
          if (last && !messages.some((m) => m.starred)) {
            last.starred = true;
            touch(last);
          }
        } else
          for (const m of messages)
            if (m.starred) {
              m.starred = false;
              touch(m);
            }
        if (changed.size > before) parts.push(patch.starred ? 'suivi' : 'plus suivi');
      }
      if (patch.archived !== undefined) {
        const before = changed.size;
        for (const m of messages) {
          const has = m.labels.includes('INBOX');
          if (patch.archived && has) {
            m.labels = m.labels.filter((l) => l !== 'INBOX');
            touch(m);
          } else if (!patch.archived && !has && !isOwner(m.from)) {
            m.labels = ['INBOX', ...m.labels];
            touch(m);
          }
        }
        if (changed.size > before) parts.push(patch.archived ? 'archivé' : 'remis dans la boîte');
      }
      for (const l of patch.addLabels ?? []) {
        const last = messages.at(-1);
        if (last && !messages.some((m) => m.labels.includes(l))) {
          last.labels.push(l);
          touch(last);
          parts.push(`libellé ${l}`);
        }
      }
      for (const l of patch.removeLabels ?? [])
        for (const m of messages)
          if (m.labels.includes(l)) {
            m.labels = m.labels.filter((x) => x !== l);
            touch(m);
            if (!parts.includes(`sans ${l}`)) parts.push(`sans ${l}`);
          }
      if (changed.size === 0) return thread.summary;
      for (const m of messages) if (changed.has(m.id)) this.#save(m);
      this.base.feed.record({
        at: this.base.clock.now(),
        type: 'thread',
        id,
        op: 'updated',
        actor,
        summary: `Fil « ${thread.summary.subject} » : ${parts.join(', ')}`,
      });
      return (this.thread(id) as NonNullable<ReturnType<InboxStore['thread']>>).summary;
    });
  }
}
