/**
 * The customer-feedback tool's data for one world: in-app comments, NPS answers, form answers and
 * public mentions (copied from `@popilot/world-data/feedback` at the first access, one row each, the
 * whole record in JSON, one statement per kind), the replies written since, and every change in the
 * feed (same transaction). NPS campaigns, forms and platforms never change: they stay in memory.
 * Pure (the `Sql` interface): tested on Node's SQLite.
 *
 * The records keep the schemas of `@popilot/world-data/feedback`: what the API gives back is what a
 * scenario's arrival sends, so POpilot reads feedback in one shape.
 *
 * Accounts: like every feedback tool, this one knows the name and plan of the account behind an
 * in-app comment, an NPS answer or a form answer (a CRM sync: name and plan only, nothing else). It
 * takes them from the back-office's data at load. A public mention has no account: matching it to
 * a customer stays POpilot's work.
 */
import { type Actor, type ToolBase, toolMigrations } from '@popilot/tool-kit/store';
import { backoffice } from '@popilot/world-data/backoffice';
import {
  type Comment,
  CommentSchema,
  type FormResponse,
  FormResponseSchema,
  feedback,
  formResponseText,
  type Mention,
  MentionSchema,
  type NpsResponse,
  NpsResponseSchema,
} from '@popilot/world-data/feedback';
import { z } from 'zod';

export const KINDS = ['comment', 'nps', 'form', 'mention'] as const;
export type Kind = (typeof KINDS)[number];
export type FeedbackRecord = Comment | NpsResponse | FormResponse | Mention;
export const STATUSES = ['new', 'read', 'archived'] as const;
export type FeedbackStatus = (typeof STATUSES)[number];
export type Tone = 'negative' | 'neutral' | 'positive';
export type Plan = 'free' | 'pro' | 'business' | 'enterprise';

export const KIND_LABELS: Readonly<Record<Kind, string>> = {
  comment: 'Commentaire in-app',
  nps: 'Réponse NPS',
  form: 'Réponse à un formulaire',
  mention: 'Mention publique',
};

export const STATUS_LABELS: Readonly<Record<FeedbackStatus, string>> = {
  new: 'Nouveau',
  read: 'Lu',
  archived: 'Archivé',
};

/** The PO in the feedback tool. */
export const VIEWER = {
  name: 'Camille Martin',
  email: 'camille.martin@jalon.example',
  role: 'Product Owner',
} as const;

/** The CRM sync: each account's name and plan (nothing else), from the back-office's data. */
export const ACCOUNTS: ReadonlyMap<string, { id: string; name: string; plan: Plan }> = new Map(
  backoffice.accounts.map((a) => [a.id, { id: a.id, name: a.name, plan: a.plan }]),
);

/** Ids the tool makes itself, above the scenarios' (c-1087 to c-1090, rep-005, rep-006). */
const FIRST_OWN_COMMENT = 5001;
const FIRST_OWN_FORM_RESPONSE = 501;

export const MIGRATIONS = toolMigrations([
  `CREATE TABLE items (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL,
     at TEXT NOT NULL,
     account_id TEXT,
     status TEXT NOT NULL,
     json TEXT NOT NULL,
     origin TEXT NOT NULL
   );
   CREATE TABLE replies (
     id TEXT PRIMARY KEY,
     item_id TEXT NOT NULL,
     at TEXT NOT NULL,
     json TEXT NOT NULL,
     actor TEXT NOT NULL
   );`,
]);

/** How a reply reaches the customer, by kind (nothing leaves for real: a demo world). */
export const REPLY_CHANNELS = {
  comment: { id: 'in_app', label: 'Notification dans Jalon', via: 'par notification dans Jalon' },
  nps: { id: 'email', label: 'E-mail', via: 'par e-mail' },
  form: { id: 'email', label: 'E-mail', via: 'par e-mail' },
  mention: { id: 'public', label: 'Réponse publique', via: 'en public' },
} as const satisfies Record<Kind, { id: string; label: string; via: string }>;

/** A reply to a feedback, written in the tool (by the PO, POpilot or the PO's Claude Code). */
export interface Reply {
  readonly id: string;
  readonly itemId: string;
  readonly at: string;
  readonly author: { readonly name: string; readonly role: string };
  readonly channel: 'in_app' | 'email' | 'public';
  /** Who receives it: an e-mail, a user's name in the app, or the platform. */
  readonly to: string;
  readonly body: string;
  readonly actor: Actor;
}

/** A feedback in a list, whatever its kind. */
export interface FeedbackSummary {
  readonly id: string;
  readonly kind: Kind;
  readonly at: string;
  /** What the customer wrote (the comment, the NPS comment, the form's description, the post). */
  readonly text: string;
  /** A form answer's title, a review's title. */
  readonly title: string | null;
  readonly author: {
    readonly name: string | null;
    readonly email: string | null;
    readonly handle: string | null;
  };
  readonly account: { readonly id: string; readonly name: string; readonly plan: Plan } | null;
  /** The score as given: stars (scale 5) or NPS (scale 10). */
  readonly score: { readonly value: number; readonly scale: 5 | 10 } | null;
  /** Negative, neutral or positive; null when nothing says it (no score). */
  readonly tone: Tone | null;
  /** Where it was left: a page of the app, a campaign, a form, a platform. */
  readonly where: string;
  /** In-app: web, android, ios. */
  readonly device: 'web' | 'android' | 'ios' | null;
  /** The NPS campaign or the form it belongs to. */
  readonly campaignId: string | null;
  readonly formId: string | null;
  readonly platformId: string | null;
  readonly status: FeedbackStatus;
  readonly replyCount: number;
  /** Arrived since the state « avant » (a live arrival, or a comment of Jalon's widget). */
  readonly isNew: boolean;
}

export interface FeedbackFilter {
  readonly kind?: Kind;
  readonly accountId?: string;
  readonly tone?: Tone;
  /** `active` = new or read (not archived). */
  readonly status?: FeedbackStatus | 'active';
  readonly campaignId?: string;
  readonly formId?: string;
  readonly q?: string;
  readonly limit?: number;
}

/** A comment left with Jalon's « Votre avis » widget (the contract with Jalon's front). */
export const WidgetCommentSchema = z.strictObject({
  text: z.string().trim().min(1).max(5000),
  rating: z.number().int().min(1).max(5).nullable().default(null),
  page: z.string().trim().min(1).max(300),
  projectId: z
    .string()
    .regex(/^\d{3,4}$/)
    .nullable()
    .default(null),
  platform: z.enum(['web', 'android', 'ios']).default('web'),
  user: z.strictObject({ name: z.string().trim().min(1).max(120).nullable(), email: z.email() }),
  accountId: z.string().regex(/^ACC-\d{3}$/),
});

/** Body of `POST /api/comments`: a whole record (a scenario's arrival), or the widget's. */
export const CreateCommentSchema = z.union([CommentSchema, WidgetCommentSchema]);
/** A form answer typed in a form of Jalon, without its id and date. */
export const NewFormResponseSchema = z.strictObject({
  formId: z.string().regex(/^FRM-[A-Z0-9-]+$/),
  user: z.strictObject({ name: z.string().trim().min(1).max(120).nullable(), email: z.email() }),
  accountId: z.string().regex(/^ACC-\d{3}$/),
  answers: z.record(z.string(), z.union([z.string().max(5000), z.number()])),
});
export const CreateFormResponseSchema = z.union([FormResponseSchema, NewFormResponseSchema]);

export const NewReplySchema = z.strictObject({
  body: z.string().trim().min(1).max(10_000),
  /** POpilot's world time for a reply it posts on validation (m6, 25/11); else the tool's clock. */
  at: z.iso.datetime({ offset: true }).optional(),
});
export const StatusPatchSchema = z.strictObject({ status: z.enum(STATUSES) });

/** A write the store refuses (`status` is the HTTP answer). */
export class FeedbackError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function kindOfId(id: string): Kind | null {
  if (/^c-\d{4}$/.test(id)) return 'comment';
  if (/^nps-\d{4}$/.test(id)) return 'nps';
  if (/^rep-\d{3}$/.test(id)) return 'form';
  if (/^men-\d{3}$/.test(id)) return 'mention';
  return null;
}

export function isFeedbackId(id: string): boolean {
  return kindOfId(id) !== null;
}

function toneOf(value: number, scale: 5 | 10): Tone {
  if (scale === 10) return value <= 6 ? 'negative' : value <= 8 ? 'neutral' : 'positive';
  return value <= 2 ? 'negative' : value === 3 ? 'neutral' : 'positive';
}

function excerpt(text: string, max = 120): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export function accountOf(id: string | null): FeedbackSummary['account'] {
  if (id === null) return null;
  return ACCOUNTS.get(id) ?? { id, name: id, plan: 'free' };
}

function campaignName(id: string): string {
  return feedback.npsCampaigns.find((c) => c.id === id)?.name ?? id;
}

function formOf(id: string) {
  return feedback.forms.find((f) => f.id === id) ?? null;
}

function platformName(id: string): string {
  return feedback.platforms.find((p) => p.id === id)?.name ?? id;
}

const DEVICE_LABELS = { web: 'Appli web', android: 'Appli Android', ios: 'Appli iOS' } as const;

/** The summary of a record (what the lists show). */
export function summarize(
  kind: Kind,
  record: FeedbackRecord,
  status: FeedbackStatus,
  replyCount: number,
  isNew: boolean,
): FeedbackSummary {
  const base = { id: record.id, kind, status, replyCount, isNew };
  switch (kind) {
    case 'comment': {
      const c = record as Comment;
      const score = c.rating === null ? null : { value: c.rating, scale: 5 as const };
      return {
        ...base,
        at: c.createdAt,
        text: c.text,
        title: null,
        author: { name: c.user.name, email: c.user.email, handle: null },
        account: accountOf(c.accountId),
        score,
        tone: score ? toneOf(score.value, 5) : null,
        where: `${DEVICE_LABELS[c.platform]} · ${c.page}`,
        device: c.platform,
        campaignId: null,
        formId: null,
        platformId: null,
      };
    }
    case 'nps': {
      const n = record as NpsResponse;
      return {
        ...base,
        at: n.submittedAt,
        text: n.comment,
        title: null,
        author: { name: null, email: n.userEmail, handle: null },
        account: accountOf(n.accountId),
        score: { value: n.score, scale: 10 },
        tone: toneOf(n.score, 10),
        where: campaignName(n.campaignId),
        device: null,
        campaignId: n.campaignId,
        formId: null,
        platformId: null,
      };
    }
    case 'form': {
      const f = record as FormResponse;
      const form = formOf(f.formId);
      const rating = typeof f.answers.rating === 'number' ? f.answers.rating : null;
      const title = typeof f.answers.title === 'string' ? f.answers.title : null;
      // A cancellation survey says nothing with a score, but it is never good news.
      const tone: Tone | null =
        rating !== null ? toneOf(rating, 5) : f.formId === 'FRM-RESILIATION' ? 'negative' : null;
      return {
        ...base,
        at: f.submittedAt,
        text: formResponseText(f) || title || '',
        title,
        author: { name: f.user.name, email: f.user.email, handle: null },
        account: accountOf(f.accountId),
        score: rating === null ? null : { value: rating, scale: 5 },
        tone,
        where: form?.name ?? f.formId,
        device: null,
        campaignId: null,
        formId: f.formId,
        platformId: null,
      };
    }
    case 'mention': {
      const m = record as Mention;
      const score = m.rating === null ? null : { value: m.rating, scale: 5 as const };
      return {
        ...base,
        at: m.publishedAt,
        text: m.text,
        title: m.title,
        author: { name: m.author.name, email: null, handle: m.author.handle },
        account: null,
        score,
        tone: score ? toneOf(score.value, 5) : null,
        where: platformName(m.platform),
        device: null,
        campaignId: null,
        formId: null,
        platformId: m.platform,
      };
    }
  }
}

/** The date a record carries, by kind. */
function dateOf(kind: Kind, record: FeedbackRecord): string {
  switch (kind) {
    case 'comment':
      return (record as Comment).createdAt;
    case 'nps':
      return (record as NpsResponse).submittedAt;
    case 'form':
      return (record as FormResponse).submittedAt;
    case 'mention':
      return (record as Mention).publishedAt;
  }
}

function accountIdOf(kind: Kind, record: FeedbackRecord): string | null {
  return kind === 'mention' ? null : (record as Comment | NpsResponse | FormResponse).accountId;
}

/** One line of the feed, in French. */
function createdSummary(summary: FeedbackSummary): string {
  const who = summary.account?.name ?? summary.author.name ?? summary.author.email ?? 'anonyme';
  switch (summary.kind) {
    case 'comment':
      return `Nouveau commentaire in-app · ${who} : ${excerpt(summary.text, 80)}`;
    case 'nps':
      return `Nouvelle réponse NPS (${summary.score?.value ?? '?'}/10) · ${who}`;
    case 'form':
      return `Nouvelle réponse au formulaire « ${summary.where} » · ${who}`;
    case 'mention':
      return `Nouvelle mention · ${summary.where} · ${who}`;
  }
}

type ItemRow = { id: string; kind: string; status: string; json: string; origin: string };

/** Monday 00:00 (Paris) of the week of a date, as `AAAA-MM-JJ`. */
export function weekOf(iso: string): string {
  const day = iso.slice(0, 10);
  const d = new Date(`${day}T12:00:00Z`);
  const shift = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - shift);
  return d.toISOString().slice(0, 10);
}

export class FeedbackStore {
  readonly base: ToolBase;

  constructor(base: ToolBase) {
    this.base = base;
  }

  /** Copies the four kinds « avant » (one statement each) and sets the clock to the latest. */
  seed(): void {
    const sql = this.base.sql;
    const insert = (kind: Kind, dateKey: string, account: string, status: string, rows: unknown) =>
      sql.exec(
        `INSERT INTO items (id, kind, at, account_id, status, json, origin)
         SELECT json_extract(value, '$.id'), ?, json_extract(value, ?), ${account}, ${status}, value, 'avant'
         FROM json_each(?)`,
        kind,
        dateKey,
        JSON.stringify(rows),
      );
    insert(
      'comment',
      '$.createdAt',
      "json_extract(value, '$.accountId')",
      "json_extract(value, '$.status')",
      feedback.comments,
    );
    insert(
      'nps',
      '$.submittedAt',
      "json_extract(value, '$.accountId')",
      "'read'",
      feedback.npsResponses,
    );
    insert(
      'form',
      '$.submittedAt',
      "json_extract(value, '$.accountId')",
      "'read'",
      feedback.formResponses,
    );
    insert('mention', '$.publishedAt', 'NULL', "'read'", feedback.mentions);
    for (const c of feedback.comments) this.base.clock.observe(c.createdAt);
    for (const n of feedback.npsResponses) this.base.clock.observe(n.submittedAt);
    for (const f of feedback.formResponses) this.base.clock.observe(f.submittedAt);
    for (const m of feedback.mentions) this.base.clock.observe(m.publishedAt);
  }

  #replyCounts(): Map<string, number> {
    const out = new Map<string, number>();
    for (const row of this.base.sql
      .exec<{ item_id: string; n: number }>(
        'SELECT item_id, COUNT(*) AS n FROM replies GROUP BY item_id',
      )
      .toArray())
      out.set(row.item_id, row.n);
    return out;
  }

  #toSummary(row: ItemRow, replies: number): FeedbackSummary {
    return summarize(
      row.kind as Kind,
      JSON.parse(row.json) as FeedbackRecord,
      row.status as FeedbackStatus,
      replies,
      row.origin !== 'avant',
    );
  }

  /** Every feedback, newest first. */
  all(): FeedbackSummary[] {
    const counts = this.#replyCounts();
    return this.base.sql
      .exec<ItemRow>('SELECT id, kind, status, json, origin FROM items')
      .toArray()
      .map((row) => this.#toSummary(row, counts.get(row.id) ?? 0))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id));
  }

  list(filter: FeedbackFilter = {}): FeedbackSummary[] {
    const q = filter.q ? normalize(filter.q.trim()) : '';
    const out = this.all().filter((s) => {
      if (filter.kind && s.kind !== filter.kind) return false;
      if (filter.accountId && s.account?.id !== filter.accountId) return false;
      if (filter.tone && s.tone !== filter.tone) return false;
      if (filter.campaignId && s.campaignId !== filter.campaignId) return false;
      if (filter.formId && s.formId !== filter.formId) return false;
      if (filter.status === 'active' && s.status === 'archived') return false;
      if (filter.status && filter.status !== 'active' && s.status !== filter.status) return false;
      if (q !== '') {
        const hay = normalize(
          [
            s.id,
            s.text,
            s.title ?? '',
            s.author.name ?? '',
            s.author.email ?? '',
            s.author.handle ?? '',
            s.account?.name ?? '',
            s.where,
          ].join(' '),
        );
        if (!q.split(/\s+/).every((word) => hay.includes(word))) return false;
      }
      return true;
    });
    return filter.limit ? out.slice(0, filter.limit) : out;
  }

  #row(id: string): ItemRow | null {
    return (
      this.base.sql
        .exec<ItemRow>('SELECT id, kind, status, json, origin FROM items WHERE id = ?', id)
        .toArray()[0] ?? null
    );
  }

  /** A record with its kind, status and summary. */
  get(id: string): {
    kind: Kind;
    record: FeedbackRecord;
    status: FeedbackStatus;
    summary: FeedbackSummary;
  } | null {
    const row = this.#row(id);
    if (!row) return null;
    const replies = this.replies(id).length;
    return {
      kind: row.kind as Kind,
      record: JSON.parse(row.json) as FeedbackRecord,
      status: row.status as FeedbackStatus,
      summary: this.#toSummary(row, replies),
    };
  }

  replies(itemId: string): Reply[] {
    return this.base.sql
      .exec<{ json: string }>('SELECT json FROM replies WHERE item_id = ? ORDER BY at, id', itemId)
      .toArray()
      .map((r) => JSON.parse(r.json) as Reply);
  }

  /** Stores a whole record of a kind, once (an existing id is not written twice). */
  #insert(
    kind: Kind,
    record: FeedbackRecord,
    actor: Actor,
  ): { record: FeedbackRecord; created: boolean } {
    const existing = this.#row(record.id);
    if (existing) {
      if (existing.kind !== kind)
        throw new FeedbackError(409, 'conflict', `L’identifiant ${record.id} est déjà pris.`);
      return { record: JSON.parse(existing.json) as FeedbackRecord, created: false };
    }
    const at = dateOf(kind, record);
    const status: FeedbackStatus = kind === 'comment' ? (record as Comment).status : 'new';
    this.base.sql.exec(
      'INSERT INTO items (id, kind, at, account_id, status, json, origin) VALUES (?, ?, ?, ?, ?, ?, ?)',
      record.id,
      kind,
      at,
      accountIdOf(kind, record),
      status,
      JSON.stringify(record),
      actor,
    );
    this.base.clock.observe(at);
    const summary = summarize(kind, record, status, 0, true);
    this.base.feed.record({
      at,
      type: kind,
      id: record.id,
      op: 'created',
      actor,
      summary: createdSummary(summary),
    });
    return { record, created: true };
  }

  #nextNumber(kind: Kind, prefixLength: number, floor: number): number {
    const max = this.base.sql
      .exec<{ n: number | null }>(
        'SELECT MAX(CAST(substr(id, ?) AS INTEGER)) AS n FROM items WHERE kind = ?',
        prefixLength + 1,
        kind,
      )
      .toArray()[0]?.n;
    return Math.max(floor, (max ?? 0) + 1);
  }

  /** A comment: a whole record (a scenario's arrival) or one left with Jalon's widget. */
  addComment(
    raw: z.input<typeof CreateCommentSchema>,
    actor: Actor,
  ): { record: Comment; created: boolean } {
    const input = CreateCommentSchema.parse(raw);
    return this.base.transact(() => {
      if ('id' in input) {
        const out = this.#insert('comment', CommentSchema.parse(input), actor);
        return { record: out.record as Comment, created: out.created };
      }
      // Left with Jalon's widget: a user of Jalon writes, whoever types it in the demo.
      const author: Actor = actor === 'popilot' || actor === 'mcp' ? actor : 'outside';
      const n = this.#nextNumber('comment', 2, FIRST_OWN_COMMENT);
      const record = CommentSchema.parse({
        id: `c-${n}`,
        createdAt: this.base.clock.tick(),
        user: input.user,
        accountId: input.accountId,
        platform: input.platform,
        page: input.page,
        projectId: input.projectId,
        text: input.text,
        rating: input.rating,
        status: 'new',
      });
      this.#insert('comment', record, author);
      return { record, created: true };
    });
  }

  addNpsResponse(raw: unknown, actor: Actor): { record: NpsResponse; created: boolean } {
    const record = NpsResponseSchema.parse(raw);
    if (!feedback.npsCampaigns.some((c) => c.id === record.campaignId))
      throw new FeedbackError(400, 'invalid', `Campagne NPS inconnue : ${record.campaignId}.`);
    return this.base.transact(() => {
      const out = this.#insert('nps', record, actor);
      return { record: out.record as NpsResponse, created: out.created };
    });
  }

  addFormResponse(
    raw: z.input<typeof CreateFormResponseSchema>,
    actor: Actor,
  ): { record: FormResponse; created: boolean } {
    const input = CreateFormResponseSchema.parse(raw);
    if (!formOf(input.formId))
      throw new FeedbackError(400, 'invalid', `Formulaire inconnu : ${input.formId}.`);
    return this.base.transact(() => {
      if ('id' in input) {
        const out = this.#insert('form', FormResponseSchema.parse(input), actor);
        return { record: out.record as FormResponse, created: out.created };
      }
      const n = this.#nextNumber('form', 4, FIRST_OWN_FORM_RESPONSE);
      if (n > 999) throw new FeedbackError(507, 'full', 'Plus de place pour une réponse.');
      const record = FormResponseSchema.parse({
        id: `rep-${n}`,
        formId: input.formId,
        submittedAt: this.base.clock.tick(),
        user: input.user,
        accountId: input.accountId,
        answers: input.answers,
      });
      this.#insert('form', record, actor);
      return { record, created: true };
    });
  }

  addMention(raw: unknown, actor: Actor): { record: Mention; created: boolean } {
    const record = MentionSchema.parse(raw);
    return this.base.transact(() => {
      const out = this.#insert('mention', record, actor);
      return { record: out.record as Mention, created: out.created };
    });
  }

  /** A reply to a feedback, by the channel of its kind; a new feedback becomes read. */
  reply(itemId: string, raw: z.input<typeof NewReplySchema>, actor: Actor): Reply {
    const input = NewReplySchema.parse(raw);
    return this.base.transact(() => {
      const item = this.get(itemId);
      if (!item) throw new FeedbackError(404, 'not_found', `Retour ${itemId} introuvable.`);
      const channel = REPLY_CHANNELS[item.kind];
      const s = item.summary;
      const to =
        channel.id === 'public'
          ? platformName(s.platformId ?? '')
          : channel.id === 'email'
            ? (s.author.email ?? '')
            : (s.author.name ?? s.author.email ?? '');
      const count =
        this.base.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM replies').one().n + 1;
      const at = actor === 'popilot' ? this.base.clock.stamp(input.at) : this.base.clock.tick();
      const reply: Reply = {
        id: `r-${String(count).padStart(4, '0')}`,
        itemId,
        at,
        author: { name: VIEWER.name, role: VIEWER.role },
        channel: channel.id,
        to,
        body: input.body,
        actor,
      };
      this.base.sql.exec(
        'INSERT INTO replies (id, item_id, at, json, actor) VALUES (?, ?, ?, ?, ?)',
        reply.id,
        itemId,
        at,
        JSON.stringify(reply),
        actor,
      );
      if (item.status === 'new') this.#setStatus(itemId, item.kind, item.record, 'read');
      this.base.feed.record({
        at,
        type: item.kind,
        id: itemId,
        op: 'reply',
        ref: reply.id,
        actor,
        summary: `Réponse à ${itemId} ${channel.via}`,
      });
      return reply;
    });
  }

  #setStatus(id: string, kind: Kind, record: FeedbackRecord, status: FeedbackStatus): void {
    // A comment carries its status in its record too (the world-data schema): both stay equal.
    const json = kind === 'comment' ? JSON.stringify({ ...(record as Comment), status }) : null;
    if (json === null) this.base.sql.exec('UPDATE items SET status = ? WHERE id = ?', status, id);
    else this.base.sql.exec('UPDATE items SET status = ?, json = ? WHERE id = ?', status, json, id);
  }

  /** New, read or archived. */
  setStatus(id: string, status: FeedbackStatus, actor: Actor): FeedbackSummary {
    return this.base.transact(() => {
      const item = this.get(id);
      if (!item) throw new FeedbackError(404, 'not_found', `Retour ${id} introuvable.`);
      if (item.status === status) return item.summary;
      this.#setStatus(id, item.kind, item.record, status);
      const at = this.base.clock.tick();
      this.base.feed.record({
        at,
        type: item.kind,
        id,
        op: 'updated',
        actor,
        summary: `${id} : ${STATUS_LABELS[status].toLowerCase()}`,
      });
      const after = this.get(id);
      if (!after) throw new FeedbackError(500, 'lost', 'Retour perdu.');
      return after.summary;
    });
  }

  /** What the overview shows. */
  overview() {
    const all = this.all();
    const active = all.filter((s) => s.status !== 'archived');
    const byKind = Object.fromEntries(
      KINDS.map((k) => {
        const of = all.filter((s) => s.kind === k);
        return [k, { total: of.length, new: of.filter((s) => s.status === 'new').length }];
      }),
    ) as Record<Kind, { total: number; new: number }>;
    const campaigns = feedback.npsCampaigns
      .map((c) => {
        const answers = all.filter((s) => s.kind === 'nps' && s.campaignId === c.id);
        const arrived = answers.filter((s) => s.isNew).length;
        const count = (tone: Tone) => answers.filter((s) => s.tone === tone).length;
        return {
          ...c,
          answered: c.answered + arrived,
          listed: answers.length,
          promoters: count('positive'),
          passives: count('neutral'),
          detractors: count('negative'),
        };
      })
      .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));
    const rated = all.filter((s) => s.kind === 'comment' && s.score !== null);
    const averageRating =
      rated.length === 0
        ? null
        : rated.reduce((x, s) => x + (s.score?.value ?? 0), 0) / rated.length;
    // Weeks from the first feedback to the tool's clock, each with its count per kind.
    const clock = this.base.clock.now();
    const firstWeek = weekOf(all.at(-1)?.at ?? clock);
    const lastWeek = weekOf(clock);
    const weeks: string[] = [];
    for (let d = new Date(`${firstWeek}T12:00:00Z`); ; d.setUTCDate(d.getUTCDate() + 7)) {
      const key = d.toISOString().slice(0, 10);
      weeks.push(key);
      if (key >= lastWeek || weeks.length > 60) break;
    }
    const perWeek = Object.fromEntries(
      KINDS.map((k) => [
        k,
        weeks.map((w) => all.filter((s) => s.kind === k && weekOf(s.at) === w).length),
      ]),
    ) as Record<Kind, number[]>;
    // The in-app rating, week by week (a week without a rated comment keeps the previous figure).
    let carry = averageRating ?? 0;
    const ratingPerWeek = weeks.map((w) => {
      const of = rated.filter((s) => weekOf(s.at) === w);
      if (of.length > 0) carry = of.reduce((x, s) => x + (s.score?.value ?? 0), 0) / of.length;
      return Math.round(carry * 10) / 10;
    });
    const accounts = new Map<
      string,
      { account: NonNullable<FeedbackSummary['account']>; count: number; negative: number }
    >();
    for (const s of all) {
      if (!s.account) continue;
      const entry = accounts.get(s.account.id) ?? { account: s.account, count: 0, negative: 0 };
      entry.count += 1;
      if (s.tone === 'negative') entry.negative += 1;
      accounts.set(s.account.id, entry);
    }
    return {
      clock,
      total: all.length,
      newCount: all.filter((s) => s.status === 'new').length,
      archived: all.length - active.length,
      byKind,
      campaigns,
      comments: { rated: rated.length, averageRating, perWeek: ratingPerWeek },
      weeks,
      perWeek,
      recentNegative: active.filter((s) => s.tone === 'negative').slice(0, 5),
      latest: active.slice(0, 5),
      topAccounts: [...accounts.values()]
        .sort((a, b) => b.count - a.count || a.account.name.localeCompare(b.account.name))
        .slice(0, 5),
    };
  }
}
