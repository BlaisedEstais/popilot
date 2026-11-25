/**
 * The help desk's data for one world: the tickets (copied from `@popilot/world-data/support` at the
 * first access, one row each, the whole ticket in JSON), who wrote each message added since, and
 * every change in the feed (same transaction). Agents, groups and macros never change: they stay
 * in memory. Pure (the `Sql` interface): tested on Node's SQLite.
 *
 * The records keep the schema of `@popilot/world-data/support` (`SupportTicketSchema`): what the
 * API gives back is what a scenario's arrival sends, so POpilot reads tickets in one shape.
 */
import { type Actor, type ToolBase, toolMigrations } from '@popilot/tool-kit/store';
import {
  type SupportTicket,
  SupportTicketSchema,
  support,
  TicketPrioritySchema,
  TicketStatusSchema,
} from '@popilot/world-data/support';
import { z } from 'zod';

export type TicketStatus = z.infer<typeof TicketStatusSchema>;
export type TicketPriority = z.infer<typeof TicketPrioritySchema>;
export type TicketMessage = SupportTicket['messages'][number];

/** The PO in the help desk: Camille has an agent seat (she reads, notes, and answers sometimes). */
export const VIEWER = {
  agentId: 'AGT-90',
  employeeId: 'EMP-02',
  name: 'Camille Martin',
  email: 'camille.martin@jalon.example',
  role: 'Product Owner · siège agent',
} as const;

/**
 * The help desk's other users without a queue (« light agents »: in copy of a ticket), by employee
 * id: the help desk's own directory, so its screens can name the followers.
 */
export const LIGHT_AGENTS: Readonly<Record<string, { name: string; role: string }>> = {
  'EMP-02': { name: 'Camille Martin', role: 'Product Owner' },
  'EMP-03': { name: 'Sarah Benali', role: 'AM Enterprise' },
  'EMP-04': { name: 'Thomas Nguyen', role: 'AM Business' },
  'EMP-11': { name: 'Romain Deschamps', role: 'CTO' },
};

export const STATUS_LABELS: Readonly<Record<TicketStatus, string>> = {
  new: 'Nouveau',
  open: 'Ouvert',
  pending: 'En attente',
  hold: 'En pause',
  solved: 'Résolu',
  closed: 'Clos',
};

/** Ids made by the help desk itself (a ticket the PO creates): above the scenarios' (48277 to 48283). */
const FIRST_OWN_TICKET = 48_501;

export const MIGRATIONS = toolMigrations([
  `CREATE TABLE tickets (id TEXT PRIMARY KEY, json TEXT NOT NULL, origin TEXT NOT NULL);
   CREATE TABLE message_actors (message_id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL, actor TEXT NOT NULL);`,
]);

/** The views of the queue, in the order of the sidebar. */
export const VIEWS = [
  { id: 'a-traiter', label: 'Tickets non résolus' },
  { id: 'non-assignes', label: 'Non assignés' },
  { id: 'nouveaux', label: 'Nouveaux' },
  { id: 'en-attente', label: 'En attente ou en pause' },
  { id: 'satisfaction', label: 'Notés par le client' },
  { id: 'resolus', label: 'Résolus et clos' },
  { id: 'tous', label: 'Tous les tickets' },
] as const;
export type ViewId = (typeof VIEWS)[number]['id'];

const UNSOLVED: readonly TicketStatus[] = ['new', 'open', 'pending', 'hold'];

function inView(ticket: SupportTicket, view: ViewId): boolean {
  switch (view) {
    case 'a-traiter':
      return UNSOLVED.includes(ticket.status);
    case 'non-assignes':
      return ticket.assigneeId === null && UNSOLVED.includes(ticket.status);
    case 'nouveaux':
      return ticket.status === 'new';
    case 'en-attente':
      return ticket.status === 'pending' || ticket.status === 'hold';
    case 'satisfaction':
      return ticket.satisfaction !== null;
    case 'resolus':
      return ticket.status === 'solved' || ticket.status === 'closed';
    case 'tous':
      return true;
  }
}

/** A ticket in a list: what the queue shows, without the whole conversation. */
export interface TicketSummary {
  readonly id: string;
  readonly subject: string;
  readonly status: TicketStatus;
  readonly priority: TicketPriority;
  readonly via: SupportTicket['via'];
  readonly tags: readonly string[];
  readonly requester: SupportTicket['requester'];
  readonly organization: SupportTicket['organization'];
  readonly assigneeId: string | null;
  readonly assigneeName: string | null;
  readonly groupId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly satisfaction: SupportTicket['satisfaction'];
  readonly messageCount: number;
  readonly noteCount: number;
  /** The last public message: who, when, the start of it. */
  readonly last: { at: string; kind: 'customer' | 'agent'; name: string; excerpt: string } | null;
  /** The customer spoke last (an answer is due). */
  readonly awaitingReply: boolean;
  /** Created since the state « avant » (a live arrival, or a ticket the PO made). */
  readonly isNew: boolean;
}

export interface TicketFilter {
  readonly view?: ViewId;
  readonly q?: string;
  readonly status?: TicketStatus;
  readonly priority?: TicketPriority;
  readonly via?: SupportTicket['via'];
  readonly groupId?: string;
  readonly accountId?: string;
  readonly requesterEmail?: string;
  readonly limit?: number;
}

/** A new ticket typed in the help desk (or sent by a script), without its ids and dates. */
export const NewTicketSchema = z.strictObject({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20_000),
  requester: z.strictObject({
    name: z.string().trim().min(1).max(120).nullable(),
    email: z.email(),
  }),
  organization: z.strictObject({
    name: z.string().trim().min(1).max(120),
    accountId: z.string().regex(/^ACC-\d{3}$/),
  }),
  via: z.enum(['web', 'email', 'chat', 'phone']).default('web'),
  priority: TicketPrioritySchema.default('normal'),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  groupId: z.enum(['GRP-N1', 'GRP-N2', 'GRP-FAC']).default('GRP-N1'),
});
export type NewTicket = z.input<typeof NewTicketSchema>;

/** Body of `POST /api/tickets`: a whole record (a scenario's arrival), or a new ticket. */
export const CreateTicketSchema = z.union([SupportTicketSchema, NewTicketSchema]);

/** A message added to a ticket: a public reply, an internal note, or the customer's answer. */
export const NewMessageSchema = z.strictObject({
  body: z.string().trim().min(1).max(20_000),
  /** False: an internal note (never shown to the customer). */
  public: z.boolean().default(true),
  /** The ticket's status after this message (« Envoyer en tant que… »). */
  status: TicketStatusSchema.exclude(['closed']).optional(),
  macroId: z
    .string()
    .regex(/^MAC-\d{2}$/)
    .optional(),
  /** `customer`: the requester answers (only from outside: the requester of a live test). */
  from: z.enum(['agent', 'customer']).default('agent'),
  /**
   * The date of a customer's answer played by a scenario, or of a reply POpilot posts (its world's
   * time, when later than the help desk's); else the help desk's clock.
   */
  at: z.iso.datetime({ offset: true }).optional(),
});
export type NewMessage = z.input<typeof NewMessageSchema>;

export const TicketPatchSchema = z
  .strictObject({
    status: TicketStatusSchema.optional(),
    priority: TicketPrioritySchema.optional(),
    assigneeId: z
      .string()
      .regex(/^AGT-\d{2}$/)
      .nullable()
      .optional(),
    groupId: z.enum(['GRP-N1', 'GRP-N2', 'GRP-FAC']).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  })
  .refine((p) => Object.keys(p).length > 0, 'rien à changer');
export type TicketPatch = z.input<typeof TicketPatchSchema>;

/** A write the store refuses: an unknown ticket, a closed one… (`status` is the HTTP answer). */
export class SupportError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function agentName(id: string | null): string | null {
  if (id === null) return null;
  if (id === VIEWER.agentId) return VIEWER.name;
  return support.agents.find((a) => a.id === id)?.name ?? id;
}

function excerpt(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function firstName(name: string | null): string {
  return name?.split(/\s+/)[0] ?? '';
}

/** A macro's text for a requester (`{{prenom}}`). */
export function macroText(macroId: string, requesterName: string | null): string | null {
  const macro = support.macros.find((m) => m.id === macroId);
  if (!macro) return null;
  return macro.body.replaceAll('{{prenom}}', firstName(requesterName) || 'Madame, Monsieur');
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export class SupportStore {
  readonly base: ToolBase;

  constructor(base: ToolBase) {
    this.base = base;
  }

  /** Copies the tickets « avant » (one statement) and sets the clock to the latest of them. */
  seed(): void {
    this.base.sql.exec(
      `INSERT INTO tickets (id, json, origin)
       SELECT json_extract(value, '$.id'), value, 'avant' FROM json_each(?)`,
      JSON.stringify(support.tickets),
    );
    for (const t of support.tickets) this.base.clock.observe(t.updatedAt);
  }

  #rows(): { ticket: SupportTicket; origin: string }[] {
    return this.base.sql
      .exec<{ json: string; origin: string }>('SELECT json, origin FROM tickets')
      .toArray()
      .map((row) => ({ ticket: JSON.parse(row.json) as SupportTicket, origin: row.origin }));
  }

  get(id: string): SupportTicket | null {
    const row = this.base.sql
      .exec<{ json: string }>('SELECT json FROM tickets WHERE id = ?', id)
      .toArray()[0];
    return row ? (JSON.parse(row.json) as SupportTicket) : null;
  }

  #save(ticket: SupportTicket): void {
    this.base.sql.exec(
      'UPDATE tickets SET json = ? WHERE id = ?',
      JSON.stringify(ticket),
      ticket.id,
    );
  }

  /** Who wrote the messages added since « avant » (`po`, `popilot`, `mcp`, `outside`). */
  actors(ticketId: string): Record<string, Actor> {
    const out: Record<string, Actor> = {};
    for (const row of this.base.sql
      .exec<{ message_id: string; actor: string }>(
        'SELECT message_id, actor FROM message_actors WHERE ticket_id = ?',
        ticketId,
      )
      .toArray())
      out[row.message_id] = row.actor as Actor;
    return out;
  }

  summarize(ticket: SupportTicket, origin: string): TicketSummary {
    const publicMessages = ticket.messages.filter((m) => m.public);
    const lastMessage = publicMessages.at(-1) ?? null;
    return {
      id: ticket.id,
      subject: ticket.subject,
      status: ticket.status,
      priority: ticket.priority,
      via: ticket.via,
      tags: ticket.tags,
      requester: ticket.requester,
      organization: ticket.organization,
      assigneeId: ticket.assigneeId,
      assigneeName: agentName(ticket.assigneeId),
      groupId: ticket.groupId,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      satisfaction: ticket.satisfaction,
      messageCount: publicMessages.length,
      noteCount: ticket.messages.length - publicMessages.length,
      last: lastMessage
        ? {
            at: lastMessage.at,
            kind: lastMessage.author.kind,
            name: lastMessage.author.name,
            excerpt: excerpt(lastMessage.body),
          }
        : null,
      awaitingReply: lastMessage?.author.kind === 'customer' && UNSOLVED.includes(ticket.status),
      isNew: origin !== 'avant',
    };
  }

  /** The queue: a view and filters, the most recently updated first. */
  list(filter: TicketFilter = {}): TicketSummary[] {
    const q = filter.q ? normalize(filter.q.trim()) : '';
    const out = this.#rows()
      .filter(({ ticket: t }) => {
        if (filter.view && !inView(t, filter.view)) return false;
        if (filter.status && t.status !== filter.status) return false;
        if (filter.priority && t.priority !== filter.priority) return false;
        if (filter.via && t.via !== filter.via) return false;
        if (filter.groupId && t.groupId !== filter.groupId) return false;
        if (filter.accountId && t.organization.accountId !== filter.accountId) return false;
        if (filter.requesterEmail && t.requester.email !== filter.requesterEmail) return false;
        if (q !== '') {
          const hay = normalize(
            [
              t.id,
              t.subject,
              t.requester.name ?? '',
              t.requester.email,
              t.organization.name,
              t.tags.join(' '),
              ...t.messages.map((m) => m.body),
            ].join(' '),
          );
          if (!q.split(/\s+/).every((word) => hay.includes(word))) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Date.parse(b.ticket.updatedAt) - Date.parse(a.ticket.updatedAt) ||
          b.ticket.id.localeCompare(a.ticket.id),
      )
      .map(({ ticket, origin }) => this.summarize(ticket, origin));
    return filter.limit ? out.slice(0, filter.limit) : out;
  }

  /** How many tickets each view holds, plus the satisfaction of the rated ones. */
  counts(): {
    views: Record<ViewId, number>;
    satisfaction: { good: number; bad: number };
    awaitingReply: number;
  } {
    const rows = this.#rows();
    const views = Object.fromEntries(
      VIEWS.map((v) => [v.id, rows.filter((r) => inView(r.ticket, v.id)).length]),
    ) as Record<ViewId, number>;
    let good = 0;
    let bad = 0;
    let awaiting = 0;
    for (const { ticket, origin } of rows) {
      if (ticket.satisfaction?.rating === 'good') good++;
      if (ticket.satisfaction?.rating === 'bad') bad++;
      if (this.summarize(ticket, origin).awaitingReply) awaiting++;
    }
    return { views, satisfaction: { good, bad }, awaitingReply: awaiting };
  }

  #nextId(): string {
    const max = this.base.sql
      .exec<{ id: number | null }>('SELECT MAX(CAST(id AS INTEGER)) AS id FROM tickets')
      .toArray()[0]?.id;
    return String(Math.max(FIRST_OWN_TICKET, (max ?? 0) + 1));
  }

  /**
   * A new ticket: a whole record (an arrival played by the requester: kept as it is, an existing id
   * is not written twice) or one typed in the help desk (ids and dates from the help desk).
   */
  create(
    raw: z.input<typeof CreateTicketSchema>,
    actor: Actor,
  ): { ticket: SupportTicket; created: boolean } {
    const input = CreateTicketSchema.parse(raw);
    return this.base.transact(() => {
      if ('id' in input) {
        const existing = this.get(input.id);
        if (existing) return { ticket: existing, created: false };
        const ticket = SupportTicketSchema.parse(input);
        this.base.sql.exec(
          'INSERT INTO tickets (id, json, origin) VALUES (?, ?, ?)',
          ticket.id,
          JSON.stringify(ticket),
          actor,
        );
        this.base.clock.observe(ticket.updatedAt);
        this.base.feed.record({
          at: ticket.createdAt,
          type: 'ticket',
          id: ticket.id,
          op: 'created',
          ref: ticket.messages[0]?.id ?? null,
          actor,
          summary: `Nouveau ticket #${ticket.id} · ${ticket.organization.name} : ${ticket.subject}`,
        });
        return { ticket, created: true };
      }
      const at = this.base.clock.tick();
      const id = this.#nextId();
      const ticket: SupportTicket = SupportTicketSchema.parse({
        id,
        subject: input.subject,
        status: 'new',
        priority: input.priority,
        via: input.via,
        tags: input.tags,
        requester: input.requester,
        organization: input.organization,
        assigneeId: null,
        groupId: input.groupId,
        createdAt: at,
        updatedAt: at,
        solvedAt: null,
        closedAt: null,
        satisfaction: null,
        linkedTicketIds: [],
        followerIds: [],
        inFeedbackWindow: true,
        messages: [
          {
            id: `${id}-1`,
            at,
            author: {
              kind: 'customer',
              name: input.requester.name ?? input.requester.email,
              email: input.requester.email,
            },
            public: true,
            channel: input.via,
            body: input.body,
          },
        ],
      });
      this.base.sql.exec(
        'INSERT INTO tickets (id, json, origin) VALUES (?, ?, ?)',
        id,
        JSON.stringify(ticket),
        actor,
      );
      this.base.sql.exec(
        'INSERT INTO message_actors (message_id, ticket_id, actor) VALUES (?, ?, ?)',
        `${id}-1`,
        id,
        actor,
      );
      this.base.feed.record({
        at,
        type: 'ticket',
        id,
        op: 'created',
        ref: `${id}-1`,
        actor,
        summary: `Nouveau ticket #${id} · ${ticket.organization.name} : ${ticket.subject}`,
      });
      return { ticket, created: true };
    });
  }

  /** A public reply, an internal note, or the customer's answer; the status follows. */
  addMessage(
    id: string,
    raw: NewMessage,
    actor: Actor,
  ): { ticket: SupportTicket; message: TicketMessage } {
    const input = NewMessageSchema.parse(raw);
    return this.base.transact(() => {
      const ticket = this.get(id);
      if (!ticket) throw new SupportError(404, 'not_found', `Ticket #${id} introuvable.`);
      if (ticket.status === 'closed')
        throw new SupportError(
          409,
          'closed',
          `Le ticket #${id} est clos : on n’y répond plus (créez un ticket de suivi).`,
        );
      const fromCustomer = input.from === 'customer';
      if (fromCustomer && actor !== 'outside')
        throw new SupportError(
          403,
          'not_customer',
          'Seul le client répond en son nom (une arrivée du test en direct).',
        );
      if (fromCustomer && !input.public)
        throw new SupportError(400, 'invalid', 'Un client ne laisse pas de note interne.');
      let at: string;
      if (fromCustomer && input.at) {
        at = input.at;
        this.base.clock.observe(at);
      }
      // POpilot posts a validated draft at its world's time (m6); a person, one minute later.
      else at = actor === 'popilot' ? this.base.clock.stamp(input.at) : this.base.clock.tick();
      const rank = ticket.messages.length + 1;
      const messageId = `${id}-${rank}`;
      const message: TicketMessage = fromCustomer
        ? {
            id: messageId,
            at,
            author: {
              kind: 'customer',
              name: ticket.requester.name ?? ticket.requester.email,
              email: ticket.requester.email,
            },
            public: true,
            channel: ticket.via === 'web' ? 'email' : ticket.via,
            body: input.body,
          }
        : {
            id: messageId,
            at,
            author: { kind: 'agent', agentId: VIEWER.agentId, name: VIEWER.name },
            public: input.public,
            channel: input.public ? (ticket.via === 'web' ? 'email' : ticket.via) : 'internal',
            body: input.body,
            ...(input.macroId ? { macroId: input.macroId } : {}),
          };
      let status: TicketStatus = ticket.status;
      if (input.status) status = input.status;
      else if (fromCustomer && status !== 'new') status = 'open';
      else if (!fromCustomer && input.public && (status === 'new' || status === 'open'))
        status = 'pending';
      else if (!fromCustomer && status === 'new') status = 'open';
      const next: SupportTicket = {
        ...ticket,
        status,
        updatedAt: at,
        solvedAt: status === 'solved' ? at : status === ticket.status ? ticket.solvedAt : null,
        messages: [...ticket.messages, message],
      };
      this.#save(SupportTicketSchema.parse(next));
      this.base.sql.exec(
        'INSERT INTO message_actors (message_id, ticket_id, actor) VALUES (?, ?, ?)',
        messageId,
        id,
        actor,
      );
      const op = fromCustomer ? 'message' : input.public ? 'reply' : 'note';
      const what = fromCustomer
        ? `Réponse du client sur #${id}`
        : input.public
          ? `Réponse publique sur #${id}`
          : `Note interne sur #${id}`;
      this.base.feed.record({
        at,
        type: 'ticket',
        id,
        op,
        ref: messageId,
        actor,
        summary:
          status !== ticket.status ? `${what} (statut : ${STATUS_LABELS[status]})` : `${what}`,
      });
      return { ticket: next, message };
    });
  }

  /** Changes the status, priority, assignee, group or tags. */
  update(id: string, raw: TicketPatch, actor: Actor): SupportTicket {
    const patch = TicketPatchSchema.parse(raw);
    return this.base.transact(() => {
      const ticket = this.get(id);
      if (!ticket) throw new SupportError(404, 'not_found', `Ticket #${id} introuvable.`);
      if (ticket.status === 'closed' && patch.status !== undefined && patch.status !== 'closed')
        throw new SupportError(409, 'closed', `Le ticket #${id} est clos : il ne se rouvre pas.`);
      if (
        patch.assigneeId &&
        patch.assigneeId !== VIEWER.agentId &&
        !support.agents.some((a) => a.id === patch.assigneeId)
      )
        throw new SupportError(400, 'invalid', `Agent inconnu : ${patch.assigneeId}.`);
      const parts: string[] = [];
      const next: SupportTicket = { ...ticket };
      if (patch.status !== undefined && patch.status !== ticket.status) {
        next.status = patch.status;
        parts.push(`statut : ${STATUS_LABELS[patch.status]}`);
      }
      if (patch.priority !== undefined && patch.priority !== ticket.priority) {
        next.priority = patch.priority;
        parts.push(`priorité : ${PRIORITY_LABELS[patch.priority]}`);
      }
      if (patch.assigneeId !== undefined && patch.assigneeId !== ticket.assigneeId) {
        next.assigneeId = patch.assigneeId;
        parts.push(`assigné à ${agentName(patch.assigneeId) ?? 'personne'}`);
      }
      if (patch.groupId !== undefined && patch.groupId !== ticket.groupId) {
        next.groupId = patch.groupId;
        parts.push(`groupe ${support.groups.find((g) => g.id === patch.groupId)?.name ?? ''}`);
      }
      if (patch.tags !== undefined && patch.tags.join(',') !== ticket.tags.join(',')) {
        next.tags = [...new Set(patch.tags)];
        parts.push('étiquettes');
      }
      if (parts.length === 0) return ticket;
      const at = this.base.clock.tick();
      next.updatedAt = at;
      if (next.status === 'solved' && ticket.status !== 'solved') next.solvedAt = at;
      if (next.status !== 'solved' && next.status !== 'closed') next.solvedAt = null;
      if (next.status === 'closed' && ticket.status !== 'closed') next.closedAt = at;
      this.#save(SupportTicketSchema.parse(next));
      this.base.feed.record({
        at,
        type: 'ticket',
        id,
        op: 'updated',
        actor,
        summary: `#${id} : ${parts.join(', ')}`,
      });
      return next;
    });
  }

  /** The other tickets of the same requester and of the same organisation. */
  related(ticket: SupportTicket): { requester: TicketSummary[]; organization: TicketSummary[] } {
    const others = this.list().filter((t) => t.id !== ticket.id);
    return {
      requester: others.filter((t) => t.requester.email === ticket.requester.email),
      organization: others.filter(
        (t) =>
          t.organization.accountId === ticket.organization.accountId &&
          t.requester.email !== ticket.requester.email,
      ),
    };
  }
}

export const PRIORITY_LABELS: Readonly<Record<TicketPriority, string>> = {
  low: 'Basse',
  normal: 'Normale',
  high: 'Haute',
  urgent: 'Urgente',
};
