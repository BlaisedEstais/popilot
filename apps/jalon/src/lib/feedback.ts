/**
 * The « Votre avis » widget's only link to the outside: it writes an in-app comment into the
 * feedback tool (Retours clients) through that tool's public API, at the same origin
 * (`/feedback/api/comments`), like a real SaaS posting to its feedback vendor. Jalon never reads
 * the feedback tool's base; the gateway then signals POpilot, which reads the new comment from the
 * feedback tool's change feed (docs/v2/architecture.md § 6).
 *
 * The contract (checked against `apps/feedback/README.md` after the merge of 23/11/2026): the body is
 * `{ text, rating?, page, projectId?, platform?, user, accountId }`, an in-app comment of
 * `@popilot/world-data/feedback` without what the tool sets itself (`id` from `c-5001`, `createdAt`
 * on its clock, `status: 'new'`); the answer is `201` with `{ record }`, an error
 * `{ error: { code, message } }`. The tool counts a widget's comment as written by `outside` (a
 * user of Jalon), whatever the gateway says.
 * Everything about that call is in `sendFeedbackComment`, and only there.
 */

/** Who writes, in the demo: the visitor picks a customer of Jalon (the comment needs an account). */
export interface Persona {
  readonly key: string;
  readonly name: string;
  readonly email: string;
  readonly role: string;
  readonly accountId: string;
  readonly accountName: string;
  readonly plan: 'free' | 'pro' | 'business' | 'enterprise';
  /** How the customer is followed: an account manager, or self-serve. */
  readonly followUp: 'am' | 'self_serve';
}

/** Three customers of the back-office (`accounts.json`), from the largest to the smallest. */
export const PERSONAS: readonly Persona[] = [
  {
    key: 'ardanel',
    name: 'Jérôme Paris',
    email: 'jerome.paris@ardanel.example',
    role: 'Conducteur de travaux principal',
    accountId: 'ACC-001',
    accountName: 'Groupe Ardanel',
    plan: 'enterprise',
    followUp: 'am',
  },
  {
    key: 'ferrovia',
    name: 'Didier Masson',
    email: 'd.masson@ferrovia-maintenance.example',
    role: 'Responsable maintenance',
    accountId: 'ACC-011',
    accountName: 'Ferrovia Maintenance',
    plan: 'business',
    followUp: 'am',
  },
  {
    key: 'boisbrut',
    name: 'Yann Le Goff',
    email: 'yann@boisbrut.example',
    role: 'Gérant',
    accountId: 'ACC-047',
    accountName: 'Bois Brut Charpente',
    plan: 'pro',
    followUp: 'self_serve',
  },
];

/** What the widget sends: an in-app comment, as the feedback tool's API takes it. */
export interface CommentDraft {
  readonly user: { readonly name: string; readonly email: string };
  readonly accountId: string;
  readonly platform: 'web';
  /** The page of Jalon where the widget was opened (`/projets/9101/gantt`). */
  readonly page: string;
  /** The customer's project of that page: none here (the demo organisation's projects are not a customer's). */
  readonly projectId: null;
  readonly text: string;
  readonly rating: number | null;
}

/** What comes back: the comment as the feedback tool stored it. */
export interface SentComment {
  readonly id: string;
  readonly createdAt?: string;
  readonly status?: string;
}

/** Builds the comment of a persona, from the widget's fields. */
export function commentDraft(
  persona: Persona,
  page: string,
  text: string,
  rating: number | null,
): CommentDraft {
  return {
    user: { name: persona.name, email: persona.email },
    accountId: persona.accountId,
    platform: 'web',
    page,
    projectId: null,
    text: text.trim(),
    rating,
  };
}

/** The feedback tool's API, at the same origin as Jalon's page. */
export const FEEDBACK_COMMENTS_URL = '/feedback/api/comments';

/** Sends the comment to the feedback tool; throws an `Error` with a French message on failure. */
export async function sendFeedbackComment(draft: CommentDraft): Promise<SentComment> {
  let res: Response;
  try {
    res = await fetch(FEEDBACK_COMMENTS_URL, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(draft),
    });
  } catch {
    throw new Error('Le service des retours ne répond pas. Réessayez dans un instant.');
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // An empty or non-JSON answer: judged by its status below.
  }
  if (!res.ok) {
    const message = (body as { error?: { message?: string } } | null)?.error?.message;
    throw new Error(message ?? `Votre avis n’a pas pu être envoyé (erreur ${res.status}).`);
  }
  const answer = body as { record?: SentComment; comment?: SentComment } | null;
  const comment = (answer?.record ?? answer?.comment ?? body) as SentComment | null;
  if (!comment || typeof comment.id !== 'string')
    throw new Error('Le service des retours a répondu sans identifiant de commentaire.');
  return comment;
}
