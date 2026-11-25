/**
 * What POpilot reads in a tool, normalized: one element (a ticket, a mail and the originals a
 * colleague forwarded, an in-app comment, an NPS answer, a form, a public mention, a CRM note) as a
 * `SourceItem`, whatever the tool. Built from the records of `@popilot/world-data` (the tools keep its
 * schemas: what their API gives is what a scenario posts). Pure.
 */

import type { ArrivalPart } from '@popilot/ai/pipelines/orchestration/read.ts';
import type { SourceKind, SourceTool } from '@popilot/popilot-api';
import type { Note } from '@popilot/world-data/backoffice';
import type { Comment, FormResponse, Mention, NpsResponse } from '@popilot/world-data/feedback';
import { feedback } from '@popilot/world-data/feedback';
import type { MailMessage } from '@popilot/world-data/inbox';
import type { SupportTicket } from '@popilot/world-data/support';
import { employee } from './product.ts';

/** The tools whose change feed POpilot reads. */
export const FEED_TOOLS = ['support', 'inbox', 'feedback', 'backoffice'] as const;
export type FeedTool = (typeof FEED_TOOLS)[number];

/** A person, as the screens show them. */
export interface Person {
  readonly name: string;
  readonly email: string | null;
  readonly role: string | null;
}

/** Where a reply to this element goes, once the PO validated it. */
export type ReplyTarget =
  | { readonly tool: 'support'; readonly ticketId: string }
  | { readonly tool: 'inbox'; readonly threadId: string; readonly to: Person }
  | { readonly tool: 'feedback'; readonly itemId: string }
  | { readonly tool: 'backoffice'; readonly noteId: string };

/** One element read in a tool. */
export interface SourceItem {
  readonly tool: SourceTool;
  readonly kind: SourceKind;
  /** Its id in its tool (`48279`, `mail-202`, `c-1088`). */
  readonly id: string;
  /** A mail attached to a forward: the forward's id (not used for the element itself). */
  readonly via: string | null;
  readonly title: string;
  /** When it reached the tool (the demo's calendar). */
  readonly at: string;
  /** When the customer wrote it (the original's date for a forward). */
  readonly expressedAt: string;
  /** Who carries the request (the customer; the original's sender for a forward). */
  readonly author: Person;
  /** Who wrote the element (a colleague for a forward or a note). */
  readonly sender: Person;
  /** True when a colleague of Jalon wrote it (forward, internal mail, CRM note). */
  readonly internal: boolean;
  readonly accountId: string | null;
  readonly prospectId: string | null;
  /** « ticket de support », « mail »… */
  readonly channel: string;
  readonly context: readonly string[];
  readonly parts: readonly ArrivalPart[];
  /** The ids of the originals attached to a forward. */
  readonly originals: readonly string[];
  readonly reply: ReplyTarget;
  /** For a mention: the company in the author's headline (« Responsable méthodes · Inoxa Process »). */
  readonly headline: string | null;
}

/** The text an agent reads (the element and its originals). */
export function fullText(item: SourceItem): string {
  return item.parts.map((p) => p.text).join('\n\n');
}

const JALON_DOMAIN = /@jalon\.example$/i;

function personOf(name: string | null, email: string | null): Person {
  return { name: name ?? email ?? 'Inconnu', email, role: null };
}

export function fromTicket(t: SupportTicket): SourceItem {
  const first = t.messages[0];
  const author = personOf(t.requester.name, t.requester.email);
  return {
    tool: 'support',
    kind: 'ticket',
    id: t.id,
    via: null,
    title: t.subject,
    at: t.createdAt,
    expressedAt: first?.at ?? t.createdAt,
    author,
    sender: author,
    internal: false,
    accountId: t.organization.accountId,
    prospectId: null,
    channel: 'ticket de support',
    context: [
      `Ticket #${t.id} ouvert par ${t.via}, priorité ${t.priority}.`,
      ...(t.tags.length > 0 ? [`Étiquettes : ${t.tags.join(', ')}.`] : []),
    ],
    parts: [
      {
        role: 'message',
        from: `${author.name} (${t.organization.name})`,
        subject: t.subject,
        date: first?.at ?? t.createdAt,
        text: first?.body ?? '',
      },
    ],
    originals: [],
    reply: { tool: 'support', ticketId: t.id },
    headline: null,
  };
}

export function fromMail(m: MailMessage, attached: readonly MailMessage[]): SourceItem {
  const sender = personOf(m.from.name, m.from.email);
  const internal = JALON_DOMAIN.test(m.from.email);
  const original = attached[0];
  const author = internal && original ? personOf(original.from.name, original.from.email) : sender;
  return {
    tool: 'inbox',
    kind: 'email',
    id: m.id,
    via: null,
    title: m.subject,
    at: m.date,
    expressedAt: original?.date ?? m.date,
    author,
    sender,
    internal,
    accountId: null,
    prospectId: null,
    channel: internal ? 'mail interne' : 'mail',
    context: [
      ...(m.listAddress ? [`Reçu par la liste ${m.listAddress}.`] : []),
      ...(m.autoSubmitted ? [`En-tête Auto-Submitted : ${m.autoSubmitted}.`] : []),
      ...(m.listUnsubscribe
        ? ['Le mail porte un lien de désinscription (liste de diffusion).']
        : []),
      ...(internal ? ['Mail d’un collègue de Jalon.'] : []),
      ...(attached.length > 0 ? [`${attached.length} message(s) original(aux) joint(s).`] : []),
    ],
    parts: [
      {
        role: 'message',
        from: `${sender.name} <${m.from.email}>`,
        subject: m.subject,
        date: m.date,
        text: m.body,
      },
      ...attached.map(
        (a): ArrivalPart => ({
          role: 'original',
          from: `${a.from.name ?? a.from.email} <${a.from.email}>`,
          subject: a.subject,
          date: a.date,
          text: a.body,
        }),
      ),
    ],
    originals: attached.map((a) => a.id),
    reply: { tool: 'inbox', threadId: m.threadId, to: sender },
    headline: null,
  };
}

export function fromComment(c: Comment): SourceItem {
  const author = personOf(c.user.name, c.user.email);
  return {
    tool: 'feedback',
    kind: 'comment',
    id: c.id,
    via: null,
    title: c.text.split(/[.!?]/)[0]?.trim() || c.text.slice(0, 60),
    at: c.createdAt,
    expressedAt: c.createdAt,
    author,
    sender: author,
    internal: false,
    accountId: c.accountId,
    prospectId: null,
    channel: 'commentaire dans l’appli',
    context: [
      `Page de l’appli : ${c.page} (${c.platform}).`,
      ...(c.rating !== null ? [`Note donnée : ${c.rating} sur 5.`] : []),
    ],
    parts: [{ role: 'message', from: author.name, subject: null, date: c.createdAt, text: c.text }],
    originals: [],
    reply: { tool: 'feedback', itemId: c.id },
    headline: null,
  };
}

export function fromNps(n: NpsResponse): SourceItem {
  const author = personOf(null, n.userEmail);
  return {
    tool: 'feedback',
    kind: 'nps',
    id: n.id,
    via: null,
    title: `NPS ${n.score}/10`,
    at: n.submittedAt,
    expressedAt: n.submittedAt,
    author,
    sender: author,
    internal: false,
    accountId: n.accountId,
    prospectId: null,
    channel: 'réponse à l’enquête NPS',
    context: [`Note NPS : ${n.score} sur 10 (campagne ${n.campaignId}).`],
    parts: [
      { role: 'message', from: n.userEmail, subject: null, date: n.submittedAt, text: n.comment },
    ],
    originals: [],
    reply: { tool: 'feedback', itemId: n.id },
    headline: null,
  };
}

export function fromForm(r: FormResponse): SourceItem {
  const author = personOf(r.user.name, r.user.email);
  const form = feedback.forms.find((f) => f.id === r.formId);
  const answers = Object.entries(r.answers);
  const text = answers
    .map(([key, value]) => {
      const label = form?.fields.find((f) => f.key === key)?.label ?? key;
      return `${label} : ${String(value)}`;
    })
    .join('\n');
  return {
    tool: 'feedback',
    kind: 'form',
    id: r.id,
    via: null,
    title: String(r.answers.title ?? form?.name ?? 'Formulaire'),
    at: r.submittedAt,
    expressedAt: r.submittedAt,
    author,
    sender: author,
    internal: false,
    accountId: r.accountId,
    prospectId: null,
    channel: `formulaire « ${form?.name ?? r.formId} »`,
    context: [],
    parts: [{ role: 'message', from: author.name, subject: null, date: r.submittedAt, text }],
    originals: [],
    reply: { tool: 'feedback', itemId: r.id },
    headline: null,
  };
}

export function fromMention(m: Mention): SourceItem {
  const author: Person = { name: m.author.name, email: null, role: m.author.headline };
  return {
    tool: 'feedback',
    kind: 'mention',
    id: m.id,
    via: null,
    title: m.title ?? m.text.split(/[.!?]/)[0]?.trim() ?? m.id,
    at: m.publishedAt,
    expressedAt: m.publishedAt,
    author,
    sender: author,
    internal: false,
    accountId: null,
    prospectId: null,
    channel: 'mention publique',
    context: [
      `Publié sur ${m.platform}${m.author.headline ? ` par ${m.author.name} (${m.author.headline})` : ''}.`,
      ...(m.rating !== null ? [`Note : ${m.rating} sur 5.`] : []),
      `Engagement : ${m.engagement.reactions} réactions, ${m.engagement.replies} réponses.`,
    ],
    parts: [
      {
        role: 'message',
        from: m.author.headline ? `${m.author.name} · ${m.author.headline}` : m.author.name,
        subject: m.title,
        date: m.publishedAt,
        text: m.text,
      },
    ],
    originals: [],
    reply: { tool: 'feedback', itemId: m.id },
    headline: m.author.headline,
  };
}

export function fromNote(n: Note): SourceItem {
  const sender: Person = {
    name: n.authorName,
    // The colleague's address, from the staff: the draft that answers the note reaches them.
    email: employee(n.authorId)?.email ?? null,
    role: n.authorRole === 'sales' ? 'commercial' : 'AM',
  };
  return {
    tool: 'backoffice',
    kind: 'note',
    id: n.id,
    via: null,
    title: n.text.split(/[.!?]/)[0]?.trim().slice(0, 80) || n.id,
    at: n.at,
    expressedAt: n.at,
    author: sender,
    sender,
    internal: true,
    accountId: n.accountId,
    prospectId: n.prospectId,
    channel:
      n.authorRole === 'sales' ? 'note commerciale (CRM)' : 'note du chargé de clientèle (CRM)',
    context: [`Écrite par ${n.authorName} (${sender.role}).`],
    parts: [{ role: 'message', from: n.authorName, subject: null, date: n.at, text: n.text }],
    originals: [],
    reply: { tool: 'backoffice', noteId: n.id },
    headline: null,
  };
}
