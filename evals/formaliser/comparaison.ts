/**
 * The comparison of the phase 4d-2: Boussole's chain against a generic prompt, same model (Opus
 * 5.5), same raw material, on « test » items never used to tune the prompts, judged by pairs,
 * blind, in both orders, by two judges (Sonnet 5.5 and Opus 5.5). Protocol written before the
 * first paid call: `evals/formaliser/comparaison/protocole.md`. Pure parts (grid, orders,
 * statistics): `paires.ts`.
 *
 *   node evals/formaliser/comparaison.ts [--items JAL-124,JAL-140] [--plafond 3] [--essai-a-blanc] [--rapport]
 *
 * Every answer is saved as it arrives in `evals/formaliser/comparaison/<item>/` (a run that stops
 * resumes where it was, without paying twice); `--rapport` writes the report again from those
 * files, without any call; `--essai-a-blanc` prints the items, their inputs and the estimated
 * cost, without any call. Before each call, the ledger of the worktree is read: a call whose high
 * estimate does not fit under the ceiling is not made, and the run stops and says so.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MODELS } from '@popilot/ai/config.ts';
import {
  frenchDate,
  itemContext,
  workspaceContext,
} from '@popilot/ai/pipelines/formaliser/context.ts';
import { writeStory } from '@popilot/ai/pipelines/formaliser/pipeline.ts';
import { UNTRUSTED_DATA_RULE } from '@popilot/ai/prompt.ts';
import { type AiCallMeta, AiCallMetaSchema } from '@popilot/core/api.ts';
import type { Feedback } from '@popilot/core/feedback.ts';
import type { GroundTruth } from '@popilot/core/ground-truth.ts';
import { roundUsd } from '@popilot/core/ledger.ts';
import { CONFIDENCE_LABELS, SPLIT_PATTERN_LABELS } from '@popilot/core/stories/estimation.ts';
import { effectiveRoles, parseScenarios, renderScenarios } from '@popilot/core/stories/gherkin.ts';
import { buildStoryInput, type StoryData, type StoryInput } from '@popilot/core/stories/input.ts';
import { scenarioMeaningProblems } from '@popilot/core/stories/meaning.ts';
import { vagueWordsIn } from '@popilot/core/stories/validators.ts';
import { type GherkinScenario, type UserStory, UserStorySchema } from '@popilot/core/story.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { z } from 'zod';
import { createAiClientFromConfig } from '../../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../../src/node/env.ts';
import { loadOracle, type Oracle, oracleNeedId } from '../oracle.ts';
import { itemKey, splitItems } from '../split.ts';
import {
  agreement,
  combineOrders,
  PAIR_GRID,
  type PairOrder,
  type PairVerdict,
  PairVerdictSchema,
  QUESTION_LABELS,
  QUESTIONS,
  type QuestionId,
  type Side,
  sidesOf,
  signTest,
  tally,
  verdictProblems,
  wilson,
} from './paires.ts';

// ---------------------------------------------------------------------------------------------
// Items: the rule fixed before any story was written
// ---------------------------------------------------------------------------------------------

/** The storylines the block's prompts were tuned on (Gantt v2, SSO, client sharing). */
export const TUNING_NEEDS = ['GT-01', 'GT-02', 'GT-04'] as const;

/** A need is kept when it has at least this many verbatims in the « test » half. */
export const MIN_VERBATIMS = 3;

/** A test item of the comparison. */
export interface TestItem {
  /** Hidden need of the ground truth (`GT-07`). */
  gtId: string;
  /** Item to formalize: its backlog item, or the oracle's need (`N-005`). */
  itemId: string;
  /** Label of the need. */
  label: string;
  /** Its source items of the « test » half, outside the tuning set (`email:mail-017.eml`). */
  keys: string[];
  /** Distinct accounts or prospects behind them. */
  accounts: number;
}

/**
 * The test items, in the order they are taken: needs outside the tuning storylines, with their
 * « test » verbatims that the tuning set did not use, at least `MIN_VERBATIMS` of them; most
 * verbatims first, then most accounts, then by id.
 */
export function testItems(groundTruth: GroundTruth, tuned: ReadonlySet<string>): TestItem[] {
  const split = splitItems(groundTruth.items);
  return groundTruth.needs
    .filter((n) => !(TUNING_NEEDS as readonly string[]).includes(n.id))
    .map((n): TestItem => {
      const items = groundTruth.items.filter(
        (i) =>
          !i.live &&
          i.needIds.includes(n.id) &&
          split.get(itemKey(i)) === 'test' &&
          !tuned.has(itemKey(i)),
      );
      return {
        gtId: n.id,
        itemId: n.backlogId ?? oracleNeedId(n.id),
        label: n.label,
        keys: items.map(itemKey),
        accounts: new Set(items.map((i) => i.accountId ?? i.prospectId ?? itemKey(i))).size,
      };
    })
    .filter((t) => t.keys.length >= MIN_VERBATIMS)
    .sort(
      (a, b) =>
        b.keys.length - a.keys.length || b.accounts - a.accounts || a.gtId.localeCompare(b.gtId),
    );
}

/** The oracle (perfect analyses and needs) reduced to some source items: what both arms read. */
export function restrictOracle(
  oracle: Pick<Oracle, 'feedbacks' | 'analyses' | 'needs'>,
  workspace: Workspace,
  keys: ReadonlySet<string>,
): StoryData {
  const feedbacks = oracle.feedbacks.filter((f) => keys.has(itemKey(f)));
  const ids = new Set(feedbacks.map((f) => f.id));
  return {
    workspace,
    feedbacks,
    analyses: oracle.analyses.filter((a) => ids.has(a.feedbackId)),
    needs: oracle.needs
      .map((n) => ({
        ...n,
        requestIds: n.requestIds.filter((r) => ids.has(r.split(':')[0] ?? '')),
      }))
      .filter((n) => n.requestIds.length > 0),
  };
}

// ---------------------------------------------------------------------------------------------
// The generic arm: what a PO gets from a general assistant, same model, same raw material
// ---------------------------------------------------------------------------------------------

/** System prompt of the generic arm (short and honest). */
export const GENERIC_INSTRUCTIONS =
  'Tu es un Product Owner expérimenté. Réponds en français, en Markdown, avec les critères d’acceptation en Gherkin dans un bloc de code.';

/** The request of the generic arm. */
export const GENERIC_REQUEST =
  'Rédige une user story pour cet item, avec ses critères d’acceptation en Gherkin et une estimation en story points (échelle de Fibonacci : 1, 2, 3, 5, 8, 13).';

const CHANNELS: Record<Feedback['channel'], string> = {
  email: 'mail',
  ticket: 'ticket',
  comment: 'commentaire in-app',
  nps: 'réponse NPS',
  sales_note: 'note commerciale',
};

/**
 * The raw material as a PO would paste it: the backlog item (or the need), the need, the same
 * verbatims as Boussole (whole text, account, channel, date) and today's date. No computed figure,
 * no company context, no reference story.
 */
export function genericPrompt(input: StoryInput, today: string): string {
  const lines: string[] = [];
  if (input.backlogItem) {
    const b = input.backlogItem;
    lines.push(
      `# Item du backlog ${b.id} (${b.type}, statut ${b.status})`,
      `${b.title}. ${b.description}`,
    );
    if (b.storyPoints) lines.push(`Estimation actuelle de l’équipe : ${b.storyPoints} points.`);
  } else {
    lines.push(`# Besoin client sans item de backlog`, input.title);
  }
  lines.push('', '# Besoin client');
  for (const need of input.needs) lines.push(`${need.label}. ${need.description}`);
  lines.push('', `# Retours clients (${input.verbatims.length})`);
  for (const v of input.verbatims)
    lines.push(
      '',
      `## ${v.feedbackId} · ${v.who} · ${CHANNELS[v.channel]} du ${frenchDate(v.receivedAt)}`,
      v.text,
    );
  lines.push('', `Nous sommes le ${frenchDate(today)}.`, GENERIC_REQUEST);
  return lines.join('\n');
}

// ---------------------------------------------------------------------------------------------
// The judge
// ---------------------------------------------------------------------------------------------

/** The judge's instructions (stable: cached with the company context that follows them). */
export const JUDGE_INSTRUCTIONS = `Tu compares deux user stories rédigées pour le même item par deux outils différents, pour l’équipe produit de Jalon. Tu es exigeant et factuel, comme un testeur et un coach agile expérimentés. Tu ne sais pas quel outil a rédigé quelle story.

On te donne toutes les sources de l’item : le contexte de l’entreprise (ci-dessous : produit, sorties, objectifs, équipe, stories livrées et backlog), puis, dans le message, l’item, les chiffres calculés du besoin et les retours clients. Un fait, un client, un chiffre, une date ou un item du backlog absent de ces sources est inventé ; une valeur proposée et explicitement soumise à l’équipe ne l’est pas.

Pour chaque critère de la grille, dis quelle story le respecte le mieux : A, B, ou egalite si l’écart est négligeable, avec une justification d’une phrase (25 mots au plus) qui cite les stories. Puis ton choix d’ensemble : laquelle des deux apporterais-tu en affinage demain ? Juge le fond, pas la longueur ni la mise en forme : une story plus courte et juste vaut mieux qu’une story plus longue. L’ordre de présentation ne dit rien de la qualité.

Grille :
${PAIR_GRID.map(([id, name, text]) => `- ${id} (${name}) : ${text}`).join('\n')}

${UNTRUSTED_DATA_RULE}

# Contexte de Jalon (données de l’entreprise)
`;

/** The system prompt of a judge. */
export function judgeSystem(ws: Workspace): string {
  return `${JUDGE_INSTRUCTIONS}${workspaceContext(ws)}`;
}

/**
 * How the story compares with a reference, in French (« comparable que » was written for the first
 * item, JAL-124: fixed on 20/11 after its judgments, see the protocol).
 */
const COMPARED = {
  smaller: 'plus petite que',
  similar: 'comparable à',
  larger: 'plus grosse que',
} as const;

/** Boussole's story as the judge reads it: its content only (no tool name, checks or badges). */
export function storyForPairJudge(story: UserStory): string {
  const list = (title: string, items: readonly string[]) =>
    items.length > 0 ? `${title} :\n${items.map((i) => `- ${i}`).join('\n')}` : '';
  const e = story.estimation;
  return [
    `Titre : ${story.title}`,
    `En tant que ${story.asA}, je veux ${story.iWant}, afin de ${story.soThat}.`,
    story.situation.trim() !== '' ? `Situation : quand ${story.situation}.` : '',
    `Contexte : ${story.context}`,
    `Critères d’acceptation :\n\`\`\`gherkin\n${renderScenarios(story.acceptanceCriteria)}\n\`\`\``,
    list('Règles', story.rules),
    list('Cas limites', story.edgeCases),
    list('Hors périmètre', story.outOfScope),
    list('Dépendances', story.dependencies),
    list('Questions ouvertes', story.openQuestions),
    [
      `Estimation : ${e.points} points (confiance ${CONFIDENCE_LABELS[e.confidence]}). ${e.rationale}`,
      ...e.anchors.map(
        (a) => `- ${COMPARED[a.comparison]} ${a.backlogId} (${a.points} points) : ${a.rationale}`,
      ),
      e.complexityFactors.length > 0
        ? `Facteurs de complexité : ${e.complexityFactors.join(' ; ')}`
        : '',
    ]
      .filter((l) => l !== '')
      .join('\n'),
    story.split
      ? `Découpage (motif SPIDR : ${SPLIT_PATTERN_LABELS[story.split.pattern].label}) : ${story.split.reason}\n${story.split.stories.map((s, i) => `${i + 1}. ${s.title} (${s.points} points) : ${s.scope}`).join('\n')}`
      : '',
  ]
    .filter((p) => p !== '')
    .join('\n\n');
}

/** What the judge reads about the item: Boussole's item context, without the tool's name. */
export function judgeSources(input: StoryInput, ws: Workspace): string {
  return itemContext(input, ws).replace(
    /Faits calculés par Boussole \(exacts : reprends-les tels quels, sans en calculer d’autres\) :/u,
    'Faits calculés (exacts) :',
  );
}

/** The user message of a judgment: the sources, then story A and story B. */
export function judgePrompt(sources: string, a: string, b: string): string {
  return [
    sources,
    `# Story A\n<story id="A">\n${a}\n</story>`,
    `# Story B\n<story id="B">\n${b}\n</story>`,
    '# Ta tâche\nCompare les deux stories critère par critère, puis donne ton choix d’ensemble, au format demandé.',
  ].join('\n\n');
}

// ---------------------------------------------------------------------------------------------
// What code measures on both arms
// ---------------------------------------------------------------------------------------------

/** Measures of code on the scenarios of one arm. */
export interface CodeMeasures {
  /** Scenarios read. */
  scenarios: number;
  /** Lines of Gherkin that Boussole's editor does not read (tables, outlines: Cucumber reads them). */
  unreadable: number;
  /** Steps with a hidden branch (« Mais si… », « sinon »). */
  branches: number;
  /** Scenarios with more than one action. */
  multipleActions: number;
  /** Steps with a vague word and no figure. */
  vagueSteps: number;
}

/** The measures of a list of scenarios. */
export function measureScenarios(
  scenarios: readonly GherkinScenario[],
  unreadable = 0,
): CodeMeasures {
  const steps = scenarios.flatMap((s) => s.steps);
  return {
    scenarios: scenarios.length,
    unreadable,
    branches: scenarioMeaningProblems(scenarios).filter((p) => p.kind === 'branch').length,
    multipleActions: scenarios.filter(
      (s) => effectiveRoles(s.steps).filter((r) => r === 'when').length > 1,
    ).length,
    vagueSteps: steps.filter((s) => vagueWordsIn(s.text).length > 0 && !/\d/.test(s.text)).length,
  };
}

/** The scenarios of a Markdown answer (its Gherkin blocks), read as Boussole's editor reads them. */
export function scenariosOfMarkdown(markdown: string) {
  const blocks = [...markdown.matchAll(/```(?:gherkin|feature)?\s*\n([\s\S]*?)```/g)].map(
    (m) => m[1] ?? '',
  );
  return parseScenarios(blocks.join('\n'));
}

// ---------------------------------------------------------------------------------------------
// Saved answers
// ---------------------------------------------------------------------------------------------

const BoussoleRunSchema = z.object({
  story: UserStorySchema,
  checks: z.array(z.object({ id: z.string(), ok: z.boolean(), severity: z.string() })),
  metas: z.array(AiCallMetaSchema),
  durationMs: z.number(),
});
type BoussoleRun = z.infer<typeof BoussoleRunSchema>;

const GenericRunSchema = z.object({ meta: AiCallMetaSchema, durationMs: z.number() });

const JudgeRunSchema = z.object({
  judge: z.string(),
  order: z.enum(['AB', 'BA']),
  verdict: PairVerdictSchema,
  meta: AiCallMetaSchema,
});
type JudgeRun = z.infer<typeof JudgeRunSchema>;

/** The two judges, by short name. */
export const JUDGES = { sonnet: MODELS.balanced, opus: MODELS.strong } as const;
export type JudgeName = keyof typeof JUDGES;
const JUDGE_LABELS: Record<JudgeName, string> = { sonnet: 'Sonnet 5.5', opus: 'Opus 5.5' };
const ORDERS: readonly PairOrder[] = ['AB', 'BA'];

/** High estimates of each call before any is seen, in dollars (measured on 18-19/11, plus a margin). */
export const HIGH_ESTIMATES = { chain: 0.6, generic: 0.2, sonnet: 0.06, opus: 0.12 } as const;
/** A new item starts only when this much is left, before any item is seen. */
export const ITEM_ESTIMATE = 0.94;
type CallKind = keyof typeof HIGH_ESTIMATES;

/** Costs of the calls of one kind already made in this comparison. */
function seenCosts(kind: CallKind, seen: readonly ItemResult[]): number[] {
  return seen.flatMap((r) => {
    if (kind === 'chain')
      return r.boussole ? [r.boussole.metas.reduce((s, m) => s + m.costUsd, 0)] : [];
    if (kind === 'generic') return r.generic ? [r.generic.meta.costUsd] : [];
    return ORDERS.flatMap((o) => {
      const j = r.judgments[`${kind}-${o}`];
      return j ? [j.meta.costUsd] : [];
    });
  });
}

/** High estimate of one call: 1.5 times the dearest of its kind seen so far, else the default. */
export function callHigh(kind: CallKind, seen: readonly ItemResult[]): number {
  const costs = seenCosts(kind, seen);
  return costs.length > 0 ? Math.max(...costs) * 1.5 : HIGH_ESTIMATES[kind];
}

/**
 * Estimate of a whole item: 1.2 times the dearest calls seen (a story, a generic answer, two
 * opinions of each judge), else the default. A new item starts only if it fits.
 */
export function itemHigh(seen: readonly ItemResult[]): number {
  const max = (kind: CallKind) => Math.max(0, ...seenCosts(kind, seen));
  if (seenCosts('chain', seen).length === 0) return ITEM_ESTIMATE;
  return 1.2 * (max('chain') + max('generic') + 2 * max('sonnet') + 2 * max('opus'));
}

function readJson<T>(file: string, schema: z.ZodType<T>): T | null {
  return existsSync(file) ? schema.parse(JSON.parse(readFileSync(file, 'utf8'))) : null;
}

function writeJson(file: string, value: unknown): void {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

/** Everything saved for one item. */
interface ItemResult {
  item: TestItem;
  input: StoryInput;
  boussole: BoussoleRun | null;
  generic: { text: string; meta: AiCallMeta; durationMs: number } | null;
  judgments: Partial<Record<`${JudgeName}-${PairOrder}`, JudgeRun>>;
}

function loadItem(dir: string, item: TestItem, input: StoryInput): ItemResult {
  const genericMeta = readJson(path.join(dir, 'generique.json'), GenericRunSchema);
  const genericText = existsSync(path.join(dir, 'generique.md'))
    ? readFileSync(path.join(dir, 'generique.md'), 'utf8')
    : null;
  const judgments: ItemResult['judgments'] = {};
  for (const judge of Object.keys(JUDGES) as JudgeName[])
    for (const order of ORDERS) {
      const run = readJson(path.join(dir, `juge-${judge}-${order}.json`), JudgeRunSchema);
      if (run) judgments[`${judge}-${order}`] = run;
    }
  return {
    item,
    input,
    boussole: readJson(path.join(dir, 'boussole.json'), BoussoleRunSchema),
    generic:
      genericMeta && genericText !== null
        ? { text: genericText, meta: genericMeta.meta, durationMs: genericMeta.durationMs }
        : null,
    judgments,
  };
}

// ---------------------------------------------------------------------------------------------
// The report
// ---------------------------------------------------------------------------------------------

const pct = (x: number) => `${Math.round(x * 100)} %`;
const usd = (x: number) => `${x.toFixed(2).replace('.', ',')} $`;
const SIDE_LABELS: Record<Side, string> = {
  boussole: 'Boussole',
  generique: 'générique',
  egalite: 'égalité',
};

/** The combined side of every question of one item, for one judge (null when a order is missing). */
function combined(result: ItemResult, judge: JudgeName): Record<QuestionId, Side> | null {
  const ab = result.judgments[`${judge}-AB`];
  const ba = result.judgments[`${judge}-BA`];
  if (!ab || !ba) return null;
  const a = sidesOf(ab.verdict, 'AB');
  const b = sidesOf(ba.verdict, 'BA');
  return Object.fromEntries(
    QUESTIONS.map((q) => [q, combineOrders(a[q].side, b[q].side)]),
  ) as Record<QuestionId, Side>;
}

/** The report, from the saved answers (no call). */
export function buildReport(
  results: readonly ItemResult[],
  ledgerUsd: number,
  plafond: number,
): string {
  const complete = results.filter(
    (r) =>
      r.boussole &&
      r.generic &&
      (Object.keys(JUDGES) as JudgeName[]).every((j) => combined(r, j) !== null),
  );
  const n = complete.length;
  const touched = (r: ItemResult) =>
    r.boussole !== null || r.generic !== null || Object.keys(r.judgments).length > 0;
  const started = results.filter((r) => touched(r) && !complete.includes(r));
  const untouched = results.filter((r) => !touched(r));
  const lines: string[] = [
    '# Évals du 2026-11-20 : formaliser, Boussole contre un prompt générique',
    '',
    '> 🤖 **Mémoire des agents.** Rapport écrit par `node evals/formaliser/comparaison.ts` (chantier « Qualité des stories », phase 4d-2), à partir des réponses gardées dans [`evals/formaliser/comparaison/`](../formaliser/comparaison/). Protocole écrit et commité avant le premier appel : [`protocole.md`](../formaliser/comparaison/protocole.md).',
    '',
    `- Items : ${results.length} retenus par la règle du protocole ; ${n} complet${n > 1 ? 's' : ''} (${complete.map((r) => `${r.item.itemId} ${r.item.label}`).join(' ; ')})${started.length > 0 ? ` ; commencés sans être finis : ${started.map((r) => r.item.itemId).join(', ')}` : ''}${untouched.length > 0 ? ` ; non lancés, faute de budget : ${untouched.map((r) => `${r.item.itemId} ${r.item.label}`).join(' ; ')}` : ''}.`,
    '- Bras : la chaîne de Boussole (rédaction, contrôles, relecture, révision ; Opus 5.5) et un prompt générique (Opus 5.5, effort moyen comme la rédaction de Boussole, un appel, la même matière brute).',
    '- Juges : Sonnet 5.5 et Opus 5.5, effort bas, à l’aveugle, chaque paire jugée dans les deux ordres ; une story ne gagne que si les deux ordres la désignent, sinon égalité.',
    `- Coût : ${usd(ledgerUsd)} au ledger du worktree pour tout le chantier (plafond ${usd(plafond)}).`,
    '',
  ];
  if (n === 0) {
    lines.push('Aucun item complet : pas de résultat.');
    return lines.join('\n');
  }

  // Main result: the overall choice, per judge.
  lines.push('## Résultat : le choix d’ensemble', '');
  lines.push(
    '| Juge | Boussole gagne | Égalités | Le générique gagne | Taux de victoires de Boussole (IC 95 % de Wilson) | Test du signe (p, bilatéral) |',
    '|---|---|---|---|---|---|',
  );
  const byJudge = {} as Record<JudgeName, Record<QuestionId, Side>[]>;
  for (const judge of Object.keys(JUDGES) as JudgeName[]) {
    byJudge[judge] = complete.map((r) => combined(r, judge) as Record<QuestionId, Side>);
    const t = tally(byJudge[judge].map((c) => c.ensemble));
    const ci = wilson(t.wins, n);
    lines.push(
      `| ${JUDGE_LABELS[judge]} | ${t.wins} | ${t.ties} | ${t.losses} | ${pct(t.wins / n)} (${pct(ci.low)} à ${pct(ci.high)}) | ${signTest(t.wins, t.losses).toFixed(3).replace('.', ',')} |`,
    );
  }
  lines.push('');
  lines.push(
    `| Item | ${(Object.keys(JUDGES) as JudgeName[]).map((j) => `${JUDGE_LABELS[j]} (AB / BA → retenu)`).join(' | ')} |`,
  );
  lines.push(`|---|${(Object.keys(JUDGES) as JudgeName[]).map(() => '---').join('|')}|`);
  for (const r of complete) {
    const cells = (Object.keys(JUDGES) as JudgeName[]).map((judge) => {
      const ab = r.judgments[`${judge}-AB`];
      const ba = r.judgments[`${judge}-BA`];
      if (!ab || !ba) return '—';
      const a = sidesOf(ab.verdict, 'AB').ensemble.side;
      const b = sidesOf(ba.verdict, 'BA').ensemble.side;
      return `${SIDE_LABELS[a]} / ${SIDE_LABELS[b]} → **${SIDE_LABELS[combineOrders(a, b)]}**`;
    });
    lines.push(`| ${r.item.itemId} ${r.item.label} | ${cells.join(' | ')} |`);
  }
  lines.push('');

  // Per criterion.
  lines.push(
    '## Par critère',
    '',
    'Victoires de Boussole / égalités / victoires du générique, sur les items complets, ordres combinés.',
    '',
  );
  lines.push(
    `| Critère | ${(Object.keys(JUDGES) as JudgeName[]).map((j) => JUDGE_LABELS[j]).join(' | ')} |`,
  );
  lines.push(`|---|${(Object.keys(JUDGES) as JudgeName[]).map(() => '---').join('|')}|`);
  for (const q of QUESTIONS) {
    const cells = (Object.keys(JUDGES) as JudgeName[]).map((judge) => {
      const t = tally(byJudge[judge].map((c) => c[q]));
      return `${t.wins} / ${t.ties} / ${t.losses}`;
    });
    lines.push(`| ${QUESTION_LABELS[q]} | ${cells.join(' | ')} |`);
  }
  lines.push('');

  // Reliability: position bias and agreement between judges.
  lines.push('## Fiabilité du jugement', '');
  for (const judge of Object.keys(JUDGES) as JudgeName[]) {
    let same = 0;
    let total = 0;
    for (const r of complete) {
      const ab = r.judgments[`${judge}-AB`];
      const ba = r.judgments[`${judge}-BA`];
      if (!ab || !ba) continue;
      const a = sidesOf(ab.verdict, 'AB');
      const b = sidesOf(ba.verdict, 'BA');
      for (const q of QUESTIONS) {
        total += 1;
        if (a[q].side === b[q].side) same += 1;
      }
    }
    lines.push(
      `- ${JUDGE_LABELS[judge]} : les deux ordres donnent le même verdict sur ${same} questions sur ${total} (${pct(total ? same / total : 0)}) ; le reste est un effet de l’ordre de présentation, compté comme égalité.`,
    );
  }
  const flat = (judge: JudgeName) => byJudge[judge].flatMap((c) => QUESTIONS.map((q) => c[q]));
  const agree = agreement(flat('sonnet'), flat('opus'));
  const overallAgree = agreement(
    byJudge.sonnet.map((c) => c.ensemble),
    byJudge.opus.map((c) => c.ensemble),
  );
  lines.push(
    `- Accord entre les deux juges, ordres combinés : ${pct(agree.agree)} des ${agree.n} verdicts (kappa de Cohen ${agree.kappa === null ? 'non défini' : agree.kappa.toFixed(2).replace('.', ',')}) ; sur le choix d’ensemble : ${Math.round(overallAgree.agree * overallAgree.n)} items sur ${overallAgree.n}.`,
    '',
  );

  // Where the generic prompt wins, and why.
  lines.push('## Là où le générique gagne, et pourquoi', '');
  const genericWins: string[] = [];
  for (const r of complete)
    for (const judge of Object.keys(JUDGES) as JudgeName[]) {
      const c = combined(r, judge);
      if (!c) continue;
      for (const q of QUESTIONS) {
        if (c[q] !== 'generique') continue;
        const whys = ORDERS.map((order) => {
          const run = r.judgments[`${judge}-${order}`];
          return run ? sidesOf(run.verdict, order)[q].why : '';
        }).filter((w) => w !== '');
        genericWins.push(
          `- ${r.item.itemId}, ${JUDGE_LABELS[judge]}, ${QUESTION_LABELS[q]} : ${whys.map((w) => `« ${w} »`).join(' ; ')}`,
        );
      }
    }
  lines.push(
    ...(genericWins.length > 0
      ? genericWins
      : ['- Nulle part : aucun verdict des deux ordres à la fois pour le générique.']),
    '',
  );

  // What code measures, both arms.
  lines.push('## Ce que mesure le code, sur les deux bras', '');
  lines.push(
    '| Item | Bras | Scénarios | Lignes que l’éditeur de Boussole ne lit pas (tableaux, plans de scénario ; Cucumber les lit) | Branches cachées | Scénarios à plusieurs actions | Étapes vagues | Longueur (caractères) | Coût | Durée |',
    '|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const r of complete) {
    if (!r.boussole || !r.generic) continue;
    const b = measureScenarios(r.boussole.story.acceptanceCriteria);
    const parsed = scenariosOfMarkdown(r.generic.text);
    const g = measureScenarios(parsed.scenarios, parsed.errors.length);
    const bCost = r.boussole.metas.reduce((s, m) => s + m.costUsd, 0);
    const row = (arm: string, m: CodeMeasures, chars: number, cost: number, ms: number) =>
      `| ${r.item.itemId} | ${arm} | ${m.scenarios} | ${m.unreadable} | ${m.branches} | ${m.multipleActions} | ${m.vagueSteps} | ${chars} | ${usd(cost)} | ${Math.round(ms / 1000)} s |`;
    lines.push(
      row('Boussole', b, storyForPairJudge(r.boussole.story).length, bCost, r.boussole.durationMs),
      row('générique', g, r.generic.text.length, r.generic.meta.costUsd, r.generic.durationMs),
    );
  }
  lines.push('');
  const finals = complete.flatMap((r) => (r.boussole ? [r.boussole] : []));
  const failedFinal = finals.flatMap((b) =>
    b.checks
      .filter((c) => !c.ok && c.severity === 'error')
      .map((c) => `${b.story.itemId} : ${c.id}`),
  );
  const drafts = finals.map((b) => {
    const d = b.story.generation.review?.draftChecks;
    return d ? `${b.story.itemId} ${d.passed}/${d.total}` : `${b.story.itemId} (pas de relecture)`;
  });
  lines.push(
    `- Contrôles de Boussole sur la version finale : ${failedFinal.length === 0 ? 'aucune erreur' : failedFinal.join(' ; ')}. Contrôles réussis par les brouillons : ${drafts.join(', ')}.`,
    '',
  );

  // Judges' costs.
  const judgeCost = complete
    .flatMap((r) => Object.values(r.judgments))
    .reduce((s, j) => s + (j?.meta.costUsd ?? 0), 0);
  const chainCost = finals.reduce((s, b) => s + b.metas.reduce((t, m) => t + m.costUsd, 0), 0);
  const genericCost = complete.reduce((s, r) => s + (r.generic?.meta.costUsd ?? 0), 0);
  lines.push(
    '## Coût',
    '',
    `- Chaîne de Boussole : ${usd(chainCost)} pour ${n} stories (${usd(chainCost / n)} l’une).`,
    `- Prompt générique : ${usd(genericCost)} (${usd(genericCost / n)} l’une).`,
    `- Juges : ${usd(judgeCost)} pour ${complete.reduce((s, r) => s + Object.keys(r.judgments).length, 0)} avis.`,
    '',
  );

  // Limits, said with the report (the protocol said them before the results).
  const meanLength = (texts: string[]) =>
    Math.round(texts.reduce((s, t) => s + t.length, 0) / Math.max(1, texts.length));
  const boussoleLength = meanLength(finals.map((b) => storyForPairJudge(b.story)));
  const genericLength = meanLength(complete.flatMap((r) => (r.generic ? [r.generic.text] : [])));
  const t = tally(byJudge.sonnet.map((c) => c.ensemble));
  lines.push(
    '## Limites',
    '',
    `- **Peu d’items** : n = ${n}. Avec ${t.wins} victoire${t.wins > 1 ? 's' : ''} sur ${n} pour Sonnet, l’intervalle de Wilson va de ${pct(wilson(t.wins, n).low)} à ${pct(wilson(t.wins, n).high)}, et le test du signe donne p = ${signTest(t.wins, t.losses).toFixed(3).replace('.', ',')} : une mesure, pas une preuve. Le budget (3 $) a fixé n, pas le résultat (la règle d’arrêt est au protocole).`,
    `- **Des juges de la même famille** que le rédacteur des deux bras (Claude), sans calibrage sur des avis humains. Les juges de modèles de langue préfèrent les réponses longues ; ici la réponse générique est la plus longue (${genericLength} caractères en moyenne, contre ${boussoleLength} pour la story de Boussole telle que le juge la lit), ce qui joue plutôt pour elle.`,
    '- **La grille connaît les règles de Boussole** (G3 reprend la règle ajoutée par ce chantier, G5 la comparaison aux travaux de l’équipe) ; le prompt générique ne les connaît pas. C’est la différence entre les deux outils, mais un juge qui note sur nos règles nous favorise.',
    '- **Ce n’est pas un GPT personnalisé bien configuré** (backlog, stories de référence et vélocité chargés en connaissance) : la comparaison mesure Boussole contre un assistant généraliste nourri de la même matière brute.',
    '- **Entrées de l’oracle**, pas celles du bloc Comprendre : citation clé = première phrase du retour.',
    '- **Écart au protocole** : coquilles du rendu de Boussole pour le juge sur le premier item, corrigées ensuite (voir le protocole) ; elles ne pouvaient jouer que contre Boussole.',
    '',
  );
  return lines.join('\n');
}

// ---------------------------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------------------------

const OUT = 'evals/formaliser/comparaison';
const REPORT = 'evals/rapports/2026-11-20-formaliser-comparaison.md';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const at = args.indexOf(name);
    return at < 0 ? undefined : args[at + 1];
  };
  const plafond = Number(flag('--plafond') ?? '3');
  const dry = args.includes('--essai-a-blanc');
  const reportOnly = args.includes('--rapport');

  loadDotEnv();
  const config = readConfig();
  if (!dry && !reportOnly && config.llmMode !== 'live') {
    console.error(
      `Mode ${config.llmMode} refusé : la comparaison appelle les modèles (LLM_MODE=live), sans rien enregistrer.`,
    );
    process.exit(1);
  }
  const oracle = await loadOracle(config.demoDir);
  const tuned = new Set(
    z
      .object({ feedbacks: z.array(z.object({ channel: z.string(), sourceId: z.string() })) })
      .parse(JSON.parse(readFileSync('tests/fixtures/formaliser/jeu.json', 'utf8')))
      .feedbacks.map((f) => `${f.channel}:${f.sourceId}`),
  );
  const all = testItems(oracle.groundTruth, tuned);
  const wanted = flag('--items')
    ?.split(',')
    .map((s) => s.trim());
  const items = wanted ? all.filter((t) => wanted.includes(t.itemId)) : all;
  const data = restrictOracle(oracle, oracle.workspace, new Set(all.flatMap((t) => t.keys)));
  const ws = oracle.workspace;
  const inputs = new Map(items.map((t) => [t.itemId, buildStoryInput(data, t.itemId)]));
  const ai = createAiClientFromConfig(config);
  const spent = async () =>
    roundUsd((await ai.ledger.readAll()).reduce((s, e) => s + e.costUsd, 0));

  if (dry) {
    console.log(`Items de test (règle du protocole) : ${all.length}.`);
    for (const t of all) {
      const input = buildStoryInput(data, t.itemId);
      console.log(
        `- ${t.itemId} (${t.gtId}) ${t.label} : ${t.keys.length} retours, ${t.accounts} comptes ; verbatims donnés ${input.verbatims.length} ; contexte de l’item ${itemContext(input, ws).length} caractères ; prompt générique ${genericPrompt(input, ws.demoToday).length} caractères`,
      );
    }
    console.log(
      `Système du juge : ${judgeSystem(ws).length} caractères. Déjà dépensé : ${usd(await spent())}.`,
    );
    return;
  }

  const results: ItemResult[] = [];
  // Set by a guard (budget, another model than asked): the run stops there and says why.
  const run: { stopped: string | null } = { stopped: null };
  const guard = async (estimate: number, what: string) => {
    const now = await spent();
    if (now + estimate > plafond) {
      run.stopped = `${what} non lancé : ${usd(now)} dépensés, ${usd(estimate)} estimés au plus, plafond ${usd(plafond)}.`;
      return false;
    }
    return true;
  };
  const sameModel = (meta: AiCallMeta, model: string, what: string) => {
    if (meta.fallback || meta.provider !== 'anthropic' || meta.replayed || meta.model !== model) {
      run.stopped = `${what} : réponse de ${meta.provider} ${meta.model}${meta.fallback ? ' (secours)' : ''}${meta.replayed ? ' (rejouée)' : ''}, pas de ${model} : comparaison arrêtée.`;
      return false;
    }
    return true;
  };

  for (const item of items) {
    const input = inputs.get(item.itemId);
    if (!input) continue;
    const dir = path.join(OUT, item.itemId);
    mkdirSync(dir, { recursive: true });
    let result = loadItem(dir, item, input);
    const todo = !result.boussole || !result.generic || Object.keys(result.judgments).length < 4;
    if (!reportOnly && todo && !run.stopped) {
      if (!result.boussole && !(await guard(itemHigh(results), `${item.itemId} (item entier)`)))
        break;
      // 1. Boussole.
      if (
        !result.boussole &&
        (await guard(callHigh('chain', results), `${item.itemId}, Boussole`))
      ) {
        const t0 = Date.now();
        const chain = await writeStory(
          {
            ai,
            workspace: ws,
            feedbackTexts: new Map(data.feedbacks.map((f) => [f.id, f.maskedText])),
            now: () => new Date('2026-11-27T09:00:00.000Z'),
            onStep: (u) => {
              if (u.status !== 'running')
                console.log(
                  `  ${item.itemId} ${u.id} ${u.status}${u.note ? ` : ${u.note}` : ''}${u.meta ? ` (${u.meta.costUsd.toFixed(3)} $)` : ''}`,
                );
            },
          },
          input,
          { id: 'US-001', existing: null },
        );
        writeJson(path.join(dir, 'boussole.json'), {
          story: chain.story,
          checks: chain.checks.map((c) => ({
            id: c.id,
            ok: c.ok,
            severity: c.severity,
            details: c.details,
          })),
          metas: chain.metas,
          durationMs: Date.now() - t0,
        });
        writeFileSync(
          path.join(dir, 'boussole-pour-le-juge.md'),
          `${storyForPairJudge(chain.story)}\n`,
        );
        for (const m of chain.metas)
          if (!sameModel(m, MODELS.strong, `${item.itemId}, Boussole`)) break;
        result = loadItem(dir, item, input);
      }
      // 2. The generic prompt.
      if (
        !run.stopped &&
        !result.generic &&
        (await guard(callHigh('generic', results), `${item.itemId}, générique`))
      ) {
        const prompt = genericPrompt(input, ws.demoToday);
        writeFileSync(
          path.join(dir, 'generique-consigne.md'),
          `# Consigne système\n\n${GENERIC_INSTRUCTIONS}\n\n# Message\n\n${prompt}\n`,
        );
        const t0 = Date.now();
        const answer = await ai.runText({
          task: 'eval_formaliser',
          model: MODELS.strong,
          effort: 'medium',
          instructions: GENERIC_INSTRUCTIONS,
          prompt,
        });
        writeFileSync(path.join(dir, 'generique.md'), `${answer.output.trim()}\n`);
        writeJson(path.join(dir, 'generique.json'), {
          meta: answer.meta,
          durationMs: Date.now() - t0,
        });
        sameModel(answer.meta, MODELS.strong, `${item.itemId}, générique`);
        console.log(
          `  ${item.itemId} générique : ${answer.meta.costUsd.toFixed(3)} $, ${Math.round(answer.meta.durationMs / 1000)} s`,
        );
        result = loadItem(dir, item, input);
      }
      // 3. The judges, both orders.
      if (!run.stopped && result.boussole && result.generic) {
        const sources = judgeSources(input, ws);
        const boussoleText = storyForPairJudge(result.boussole.story);
        for (const judge of Object.keys(JUDGES) as JudgeName[]) {
          for (const order of ORDERS) {
            if (run.stopped || result.judgments[`${judge}-${order}`]) continue;
            const high = callHigh(judge, [...results, result]);
            if (!(await guard(high, `${item.itemId}, juge ${judge} ${order}`))) break;
            const [a, b] =
              order === 'AB'
                ? [boussoleText, result.generic.text]
                : [result.generic.text, boussoleText];
            const verdict = await ai.runTask({
              task: 'eval_formaliser',
              model: JUDGES[judge],
              effort: 'low',
              instructions: judgeSystem(ws),
              prompt: judgePrompt(sources, a, b),
              schema: PairVerdictSchema,
              check: verdictProblems,
            });
            writeJson(path.join(dir, `juge-${judge}-${order}.json`), {
              judge: JUDGES[judge],
              order,
              verdict: verdict.output,
              meta: verdict.meta,
            });
            sameModel(verdict.meta, JUDGES[judge], `${item.itemId}, juge ${judge}`);
            console.log(
              `  ${item.itemId} juge ${judge} ${order} : ensemble ${verdict.output.overall.better} (${verdict.meta.costUsd.toFixed(3)} $)`,
            );
          }
        }
        result = loadItem(dir, item, input);
      }
      console.log(`${item.itemId} : ${usd(await spent())} dépensés au total.`);
    }
    results.push(result);
    if (run.stopped) break;
  }
  // Items the run did not reach (budget) are in the report too, as « non lancés ».
  for (const item of items) {
    const input = inputs.get(item.itemId);
    if (input && !results.some((r) => r.item.itemId === item.itemId))
      results.push(loadItem(path.join(OUT, item.itemId), item, input));
  }
  if (run.stopped) console.log(`Arrêt : ${run.stopped}`);
  const report = buildReport(results, await spent(), plafond);
  writeFileSync(
    REPORT,
    `${report}${run.stopped ? `\n**Arrêt de la passe.** ${run.stopped}\n` : ''}`,
  );
  console.log(`Rapport : ${REPORT} (${usd(await spent())} au ledger).`);
}

if (import.meta.main) await main();

export type { BoussoleRun, ItemResult, JudgeRun, PairVerdict };
