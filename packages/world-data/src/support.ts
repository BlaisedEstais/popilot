/**
 * Support (help desk): agents, groups, macros and tickets with their whole conversation. The first
 * message of each ticket of the feedback window is, word for word, the description of the V1 ticket
 * (`data/demo/sources/tickets.csv`); its status is the V1 status. Changed by the demo (new tickets,
 * replies): the Worker copies the tickets into its SQLite database at the first access.
 */
import { z } from 'zod';
import agentsJson from '../data/support/agents.json' with { type: 'json' };
import groupsJson from '../data/support/groups.json' with { type: 'json' };
import macrosJson from '../data/support/macros.json' with { type: 'json' };
import ticketsJson from '../data/support/tickets.json' with { type: 'json' };
import {
  AccountIdSchema,
  AgentIdSchema,
  ContactSchema,
  EmployeeIdSchema,
  IsoDateTimeSchema,
  MacroIdSchema,
  MailIdSchema,
  SupportGroupIdSchema,
  SupportTicketIdSchema,
  uniqueIds,
} from './common.ts';

export const AgentSchema = z.strictObject({
  id: AgentIdSchema,
  employeeId: EmployeeIdSchema,
  name: z.string().min(1),
  email: z.email(),
  role: z.enum(['lead', 'agent']),
  groupIds: z.array(SupportGroupIdSchema).min(1),
});

export const SupportGroupSchema = z.strictObject({
  id: SupportGroupIdSchema,
  name: z.string().min(1),
  description: z.string().min(1),
});

export const MacroSchema = z.strictObject({
  id: MacroIdSchema,
  title: z.string().min(1),
  /** Text with `{{prenom}}`. */
  body: z.string().min(1),
});

/** Who wrote a message: the requester, or an agent. */
export const MessageAuthorSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('customer'), name: z.string().min(1), email: z.email() }),
  z.strictObject({ kind: z.literal('agent'), agentId: AgentIdSchema, name: z.string().min(1) }),
]);

export const TicketMessageSchema = z.strictObject({
  /** `<ticket>-<rank>`: the help desk's notifications quote it (`<48137.3.reply@support.jalon.example>`). */
  id: z.string().regex(/^\d{5}-\d+$/),
  at: IsoDateTimeSchema,
  author: MessageAuthorSchema,
  /** False: internal note, never shown to the customer. */
  public: z.boolean(),
  channel: z.enum(['web', 'email', 'chat', 'phone', 'internal']),
  body: z.string().min(1),
  /** Phone tickets: the agent who wrote the summary of the call. */
  recordedByAgentId: AgentIdSchema.optional(),
  macroId: MacroIdSchema.optional(),
  /** The same message seen in the inbox (a reply to a notification goes to support@). */
  mailRef: MailIdSchema.optional(),
});

export const TicketStatusSchema = z.enum(['new', 'open', 'pending', 'hold', 'solved', 'closed']);
export const TicketPrioritySchema = z.enum(['low', 'normal', 'high', 'urgent']);

export const SupportTicketSchema = z.strictObject({
  id: SupportTicketIdSchema,
  subject: z.string().min(1),
  status: TicketStatusSchema,
  priority: TicketPrioritySchema,
  via: z.enum(['web', 'email', 'chat', 'phone']),
  tags: z.array(z.string().min(1)),
  requester: ContactSchema,
  /** The organisation of the help desk, synced from the back-office (its external id is the account id). */
  organization: z.strictObject({ name: z.string().min(1), accountId: AccountIdSchema }),
  assigneeId: AgentIdSchema.nullable(),
  groupId: SupportGroupIdSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  solvedAt: IsoDateTimeSchema.nullable(),
  closedAt: IsoDateTimeSchema.nullable(),
  satisfaction: z
    .strictObject({ rating: z.enum(['good', 'bad']), at: IsoDateTimeSchema })
    .nullable(),
  linkedTicketIds: z.array(SupportTicketIdSchema),
  /** Employees in copy (the account manager, the CTO…). */
  followerIds: z.array(EmployeeIdSchema),
  /** False for the older tickets, outside the ten weeks of feedback of the dataset (only 48096). */
  inFeedbackWindow: z.boolean(),
  messages: z.array(TicketMessageSchema).min(1),
});
export type SupportTicket = z.infer<typeof SupportTicketSchema>;

export const SupportSchema = z.strictObject({
  agents: uniqueIds(AgentSchema),
  groups: uniqueIds(SupportGroupSchema),
  macros: uniqueIds(MacroSchema),
  tickets: uniqueIds(SupportTicketSchema),
});
export type Support = z.infer<typeof SupportSchema>;

/** The support « avant », validated. */
export const support: Support = SupportSchema.parse({
  agents: agentsJson,
  groups: groupsJson,
  macros: macrosJson,
  tickets: ticketsJson,
});

/** The text a reader of the ticket sees first: the requester's first message. */
export function ticketText(ticket: SupportTicket): string {
  return ticket.messages[0]?.body ?? '';
}
