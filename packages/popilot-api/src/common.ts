/**
 * Small shapes shared by every view of the contract: dates of the demo's calendar, the channel of
 * a feedback, where a record lives in a tool (and its fake URL, opened by the fake browser), the
 * account behind a request as the back-office tells it.
 *
 * The ids and enums come from `@popilot/world-data/common` (schemas only, no data), so that the
 * contract and the demo's data never drift.
 */
import {
  AccountIdSchema,
  AreaIdSchema,
  FeedbackTypeSchema,
  GroupIdSchema,
  HorizonSchema,
  MoscowSchema,
  PlanIdSchema,
  PointsSchema,
  PrioritySchema,
  ProspectIdSchema,
  RequestIdSchema,
  SignalSchema,
  TicketIdSchema,
  UrgencySchema,
} from '@popilot/world-data/common';
import { z } from 'zod';

export {
  AccountIdSchema,
  AreaIdSchema,
  FeedbackTypeSchema,
  GroupIdSchema,
  HorizonSchema,
  MoscowSchema,
  PlanIdSchema,
  PointsSchema,
  PrioritySchema,
  ProspectIdSchema,
  RequestIdSchema,
  SignalSchema,
  TicketIdSchema,
  UrgencySchema,
};

/**
 * A date and time of the demo's calendar (ISO 8601 with its offset: `2026-11-27T11:00:20+01:00`).
 * Never the real time in the data (the replay would break): the world has its own clock.
 */
export const WorldDateTimeSchema = z.string().min(10);

/** Where a feedback came from, as the screens color it (`CHANNELS` of `@popilot/ui/tools`). */
export const ChannelIdSchema = z.enum([
  'support',
  'mail',
  'inapp',
  'nps',
  'note',
  'social',
  'form',
]);
export type ChannelId = z.infer<typeof ChannelIdSchema>;

/** The tools POpilot reads (the app ids of the platform, POpilot excepted). */
export const SourceToolSchema = z.enum(['support', 'inbox', 'feedback', 'backoffice', 'jalon']);
export type SourceTool = z.infer<typeof SourceToolSchema>;

/** The kind of record a request comes from. */
export const SourceKindSchema = z.enum([
  'ticket',
  'email',
  'comment',
  'nps',
  'form',
  'mention',
  'note',
]);
export type SourceKind = z.infer<typeof SourceKindSchema>;

/** A record of a tool: what it is, where to open it (fake URL of the demo, for `ShellLink`). */
export const SourceRefSchema = z.object({
  tool: SourceToolSchema,
  kind: SourceKindSchema,
  /** The record's id in its tool: `48279`, `mail-202`, `c-1088`. */
  id: z.string().min(1),
  /** A mail attached to a forward: the forward's id. */
  via: z.string().min(1).nullable(),
  /** « Ticket #48279 », « Mail de Julien Morel », « Commentaire in-app ». */
  label: z.string().min(1),
  /** Its page in its tool, without scheme: `support.app/jalon/tickets/48279`. */
  url: z.string().min(1),
});
export type SourceRef = z.infer<typeof SourceRefSchema>;

/** A person who wrote to Jalon. */
export const AuthorSchema = z.object({
  name: z.string().min(1),
  email: z.string().nullable(),
  /** « cheffe de projet », « commercial Enterprise »… when known. */
  role: z.string().nullable(),
});
export type Author = z.infer<typeof AuthorSchema>;

/** The account (or prospect) behind a request, as the back-office tells it. */
export const AccountRefSchema = z.object({
  id: z.union([AccountIdSchema, ProspectIdSchema]),
  name: z.string().min(1),
  /** A prospect has no plan yet: the one it negotiates. */
  plan: PlanIdSchema,
  prospect: z.boolean(),
  /** ARR in euros (the potential ARR of a prospect). */
  arrEur: z.number().min(0),
  /** The account manager, or null for a self-serve account. */
  am: z.string().min(1).nullable(),
  /** Health, when the back-office scores it (0-100). */
  health: z.number().min(0).max(100).nullable(),
  renewalDate: z.string().nullable(),
  /** Its page in the back-office: `admin.jalon.app/comptes/ACC-004`. */
  url: z.string().min(1),
});
export type AccountRef = z.infer<typeof AccountRefSchema>;

/** A link the screens show next to a fact (another screen of POpilot, or a tool's page). */
export const LinkSchema = z.object({
  label: z.string().min(1),
  /** `popilot.app/tickets/JAL-157`, `support.app/jalon/tickets/48279`. */
  url: z.string().min(1),
});
export type Link = z.infer<typeof LinkSchema>;

/** A label and a value, already written for the PO (« Plan » : « Enterprise »). */
export const FactSchema = z.object({ label: z.string().min(1), value: z.string() });
export type Fact = z.infer<typeof FactSchema>;

/** An error of the API: `{ error: { code, message } }`, the message in French for the PO. */
export const ApiErrorBodySchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export type Moscow = z.infer<typeof MoscowSchema>;
export type Horizon = z.infer<typeof HorizonSchema>;
export type Priority = z.infer<typeof PrioritySchema>;
export type Plan = z.infer<typeof PlanIdSchema>;

/** The fake URL of a record, the way the tools route (one place, so that every screen agrees). */
export function sourceUrl(tool: SourceTool, kind: SourceKind, id: string): string {
  switch (kind) {
    case 'ticket':
      return `support.app/jalon/tickets/${id}`;
    case 'email':
      return `mail.app/messages/${id}`;
    case 'comment':
      return `retours.app/jalon/commentaires/${id}`;
    case 'nps':
      return `retours.app/jalon/nps/${id}`;
    case 'form':
      return `retours.app/jalon/formulaires/${id}`;
    case 'mention':
      return `retours.app/jalon/mentions/${id}`;
    case 'note':
      return tool === 'backoffice' ? `admin.jalon.app/notes/${id}` : `jalon.app/${id}`;
  }
}

/** The back-office page of an account or a prospect. */
export function accountUrl(id: string): string {
  return id.startsWith('PRO-')
    ? `admin.jalon.app/prospects/${id}`
    : `admin.jalon.app/comptes/${id}`;
}

/** The channel a record is colored with. */
export function channelOf(kind: SourceKind): ChannelId {
  switch (kind) {
    case 'ticket':
      return 'support';
    case 'email':
      return 'mail';
    case 'comment':
      return 'inapp';
    case 'nps':
      return 'nps';
    case 'form':
      return 'form';
    case 'mention':
      return 'social';
    case 'note':
      return 'note';
  }
}
