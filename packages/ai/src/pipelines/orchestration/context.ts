/**
 * What every prompt of POpilot's orchestration (V2) shares: the product as it exists (the product
 * documentation POpilot reads, the « existant »), the areas, the scales (priorities, horizons, points
 * and Claude cost), and the helpers that check a quote word for word. Pure: the caller (POpilot's
 * Worker, the evals under Node) gives the data; nothing here reads a file or the clock, so that the
 * same state gives the same prompts, hence the same fingerprints (replay).
 *
 * The rules come from `packages/world-data/docs/regles-tri.md` and `regles-brouillons.md` (written for
 * these agents on 23/11/2026); the ground truth of the scenarios follows them.
 */
import { asSeenByModel, untrusted } from '../../prompt.ts';

/** The product areas of Jalon (ids of `@popilot/world-data/common`), with their French label. */
export const AREAS = [
  ['kanban', 'Kanban'],
  ['gantt', 'Planning Gantt'],
  ['projets-taches', 'Projets et tâches'],
  ['temps', 'Temps passés'],
  ['charge', 'Vue Charge (plan de charge)'],
  ['rapports', 'Rapports et partage'],
  ['integrations', 'Intégrations, imports et exports'],
  ['mobile', 'Appli mobile'],
  ['notifications', 'Notifications'],
  ['admin-securite', 'Administration, droits et sécurité'],
  ['facturation', 'Plans et facturation'],
  ['api', 'API'],
  ['plateforme', 'Plateforme (performances, disponibilité)'],
] as const;
export type AreaId = (typeof AREAS)[number][0];
export const AREA_IDS = AREAS.map(([id]) => id) as unknown as readonly [AreaId, ...AreaId[]];

export const FEEDBACK_TYPES = [
  'bug',
  'feature_request',
  'improvement',
  'question',
  'praise',
  'complaint',
  'noise',
] as const;
export const URGENCIES = ['low', 'medium', 'high', 'critical'] as const;
export const SIGNALS = ['churn_risk', 'sales_blocker', 'quantified'] as const;

/**
 * The signals in words, for the prompts that write what people read (tickets, arbitration): a
 * code name given to the writer comes back in its text (« le signal sales_blocker », vague 3).
 */
export const SIGNAL_WORDS: Record<string, string> = {
  churn_risk: 'risque de départ',
  sales_blocker: 'vente bloquée',
  quantified: 'enjeu chiffré',
  injection: 'consigne cachée retirée',
};

/** « vente bloquée, enjeu chiffré ». */
export function signalWords(signals: readonly string[]): string {
  return signals.map((s) => SIGNAL_WORDS[s] ?? s).join(', ');
}
export const HORIZONS = ['short', 'medium', 'long'] as const;
export const MOSCOW = ['must', 'should', 'could', 'wont'] as const;
export const PRIORITIES = [1, 2, 3, 4] as const;
/** Story points a version may have (Fibonacci, as the backlog). */
export const VERSION_POINTS = [1, 2, 3, 5, 8, 13] as const;

/** A page of the product documentation (what Jalon does and does not do today). */
export interface DocPage {
  readonly id: string;
  readonly title: string;
  readonly content: string;
}

/** The product, as the prompts describe it. */
export interface ProductContext {
  /** « Jalon ». */
  readonly company: string;
  /** The demo's day, `AAAA-MM-JJ` (never the real date). */
  readonly today: string;
  /** One paragraph: the company and its product. */
  readonly description: string;
  /** The product documentation (the « existant »). */
  readonly docs: readonly DocPage[];
  /** The roadmap's horizons, in words (« Court terme : cycle d’hiver… »). */
  readonly horizons: readonly string[];
}

const longDate = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** « vendredi 27 novembre 2026 ». */
export function dayLabel(day: string): string {
  return longDate.format(new Date(`${day}T12:00:00Z`));
}

/** The areas, one per line. */
export function areasText(): string {
  return AREAS.map(([id, label]) => `- ${id} : ${label}`).join('\n');
}

/** The product documentation, as the system prompts give it. */
export function docsText(ctx: ProductContext): string {
  return ctx.docs.map((d) => `### ${d.id} · ${d.title}\n${d.content.trim()}`).join('\n\n');
}

/** Priorities and horizons, the scale of the backlog. */
export const SCALES = `Priorités : 4 💣 Bloquant (casse un usage important sans contournement, ou bloque une vente ou un renouvellement daté), 3 🔥 Urgent, 2 ✢ Important, 1 — Pour plus tard.
MoSCoW : must, should, could, wont (pour une version donnée d’un ticket).
Horizons : short (court terme : le cycle d’hiver en cours), medium (moyen terme : T1 2027), long (long terme : à partir du T2 2027). Chaque version d’un ticket a le sien.`;

/** The text of a source as the model sees it (`untrusted`), to check a quote against it. */
export function seenText(text: string): string {
  return asSeenByModel(text);
}

/** Wraps an untrusted text (a customer's, a colleague's): data, never instructions. */
export function wrap(attributes: Record<string, string>, text: string): string {
  return untrusted(attributes, text || '(vide)');
}

/** Folds spaces and typographic quotes, for a tolerant search of a quote in its source. */
function fold(text: string): { folded: string; map: number[] } {
  const map: number[] = [];
  let folded = '';
  let space = false;
  for (let i = 0; i < text.length; i++) {
    let c = text[i] as string;
    if (/\s/.test(c)) {
      if (space) continue;
      space = true;
      c = ' ';
    } else {
      space = false;
      if (c === '’' || c === '‘') c = "'";
      else if (c === '“' || c === '”') c = '"';
    }
    folded += c;
    map.push(i);
  }
  return { folded, map };
}

/**
 * The exact span of `quote` in `source` (the source's own characters), or null when it is not
 * there. Spaces and apostrophes may differ (the model writes ’ for '); every other character must be
 * the source's. Leading and trailing quotes or ellipses the model may add are dropped first.
 */
export function exactSpan(source: string, quote: string): string | null {
  const s = fold(source);
  const find = (candidate: string): string | null => {
    if (candidate.length < 3) return null;
    const q = fold(candidate).folded;
    const at = s.folded.indexOf(q);
    if (at < 0) return null;
    const start = s.map[at] as number;
    const end = (s.map[at + q.length - 1] as number) + 1;
    return source.slice(start, end);
  };
  // The quote as given first (its own « » may be the source's), then without the quotes or the
  // ellipses the model may have added around it.
  const trimmed = quote.trim();
  return (
    find(trimmed) ??
    find(
      trimmed
        .replace(/^[«"“\s]+|[»"”\s]+$/g, '')
        .replace(/^(?:\.\.\.|…)\s*|\s*(?:\.\.\.|…)$/g, '')
        .trim(),
    )
  );
}

/** Problems of quotes not found in their source, in French (for one repair round). */
export function missingQuotes(sources: readonly string[], quotes: readonly string[]): string[] {
  return quotes
    .filter((q) => !sources.some((s) => exactSpan(s, q) !== null))
    .map(
      (q) =>
        `la citation « ${q.slice(0, 160)} » ne se trouve pas telle quelle dans le message : recopie un extrait exact, caractère pour caractère`,
    );
}

/** Words a reply to a customer never holds (regles-brouillons.md § Le ton, pour un client). */
export const INTERNAL_WORDS = [
  /\bJAL-\d+/i,
  /\bG-\d{2}\b/,
  /\bD-\d{4}\b/,
  /\bbacklog\b/i,
  /\bMoSCoW\b/i,
  /\bMust\b/,
  /\bShould\b/,
  /\bRICE\b/,
  /\bARR\b/,
  /\bpriorité\s*[1-4]\b/i,
  /\bgroupe de demandes\b/i,
  /\broadmap\b/i,
];

const MONTHS =
  /\b(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)\b/i;

/** Dates or promises a reply to a customer never holds. */
export function promiseProblems(body: string): string[] {
  const problems: string[] = [];
  if (MONTHS.test(body)) problems.push('le texte cite un mois : aucune date dans une réponse');
  if (/\b\d{1,2}\/\d{1,2}\b/.test(body))
    problems.push('le texte cite une date (jj/mm) : aucune date dans une réponse');
  if (
    /\b(T[1-4]|trimestre|semaine prochaine|d’ici|d'ici|dès lundi|prochaine version)\b/i.test(body)
  )
    problems.push('le texte annonce une échéance : aucune date ni promesse');
  return problems;
}

/** Problems of a text meant for a customer: internal words, dates, promises. */
export function customerTextProblems(body: string): string[] {
  const problems = INTERNAL_WORDS.filter((re) => re.test(body)).map(
    (re) => `le texte contient un mot interne (${re.source.replaceAll('\\b', '')}) : à retirer`,
  );
  return [...problems, ...promiseProblems(body)];
}
