/**
 * Does a scenario test what it says? A Gherkin scenario is one example, one path. Checked by code
 * since 20/11/2026, after the jury review (§ 3.5) found in US-003 an error scenario
 * (« Déplacement non enregistré ») whose Given provoked no failure, whose Then said the bar was
 * saved, and whose failure hid in « Mais si le changement n’est pas enregistré, un message
 * l’indique ». Three faults:
 * - a conditional branch inside a step (« Mais si… », « sinon », « en cas d’échec ») : the other
 *   path belongs to another scenario;
 * - an error scenario whose Given and When provoke no failure, or whose Then (conditional steps
 *   set aside) only describes the happy path: no message, refusal, kept data, retry…;
 * - an edge case that starts from the same situation and the same action as a nominal scenario
 *   (its limit is not posed).
 * Word lists, so a heuristic, tuned on the stories of the repository (Boussole's and a generic
 * prompt's): it misses a failure told without any of its words, and it says which scenario and
 * which step when it fires. Pure.
 */
import type { GherkinScenario } from '../story.ts';
import { effectiveRoles } from './gherkin.ts';

/** What is wrong with one scenario. */
export interface MeaningProblem {
  /** Index of the scenario. */
  scenario: number;
  /** Index of the step, for a branch; null otherwise. */
  step: number | null;
  /** The fault. */
  kind: 'branch' | 'no-failure' | 'happy-then' | 'edge-copy';
  /** The conditional word (branch), or the index of the nominal scenario copied (edge-copy). */
  detail: string;
}

/** A text without its quoted parts: a message quoted in a step may hold a « si ». */
export function withoutQuotes(text: string): string {
  return text.replace(/«[^»]*»|“[^”]*”|"[^"]*"/gu, ' ');
}

const NOT_LETTER_BEFORE = '(?<![\\p{L}\\p{N}])';
const NOT_LETTER_AFTER = '(?![\\p{L}\\p{N}])';

/**
 * Words that open a conditional branch. « s’il », « en cas d’… » and « à défaut d’… » are glued
 * to the next word by their apostrophe.
 */
const BRANCH = new RegExp(
  `${NOT_LETTER_BEFORE}(?:(?:si|sinon|au cas où|dans le cas où|en cas de|à défaut de|le cas échéant|selon que|suivant que)${NOT_LETTER_AFTER}|s['’]ils?${NOT_LETTER_AFTER}|(?:en cas|à défaut) d['’](?=\\p{L}))`,
  'giu',
);

/** « même si » (a concession), « comme si », « vérifier si » (an indirect question): no branch. */
const NOT_A_BRANCH_BEFORE =
  /(?:^|[^\p{L}])(?:même|comme|vérifie|vérifient|vérifier|savoir|sait|savent|indique|indiquent|indiquer|demande|demandent|demander|précise|précisent|préciser)\s+$/iu;

/** The conditional word of a step (outside quotes), or null. */
export function branchWordIn(text: string): string | null {
  const plain = withoutQuotes(text);
  for (const match of plain.matchAll(BRANCH)) {
    const word = match[0];
    // « SI » in capitals is the information system (« le SI du client »), not « if ».
    if (word === 'SI') continue;
    if (/^si$/iu.test(word)) {
      if (NOT_A_BRANCH_BEFORE.test(plain.slice(0, match.index))) continue;
      if (/^\s+bien\s+que/iu.test(plain.slice(match.index + word.length))) continue;
    }
    return word.toLowerCase();
  }
  return null;
}

/** A matcher of words starting with one of the prefixes, or equal to one of the words. */
function lexicon(prefixes: readonly string[], words: readonly string[]): RegExp {
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const byLength = (list: readonly string[]) => [...list].sort((a, b) => b.length - a.length);
  return new RegExp(
    `${NOT_LETTER_BEFORE}(?:(?:${byLength(prefixes).map(esc).join('|')})|(?:${byLength(words).map(esc).join('|')})${NOT_LETTER_AFTER}|n['’](?=\\p{L}))`,
    'iu',
  );
}

/** Words of a failure, a lack or a limit crossed: what an error scenario provokes. */
const FAILURE = lexicon(
  [
    'échou',
    'échec',
    'erreur',
    'erroné',
    'refus',
    'rejet',
    'rejett',
    'panne',
    'plant',
    'crash',
    'bug',
    'bogue',
    'coupure',
    'interromp',
    'interruption',
    'perte',
    'perdu',
    'perdr',
    'indisponib',
    'inaccessib',
    'injoignab',
    'déconnect',
    'expir',
    'invalid',
    'incorrect',
    'incomplet',
    'corromp',
    'manquant',
    'introuvab',
    'inexistant',
    'dépass',
    'satur',
    'surcharg',
    'conflit',
    'concurren',
    'simultan',
    'verrouill',
    'bloqu',
    'interdi',
    'révoqu',
    'supprim',
    'désactiv',
    'timeout',
    'ralenti',
    'quota',
    'doublon',
    'dupliqu',
    'impossib',
    'empêch',
    'instab',
    'absent',
    'aucun',
  ],
  [
    'ne',
    'pas',
    'non',
    'sans',
    'rien',
    'jamais',
    'trop',
    'faux',
    'fausse',
    'vide',
    'vides',
    'hors',
    'au-delà',
    'gel',
    'gèle',
    'fige',
    'figé',
    'figée',
    'figés',
    'figées',
    'lent',
    'lente',
    'lents',
    'lentes',
    'coupé',
    'coupée',
    'coupés',
    'coupées',
    'perd',
    'perdent',
    'manque',
    'manquent',
    'mauvais',
    'mauvaise',
    'faible',
    'limite',
    'limites',
    'délai',
    'délais',
    'retiré',
    'retirée',
    'retirés',
    'retirées',
  ],
);

/**
 * Words of what the user sees when it fails: a message, a refusal, data kept or put back, a
 * degraded mode, a retry, a negation (« aucune donnée n’est perdue »). « reste » is left out on
 * purpose: « la barre reste à la nouvelle date » is the happy path.
 */
const FAILURE_OUTCOME = lexicon(
  [
    'messag',
    'alert',
    'avert',
    'notif',
    'signal',
    'indiqu',
    'inform',
    'prévien',
    'prévenu',
    'expliqu',
    'bandeau',
    'propos',
    'invit',
    'demand',
    'refus',
    'rejet',
    'rejett',
    'bloqu',
    'empêch',
    'interdi',
    'annul',
    'revien',
    'reven',
    'restaur',
    'rétabl',
    'conserv',
    'gard',
    'intact',
    'inchang',
    'préserv',
    'sauvegard',
    'erreur',
    'échec',
    'échou',
    'dégrad',
    'attent',
    'réessa',
    'relanc',
    'reprend',
    'repris',
    'synchronis',
    'local',
    'brouillon',
    'redirig',
    'déconnect',
    'reconnect',
    'expir',
    'invalid',
    'aucun',
  ],
  ['ne', 'pas', 'non', 'sans', 'rien', 'jamais', 'retour', 'retours', 'hors', 'lecture seule'],
);

/** True when one of the texts names a failure (what an error scenario provokes). */
export function posesFailure(texts: readonly string[]): boolean {
  return texts.some((t) => FAILURE.test(withoutQuotes(t)));
}

/** True when one of the texts says what the user sees when it fails (a quoted message counts). */
export function saysFailureOutcome(texts: readonly string[]): boolean {
  return texts.some((t) => /«[^»]+»/u.test(t) || FAILURE_OUTCOME.test(withoutQuotes(t)));
}

/** Words that tell nothing about the situation (articles, pronouns, auxiliaries). */
const STOPWORDS = new Set([
  'les',
  'des',
  'une',
  'aux',
  'que',
  'qui',
  'dont',
  'quoi',
  'dans',
  'sur',
  'sous',
  'par',
  'pour',
  'avec',
  'cet',
  'cette',
  'ces',
  'son',
  'ses',
  'leur',
  'leurs',
  'mon',
  'mes',
  'ils',
  'elle',
  'elles',
  'lui',
  'eux',
  'est',
  'sont',
  'ont',
  'été',
  'être',
  'avoir',
  'tout',
  'tous',
  'toute',
  'toutes',
  'très',
  'déjà',
  'encore',
  'puis',
  'alors',
  'quand',
  'lorsque',
]);

/** The words of a text that describe a situation (three letters or more, or a figure). */
export function contentWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => (w.length >= 3 || /\d/.test(w)) && !STOPWORDS.has(w)),
  );
}

/** The texts of a scenario before its outcome (Given, When, and the « Et » or « Mais » after them). */
function setupTexts(scenario: GherkinScenario): string[] {
  const roles = effectiveRoles(scenario.steps);
  return scenario.steps.filter((_, i) => roles[i] !== 'then').map((s) => s.text);
}

/** Every fault of the scenarios, in order (none for scenarios that say what they test). */
export function scenarioMeaningProblems(scenarios: readonly GherkinScenario[]): MeaningProblem[] {
  const problems: MeaningProblem[] = [];
  const nominalSetups = scenarios.flatMap((s, i) =>
    s.kind === 'nominal' ? [{ index: i, words: contentWords(setupTexts(s).join(' ')) }] : [],
  );
  scenarios.forEach((scenario, i) => {
    const roles = effectiveRoles(scenario.steps);
    const branchSteps = new Set<number>();
    scenario.steps.forEach((step, s) => {
      const word = branchWordIn(step.text);
      if (word === null) return;
      branchSteps.add(s);
      problems.push({ scenario: i, step: s, kind: 'branch', detail: word });
    });
    if (scenario.kind === 'error') {
      if (!posesFailure(setupTexts(scenario)))
        problems.push({ scenario: i, step: null, kind: 'no-failure', detail: '' });
      const outcome = scenario.steps.filter((_, s) => roles[s] === 'then' && !branchSteps.has(s));
      if (outcome.length > 0 && !saysFailureOutcome(outcome.map((st) => st.text)))
        problems.push({ scenario: i, step: null, kind: 'happy-then', detail: '' });
    }
    if (scenario.kind === 'edge') {
      const words = contentWords(setupTexts(scenario).join(' '));
      const copied = nominalSetups.find(
        (n) => words.size > 0 && [...words].every((w) => n.words.has(w)),
      );
      if (copied)
        problems.push({ scenario: i, step: null, kind: 'edge-copy', detail: String(copied.index) });
    }
  });
  return problems;
}
