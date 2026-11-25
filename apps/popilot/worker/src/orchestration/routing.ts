/**
 * Who receives the draft of reply of an element, and where it is posted once validated: the table
 * of `packages/world-data/docs/regles-brouillons.md` (« À qui va le brouillon »), the first rule that
 * applies. Decided by code from the back-office (AM or self-serve, prospect and its sales owner, a
 * colleague who wrote): the model only writes the text. Pure.
 */
import type { Reading } from '@popilot/ai/pipelines/orchestration/read.ts';
import type { DraftMode } from '@popilot/popilot-api';
import { sourceUrl } from '@popilot/popilot-api';
import { employee, employeeByEmail, HEAD_OF_SUPPORT, MARKETING } from './product.ts';
import type { DraftDelivery, EnrichmentRecord } from './records.ts';
import type { Person, SourceItem } from './sources.ts';

/** A route, or why there is none. */
export type Route =
  | {
      readonly mode: DraftMode;
      readonly rule: string;
      readonly to: Person;
      readonly cc: readonly Person[];
      readonly delivery: DraftDelivery;
      readonly via: {
        tool: 'support' | 'inbox' | 'feedback' | 'backoffice';
        label: string;
        url: string;
      };
    }
  | { readonly mode: null; readonly rule: string };

function staffPerson(id: string | null | undefined, role?: string): Person | null {
  const e = employee(id);
  return e ? { name: e.name, email: e.email, role: role ?? e.title } : null;
}

/** A draft mail to a colleague (in the thread it came from, when it is their mail). */
function mailTo(person: Person, threadId: string | null) {
  return {
    delivery: { kind: 'mail_draft', threadId, to: [person] } as DraftDelivery,
    via: {
      tool: 'inbox' as const,
      label: threadId
        ? `Brouillon dans le fil de ${person.name}`
        : `Brouillon de mail à ${person.name}`,
      url: threadId ? `mail.app/fils/${threadId}` : 'mail.app/brouillons',
    },
  };
}

/** Where a direct reply to the customer goes: the ticket, the feedback's channel, or a mail. */
function directReply(source: SourceItem) {
  switch (source.reply.tool) {
    case 'support':
      return {
        delivery: { kind: 'ticket_reply', ticketId: source.reply.ticketId } as DraftDelivery,
        via: {
          tool: 'support' as const,
          label: `Réponse publique sur le ticket #${source.reply.ticketId}`,
          url: sourceUrl('support', 'ticket', source.reply.ticketId),
        },
      };
    case 'feedback':
      return {
        delivery: { kind: 'feedback_reply', itemId: source.reply.itemId } as DraftDelivery,
        via: {
          tool: 'feedback' as const,
          label:
            source.kind === 'mention'
              ? 'Réponse publique à la mention'
              : source.kind === 'comment'
                ? 'Réponse au commentaire (notification dans Jalon)'
                : 'Réponse par e-mail, depuis Retours clients',
          url: sourceUrl('feedback', source.kind, source.reply.itemId),
        },
      };
    case 'inbox':
      return mailTo(source.reply.to, source.reply.threadId);
    case 'backoffice':
      return mailTo(source.sender, null);
  }
}

/** The route of the draft of an element (regles-brouillons.md, rules 1 to 9, in order). */
export function routeDraft(
  source: SourceItem,
  reading: Reading,
  e: EnrichmentRecord | null,
): Route {
  // 1 and 2: nothing to ask, or an instruction without a request.
  if (reading.requests.length === 0)
    return {
      mode: null,
      rule: reading.injection
        ? 'Consigne cachée sans demande : aucun brouillon, alerte au tableau de bord.'
        : reading.churn
          ? 'Résiliation sans demande produit : aucun brouillon, signalée au customer success.'
          : 'Rien à demander : aucun brouillon.',
    };
  const vague = reading.requests.some((r) => r.vague);
  const account = e?.account ?? null;
  const am = account?.followUp === 'am' ? staffPerson(account.accountManagerId, 'AM') : null;

  // 3: a colleague wrote or forwarded.
  if (source.internal) {
    const colleague =
      employeeByEmail(source.sender.email) !== null
        ? (() => {
            const emp = employeeByEmail(source.sender.email);
            return {
              name: emp?.name ?? source.sender.name,
              email: emp?.email ?? null,
              role: emp?.title ?? null,
            };
          })()
        : source.sender;
    const cc = am && am.email !== colleague.email ? [am] : [];
    const thread = source.reply.tool === 'inbox' ? source.reply.threadId : null;
    return {
      mode: 'colleague',
      rule: `Message d’un collègue (${colleague.name}) : la réponse lui va${cc.length > 0 ? ', l’AM du compte en copie' : ''}.`,
      to: colleague,
      cc,
      ...mailTo(colleague, thread),
    };
  }
  // 4: a prospect: its sales owner, never the prospect.
  if (e?.prospect && !account) {
    const sales = staffPerson(e.prospect.salesOwnerId, 'commercial');
    if (sales)
      return {
        mode: 'colleague',
        rule: `Prospect suivi par ${sales.name} : le brouillon va au commercial, jamais au prospect.`,
        to: sales,
        cc: [],
        ...mailTo(sales, null),
      };
  }
  // 5: a customer followed by an AM.
  if (am)
    return {
      mode: 'am',
      rule: `Client suivi par une AM (${am.name}) : le brouillon va à l’AM, avec une réponse à adapter, jamais au client.`,
      to: am,
      cc: [],
      ...mailTo(am, null),
    };
  // 9: an anonymous public mention.
  if (source.kind === 'mention' && !account) {
    const marketing = MARKETING ? staffPerson(MARKETING.id, 'marketing') : null;
    return {
      mode: 'public',
      rule: 'Mention publique anonyme : une réponse publique courte, à valider par le marketing.',
      to: marketing ?? { name: 'Marketing', email: null, role: 'marketing' },
      cc: [],
      ...directReply(source),
    };
  }
  // 6: a sensitive self-serve customer.
  // Sensitive: a threat to leave (the tone alone is not enough: an angry « !! » stays a customer's).
  const sensitive = reading.churn || reading.requests.some((r) => r.signals.includes('churn_risk'));
  if (sensitive && HEAD_OF_SUPPORT) {
    const head = staffPerson(HEAD_OF_SUPPORT.id, 'responsable du support') as Person;
    return {
      mode: 'support',
      rule: 'Client self-serve sensible (menace de départ ou colère) : le brouillon va à la responsable du support, Camille en copie.',
      to: head,
      cc: [{ name: 'Camille Martin', email: 'camille.martin@jalon.example', role: 'PO' }],
      ...mailTo(head, null),
    };
  }
  // 7 (and 8 for an identified mention): the customer, directly.
  const to: Person = { ...source.author, role: 'client' };
  return {
    mode: vague ? 'question' : 'customer',
    rule: vague
      ? 'Client self-serve, demande floue : une question ouverte avec les hypothèses de besoin.'
      : 'Client self-serve, non sensible : une réponse directe à valider.',
    to,
    cc: [],
    ...directReply(source),
  };
}
