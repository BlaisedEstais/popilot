/**
 * The tools POpilot reads and writes, like real integrations (cahier V2 § 2, architecture § 5 and 6):
 * one typed interface per tool, behind which there is either its API through a service binding
 * (`HttpTools`), or a fake kept in the world's object (`SimTools`, `sim-tools.ts`) when the tool is
 * not deployed yet, or in the tests. POpilot never reads a tool's database.
 *
 * Who writes is said by `x-popilot-actor` (only a Worker can set it: the gateway removes every
 * `x-popilot-*` header from a browser): `outside` for the requester of a live test (an arrival),
 * `popilot` for a reply the PO validated.
 */

import { GENERATION_HEADER, WORLD_HEADER, type WorldRef } from '@popilot/platform/world';
import type { Account, Backoffice, Note, Prospect } from '@popilot/world-data/backoffice';
import type { Comment, FormResponse, Mention, NpsResponse } from '@popilot/world-data/feedback';
import type { MailMessage } from '@popilot/world-data/inbox';
import type { SupportTicket } from '@popilot/world-data/support';
import type { FeedTool, Person } from './sources.ts';

/** A line of the back-office's logs. */
export type Log = Backoffice['logs'][number];

/** One line of a tool's change feed (`GET /api/changes?since=`). */
export interface ToolChange {
  readonly seq: number;
  readonly at: string;
  readonly type: string;
  readonly id: string;
  readonly op: string;
  readonly ref: string | null;
  readonly actor: string;
  readonly summary: string;
}

export interface ChangesPage {
  readonly next: number;
  readonly hasMore: boolean;
  readonly changes: ToolChange[];
}

/** What a write gave back. */
export interface Delivered {
  /** The id of what was written (message, draft, reply), when the tool says it. */
  readonly id: string | null;
  /** « Réponse publique sur le ticket #48280 ». */
  readonly label: string;
}

/** Who writes. */
export type Actor = 'outside' | 'popilot';
export const ACTOR_HEADER = 'x-popilot-actor';

/** A feedback record and its kind. */
export type FeedbackRecord =
  | { readonly kind: 'comment'; readonly record: Comment }
  | { readonly kind: 'nps'; readonly record: NpsResponse }
  | { readonly kind: 'form'; readonly record: FormResponse }
  | { readonly kind: 'mention'; readonly record: Mention };

export interface SupportApi {
  changes(since: number): Promise<ChangesPage>;
  ticket(id: string): Promise<SupportTicket | null>;
  /** An arrival (the requester): the whole ticket, idempotent. */
  createTicket(ticket: SupportTicket): Promise<{ created: boolean }>;
  /**
   * A public reply (or an internal note) POpilot posts after the PO validated it, at `at` (its
   * world's time: the tool dates it so when later than its own clock, m6).
   */
  addMessage(ticketId: string, body: string, isPublic: boolean, at?: string): Promise<Delivered>;
}

export interface InboxApi {
  changes(since: number): Promise<ChangesPage>;
  message(id: string): Promise<MailMessage | null>;
  /** An arrival: the mail and the originals it forwards, idempotent. */
  postMessage(
    message: MailMessage,
    attached: readonly MailMessage[],
  ): Promise<{ created: boolean }>;
  /** A draft in a thread (or a new mail), never sent: the PO sends it from the mailbox. */
  createDraft(draft: {
    threadId: string | null;
    to: readonly Person[];
    subject: string;
    body: string;
    /** POpilot's world time (m6). */
    at?: string;
  }): Promise<Delivered>;
  /**
   * An internal mail sent on its own (`autoSend`, 25/11): written as a draft, then sent from
   * Camille's box (in the thread when there is one). If the sending fails, the draft is withdrawn
   * and the error thrown: nothing is left half done.
   */
  sendMail(mail: {
    threadId: string | null;
    to: readonly Person[];
    subject: string;
    body: string;
    at?: string;
  }): Promise<Delivered>;
}

export interface FeedbackApi {
  changes(since: number): Promise<ChangesPage>;
  item(id: string): Promise<FeedbackRecord | null>;
  post(item: FeedbackRecord): Promise<{ created: boolean }>;
  /** A reply by the channel of the feedback (notification in Jalon, e-mail, public reply). */
  reply(itemId: string, body: string, at?: string): Promise<Delivered>;
}

/** What the back-office tells of an account. */
export interface AccountInfo {
  readonly id: string;
  readonly name: string;
  readonly domain: string | null;
  readonly plan: Account['plan'];
  readonly status: string;
  readonly arrEUR: number;
  readonly seats: number | null;
  readonly activeUsers30d: number | null;
  readonly followUp: 'am' | 'self_serve';
  readonly accountManagerId: string | null;
  readonly salesOwnerId: string | null;
  readonly renewalDate: string | null;
  readonly health: {
    readonly score: number;
    readonly label: string;
    readonly reasons: readonly string[];
  } | null;
  readonly usage: Readonly<Record<string, number>>;
  readonly contacts: ReadonlyArray<{ name: string; email: string; role: string }>;
}

export interface ProspectInfo {
  readonly id: string;
  readonly name: string;
  readonly domain: string | null;
  readonly plan: Prospect['plan'];
  readonly potentialArrEUR: number;
  readonly salesOwnerId: string | null;
  readonly stage: string;
  readonly decisionDate: string | null;
  readonly blockers: readonly string[];
  readonly contacts: ReadonlyArray<{ name: string; email: string; role: string }>;
}

export interface Lookup {
  readonly match: 'contact' | 'domain' | 'name' | null;
  readonly accountId: string | null;
  readonly prospectId: string | null;
}

export interface BackofficeApi {
  changes(since: number): Promise<ChangesPage>;
  note(id: string): Promise<Note | null>;
  /** An arrival: a CRM note (a scenario's « note commerciale »), idempotent. */
  postNote(note: Note): Promise<{ created: boolean }>;
  lookup(query: { email?: string; domain?: string; name?: string }): Promise<Lookup>;
  account(id: string): Promise<AccountInfo | null>;
  prospect(id: string): Promise<ProspectInfo | null>;
  /** Log lines of an account, or of a category for every account (releases), newest first. */
  logs(query: { accountId?: string; category?: string }): Promise<Log[]>;
}

/** The four tools POpilot reads, and how each is reached. */
export interface Tools {
  readonly support: SupportApi;
  readonly inbox: InboxApi;
  readonly feedback: FeedbackApi;
  readonly backoffice: BackofficeApi;
  readonly modes: Readonly<Record<FeedTool, 'http' | 'sim'>>;
}

// ─── HTTP, through the service bindings ────────────────────────────────────────────────────────

/** What a service binding offers here (a `Fetcher`; plain `fetch` in the tests). */
export interface ToolFetcher {
  fetch(input: string, init?: RequestInit): Promise<Response>;
}

/** A tool's API, in the world of the request. */
export class ToolHttp {
  private readonly fetcher: ToolFetcher;
  private readonly world: WorldRef;
  readonly name: string;

  constructor(fetcher: ToolFetcher, world: WorldRef, name: string) {
    this.fetcher = fetcher;
    this.world = world;
    this.name = name;
  }

  async call(
    method: string,
    path: string,
    body?: unknown,
    actor?: Actor,
  ): Promise<{ status: number; json: unknown }> {
    const headers: Record<string, string> = {
      [WORLD_HEADER]: this.world.world,
      [GENERATION_HEADER]: String(this.world.generation),
    };
    if (actor) headers[ACTOR_HEADER] = actor;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await this.fetcher.fetch(`https://${this.name}.internal${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text === '' ? null : JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, json };
  }

  async get<T>(path: string): Promise<T | null> {
    const { status, json } = await this.call('GET', path);
    if (status === 404) return null;
    if (status < 200 || status >= 300) throw new ToolError(this.name, status, json);
    return json as T;
  }

  async write<T>(method: string, path: string, body: unknown, actor: Actor): Promise<T> {
    const { status, json } = await this.call(method, path, body, actor);
    if (status < 200 || status >= 300) throw new ToolError(this.name, status, json);
    return json as T;
  }

  /** Whether the tool serves its change feed (else POpilot uses its fake). */
  async probe(): Promise<boolean> {
    try {
      const { status, json } = await this.call('GET', '/api/changes?since=0&limit=1');
      return status === 200 && Array.isArray((json as { changes?: unknown } | null)?.changes);
    } catch {
      return false;
    }
  }

  async changes(since: number): Promise<ChangesPage> {
    const page = await this.get<{ next?: number; hasMore?: boolean; changes?: ToolChange[] }>(
      `/api/changes?since=${since}&limit=100`,
    );
    const changes = page?.changes ?? [];
    return {
      next: page?.next ?? changes.at(-1)?.seq ?? since,
      hasMore: page?.hasMore ?? false,
      changes,
    };
  }
}

/** An error of a tool's API, in French. */
export class ToolError extends Error {
  readonly status: number;
  constructor(tool: string, status: number, body: unknown) {
    const message =
      (body as { error?: { message?: string } } | null)?.error?.message ?? `réponse ${status}`;
    super(`${tool} : ${message}`);
    this.name = 'ToolError';
    this.status = status;
  }
}

export function httpSupport(api: ToolHttp): SupportApi {
  return {
    changes: (since) => api.changes(since),
    ticket: async (id) =>
      (await api.get<{ ticket: SupportTicket }>(`/api/tickets/${encodeURIComponent(id)}`))
        ?.ticket ?? null,
    createTicket: async (ticket) => {
      const out = await api.write<{ created?: boolean }>('POST', '/api/tickets', ticket, 'outside');
      return { created: out.created !== false };
    },
    addMessage: async (ticketId, body, isPublic, at) => {
      const out = await api.write<{ message?: { id?: string } }>(
        'POST',
        `/api/tickets/${encodeURIComponent(ticketId)}/messages`,
        { body, public: isPublic, ...(at ? { at } : {}) },
        'popilot',
      );
      return {
        id: out.message?.id ?? null,
        label: isPublic
          ? `Réponse publique sur le ticket #${ticketId}`
          : `Note interne sur le ticket #${ticketId}`,
      };
    },
  };
}

export function httpInbox(api: ToolHttp): InboxApi {
  const inbox: InboxApi = {
    changes: (since) => api.changes(since),
    message: async (id) =>
      (await api.get<{ message: MailMessage }>(`/api/messages/${encodeURIComponent(id)}`))
        ?.message ?? null,
    postMessage: async (message, attached) => {
      const out = await api.write<{ created?: boolean }>(
        'POST',
        '/api/messages',
        { message, attached },
        'outside',
      );
      return { created: out.created !== false };
    },
    createDraft: async (draft) => {
      const out = await api.write<{ draft?: { id?: string } }>(
        'POST',
        '/api/drafts',
        {
          threadId: draft.threadId,
          ...(draft.to.length > 0
            ? { to: draft.to.filter((p) => p.email).map((p) => ({ name: p.name, email: p.email })) }
            : {}),
          subject: draft.subject,
          body: draft.body,
          ...(draft.at ? { at: draft.at } : {}),
        },
        'popilot',
      );
      return {
        id: out.draft?.id ?? null,
        label: draft.threadId ? 'Brouillon dans le fil de mail' : 'Brouillon de mail',
      };
    },
    sendMail: async (mail) => {
      const draft = await inbox.createDraft(mail);
      if (!draft.id) throw new ToolError('inbox', 500, null);
      const path = `/api/drafts/${encodeURIComponent(draft.id)}`;
      try {
        const out = await api.write<{ message?: { id?: string } }>(
          'POST',
          `${path}/send`,
          {},
          'popilot',
        );
        return {
          id: out.message?.id ?? null,
          label: mail.threadId ? 'Mail envoyé dans le fil' : 'Mail envoyé',
        };
      } catch (error) {
        await api.call('DELETE', path, undefined, 'popilot').catch(() => undefined);
        throw error;
      }
    },
  };
  return inbox;
}

const FEEDBACK_ROUTES = {
  comment: '/api/comments',
  nps: '/api/nps-responses',
  form: '/api/form-responses',
  mention: '/api/mentions',
} as const;

export function httpFeedback(api: ToolHttp): FeedbackApi {
  return {
    changes: (since) => api.changes(since),
    item: async (id) => {
      const out = await api.get<{ kind: FeedbackRecord['kind']; record: unknown }>(
        `/api/items/${encodeURIComponent(id)}`,
      );
      return out ? ({ kind: out.kind, record: out.record } as FeedbackRecord) : null;
    },
    post: async (item) => {
      const out = await api.write<{ created?: boolean }>(
        'POST',
        FEEDBACK_ROUTES[item.kind],
        item.record,
        'outside',
      );
      return { created: out.created !== false };
    },
    reply: async (itemId, body, at) => {
      const out = await api.write<{ reply?: { id?: string } }>(
        'POST',
        `/api/items/${encodeURIComponent(itemId)}/replies`,
        { body, ...(at ? { at } : {}) },
        'popilot',
      );
      return { id: out.reply?.id ?? null, label: 'Réponse au retour, par son canal' };
    },
  };
}

type Loose = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);
const idOf = (v: unknown): string | null =>
  typeof v === 'string' ? v : str((v as Loose | null)?.id ?? null);

export function accountInfo(a: Loose, usage: unknown = a.featureUsage30d): AccountInfo {
  const health = a.health as Loose | undefined;
  return {
    id: String(a.id),
    name: String(a.name),
    domain: str(a.domain),
    plan: a.plan as Account['plan'],
    status: str(a.status) ?? 'active',
    arrEUR: num(a.arrEUR) ?? 0,
    seats: num(a.seats),
    activeUsers30d: num(a.activeUsers30d),
    followUp: a.followUp === 'am' ? 'am' : 'self_serve',
    accountManagerId: str(a.accountManagerId) ?? idOf(a.accountManager),
    salesOwnerId: str(a.salesOwnerId) ?? idOf(a.salesOwner),
    renewalDate: str(a.renewalDate),
    health: health
      ? {
          score: num(health.score) ?? 0,
          label: str(health.label) ?? '',
          reasons: Array.isArray(health.reasons) ? (health.reasons as string[]) : [],
        }
      : null,
    usage: (usage ?? {}) as Record<string, number>,
    contacts: Array.isArray(a.contacts) ? (a.contacts as AccountInfo['contacts']) : [],
  };
}

export function prospectInfo(p: Loose): ProspectInfo {
  return {
    id: String(p.id),
    name: String(p.name),
    domain: str(p.domain),
    plan: p.plan as Prospect['plan'],
    potentialArrEUR: num(p.potentialArrEUR) ?? 0,
    salesOwnerId: str(p.salesOwnerId) ?? idOf(p.salesOwner),
    stage: str(p.stage) ?? '',
    decisionDate: str(p.decisionDate),
    blockers: Array.isArray(p.blockers) ? (p.blockers as string[]) : [],
    contacts: Array.isArray(p.contacts) ? (p.contacts as ProspectInfo['contacts']) : [],
  };
}

export function httpBackoffice(api: ToolHttp): BackofficeApi {
  return {
    changes: (since) => api.changes(since),
    note: async (id) => {
      const out = await api.get<{ notes: Note[] }>('/api/notes');
      return out?.notes.find((n) => n.id === id) ?? null;
    },
    postNote: async (note) => {
      const out = await api.write<{ created?: boolean }>('POST', '/api/notes', note, 'outside');
      return { created: out.created !== false };
    },
    lookup: async (query) => {
      const params = new URLSearchParams(
        Object.entries(query).filter((e): e is [string, string] => typeof e[1] === 'string'),
      );
      const out = await api.get<{
        match: Lookup['match'];
        account: Loose | null;
        prospect: Loose | null;
      }>(`/api/accounts/lookup?${params}`);
      return {
        match: out?.match ?? null,
        accountId: idOf(out?.account ?? null),
        prospectId: idOf(out?.prospect ?? null),
      };
    },
    account: async (id) => {
      const out = await api.get<{ account: Loose; usage: unknown }>(
        `/api/accounts/${encodeURIComponent(id)}`,
      );
      return out ? accountInfo(out.account, out.usage) : null;
    },
    prospect: async (id) => {
      const out = await api.get<{ prospect: Loose }>(`/api/prospects/${encodeURIComponent(id)}`);
      return out ? prospectInfo(out.prospect) : null;
    },
    logs: async (query) => {
      const params = new URLSearchParams();
      if (query.accountId) params.set('account', query.accountId);
      if (query.category) params.set('category', query.category);
      return (await api.get<{ logs: Log[] }>(`/api/logs?${params}`))?.logs ?? [];
    },
  };
}
