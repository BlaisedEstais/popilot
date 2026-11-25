/**
 * Whether the feedbacks a copilot answer cites come from the organisations it names. In a sentence
 * that names one or more organisations of the data (accounts or prospects), every feedback cited
 * must come from one of them; a sentence that names none is not checked.
 * Found on 20/11/2026 in an answer recorded for the demo: « Solvane menace aussi de partir, avec
 * 117 504 € d'ARR et un renouvellement le 31/01/2027 [FB-0152] », where FB-0152 is a ticket of
 * Groupe Ardanel (Solvane's note is FB-0151). The id existed and had been read by a tool, the
 * figures were in the data: every other check passed.
 * An organisation is named by its full name, by its name without the words that say what kind of
 * organisation it is (« Solvane » for « Solvane Industries », « Ardanel » for « Groupe Ardanel »),
 * or by a word of that core that no other organisation shares (4 letters or more, capitalized,
 * neither a number nor a month nor a day). A guard against a feedback cited for the wrong
 * customer, not a reader: a sentence about a customer that does not name it is not checked. Pure.
 */
import { z } from 'zod';
import type { ToolIndex } from './context.ts';

/** A feedback cited in a sentence that names organisations, from none of them. */
export const MisattributionSchema = z.object({
  /** The feedback (`FB-0152`). */
  id: z.string(),
  /** Its organisation (« Groupe Ardanel »), or null for a feedback without account nor prospect. */
  org: z.string().nullable(),
  /** The organisations the sentence names. */
  named: z.array(z.string()),
  /** The sentence. */
  sentence: z.string(),
  /** Why, in a few words: « FB-0152 vient de Groupe Ardanel ». */
  reason: z.string(),
});

/** What the attribution check found in an answer. */
export const AttributionChecksSchema = z.object({
  /** Feedbacks checked: cited in a sentence that names organisations (once per sentence). */
  checked: z.number().int(),
  /** The ones from another organisation, each once (its first sentence). */
  misattributed: z.array(MisattributionSchema),
});

export type Misattribution = z.infer<typeof MisattributionSchema>;
export type AttributionChecks = z.infer<typeof AttributionChecksSchema>;

const ID = String.raw`(?:FB-\d{4,}|N-\d{3,}|JAL-\d+|US-\d{3,})`;

/** Citation groups right after the end of a sentence, for an id pattern: ` [FB-0042] [N-003, FB-0043]`. */
function trailingCitations(id: string): RegExp {
  return new RegExp(String.raw`^(?:\s*\[${id}(?:\s*[,;]\s*${id})*\])+`);
}
/** The V1's (feedbacks, needs, items, stories). */
const TRAILING_CITATIONS = trailingCitations(ID);
/** What can start a sentence, after a space: a capital, a digit, a quote, bold, a dash. */
const SENTENCE_START = /^\s+(?:[\p{Lu}\d«“"(]|\*\*|[-–•]\s)/u;
/** The feedbacks cited in a text. */
const FEEDBACK_ID = /\bFB-\d{4,}\b/g;
/** Words whose period does not end a sentence. */
const ABBREVIATIONS = new Set([
  'M',
  'MM',
  'Mme',
  'Mmes',
  'Mlle',
  'Dr',
  'env',
  'cf',
  'p',
  'ex',
  'vol',
]);

/** True when the period at `at` closes an abbreviation (« env. », « M. »). */
function isAbbreviation(line: string, at: number): boolean {
  const word = /(\p{L}+)$/u.exec(line.slice(0, at))?.[1] ?? '';
  return ABBREVIATIONS.has(word);
}

/**
 * The end of a sentence whose last mark is at `at` (`.`, `!`, `?`, `…`, or the `»` that closes a
 * quote ending with one of them): after the marks that close it (`**`, `)`) and the citations that
 * follow it, when what comes next starts a sentence (or the line ends). -1 when it goes on.
 */
function sentenceEnd(line: string, at: number, trailing: RegExp): number {
  let end = at + 1;
  while (end < line.length && /[.!?…*_)]/.test(line[end] ?? '')) end += 1;
  end += trailing.exec(line.slice(end))?.[0].length ?? 0;
  const after = line.slice(end);
  return after.trim() === '' || SENTENCE_START.test(after) ? end : -1;
}

/**
 * The sentences of a text: each line apart (a paragraph, a list item), cut after `.`, `!`, `?`
 * or `…` outside quotes (« … », “ … ”), when what follows starts a sentence. Citations written
 * after the period (`… partir. [FB-0151]`) stay with their sentence; a period in a number
 * (« v2.0.1 », « 1,5 ») or after an abbreviation (« env. ») does not cut.
 */
export function sentencesOf(text: string, idPattern?: string): string[] {
  const trailing = idPattern === undefined ? TRAILING_CITATIONS : trailingCitations(idPattern);
  const out: string[] = [];
  for (const line of text.split('\n')) {
    let depth = 0;
    let start = 0;
    for (let i = 0; i < line.length; i += 1) {
      const c = line[i] ?? '';
      let end = -1;
      if (c === '«' || c === '“') depth += 1;
      else if ((c === '»' || c === '”') && depth > 0) {
        depth -= 1;
        // A quote that ends a sentence: « … n'a rien changé. » [FB-0151] Le client…
        if (depth === 0 && /[.!?…]\s*$/.test(line.slice(start, i)))
          end = sentenceEnd(line, i, trailing);
      } else if (depth === 0 && /[.!?…]/.test(c) && !(c === '.' && isAbbreviation(line, i)))
        end = sentenceEnd(line, i, trailing);
      if (end > 0) {
        out.push(line.slice(start, end));
        start = end;
        i = end - 1;
      }
    }
    out.push(line.slice(start));
  }
  return out.map((s) => s.trim()).filter((s) => s !== '');
}

/**
 * Words that say what kind of organisation it is (« Groupe », « Industries », « Studio »), and
 * capitalized words that often start a sentence (numbers, months, days): never a name alone.
 */
const GENERIC_WORDS = new Set(
  [
    'agence',
    'architectes',
    'association',
    'assurances',
    'atelier',
    'ateliers',
    'bde',
    'bureau',
    'cabinet',
    'centre',
    'charpente',
    'clinique',
    'club',
    'com',
    'communauté',
    'compagnie',
    'conseil',
    'coopérative',
    'design',
    'électricité',
    'entreprise',
    'événements',
    'fondation',
    'formation',
    'géomètres-experts',
    'groupe',
    'imprimerie',
    'industrie',
    'industries',
    'ingénierie',
    'institut',
    'jardins',
    'logistique',
    'maintenance',
    'maison',
    'menuiseries',
    'métropole',
    'mutuelle',
    'paysages',
    'process',
    'productions',
    'réceptions',
    'rénovation',
    'retail',
    'rh',
    'rp',
    'rugby',
    'santé',
    'services',
    'société',
    'studio',
    'syndic',
    'ville',
    // Numbers, months and days, capitalized at the start of a sentence (« Trois comptes… »).
    'deux',
    'trois',
    'quatre',
    'cinq',
    'six',
    'sept',
    'huit',
    'neuf',
    'dix',
    'onze',
    'douze',
    'vingt',
    'cent',
    'mille',
    'janvier',
    'février',
    'mars',
    'avril',
    'mai',
    'juin',
    'juillet',
    'août',
    'septembre',
    'octobre',
    'novembre',
    'décembre',
    'lundi',
    'mardi',
    'mercredi',
    'jeudi',
    'vendredi',
    'samedi',
    'dimanche',
  ].map((w) => w.normalize('NFC')),
);
/** Small words at the edges of a name (« Ville de », « Les Jardins de »). */
const FUNCTION_WORDS = new Set(['de', 'des', 'du', 'la', 'le', 'les', 'et', '&', "l'", "d'"]);

/** The text as it is compared: NFC, one kind of apostrophe, plain spaces. */
function normalized(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[’ʼ‘`´]/g, "'")
    .replace(/[   ]/g, ' ');
}

function lower(word: string): string {
  return word.toLocaleLowerCase('fr-FR');
}

/** True for a word that can be left out at the edge of a name. */
function edgeWord(word: string): boolean {
  const w = lower(word);
  return GENERIC_WORDS.has(w) || FUNCTION_WORDS.has(w) || !/^\p{Lu}/u.test(word);
}

/** The name without the kind of organisation nor the small words at its edges. */
function coreOf(words: readonly string[]): string[] {
  let from = 0;
  let to = words.length;
  while (from < to && edgeWord(words[from] ?? '')) from += 1;
  while (to > from && edgeWord(words[to - 1] ?? '')) to -= 1;
  return words.slice(from, to);
}

/** An organisation of the data, with the ways a sentence may name it. */
export interface NamedOrg {
  id: string;
  name: string;
  /** Full name, core, and the words of the core that no other organisation shares. */
  aliases: string[];
  /** Each alias as a whole word (not inside a longer one), case kept. */
  patterns: RegExp[];
}

const cache = new WeakMap<object, NamedOrg[]>();

/** The organisations of the data (accounts, then prospects) and their aliases. */
export function namedOrgs(index: ToolIndex): NamedOrg[] {
  const key = index.data.workspace;
  return namedOrgsOf(key, [
    ...index.data.workspace.accounts.map((a) => ({ id: a.id, name: a.name })),
    ...index.data.workspace.prospects.map((p) => ({ id: p.id, name: p.name })),
  ]);
}

/**
 * Organisations (accounts, then prospects: the first one wins a shared name) and their aliases,
 * computed once per `key` (an object that lives as long as the list: the workspace, a module).
 */
export function namedOrgsOf(
  key: object,
  list: ReadonlyArray<{ id: string; name: string }>,
): NamedOrg[] {
  const cached = cache.get(key);
  if (cached) return cached;
  const orgs = list.map((o) => ({
    ...o,
    words: normalized(o.name).split(/\s+/).filter(Boolean),
  }));
  // A word or a core used by two organisations names neither.
  const users = new Map<string, Set<string>>();
  const use = (text: string, id: string) => {
    const k = lower(text);
    users.set(k, (users.get(k) ?? new Set()).add(id));
  };
  for (const o of orgs) {
    for (const w of o.words) use(w, o.id);
    use(coreOf(o.words).join(' '), o.id);
  }
  const unique = (text: string) => (users.get(lower(text))?.size ?? 0) === 1;
  const named = orgs.map((o) => {
    const core = coreOf(o.words);
    const coreText = core.join(' ');
    const aliases = new Set([o.words.join(' ')]);
    if (
      coreText !== '' &&
      unique(coreText) &&
      !(core.length === 1 && GENERIC_WORDS.has(lower(coreText)))
    )
      aliases.add(coreText);
    for (const w of core)
      if (
        unique(w) &&
        /^\p{Lu}/u.test(w) &&
        (w.match(/\p{L}/gu)?.length ?? 0) >= 4 &&
        !GENERIC_WORDS.has(lower(w))
      )
        aliases.add(w);
    const list = [...aliases];
    return { id: o.id, name: o.name, aliases: list, patterns: list.map(wholeWord) };
  });
  cache.set(key, named);
  return named;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `alias` as a whole: not inside a longer word (« Ardanel », « d'Ardanel », not « Ardanelle »). */
function wholeWord(alias: string): RegExp {
  return new RegExp(String.raw`(?<![\p{L}\p{N}])${escapeRegex(alias)}(?![\p{L}\p{N}])`, 'u');
}

/** The organisations a sentence names. */
export function orgsNamedIn(sentence: string, orgs: readonly NamedOrg[]): NamedOrg[] {
  const text = normalized(sentence);
  return orgs.filter((o) => o.patterns.some((p) => p.test(text)));
}

/** Checks, sentence by sentence, that the feedbacks cited come from the organisations named. */
export function checkAttributions(answer: string, index: ToolIndex): AttributionChecks {
  return checkAttributionsWith(answer, {
    orgs: namedOrgs(index),
    citedIn: (sentence) => sentence.match(FEEDBACK_ID) ?? [],
    orgOf: (id) => {
      const feedback = index.feedbackById.get(id);
      return feedback ? (feedback.accountId ?? feedback.prospectId) : undefined;
    },
  });
}

/** What the attribution check needs to know about a set of data (the V1's, or POpilot's V2). */
export interface AttributionSource {
  /** The organisations a sentence may name (`namedOrgsOf`). */
  readonly orgs: readonly NamedOrg[];
  /** The ids a sentence cites whose organisation is checked (feedbacks, requests, sources). */
  citedIn(sentence: string): readonly string[];
  /** The organisation of a cited id: its id, null for none, undefined for an unknown id. */
  orgOf(id: string): string | null | undefined;
  /** The id pattern of the citations (cuts the sentences after `… partir. [D-0127]`). */
  readonly idPattern?: string;
}

/** Checks, sentence by sentence, that the ids cited come from the organisations named. */
export function checkAttributionsWith(
  answer: string,
  source: AttributionSource,
): AttributionChecks {
  const orgs = source.orgs;
  const nameOf = new Map(orgs.map((o) => [o.id, o.name]));
  let checked = 0;
  const misattributed: Misattribution[] = [];
  for (const sentence of sentencesOf(answer, source.idPattern)) {
    const ids = [...new Set(source.citedIn(sentence))];
    if (ids.length === 0) continue;
    const named = orgsNamedIn(sentence, orgs);
    if (named.length === 0) continue;
    const namedIds = new Set(named.map((o) => o.id));
    for (const id of ids) {
      const orgId = source.orgOf(id);
      if (orgId === undefined) continue; // An unknown id: the citation check says so.
      checked += 1;
      if (orgId !== null && namedIds.has(orgId)) continue;
      if (misattributed.some((m) => m.id === id)) continue;
      const org = orgId === null ? null : (nameOf.get(orgId) ?? orgId);
      misattributed.push({
        id,
        org,
        named: named.map((o) => o.name),
        sentence,
        reason: org ? `${id} vient de ${org}` : `${id} ne vient d’aucun compte ni prospect`,
      });
    }
  }
  return { checked, misattributed };
}
