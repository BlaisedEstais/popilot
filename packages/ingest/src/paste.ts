/**
 * A message pasted by the PO (« coller un mail ») becomes a feedback like the others: a raw mail
 * (headers, then a blank line, then the body) is read as a mail; plain text is taken as the body.
 * It is dated from its `Date` header, else « now » on the demo day (`demoToday`), so that it counts
 * in the last 7 days of the trends. Pure.
 */
import type { Channel } from '@popilot/core/common.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { looksLikeMail, parseAddress, parseAddressList, parseMail } from './eml.ts';
import {
  type FeedbackDraft,
  type NormalizeContext,
  normalizeComment,
  normalizeEmail,
  normalizeNote,
  normalizeTicket,
} from './normalize.ts';
import type { PeopleDirectory } from './people.ts';
import { compilePeople } from './pii.ts';

const parisTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const parisOffset = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Paris',
  timeZoneName: 'longOffset',
});

/** « Now » moved to the demo day: the Paris time of `now` on `demoToday`, with its offset. */
export function demoNowIso(demoToday: string, now: Date): string {
  const time = parisTime.format(now);
  const noon = new Date(`${demoToday}T12:00:00Z`);
  const offset =
    parisOffset
      .formatToParts(noon)
      .find((p) => p.type === 'timeZoneName')
      ?.value.replace('GMT', '') || '+00:00';
  return `${demoToday}T${time}${offset}`;
}

/** What the PO pasted. */
export interface PastedMessage {
  /** The text. */
  text: string;
  /** Channel it came through. */
  channel: Exclude<Channel, 'nps'>;
  /** Account chosen by the PO, or null. */
  accountId: string | null;
}

/** Turns a pasted message into a feedback draft (its id is given by the caller). */
export function normalizePasted(
  message: PastedMessage,
  options: {
    workspace: Workspace;
    people: PeopleDirectory;
    sourceId: string;
    now: Date;
  },
): FeedbackDraft {
  const { workspace, people, sourceId, now } = options;
  const receivedAt = demoNowIso(workspace.demoToday, now);
  const text = message.text.replace(/\r\n?/g, '\n').trim();
  const isMail = message.channel === 'email' && looksLikeMail(text);
  if (isMail) {
    const { headers } = parseMail(text);
    for (const address of [
      parseAddress(headers.get('from') ?? ''),
      ...parseAddressList(headers.get('to')),
      ...parseAddressList(headers.get('cc')),
    ]) {
      people.add(address.name);
    }
  }
  const ctx: NormalizeContext = { workspace, people: compilePeople(people.list()) };
  const issues: string[] = [];
  let draft: FeedbackDraft;
  if (message.channel === 'email') {
    const raw = isMail ? text : `From: \nSubject: \n\n${text}`;
    draft = normalizeEmail(sourceId, raw, true, ctx, receivedAt);
  } else if (message.channel === 'ticket') {
    const [first = '', ...rest] = text.split('\n');
    const account = workspace.accounts.find((a) => a.id === message.accountId);
    draft = normalizeTicket(
      {
        id: sourceId,
        created_at: receivedAt,
        subject: first.slice(0, 120),
        description: rest.join('\n').trim() || text,
        requester_name: '',
        requester_email: '',
        organization: account?.name ?? '',
        priority: 'normal',
        status: 'new',
        tags: '',
        via: 'web',
      },
      true,
      ctx,
      issues,
    );
  } else if (message.channel === 'comment') {
    draft = normalizeComment(
      {
        id: sourceId,
        created_at: receivedAt,
        account_id: message.accountId ?? '',
        page: 'saisie manuelle',
        text,
      },
      true,
      ctx,
      issues,
    );
  } else {
    draft = normalizeNote(
      {
        id: sourceId,
        date: receivedAt,
        author_role: 'sales',
        account_id: message.accountId ?? undefined,
        text,
      },
      true,
      ctx,
      issues,
    );
  }
  const chosen = message.accountId
    ? workspace.accounts.find((a) => a.id === message.accountId)
    : undefined;
  if (chosen) {
    return {
      ...draft,
      accountId: chosen.id,
      accountMatch: 'explicit',
      accountMatchDetail: `Compte choisi par le PO : ${chosen.name}.`,
    };
  }
  return draft;
}
