/**
 * Inbox: Camille Martin's mailbox. The V1 mails (`data/demo/sources/emails/mail-NNN.eml`) keep their
 * headers and body word for word. A mail sent to a colleague reaches Camille as a forward with the
 * original attached (forward as attachment keeps the original intact: `embeddedIn`, `attachments`).
 * The lists Camille belongs to (support@, contact@, facturation@, equipe@, produit-tech@) bring the
 * rest, plus the noise of a real mailbox (an invoice, newsletters, internal mails without a request).
 * Changed by the demo (new mails): the Worker copies the messages at the first access.
 */
import { z } from 'zod';
import mailboxJson from '../data/inbox/mailbox.json' with { type: 'json' };
import messagesJson from '../data/inbox/messages.json' with { type: 'json' };
import {
  ContactSchema,
  EmployeeIdSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  MailIdSchema,
  uniqueIds,
} from './common.ts';

export const MailboxSchema = z.strictObject({
  owner: z.strictObject({
    name: z.string().min(1),
    email: z.email(),
    employeeId: EmployeeIdSchema,
  }),
  lists: z.array(
    z.strictObject({
      address: z.email(),
      name: z.string().min(1),
      since: IsoDateSchema,
      reason: z.string().min(1),
    }),
  ),
  labels: z.array(z.strictObject({ id: z.string().min(1), name: z.string().min(1) })),
});

/** Address of a header: some list addresses have no display name. */
const AddressSchema = z.strictObject({ name: z.string().min(1).nullable(), email: z.email() });

export const AttachmentSchema = z.discriminatedUnion('kind', [
  /** A whole message attached (forward as attachment). */
  z.strictObject({ kind: z.literal('message'), messageRef: MailIdSchema, name: z.string().min(1) }),
  z.strictObject({
    kind: z.literal('file'),
    name: z.string().min(1),
    mimeType: z.string().min(1),
    sizeKB: z.number().positive(),
  }),
]);

export const MailMessageSchema = z.strictObject({
  id: MailIdSchema,
  /** The `Message-ID` header. */
  messageId: z.string().regex(/^<[^<>@\s]+@[^<>\s]+>$/),
  threadId: z.string().regex(/^thr-[a-z0-9-]+$/),
  from: AddressSchema,
  to: z.array(AddressSchema).min(1),
  cc: z.array(AddressSchema),
  subject: z.string().min(1),
  date: IsoDateTimeSchema,
  inReplyTo: z.string().nullable(),
  references: z.array(z.string()),
  /** `Auto-Submitted` header (automatic replies). */
  autoSubmitted: z.string().nullable(),
  /** Whether the message carries a `List-Unsubscribe` header. */
  listUnsubscribe: z.boolean(),
  body: z.string().min(1),
  attachments: z.array(AttachmentSchema),
  /** Gmail-like labels; empty for an original that lives only as an attachment of a forward. */
  labels: z.array(z.string().min(1)),
  read: z.boolean(),
  starred: z.boolean(),
  /** How it reached Camille: sent to her, through a list she belongs to, or attached to a forward. */
  deliveredVia: z.enum(['direct', 'list', 'attached']),
  listAddress: z.email().nullable(),
  /** For an attached original: the forward that carries it. */
  embeddedIn: MailIdSchema.nullable(),
});
export type MailMessage = z.infer<typeof MailMessageSchema>;

export const InboxSchema = z.strictObject({
  mailbox: MailboxSchema,
  messages: uniqueIds(MailMessageSchema),
});
export type Inbox = z.infer<typeof InboxSchema>;

/** The inbox « avant », validated. */
export const inbox: Inbox = InboxSchema.parse({ mailbox: mailboxJson, messages: messagesJson });

/** Whether a message shows in Camille's mailbox (an attached original shows inside its forward). */
export function isInMailbox(message: MailMessage): boolean {
  return message.deliveredVia !== 'attached';
}

/** Re-exported for the tools that build a contact from a header. */
export { ContactSchema };
