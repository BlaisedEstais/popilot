/**
 * French words of the brief (channels, types, plans, MoSCoW, story statuses) and small formats.
 * Pure (`Intl` only): the server writes the facts, the browser reads the same words.
 */
import type { Channel, FeedbackType } from '../common.ts';
import type { Moscow } from '../prioritization.ts';
import { int } from '../scoring/format.ts';
import type { StoryStatus } from '../story.ts';

/** « 1 mail », « 3 mails ». */
export const CHANNEL_WORDS: Record<Channel, readonly [string, string]> = {
  email: ['mail', 'mails'],
  ticket: ['ticket', 'tickets'],
  comment: ['commentaire in-app', 'commentaires in-app'],
  nps: ['réponse NPS', 'réponses NPS'],
  sales_note: ['note commerciale', 'notes commerciales'],
};

/** Short channel names (« mail », « NPS »). */
export const CHANNEL_SHORT: Record<Channel, string> = {
  email: 'mail',
  ticket: 'ticket',
  comment: 'commentaire',
  nps: 'NPS',
  sales_note: 'note commerciale',
};

/** « 1 bug », « 2 éloges ». */
export const TYPE_WORDS: Record<FeedbackType, readonly [string, string]> = {
  bug: ['bug', 'bugs'],
  feature_request: ['demande de fonctionnalité', 'demandes de fonctionnalité'],
  improvement: ['demande d’amélioration', 'demandes d’amélioration'],
  question: ['question d’usage', 'questions d’usage'],
  complaint: ['plainte', 'plaintes'],
  praise: ['éloge', 'éloges'],
  noise: ['message sans retour produit', 'messages sans retour produit'],
};

/** Order of the types in a sentence: what asks for work first, the rest after. */
export const TYPE_ORDER: readonly FeedbackType[] = [
  'bug',
  'complaint',
  'feature_request',
  'improvement',
  'question',
  'praise',
  'noise',
];

/** MoSCoW in words. */
export const MOSCOW_WORDS: Record<Moscow, string> = {
  must: 'Must',
  should: 'Should',
  could: 'Could',
  wont: 'Won’t',
};

/** Story statuses in words. */
export const STORY_STATUS_WORDS: Record<StoryStatus, string> = {
  sketch: 'esquisse à rédiger',
  draft: 'brouillon de Boussole',
  reviewed: 'modifiée par le PO, pas encore validée',
  accepted: 'validée',
};

/** « 3 mails » (the plural of a pair of words). */
export function count(n: number, words: readonly [string, string]): string {
  return `${int(n)} ${Math.abs(n) < 2 ? words[0] : words[1]}`;
}

/** « a, b et c ». */
export function frenchList(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`;
}

const longDay = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** `2027-01-15` → « 15 janvier 2027 » (day and year are written as figures the model may quote). */
export function longDate(day: string): string {
  return longDay.format(new Date(`${day}T12:00:00Z`));
}

const usdSmall = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});
const usdLarge = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Dollars: « 0,0712 $ », « 1,23 $ ». */
export function usd(amount: number): string {
  return `${amount !== 0 && Math.abs(amount) < 1 ? usdSmall.format(amount) : usdLarge.format(amount)} $`;
}

/**
 * A short name for a title of the template: the parenthesis at the end goes, then what follows
 * « : » when it is still long (« SSO SAML 2.0 (Entra ID, Okta…) » → « SSO SAML 2.0 »,
 * « Gantt v2 : lenteurs, gels et plantages… » → « Gantt v2 »); beyond `max`, it is cut after the
 * last whole word. 60 signs keep the names of the demo whole (« Retrouver un Gantt rapide sur
 * les gros plannings »): a title that wraps reads better than one cut in the middle.
 */
export function shortName(label: string, max = 60): string {
  let s = label.replace(/\s*\([^()]*\)\s*$/u, '').trim();
  if (s.length > max) {
    const colon = s.indexOf(' : ');
    if (colon > 0) s = s.slice(0, colon);
  }
  if (s.length > max) s = cutAtWord(s, max);
  return s.length > 0 ? s : label;
}

/** A text cut after its last whole word within `max` signs, with « … » (« Navéo Logistique… »). */
export function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text
    .slice(0, max)
    .replace(/\s+\S*$/u, '')
    .replace(/[\s,;:(«-]+$/u, '');
  return `${cut.length > 0 ? cut : text.slice(0, max)}…`;
}

/** A sentence ending with one period (« le 5 nov. » does not get a second one). */
export function sentence(text: string): string {
  return text.endsWith('.') ? text : `${text}.`;
}

/** Removes a leading « Émergent : » (or another trend word) from a trend explanation. */
export function trendBody(explanation: string): string {
  return explanation.replace(/^(Émergent|Stable|En baisse)\s*:\s*/u, '');
}
