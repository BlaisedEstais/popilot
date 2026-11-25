/**
 * From the raw items of each channel to `Feedback`: the text of the author (without the quoted
 * history), the date with its offset, the author, the account (and how it was found), the
 * channel's metadata, and the masked text. The data contract of `data/demo/` with its known
 * deviations (raw UTF-8 headers of RFC 6532, CRLF line ends, replies and forwards, varied Zendesk
 * statuses, ratings from 1 to 5, a sales note with neither account nor prospect). Pure: the files
 * are read by `dataset.ts`.
 */
import { type Channel, IsoDateTimeSchema } from '@popilot/core/common.ts';
import type { Feedback, FeedbackAuthor } from '@popilot/core/feedback.ts';
import type { Account, Workspace } from '@popilot/core/workspace.ts';
import {
  domainOf,
  type MailAddress,
  parseAddress,
  parseAddressList,
  parseMail,
  rfc5322ToIso,
  splitBody,
} from './eml.ts';
import type { PeoplePatterns } from './pii.ts';
import { maskTexts } from './pii.ts';

/** A feedback before its id is given (ids are given once every item is known). */
export type FeedbackDraft = Feedback extends infer F
  ? F extends unknown
    ? Omit<F, 'id'>
    : never
  : never;

/** A raw item that could not be read, in French. */
export class NormalizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NormalizeError';
  }
}

/** What the normalization needs to know. */
export interface NormalizeContext {
  /** The company context (accounts, prospects). */
  workspace: Workspace;
  /** The people the sources name, for the masking. */
  people: PeoplePatterns;
}

function accountsByDomain(workspace: Workspace): Map<string, Account> {
  return new Map(workspace.accounts.map((a) => [a.domain.toLowerCase(), a]));
}

function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

function checkIso(value: string, where: string): string {
  const v = value.trim();
  if (!IsoDateTimeSchema.safeParse(v).success)
    throw new NormalizeError(
      `${where} : date « ${value} » illisible (ISO 8601 avec fuseau attendu)`,
    );
  return v;
}

/** Finds the account of a mail address by its domain. */
function accountOfEmail(email: string | null, workspace: Workspace): Account | undefined {
  const domain = domainOf(email);
  return domain ? accountsByDomain(workspace).get(domain) : undefined;
}

/** A mail (`.eml` content). `sourceId` is its file name. */
export function normalizeEmail(
  sourceId: string,
  raw: string,
  live: boolean,
  ctx: NormalizeContext,
  fallbackDate?: string,
): FeedbackDraft {
  const { headers, body } = parseMail(raw);
  const from = parseAddress(headers.get('from') ?? '');
  const to = parseAddressList(headers.get('to'));
  const cc = parseAddressList(headers.get('cc'));
  const subject = headers.get('subject') ?? '';
  const dateHeader = headers.get('date');
  const receivedAt = (dateHeader ? rfc5322ToIso(dateHeader) : null) ?? fallbackDate ?? null;
  if (!receivedAt) throw new NormalizeError(`${sourceId} : en-tête Date absent ou illisible`);

  const split = splitBody(body);
  const fromDomain = domainOf(from.email);
  const recipientDomains = new Set(
    [...to, ...cc].map((a: MailAddress) => domainOf(a.email)).filter(Boolean),
  );
  const direct = accountOfEmail(from.email, ctx.workspace);
  // A mail between two addresses of the same domain is internal (a colleague forwarding).
  const internal = !direct && fromDomain !== null && recipientDomains.has(fromDomain);
  const forwarded = split.forwardedFrom ? parseAddress(split.forwardedFrom) : null;
  const viaForward =
    !direct && forwarded ? accountOfEmail(forwarded.email, ctx.workspace) : undefined;

  let accountId: string | null = null;
  let accountMatch: FeedbackDraft['accountMatch'] = 'none';
  let accountMatchDetail: string;
  if (direct) {
    accountId = direct.id;
    accountMatch = 'email_domain';
    accountMatchDetail = `Domaine ${fromDomain} de l’expéditeur : ${direct.name}.`;
  } else if (viaForward) {
    accountId = viaForward.id;
    accountMatch = 'forwarded_sender';
    accountMatchDetail = `Transfert interne : domaine ${domainOf(forwarded?.email ?? null)} de l’expéditeur du message transféré, ${viaForward.name}.`;
  } else if (fromDomain) {
    accountMatchDetail = internal
      ? 'Mail interne sans expéditeur client reconnu.'
      : `Domaine ${fromDomain} inconnu : aucun compte.`;
  } else {
    accountMatchDetail = 'Expéditeur sans adresse : aucun compte.';
  }
  const role: FeedbackAuthor['role'] = direct ? 'customer' : internal ? 'internal' : 'unknown';

  const text = normalizeText(split.newText);
  const { masked, entities } = maskTexts([subject, text], ctx.people);
  const isReply =
    headers.has('in-reply-to') || /^\s*(re|tr|fwd?)\s*:/i.test(subject) || split.hasQuote;
  return {
    channel: 'email',
    sourceId,
    receivedAt,
    live,
    author: { name: from.name, email: from.email, role },
    accountId,
    prospectId: null,
    accountMatch,
    accountMatchDetail,
    text,
    quotedText: split.quotedText,
    maskedText: masked[1] ?? '',
    masking: { entities },
    meta: {
      from: headers.get('from') ?? '',
      to: headers.get('to') ?? '',
      subject,
      maskedSubject: masked[0] ?? '',
      messageId: headers.get('message-id') ?? '',
      cc: headers.get('cc') ?? null,
      autoSubmitted: headers.get('auto-submitted') ?? null,
      isReply,
      forwardedFrom: split.forwardedFrom,
    },
  };
}

/** The columns of the ticket export. */
export const TICKET_HEADER = [
  'id',
  'created_at',
  'subject',
  'description',
  'requester_name',
  'requester_email',
  'organization',
  'priority',
  'status',
  'tags',
  'via',
] as const;

const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
const VIAS = ['web', 'email', 'chat', 'phone'] as const;

/** A ticket (one record of `tickets.csv`). */
export function normalizeTicket(
  record: Record<string, string>,
  live: boolean,
  ctx: NormalizeContext,
  issues: string[],
): FeedbackDraft {
  const sourceId = (record.id ?? '').trim();
  if (!sourceId) throw new NormalizeError('ticket sans identifiant');
  const where = `ticket ${sourceId}`;
  const receivedAt = checkIso(record.created_at ?? '', where);
  const organization = (record.organization ?? '').trim();
  const byName = ctx.workspace.accounts.find(
    (a) => a.name.localeCompare(organization, 'fr', { sensitivity: 'base' }) === 0,
  );
  const email = (record.requester_email ?? '').trim().toLowerCase() || null;
  const byEmail = byName ? undefined : accountOfEmail(email, ctx.workspace);
  const account = byName ?? byEmail;
  const priority = PRIORITIES.find((p) => p === record.priority?.trim());
  if (!priority)
    issues.push(`${where} : priorité « ${record.priority ?? ''} » inconnue, lue « normal »`);
  const via = VIAS.find((v) => v === record.via?.trim());
  if (!via) issues.push(`${where} : canal « ${record.via ?? ''} » inconnu, lu « web »`);
  if (!account && organization)
    issues.push(`${where} : organisation « ${organization} » inconnue, aucun compte`);
  const subject = (record.subject ?? '').trim();
  const text = normalizeText(record.description ?? '');
  const { masked, entities } = maskTexts([subject, text], ctx.people);
  return {
    channel: 'ticket',
    sourceId,
    receivedAt,
    live,
    author: { name: record.requester_name?.trim() || null, email, role: 'customer' },
    accountId: account?.id ?? null,
    prospectId: null,
    accountMatch: byName ? 'ticket_organization' : byEmail ? 'email_domain' : 'none',
    accountMatchDetail: byName
      ? `Organisation du ticket : ${byName.name}.`
      : byEmail
        ? `Domaine ${domainOf(email)} du demandeur : ${byEmail.name}.`
        : `Organisation « ${organization || 'vide'} » inconnue : aucun compte.`,
    text,
    quotedText: '',
    maskedText: masked[1] ?? '',
    masking: { entities },
    meta: {
      subject,
      maskedSubject: masked[0] ?? '',
      priority: priority ?? 'normal',
      status: (record.status ?? '').trim() || 'inconnu',
      tags: (record.tags ?? '').split(/\s+/).filter(Boolean),
      via: via ?? 'web',
      organization: organization || null,
    },
  };
}

/** An in-app comment (one object of `commentaires.json`). */
export function normalizeComment(
  item: Record<string, unknown>,
  live: boolean,
  ctx: NormalizeContext,
  issues: string[],
): FeedbackDraft {
  const sourceId = typeof item.id === 'string' ? item.id.trim() : '';
  if (!sourceId) throw new NormalizeError('commentaire sans identifiant');
  const where = `commentaire ${sourceId}`;
  const receivedAt = checkIso(String(item.created_at ?? ''), where);
  const accountId = typeof item.account_id === 'string' ? item.account_id.trim() : '';
  const account = ctx.workspace.accounts.find((a) => a.id === accountId);
  if (accountId && !account) issues.push(`${where} : compte ${accountId} inconnu`);
  const rating =
    typeof item.rating === 'number' &&
    Number.isInteger(item.rating) &&
    item.rating >= 1 &&
    item.rating <= 5
      ? item.rating
      : null;
  if (item.rating !== undefined && rating === null)
    issues.push(`${where} : note « ${String(item.rating)} » hors de 1 à 5, ignorée`);
  const text = normalizeText(typeof item.text === 'string' ? item.text : '');
  const { masked, entities } = maskTexts([text], ctx.people);
  return {
    channel: 'comment',
    sourceId,
    receivedAt,
    live,
    author: {
      name: typeof item.user_name === 'string' ? item.user_name : null,
      email: typeof item.user_email === 'string' ? item.user_email.toLowerCase() : null,
      role: 'customer',
    },
    accountId: account?.id ?? null,
    prospectId: null,
    accountMatch: account ? 'explicit' : 'none',
    accountMatchDetail: account
      ? `Compte indiqué par le commentaire : ${account.name}.`
      : 'Commentaire sans compte connu.',
    text,
    quotedText: '',
    maskedText: masked[0] ?? '',
    masking: { entities },
    meta: { page: typeof item.page === 'string' ? item.page : '', rating },
  };
}

/** The columns of the NPS export. */
export const NPS_HEADER = [
  'id',
  'submitted_at',
  'account_id',
  'user_email',
  'score',
  'comment',
] as const;

/** An NPS answer (one record of `nps.csv`). */
export function normalizeNps(
  record: Record<string, string>,
  live: boolean,
  ctx: NormalizeContext,
  issues: string[],
): FeedbackDraft {
  const sourceId = (record.id ?? '').trim();
  if (!sourceId) throw new NormalizeError('réponse NPS sans identifiant');
  const where = `NPS ${sourceId}`;
  const receivedAt = checkIso(record.submitted_at ?? '', where);
  const score = Number((record.score ?? '').trim());
  if (!Number.isInteger(score) || score < 0 || score > 10)
    throw new NormalizeError(`${where} : note « ${record.score ?? ''} » hors de 0 à 10`);
  const accountId = (record.account_id ?? '').trim();
  const account = ctx.workspace.accounts.find((a) => a.id === accountId);
  if (accountId && !account) issues.push(`${where} : compte ${accountId} inconnu`);
  const text = normalizeText(record.comment ?? '');
  const { masked, entities } = maskTexts([text], ctx.people);
  return {
    channel: 'nps',
    sourceId,
    receivedAt,
    live,
    author: {
      name: null,
      email: (record.user_email ?? '').trim().toLowerCase() || null,
      role: 'customer',
    },
    accountId: account?.id ?? null,
    prospectId: null,
    accountMatch: account ? 'explicit' : 'none',
    accountMatchDetail: account
      ? `Compte indiqué par la réponse NPS : ${account.name}.`
      : 'Réponse NPS sans compte connu.',
    text,
    quotedText: '',
    maskedText: masked[0] ?? '',
    masking: { entities },
    meta: { score },
  };
}

/** A note of a salesperson or a CSM (one object of `notes-commerciales.json`). */
export function normalizeNote(
  item: Record<string, unknown>,
  live: boolean,
  ctx: NormalizeContext,
  issues: string[],
): FeedbackDraft {
  const sourceId = typeof item.id === 'string' ? item.id.trim() : '';
  if (!sourceId) throw new NormalizeError('note sans identifiant');
  const where = `note ${sourceId}`;
  const receivedAt = checkIso(String(item.date ?? ''), where);
  const role = item.author_role === 'csm' ? 'csm' : 'sales';
  if (item.author_role !== 'csm' && item.author_role !== 'sales')
    issues.push(`${where} : rôle « ${String(item.author_role)} » inconnu, lu « sales »`);
  const accountId = typeof item.account_id === 'string' ? item.account_id : null;
  const prospectId = typeof item.prospect_id === 'string' ? item.prospect_id : null;
  const account = accountId ? ctx.workspace.accounts.find((a) => a.id === accountId) : undefined;
  const prospect = prospectId
    ? ctx.workspace.prospects.find((p) => p.id === prospectId)
    : undefined;
  if (accountId && !account) issues.push(`${where} : compte ${accountId} inconnu`);
  if (prospectId && !prospect) issues.push(`${where} : prospect ${prospectId} inconnu`);
  const text = normalizeText(typeof item.text === 'string' ? item.text : '');
  const { masked, entities } = maskTexts([text], ctx.people);
  return {
    channel: 'sales_note',
    sourceId,
    receivedAt,
    live,
    author: { name: typeof item.author === 'string' ? item.author : null, email: null, role },
    accountId: account?.id ?? null,
    prospectId: prospect?.id ?? null,
    accountMatch: account || prospect ? 'explicit' : 'none',
    accountMatchDetail: account
      ? `Compte indiqué par la note : ${account.name}.`
      : prospect
        ? `Prospect indiqué par la note : ${prospect.name}.`
        : 'Note sans compte ni prospect (une affaire perdue, par exemple).',
    text,
    quotedText: '',
    maskedText: masked[0] ?? '',
    masking: { entities },
    meta: { authorRole: role },
  };
}

/** Order of the channels when two items have the same date. */
const CHANNEL_ORDER: Record<Channel, number> = {
  email: 0,
  ticket: 1,
  comment: 2,
  nps: 3,
  sales_note: 4,
};

/** The deterministic order of the source items: date, then channel, then id. */
export function compareDrafts(a: FeedbackDraft, b: FeedbackDraft): number {
  return (
    Date.parse(a.receivedAt) - Date.parse(b.receivedAt) ||
    CHANNEL_ORDER[a.channel] - CHANNEL_ORDER[b.channel] ||
    a.sourceId.localeCompare(b.sourceId, 'fr', { numeric: true })
  );
}

/** The id of the `n`-th feedback (from 1): `FB-0001`. */
export function feedbackIdAt(n: number): string {
  return `FB-${String(n).padStart(4, '0')}`;
}

/** Key of a source item, the same in the dataset, the Store and the ground truth. */
export function sourceKey(item: { channel: Channel; sourceId: string }): string {
  return `${item.channel}:${item.sourceId}`;
}
