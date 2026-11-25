/**
 * The deterministic checks of a user story: what code can verify without judgment (Gherkin
 * structure, scenarios that test what they say, vague words, points on the scale, anchors that
 * exist and agree with the estimate, exact quotes, known persona, figures traced to the sources,
 * backlog items that exist). Run on the draft (their problems go to the revision), on the final
 * story, and live while the PO edits. Pure: the browser and the server agree on every verdict.
 */
import { STORY_POINTS } from '../common.ts';
import type { UserStory } from '../story.ts';
import type { BacklogItem, Persona } from '../workspace.ts';
import { effectiveRoles, formatStep } from './gherkin.ts';
import { isExactQuote } from './input.ts';
import { scenarioMeaningProblems } from './meaning.ts';
import { extractNumbers, unknownNumbers } from './numbers.ts';

/** Identifiers of the checks, in display order. */
export const STORY_CHECK_IDS = [
  'persona',
  'sentence',
  'scenario-count',
  'scenario-structure',
  'step-order',
  'single-action',
  'scenario-meaning',
  'vague-words',
  'declarative',
  'edge-cases',
  'points',
  'anchors',
  'anchor-coherence',
  'split',
  'split-sum',
  'evidence-present',
  'evidence-exact',
  'references',
  'backlog-refs',
  'context-figures',
  'proposed-thresholds',
  'title',
] as const;
export type StoryCheckId = (typeof STORY_CHECK_IDS)[number];

/** The result of one check. */
export interface StoryCheck {
  /** Which check. */
  id: StoryCheckId;
  /** What it verifies, in French. */
  label: string;
  /** `error`: the story is wrong or untestable; `warning`: to look at. */
  severity: 'error' | 'warning';
  /** True when the story passes. */
  ok: boolean;
  /** What is wrong, one line each (empty when ok). */
  details: string[];
}

/** What the checks need besides the story. */
export interface StoryCheckContext {
  /** Personas of the workspace. */
  personas: readonly Pick<Persona, 'id'>[];
  /** Backlog of the workspace (reference stories and their points). */
  backlog: readonly Pick<BacklogItem, 'id' | 'isReference' | 'storyPoints'>[];
  /** Texts of the feedbacks, to check the quotes (server side), or null to skip that check. */
  feedbackTexts: ReadonlyMap<string, string> | null;
}

const LABELS: Record<StoryCheckId, string> = {
  persona: 'Persona du workspace',
  sentence: 'Phrase « En tant que… je veux… afin de… » complète',
  'scenario-count': 'Au moins deux scénarios',
  'scenario-structure': 'Chaque scénario a un Étant donné, un Quand et un Alors',
  'step-order': 'Étapes dans l’ordre Étant donné → Quand → Alors',
  'single-action': 'Une seule action (Quand) par scénario',
  'scenario-meaning':
    'Scénarios qui testent ce qu’ils disent (échec posé avant l’Alors, pas de « Mais si… »)',
  'vague-words': 'Pas de mot vague sans critère mesurable',
  declarative: 'Scénarios déclaratifs (ni clics ni boutons)',
  'edge-cases': 'Au moins un cas limite ou d’erreur',
  points: 'Points sur l’échelle 1, 2, 3, 5, 8, 13',
  anchors: 'Comparée à au moins deux stories de référence',
  'anchor-coherence': 'Points cohérents avec les comparaisons',
  split: 'Découpage proposé à partir de 13 points',
  'split-sum': 'Tranches qui totalisent l’estimation (à 25 % près)',
  'evidence-present': 'Fondée sur des retours clients',
  'evidence-exact': 'Citations exactes de leurs retours',
  references: 'Références [FB-…] présentes dans les preuves',
  'backlog-refs': 'Items du backlog cités existants',
  'context-figures': 'Chiffres du contexte présents dans les sources',
  'proposed-thresholds': 'Seuils proposés soumis à l’équipe',
  title: 'Titre court (80 caractères au plus)',
};

const SEVERITY: Record<StoryCheckId, 'error' | 'warning'> = {
  persona: 'error',
  sentence: 'error',
  'scenario-count': 'error',
  'scenario-structure': 'error',
  'step-order': 'warning',
  'single-action': 'warning',
  'scenario-meaning': 'error',
  'vague-words': 'warning',
  declarative: 'warning',
  'edge-cases': 'warning',
  points: 'error',
  anchors: 'error',
  'anchor-coherence': 'error',
  split: 'error',
  'split-sum': 'warning',
  'evidence-present': 'warning',
  'evidence-exact': 'error',
  references: 'error',
  'backlog-refs': 'error',
  'context-figures': 'error',
  'proposed-thresholds': 'warning',
  title: 'warning',
};

/** Words that promise a quality without a measurable criterion. */
export const VAGUE_WORDS = [
  'rapide',
  'rapides',
  'rapidement',
  'vite',
  'lent',
  'lente',
  'lents',
  'lentes',
  'lentement',
  'simple',
  'simples',
  'simplement',
  'facile',
  'faciles',
  'facilement',
  'intuitif',
  'intuitive',
  'intuitifs',
  'intuitives',
  'intuitivement',
  'convivial',
  'conviviale',
  'ergonomique',
  'fluide',
  'fluides',
  'fluidement',
  'fluidité',
  'performant',
  'performante',
  'performants',
  'performantes',
  'efficace',
  'efficaces',
  'efficacement',
  'optimal',
  'optimale',
  'optimisé',
  'optimisée',
  'robuste',
  'moderne',
  'agréable',
  'clair',
  'claire',
  'clairs',
  'claires',
  'clairement',
  'lisible',
  'lisibles',
  'correct',
  'correcte',
  'correctement',
  'normalement',
  'acceptable',
  'raisonnable',
  'suffisant',
  'suffisante',
  'suffisamment',
  'approprié',
  'appropriée',
  'adapté',
  'adaptée',
  'instantané',
  'instantanée',
  'instantanément',
  'immédiat',
  'immédiate',
  'immédiatement',
  'beaucoup',
  'peu',
  'quelques',
  'plusieurs',
  'etc.',
  'et/ou',
  'si possible',
  'au besoin',
  'dans les meilleurs délais',
  'user-friendly',
] as const;

/** Words of an interface detail, out of place in a declarative scenario. */
export const UI_WORDS = [
  'clique',
  'cliquer',
  'cliqué',
  'cliquant',
  'clic',
  'clics',
  'double-clic',
  'bouton',
  'boutons',
  'survole',
  'survoler',
  'menu déroulant',
  'case à cocher',
] as const;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** A matcher of whole words or phrases (letters and digits around do not count as a match). */
function wordMatcher(words: readonly string[]): RegExp {
  const alternatives = [...words].sort((a, b) => b.length - a.length).map(escapeRegExp);
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
}

const VAGUE = wordMatcher(VAGUE_WORDS);
const UI = wordMatcher(UI_WORDS);

/** The vague words of a text (lowercase, each once). */
export function vagueWordsIn(text: string): string[] {
  return [...new Set([...text.matchAll(VAGUE)].map((m) => m[0].toLowerCase()))];
}

/** The interface words of a text (lowercase, each once). */
export function uiWordsIn(text: string): string[] {
  return [...new Set([...text.matchAll(UI)].map((m) => m[0].toLowerCase()))];
}

/** True when a text holds a figure (a measurable criterion). */
function hasNumber(text: string): boolean {
  return /\d/.test(text);
}

/** `JAL-…` ids mentioned anywhere in the texts. */
export function backlogIdsIn(texts: readonly string[]): string[] {
  return [...new Set(texts.flatMap((t) => [...t.matchAll(/\bJAL-\d+\b/g)].map((m) => m[0])))];
}

/** `FB-…` ids cited in a text. */
export function feedbackRefsIn(text: string): string[] {
  return [...new Set([...text.matchAll(/\bFB-\d{4,}\b/g)].map((m) => m[0]))];
}

/** Every free text of a story where a backlog id may be cited. */
function storyTexts(story: UserStory): string[] {
  return [
    story.title,
    story.asA,
    story.iWant,
    story.soThat,
    story.situation,
    story.context,
    ...story.rules,
    ...story.edgeCases,
    ...story.outOfScope,
    ...story.dependencies,
    ...story.openQuestions,
    story.estimation.rationale,
    ...story.estimation.anchors.map((a) => a.rationale),
    ...story.estimation.complexityFactors,
    ...(story.split
      ? [
          story.split.reason,
          ...story.split.stories.flatMap((s) => [s.title, s.asA, s.iWant, s.soThat, s.scope]),
        ]
      : []),
  ];
}

const TEMPLATE_WORDS: Array<[keyof Pick<UserStory, 'asA' | 'iWant' | 'soThat'>, RegExp]> = [
  ['asA', /^en tant qu(?:e\s|['’])/iu],
  ['iWant', /^je (?:veux|voudrais|souhaite)\b/iu],
  ['soThat', /^(?:afin (?:de|d['’])|pour que|pour)\b/iu],
];

/** Runs every check on a story. */
export function validateStory(story: UserStory, ctx: StoryCheckContext): StoryCheck[] {
  const results = new Map<StoryCheckId, string[]>();
  const fail = (id: StoryCheckId, detail: string) => {
    const list = results.get(id) ?? [];
    list.push(detail);
    results.set(id, list);
  };
  const scenarioName = (i: number) =>
    `scénario ${i + 1} (« ${story.acceptanceCriteria[i]?.title ?? ''} »)`;

  // Persona and story sentence.
  if (!ctx.personas.some((p) => p.id === story.personaId))
    fail('persona', `persona inconnu : ${story.personaId}`);
  for (const [field, words] of TEMPLATE_WORDS) {
    const value = story[field].trim();
    const part = { asA: 'En tant que', iWant: 'je veux', soThat: 'afin de' }[field];
    if (value === '') fail('sentence', `« ${part}… » est vide`);
    else if (words.test(value))
      fail('sentence', `« ${value.slice(0, 40)}… » répète les mots du gabarit`);
  }

  // Gherkin.
  const scenarios = story.acceptanceCriteria;
  if (scenarios.length < 2)
    fail('scenario-count', `${scenarios.length} scénario(s), il en faut au moins deux`);
  scenarios.forEach((scenario, i) => {
    const roles = effectiveRoles(scenario.steps);
    const has = (role: 'given' | 'when' | 'then') => roles.includes(role);
    const missing = [
      has('given') ? null : 'Étant donné',
      has('when') ? null : 'Quand',
      has('then') ? null : 'Alors',
    ].filter((m): m is string => m !== null);
    if (missing.length > 0)
      fail('scenario-structure', `${scenarioName(i)} : manque ${missing.join(', ')}`);
    if (roles[0] === null)
      fail('step-order', `${scenarioName(i)} : commence par « ${scenario.steps[0]?.keyword} »`);
    const order: ReadonlyArray<string> = ['given', 'when', 'then'];
    for (let s = 1; s < roles.length; s += 1) {
      const before = roles[s - 1];
      const now = roles[s];
      if (before && now && order.indexOf(now) < order.indexOf(before)) {
        fail(
          'step-order',
          `${scenarioName(i)} : « ${formatStep(scenario.steps[s] ?? { keyword: 'Et', text: '' })} » après un ${before === 'then' ? 'Alors' : 'Quand'}`,
        );
        break;
      }
    }
    // « Et » after « Quand » is a second action too: one action per scenario.
    const actions = roles.filter((r) => r === 'when').length;
    if (actions > 1) fail('single-action', `${scenarioName(i)} : ${actions} actions (Quand, Et…)`);
    scenario.steps.forEach((step, s) => {
      const vague = vagueWordsIn(step.text);
      if (vague.length > 0 && !hasNumber(step.text))
        fail('vague-words', `« ${vague.join('», «')} » dans ${scenarioName(i)}, étape ${s + 1}`);
      const ui = uiWordsIn(step.text);
      if (ui.length > 0)
        fail('declarative', `« ${ui.join('», «')} » dans ${scenarioName(i)}, étape ${s + 1}`);
    });
  });
  for (const rule of story.rules) {
    const vague = vagueWordsIn(rule);
    if (vague.length > 0 && !hasNumber(rule))
      fail('vague-words', `« ${vague.join('», «')} » dans la règle « ${rule.slice(0, 50)}… »`);
  }
  if (scenarios.length > 0 && !scenarios.some((s) => s.kind === 'edge' || s.kind === 'error'))
    fail('edge-cases', 'tous les scénarios sont nominaux');
  // Seen by the jury review (19/11, US-003): an error scenario that provoked nothing, said the bar
  // was saved, and hid the failure in « Mais si… ». A scenario is one path; its failure is posed
  // before the « Alors ».
  for (const p of scenarioMeaningProblems(scenarios)) {
    const name = scenarioName(p.scenario);
    if (p.kind === 'branch')
      fail(
        'scenario-meaning',
        `${name}, étape ${(p.step ?? 0) + 1} : « ${p.detail} » cache un autre chemin dans le scénario ; écrivez-le comme un scénario à part`,
      );
    else if (p.kind === 'no-failure')
      fail(
        'scenario-meaning',
        `${name} : scénario d’erreur dont ni l’Étant donné ni le Quand ne provoquent l’échec (panne, refus, donnée invalide…)`,
      );
    else if (p.kind === 'happy-then')
      fail(
        'scenario-meaning',
        `${name} : scénario d’erreur dont l’Alors décrit le chemin heureux ; dites ce que l’utilisateur constate quand ça échoue (message, refus, données conservées…)`,
      );
    else
      fail(
        'scenario-meaning',
        `${name} : cas limite qui part de la même situation et de la même action que le scénario ${Number(p.detail) + 1} ; posez la limite dans l’Étant donné ou le Quand`,
      );
  }

  // Estimate.
  const points = story.estimation.points;
  if (!(STORY_POINTS as readonly number[]).includes(points))
    fail('points', `${points} n’est pas sur l’échelle de Fibonacci de l’équipe`);
  const references = new Map(ctx.backlog.filter((b) => b.isReference).map((b) => [b.id, b]));
  const anchors = story.estimation.anchors;
  const distinct = new Set(anchors.map((a) => a.backlogId));
  if (distinct.size < 2)
    fail('anchors', `${distinct.size} story de référence comparée, il en faut au moins deux`);
  for (const anchor of anchors) {
    const ref = references.get(anchor.backlogId);
    if (!ref) {
      fail('anchors', `${anchor.backlogId} n’est pas une story de référence du backlog`);
      continue;
    }
    if (ref.storyPoints !== anchor.points)
      fail(
        'anchors',
        `${anchor.backlogId} vaut ${ref.storyPoints} points dans le backlog, pas ${anchor.points}`,
      );
    const refPoints = ref.storyPoints ?? anchor.points;
    if (anchor.comparison === 'larger' && !(points > refPoints))
      fail(
        'anchor-coherence',
        `plus grosse que ${anchor.backlogId} (${refPoints} points) mais estimée à ${points}`,
      );
    if (anchor.comparison === 'smaller' && !(points < refPoints))
      fail(
        'anchor-coherence',
        `plus petite que ${anchor.backlogId} (${refPoints} points) mais estimée à ${points}`,
      );
    if (anchor.comparison === 'similar' && points !== refPoints)
      fail(
        'anchor-coherence',
        `comparable à ${anchor.backlogId} (${refPoints} points) mais estimée à ${points}`,
      );
  }
  if (points >= 13) {
    if (!story.split) fail('split', `${points} points : un découpage est attendu`);
    else if (story.split.stories.some((s) => s.points > 8))
      fail('split', 'une tranche du découpage dépasse 8 points');
  }
  if (story.split && story.split.stories.length < 2)
    fail('split', 'un découpage a au moins deux tranches');
  // Seen twice, by the review and by the eval's judge (18-19/11): slices of 8 + 5 + 5 for a story
  // of 13 points. A gap may be justified; it must show first.
  if (story.split && story.split.stories.length >= 2) {
    const sum = story.split.stories.reduce((n, s) => n + s.points, 0);
    if (Math.abs(sum - points) > points * 0.25)
      fail('split-sum', `les tranches totalisent ${sum} points pour une estimation de ${points}`);
  }

  // Evidence and references.
  if (story.evidence.length === 0) fail('evidence-present', 'aucun verbatim client rattaché');
  if (ctx.feedbackTexts) {
    for (const ev of story.evidence) {
      const text = ctx.feedbackTexts.get(ev.feedbackId);
      if (text === undefined) fail('evidence-exact', `${ev.feedbackId} : retour introuvable`);
      else if (!isExactQuote(text, ev.quote))
        fail(
          'evidence-exact',
          `${ev.feedbackId} : la citation n’est pas une sous-chaîne exacte du retour`,
        );
    }
  }
  const cited = new Set(story.evidence.map((e) => e.feedbackId));
  for (const ref of feedbackRefsIn(story.context))
    if (!cited.has(ref))
      fail('references', `${ref} est cité dans le contexte mais absent des preuves`);
  scenarios.forEach((scenario, i) => {
    for (const ref of scenario.sourceFeedbackIds)
      if (!cited.has(ref)) fail('references', `${ref} (${scenarioName(i)}) est absent des preuves`);
  });
  const backlogIds = new Set(ctx.backlog.map((b) => b.id));
  for (const id of backlogIdsIn(storyTexts(story)))
    if (!backlogIds.has(id)) fail('backlog-refs', `${id} n’existe pas dans le backlog`);

  // Figures.
  const known = new Set(story.generation.knownNumbers);
  if (story.status !== 'sketch') {
    const invented = unknownNumbers(story.context, known);
    if (invented.length > 0)
      fail('context-figures', `chiffre(s) absent(s) des sources : ${invented.join(', ')}`);
  }
  const asked = new Set(extractNumbers(story.openQuestions.join(' ')));
  const proposed = new Set<string>();
  for (const scenario of scenarios)
    for (const step of scenario.steps)
      for (const n of unknownNumbers(step.text, known)) proposed.add(n);
  const unasked = [...proposed].filter((n) => !asked.has(n));
  if (unasked.length > 0)
    fail(
      'proposed-thresholds',
      `valeur(s) proposée(s) sans question pour l’équipe : ${unasked.join(', ')}`,
    );

  if (story.title.length > 80) fail('title', `${story.title.length} caractères`);

  return STORY_CHECK_IDS.map((id) => {
    const details = results.get(id) ?? [];
    return { id, label: LABELS[id], severity: SEVERITY[id], ok: details.length === 0, details };
  });
}

/** The failed checks as sentences (for the revision prompt and the repair try). */
export function checkProblems(
  checks: readonly StoryCheck[],
  ids?: readonly StoryCheckId[],
): string[] {
  return checks
    .filter((c) => !c.ok && (ids === undefined || ids.includes(c.id)))
    .flatMap((c) => c.details.map((d) => `${c.label} : ${d}`));
}

/** The numbers a scenario step proposes (absent from the sources), to show them « à valider ». */
export function proposedNumbers(text: string, knownNumbers: readonly string[]): string[] {
  return unknownNumbers(text, new Set(knownNumbers));
}
