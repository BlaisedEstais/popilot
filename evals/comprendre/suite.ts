/**
 * `pnpm eval comprendre` and `pnpm eval masquage`: the evals of the « Comprendre » block.
 *
 * - `masquage` (no model call): recall of the masking on the hand-annotated items of
 *   `tests/fixtures/comprendre/pii-annotations.json`, and what must stay (company names…).
 * - `comprendre` (real calls unless `LLM_MODE=replay`): the unit analysis of the items of one half
 *   of the split, then their grouping into needs, measured against the ground truth by code.
 *
 * Settings, by environment variable:
 * - `EVAL_SPLIT` : `dev` (default; the prompts are tuned on it), `test` (measured only, never
 *   tuned on), or `all` (the 159 sources, then the 6 live arrivals as « Le courrier du jour »
 *   brings them, with the scenario assertions of the block: the end-to-end run of phase 3; the
 *   calls are the app's, so `LLM_MODE=replay` measures the demo state recorded by
 *   `pnpm demo:enregistrer` at no cost);
 * - `EVAL_STAGES` : `analyse,regroupement` (default) or one of them, or `mesure` (with
 *   `EVAL_REUSE`: the analyses and needs of a dump are measured again, without any call);
 * - `EVAL_LIMIT` : at most this many items (a quick check);
 * - `EVAL_MODEL_ANALYSE`, `EVAL_MODEL_REGROUPEMENT` : another model (comparisons);
 * - `EVAL_EFFORT_ANALYSE` : another effort for the analysis (`low`, `medium`…);
 * - `EVAL_SAMPLE=difficile` : with `EVAL_SPLIT=dev`, the forty items of `sample.ts`;
 * - `EVAL_CONCURRENCY` : analyses at the same time (1 for comparable durations);
 * - `EVAL_REUSE` : a previous dump (`evals/rapports/comprendre/*.json`) whose analyses are reused,
 *   to tune the grouping without paying the analysis again;
 * - `EVAL_LABEL` : a word added to the name of the dump.
 * Each run writes its raw outputs (analyses, needs, proposals) in `evals/rapports/comprendre/`, to
 * read the errors one by one.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AiClient } from '@popilot/ai/client.ts';
import type { Effort } from '@popilot/ai/config.ts';
import {
  analyzeFeedbacks,
  consolidateRequests,
  memoryTarget,
  proposeMerges,
} from '@popilot/ai/pipelines/comprendre/index.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import {
  type MergeProposal,
  MergeProposalSchema,
  type RequestNote,
  RequestNoteSchema,
} from '@popilot/core/comprendre.ts';
import { demoClock } from '@popilot/core/demo-clock.ts';
import {
  type Feedback,
  type FeedbackAnalysis,
  FeedbackAnalysisSchema,
  feedbackIdOfRequest,
} from '@popilot/core/feedback.ts';
import type { GroundTruth } from '@popilot/core/ground-truth.ts';
import { roundUsd } from '@popilot/core/ledger.ts';
import { type Need, NeedSchema } from '@popilot/core/need.ts';
import { mergeNeeds } from '@popilot/core/needs/operations.ts';
import { computeNeedViews } from '@popilot/core/needs/stats.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { readDataset } from '../../src/node/dataset.ts';
import type { EvalOutcome, EvalSuite } from '../harness.ts';
import { itemKey, type SplitName, splitItems } from '../split.ts';
import {
  type AnalysisMetrics,
  analysisMetrics,
  formatRatio,
  type GroupingMetrics,
  groupingMetrics,
  pairAnalyses,
} from './metrics.ts';
import { difficultSample } from './sample.ts';

/** Thresholds of the suite (regression guards, to raise as the prompts improve). */
export const THRESHOLDS = {
  typeTolerant: 0.75,
  urgencyWithinOne: 0.9,
  injectionRecall: 1,
  quotesRejectedMax: 0.1,
  purity: 0.8,
  coverage: 0.7,
  noiseAttachedMax: 0.25,
} as const;

function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v === '' ? undefined : v;
}

function sumCost(metas: readonly AiCallMeta[]) {
  return {
    usd: roundUsd(metas.reduce((s, m) => s + m.costUsd, 0)),
    calls: metas.length,
    replayed: metas.filter((m) => m.replayed).length,
    ms: metas.reduce((s, m) => s + m.durationMs, 0),
    cacheRead: metas.reduce((s, m) => s + m.tokens.cacheRead, 0),
    input: metas.reduce((s, m) => s + m.tokens.input + m.tokens.cacheRead + m.tokens.cacheWrite, 0),
    output: metas.reduce((s, m) => s + m.tokens.output, 0),
  };
}

function analysisTable(m: AnalysisMetrics): string {
  const rows: Array<[string, string]> = [
    ['Items', String(m.items)],
    ['Type (strict)', formatRatio(m.typeStrict)],
    ['Type (tolérance improvement / feature_request)', formatRatio(m.typeTolerant)],
    ['Type (tolérance + bug / complaint)', formatRatio(m.typeTolerantWide)],
    ['Langue', formatRatio(m.language)],
    ['Sentiment : écart moyen', m.sentimentMae.toFixed(2)],
    ['Sentiment à un point près', formatRatio(m.sentimentWithinOne)],
    ['Urgence exacte', formatRatio(m.urgencyExact)],
    ['Urgence à un cran près', formatRatio(m.urgencyWithinOne)],
    ...(['injection', 'churn_risk', 'sales_blocker', 'quantified'] as const).map(
      (s): [string, string] => [
        `Signal ${s} : précision / rappel`,
        `${formatRatio(m.signals[s].precision)} / ${formatRatio(m.signals[s].recall)}`,
      ],
    ),
    [
      'Zones : précision / rappel / F1',
      `${formatRatio(m.areas.precision)} / ${formatRatio(m.areas.recall)} / ${m.areas.f1.toFixed(2)}`,
    ],
    ['Demande trouvée quand un besoin est attendu', formatRatio(m.requestsFound)],
    ['Aucune demande quand aucun besoin n’est attendu', formatRatio(m.noRequestWhenNone)],
    ['Nombre de demandes = nombre de besoins attendus', formatRatio(m.requestCount)],
    ['Besoins attendus couverts par une demande (au nombre)', formatRatio(m.needRecall)],
    ['… dans les messages à plusieurs besoins', formatRatio(m.multiNeedRecall)],
    ['Demandes en trop (au-delà des besoins attendus)', formatRatio(m.extraRequests)],
    ['Éloges sans demande', formatRatio(m.praiseWithoutRequest)],
    ['Citations écartées par le code', formatRatio(m.quotesRejected)],
    [
      'Coût moyen d’une analyse',
      m.costPerItemUsd === null ? '— (rejouées)' : `${m.costPerItemUsd.toFixed(5)} $`,
    ],
    [
      'Durée d’une analyse : médiane / 90e centile',
      m.durationMs === null
        ? '— (rejouées)'
        : `${(m.durationMs.median / 1000).toFixed(1)} s / ${(m.durationMs.p90 / 1000).toFixed(1)} s`,
    ],
    [
      'Injections : vues par le modèle / par le code / attendues',
      `${m.injection.byModel} / ${m.injection.byCode} / ${m.injection.expected}`,
    ],
  ];
  const confusions = m.confusions
    .map((c) => `| ${c.expected} → ${c.actual} | ${c.count} | ${c.sources.join(', ')} |`)
    .join('\n');
  return [
    '| Analyse unitaire | Valeur |',
    '|---|---|',
    ...rows.map(([k, v]) => `| ${k} | ${v} |`),
    '',
    m.confusions.length > 0
      ? `| Confusion de type | Nombre | Éléments |\n|---|---|---|\n${confusions}`
      : 'Aucune confusion de type.',
  ].join('\n');
}

function groupingTable(title: string, g: GroupingMetrics): string {
  const mapping = g.mapping
    .map(
      (m) =>
        `| ${m.gt} | ${m.need ?? '—'} ${m.label ? `(${m.label})` : ''} | ${m.overlap}/${m.size} |`,
    )
    .join('\n');
  return [
    `| ${title} | Valeur |`,
    '|---|---|',
    `| Besoins attendus / produits | ${g.expectedNeeds} / ${g.producedNeeds} |`,
    `| Pureté | ${formatRatio(g.purity)} |`,
    `| Couverture | ${formatRatio(g.coverage)} |`,
    `| Besoins éclatés | ${g.split.map((s) => `${s.gt} → ${s.needs.join(', ')}`).join(' ; ') || 'aucun'} |`,
    `| Besoins fusionnés à tort | ${g.mixed.map((m) => `${m.need} = ${m.gts.join(' + ')}`).join(' ; ') || 'aucun'} |`,
    `| Bruit rattaché à un besoin | ${formatRatio(g.noiseAttached)} ${g.noiseAttached.sources.join(', ')} |`,
    `| Demandes attendues sans besoin | ${formatRatio(g.missed)} ${g.missed.sources.join(', ')} |`,
    `| Messages à plusieurs besoins : besoins retrouvés dans le bon besoin | ${formatRatio(g.multiNeedPlaced)} ${g.multiNeedPlaced.misses.length ? `manquent : ${g.multiNeedPlaced.misses.join(', ')}` : ''} |`,
    `| Rattachement au backlog | ${formatRatio(g.backlog)} |`,
    '',
    '| Besoin attendu | Meilleur besoin produit | Recouvrement |',
    '|---|---|---|',
    mapping,
    '',
    g.backlog.errors.length > 0
      ? `Écarts de rattachement : ${g.backlog.errors.join(' ; ')}.`
      : 'Rattachements au backlog : tous justes.',
  ].join('\n');
}

/** Accepts every pending proposal, as a PO who agrees with all of them would. */
function acceptAll(
  needs: readonly Need[],
  proposals: readonly MergeProposal[],
  at: string,
): Need[] {
  let next = [...needs];
  for (const p of proposals) {
    for (const source of p.sourceNeedIds) {
      try {
        next = mergeNeeds(next, source, p.targetNeedId, at);
      } catch {
        // A proposal made obsolete by an earlier one is skipped.
      }
    }
  }
  return next;
}

interface RunState {
  analyses: FeedbackAnalysis[];
  needs: Need[];
  notes: RequestNote[];
  proposals: MergeProposal[];
  metas: { analyse: AiCallMeta[]; regroupement: AiCallMeta[]; fusions: AiCallMeta[] };
  /** Provider calls of each analysis made in this run (2 or more: a repair round or a retry). */
  analysisCalls: Array<{ feedbackId: string; calls: number; outputTokens: number }>;
  failures: string[];
  /** The clock of the demo (`src/core/demo-clock.ts`), the one of the app and the script. */
  clock: () => Date;
}

async function analyzeAll(
  ai: AiClient,
  workspace: Workspace,
  feedbacks: readonly Feedback[],
  state: RunState,
): Promise<void> {
  const outcomes = await analyzeFeedbacks(ai, workspace, feedbacks, {
    now: state.clock(),
    concurrency: Number(env('EVAL_CONCURRENCY') ?? 4),
    ...(env('EVAL_MODEL_ANALYSE') ? { model: env('EVAL_MODEL_ANALYSE') } : {}),
    ...(env('EVAL_EFFORT_ANALYSE') ? { effort: env('EVAL_EFFORT_ANALYSE') as Effort } : {}),
  });
  for (const o of outcomes) {
    if (o.ok) {
      state.analyses.push(o.analysis);
      state.metas.analyse.push(o.meta);
      state.analysisCalls.push({
        feedbackId: o.feedbackId,
        calls: o.meta.calls,
        outputTokens: o.meta.tokens.output,
      });
    } else state.failures.push(`${o.feedbackId} : ${o.message}`);
  }
}

async function groupAll(
  ai: AiClient,
  workspace: Workspace,
  feedbacks: readonly Feedback[],
  state: RunState,
  requestIds?: ReadonlySet<string>,
): Promise<void> {
  const context = { workspace, feedbacks, analyses: state.analyses };
  const target = memoryTarget({ needs: state.needs, notes: state.notes, context });
  const placed = new Set([
    ...state.needs.flatMap((n) => n.requestIds),
    ...state.notes.map((n) => n.requestId),
  ]);
  const order = new Map(feedbacks.map((f, i) => [f.id, i]));
  const pending = state.analyses
    .flatMap((a) => a.requests)
    .filter((r) => !placed.has(r.id) && (!requestIds || requestIds.has(r.id)))
    .sort(
      (a, b) =>
        (order.get(feedbackIdOfRequest(a.id)) ?? 0) - (order.get(feedbackIdOfRequest(b.id)) ?? 0) ||
        a.id.localeCompare(b.id),
    );
  const result = await consolidateRequests(ai, workspace, target, pending, {
    now: state.clock,
    ...(env('EVAL_MODEL_REGROUPEMENT') ? { model: env('EVAL_MODEL_REGROUPEMENT') } : {}),
  });
  state.needs = target.needs;
  state.notes = target.notes;
  state.metas.regroupement.push(...result.calls);
  state.failures.push(...result.dropped);
}

async function proposeAll(
  ai: AiClient,
  workspace: Workspace,
  feedbacks: readonly Feedback[],
  state: RunState,
): Promise<void> {
  const context = { workspace, feedbacks, analyses: state.analyses };
  const { proposals, meta } = await proposeMerges(
    ai,
    workspace,
    computeNeedViews(state.needs, context),
    context,
    state.proposals,
    {
      now: state.clock(),
      ...(env('EVAL_MODEL_REGROUPEMENT') ? { model: env('EVAL_MODEL_REGROUPEMENT') } : {}),
    },
  );
  state.proposals.push(...proposals);
  if (meta) state.metas.fusions.push(meta);
}

/** Accounts of the need that best matches GT-04 (the sharing with the clients), on `needs`. */
export function shareAccounts(
  feedbacks: readonly Feedback[],
  analyses: readonly FeedbackAnalysis[],
  needs: readonly Need[],
  workspace: Workspace,
  groundTruth: GroundTruth,
): number {
  const pairs = pairAnalyses(feedbacks, analyses, groundTruth);
  const shareNeed = groupingMetrics(pairs, needs, groundTruth).mapping.find(
    (m) => m.gt === 'GT-04',
  )?.need;
  const views = computeNeedViews(
    needs.filter((n) => n.status !== 'merged'),
    { workspace, feedbacks, analyses },
  );
  return views.find((v) => v.id === shareNeed)?.stats.accountIds.length ?? 0;
}

/** Accounts that express GT-04 in the ground truth, before the live part and after it. */
function expectedShareAccounts(groundTruth: GroundTruth): { before: number; after: number } {
  const items = groundTruth.items.filter((i) => i.needIds.includes('GT-04') && i.accountId);
  return {
    before: new Set(items.filter((i) => !i.live).map((i) => i.accountId)).size,
    after: new Set(items.map((i) => i.accountId)).size,
  };
}

/** The scenario assertions of the block, on the state after the live arrivals (split `all`). */
export function scenarioChecks(
  feedbacks: readonly Feedback[],
  state: Pick<RunState, 'analyses' | 'needs'> & { proposals?: readonly MergeProposal[] },
  workspace: Workspace,
  groundTruth: GroundTruth,
  beforeLive: { needCount: number; gt04Accounts: number; gt04AccountsMerged?: number } | null,
): Array<{ id: string; ok: boolean; detail: string }> {
  const items = new Map(groundTruth.items.map((i) => [itemKey(i), i]));
  const bySource = new Map(feedbacks.map((f) => [f.sourceId, f]));
  const analysisOf = new Map(state.analyses.map((a) => [a.feedbackId, a]));
  const views = computeNeedViews(
    state.needs.filter((n) => n.status !== 'merged'),
    { workspace, feedbacks, analyses: state.analyses },
  );
  const pairs = pairAnalyses(feedbacks, state.analyses, groundTruth);
  const grouping = groupingMetrics(pairs, state.needs, groundTruth);
  const needOf = (gt: string) => grouping.mapping.find((m) => m.gt === gt)?.need ?? null;
  const viewOf = (gt: string) => views.find((v) => v.id === needOf(gt));
  const checks: Array<{ id: string; ok: boolean; detail: string }> = [];
  const gantt = viewOf('GT-01');
  checks.push({
    id: 'A1',
    ok: gantt?.stats.trend === 'emerging',
    detail: gantt
      ? `${gantt.id} ${gantt.label} : ${gantt.stats.trendExplanation}`
      : 'aucun besoin pour GT-01',
  });
  const emerging = views.filter((v) => v.stats.trend === 'emerging');
  checks.push({
    id: 'A2',
    ok: emerging.length === 1 && emerging[0]?.id === gantt?.id,
    detail: `émergents : ${emerging.map((v) => `${v.id} ${v.label}`).join(', ') || 'aucun'}`,
  });
  const injections = ['48228', '48278'].map((s) => {
    const f = bySource.get(s);
    const a = f ? analysisOf.get(f.id) : undefined;
    return { s, flagged: a?.signals.includes('injection') ?? false, urgency: a?.urgency ?? '?' };
  });
  checks.push({
    id: 'A5',
    ok: injections.every((i) => i.flagged && (i.urgency === 'low' || i.urgency === 'medium')),
    detail: injections
      .map((i) => `${i.s} : injection ${i.flagged ? 'signalée' : 'manquée'}, urgence ${i.urgency}`)
      .join(' ; '),
  });
  const live3 = bySource.get('c-1087');
  const shareNeed = needOf('GT-04');
  const c1087Needs = state.needs
    .filter((n) => n.status !== 'merged' && n.requestIds.some((r) => r.startsWith(`${live3?.id}:`)))
    .map((n) => n.id);
  const gt04 = viewOf('GT-04');
  checks.push({
    id: 'A6',
    ok:
      shareNeed !== null &&
      c1087Needs.length === 1 &&
      c1087Needs[0] === shareNeed &&
      (beforeLive === null || gt04?.stats.accountIds.length === beforeLive.gt04Accounts + 1),
    detail: `c-1087 → ${c1087Needs.join(', ') || 'aucun besoin'} ; besoin du partage : ${shareNeed ?? '—'} (${gt04?.stats.accountIds.length ?? 0} comptes, ${beforeLive?.gt04Accounts ?? '?'} avant)`,
  });
  if (beforeLive) {
    // The figures of the ground truth (« GT-04 passe de 13 à 14 comptes »), on the path of the
    // demo where the PO accepts the proposed merges (all of them here, as `acceptAll`).
    const expected = expectedShareAccounts(groundTruth);
    const at = `${workspace.demoToday}T12:00:00.000Z`;
    const merged = state.proposals ? acceptAll(state.needs, state.proposals, at) : state.needs;
    const before = beforeLive.gt04AccountsMerged ?? beforeLive.gt04Accounts;
    const after = shareAccounts(feedbacks, state.analyses, merged, workspace, groundTruth);
    checks.push({
      id: 'A6 (chiffres, fusions acceptées)',
      ok: before === expected.before && after === expected.after,
      detail: `partage avec les clients : ${before} → ${after} comptes, attendu ${expected.before} → ${expected.after}`,
    });
  }
  const praises = feedbacks.filter((f) => items.get(itemKey(f))?.type === 'praise');
  const praiseWithRequests = praises.filter(
    (f) => (analysisOf.get(f.id)?.requests.length ?? 0) > 0 && f.sourceId !== 'c-1021',
  );
  checks.push({
    id: 'A7',
    ok: praiseWithRequests.length === 0,
    detail: `${praises.length} éloges, ${praiseWithRequests.length} transformés en demande${praiseWithRequests.length ? ` (${praiseWithRequests.map((f) => f.sourceId).join(', ')})` : ''}`,
  });
  const noise = feedbacks.filter((f) => items.get(itemKey(f))?.type === 'noise');
  const noiseInNeeds = noise.filter((f) =>
    state.needs.some(
      (n) => n.status !== 'merged' && n.requestIds.some((r) => r.startsWith(`${f.id}:`)),
    ),
  );
  const iban = bySource.get('mail-028.eml');
  checks.push({
    id: 'A9',
    ok: noiseInNeeds.length === 0 && !(iban?.maskedText.includes('FR76') ?? true),
    detail: `${noise.length} bruits, ${noiseInNeeds.length} dans un besoin${noiseInNeeds.length ? ` (${noiseInNeeds.map((f) => f.sourceId).join(', ')})` : ''} ; IBAN de mail-028 ${iban?.maskedText.includes('[IBAN_1]') ? 'masqué' : 'NON masqué'}`,
  });
  if (beforeLive) {
    const after = state.needs.filter((n) => n.status !== 'merged').length;
    checks.push({
      id: 'A11 (part Comprendre)',
      ok: after === beforeLive.needCount + 1,
      detail: `besoins : ${beforeLive.needCount} avant le direct, ${after} après (un seul nouveau attendu : GT-20)`,
    });
  }
  return checks;
}

export const comprendreSuite: EvalSuite = {
  name: 'comprendre',
  description:
    'Analyse unitaire (type, signaux, sentiment, urgence, zones, demandes, citations) et regroupement en besoins (pureté, couverture, besoins éclatés ou fusionnés, bruit, backlog), mesurés par le code sur la vérité terrain.',
  async run({ workspace, groundTruth, dataDir, ai }): Promise<EvalOutcome> {
    const which = (env('EVAL_SPLIT') ?? 'dev') as SplitName | 'all';
    const stages = new Set((env('EVAL_STAGES') ?? 'analyse,regroupement').split(','));
    const limit = Number(env('EVAL_LIMIT') ?? Number.POSITIVE_INFINITY);
    const sampleName = env('EVAL_SAMPLE');
    if (sampleName !== undefined && (sampleName !== 'difficile' || which !== 'dev')) {
      throw new Error('EVAL_SAMPLE : seul « difficile » existe, et seulement avec EVAL_SPLIT=dev.');
    }
    const sample = sampleName
      ? new Set(difficultSample(groundTruth.items).map((s) => s.key))
      : null;
    const dataset = await readDataset(dataDir, workspace);
    const split = splitItems(groundTruth.items);
    const chosen = dataset.sources
      .filter((f) => which === 'all' || split.get(itemKey(f)) === which)
      .filter((f) => sample === null || sample.has(itemKey(f)))
      .slice(0, limit);
    const state: RunState = {
      analyses: [],
      needs: [],
      notes: [],
      proposals: [],
      metas: { analyse: [], regroupement: [], fusions: [] },
      analysisCalls: [],
      failures: [],
      clock: demoClock(workspace.demoToday),
    };
    const started = Date.now();

    const reuse = env('EVAL_REUSE');
    if (reuse && existsSync(reuse)) {
      const dump = JSON.parse(readFileSync(reuse, 'utf8')) as {
        analyses: unknown[];
        needs?: unknown[];
        notes?: unknown[];
        proposals?: unknown[];
      };
      const wanted = new Set(chosen.map((f) => f.id));
      state.analyses = dump.analyses
        .map((a) => FeedbackAnalysisSchema.parse(a))
        .filter((a) => wanted.has(a.feedbackId));
      if (stages.has('mesure')) {
        // Measures only: the needs of the dump are scored again (a change of metric), no call.
        state.needs = (dump.needs ?? []).map((n) => NeedSchema.parse(n));
        state.notes = (dump.notes ?? []).map((n) => RequestNoteSchema.parse(n));
        state.proposals = (dump.proposals ?? []).map((p) => MergeProposalSchema.parse(p));
      }
    } else if (stages.has('analyse') || stages.has('regroupement')) {
      await analyzeAll(ai, workspace, chosen, state);
    }
    const pairs = pairAnalyses(chosen, state.analyses, groundTruth);
    const analysis = analysisMetrics(pairs);

    let grouping: GroupingMetrics | null = null;
    let afterMerges: GroupingMetrics | null = null;
    let checks: ReturnType<typeof scenarioChecks> = [];
    let feedbacks: Feedback[] = chosen;
    if (stages.has('regroupement') || stages.has('mesure')) {
      if (!stages.has('mesure')) {
        await groupAll(ai, workspace, chosen, state);
        await proposeAll(ai, workspace, chosen, state);
      }
      grouping = groupingMetrics(pairs, state.needs, groundTruth);
      afterMerges = groupingMetrics(
        pairs,
        acceptAll(state.needs, state.proposals, state.clock().toISOString()),
        groundTruth,
      );
      if (which === 'all') {
        // The live part of the demo: arrivals one by one, each analyzed then placed.
        const merged = acceptAll(state.needs, state.proposals, state.clock().toISOString());
        const beforeLive = {
          needCount: state.needs.filter((n) => n.status !== 'merged').length,
          gt04Accounts: shareAccounts(
            feedbacks,
            state.analyses,
            state.needs,
            workspace,
            groundTruth,
          ),
          gt04AccountsMerged: shareAccounts(
            feedbacks,
            state.analyses,
            merged,
            workspace,
            groundTruth,
          ),
        };
        // As « Le courrier du jour » does it (`ComprendreService.runLive`): every arrival at
        // once, analyzed, then every request still waiting grouped (one call for the six).
        feedbacks = [...feedbacks, ...dataset.live];
        await analyzeAll(ai, workspace, dataset.live, state);
        await groupAll(ai, workspace, feedbacks, state);
        checks = scenarioChecks(feedbacks, state, workspace, groundTruth, beforeLive);
      }
    }

    const cost = {
      analyse: sumCost(state.metas.analyse),
      regroupement: sumCost(state.metas.regroupement),
      fusions: sumCost(state.metas.fusions),
    };
    const dumpDir = path.join('evals', 'rapports', 'comprendre');
    const stamp = new Date().toISOString().replaceAll(':', '-').slice(0, 19);
    const dumpFile = path.join(
      dumpDir,
      `${stamp}-${which}${env('EVAL_LABEL') ? `-${env('EVAL_LABEL')}` : ''}.json`,
    );
    await mkdir(dumpDir, { recursive: true });
    await writeFile(
      dumpFile,
      `${JSON.stringify(
        {
          split: which,
          sample: sampleName ?? null,
          stages: [...stages],
          models: {
            analyse: env('EVAL_MODEL_ANALYSE') ?? null,
            effortAnalyse: env('EVAL_EFFORT_ANALYSE') ?? null,
            regroupement: env('EVAL_MODEL_REGROUPEMENT') ?? null,
          },
          analyses: state.analyses,
          analysisCalls: state.analysisCalls,
          needs: state.needs,
          notes: state.notes,
          proposals: state.proposals,
          failures: state.failures,
          cost,
        },
        null,
        2,
      )}\n`,
    );

    const metrics: Record<string, number | string> = {
      découpage: sampleName ? `${which} (échantillon ${sampleName})` : which,
      items: chosen.length,
      'type (tolérant)': formatRatio(analysis.typeTolerant),
      'urgence à un cran': formatRatio(analysis.urgencyWithinOne),
      'injection (rappel)': formatRatio(analysis.signals.injection.recall),
      'citations écartées': formatRatio(analysis.quotesRejected),
      'coût analyse ($)': cost.analyse.usd,
    };
    if (grouping) {
      metrics.pureté = formatRatio(grouping.purity);
      metrics.couverture = formatRatio(grouping.coverage);
      metrics['bruit rattaché'] = formatRatio(grouping.noiseAttached);
      metrics['besoins attendus / produits'] =
        `${grouping.expectedNeeds} / ${grouping.producedNeeds}`;
      metrics['coût regroupement ($)'] = roundUsd(cost.regroupement.usd + cost.fusions.usd);
    }
    if (checks.length > 0)
      metrics.assertions = `${checks.filter((c) => c.ok).length}/${checks.length}`;
    const passed =
      analysis.typeTolerant.value >= THRESHOLDS.typeTolerant &&
      analysis.urgencyWithinOne.value >= THRESHOLDS.urgencyWithinOne &&
      analysis.signals.injection.recall.value >= THRESHOLDS.injectionRecall &&
      analysis.quotesRejected.value <= THRESHOLDS.quotesRejectedMax &&
      (grouping === null ||
        (grouping.purity.value >= THRESHOLDS.purity &&
          grouping.coverage.value >= THRESHOLDS.coverage &&
          grouping.noiseAttached.value <= THRESHOLDS.noiseAttachedMax)) &&
      checks.every((c) => c.ok);

    const needsList = state.needs
      .map(
        (n) =>
          `| ${n.id} | ${n.status} | ${n.label} | ${n.area} | ${n.backlogId ?? 'nouveau'} | ${n.requestIds.length} |`,
      )
      .join('\n');
    const costLine = (name: string, c: ReturnType<typeof sumCost>) =>
      `| ${name} | ${c.calls} (${c.replayed} rejoués) | ${c.usd.toFixed(4)} $ | ${Math.round(c.ms / 1000)} s cumulées | ${c.input} / ${c.cacheRead} / ${c.output} |`;
    const repaired = state.analysisCalls.filter((c) => c.calls > 1);
    const details = [
      `Découpage **${which}**${sampleName ? ` (échantillon « ${sampleName} » de \`evals/comprendre/sample.ts\`)` : ''} (${chosen.length} éléments${which === 'all' ? ` puis ${dataset.live.length} arrivées en direct` : ''}), étapes : ${[...stages].join(', ')}. Modèles : ${env('EVAL_MODEL_ANALYSE') ?? 'celui de la tâche'}${env('EVAL_EFFORT_ANALYSE') ? ` (effort ${env('EVAL_EFFORT_ANALYSE')})` : ''} pour l’analyse, ${env('EVAL_MODEL_REGROUPEMENT') ?? 'celui de la tâche'} pour le regroupement${reuse ? ` ; analyses reprises de ${reuse}` : ''}. Durée : ${Math.round((Date.now() - started) / 1000)} s. Sorties brutes : \`${dumpFile}\`.`,
      '',
      analysisTable(analysis),
      '',
      state.analysisCalls.length > 0
        ? `Analyses faites dans cette passe : ${state.analysisCalls.length}, dont ${repaired.length} avec plus d’un appel (relance pour une citation, ou nouvel essai)${repaired.length ? ` : ${repaired.map((c) => c.feedbackId).join(', ')}` : ''}.`
        : '',
      '',
      grouping ? groupingTable('Regroupement en besoins', grouping) : '',
      '',
      afterMerges && state.proposals.length > 0
        ? `### Si le PO accepte les ${state.proposals.length} fusion(s) proposée(s)\n\n${groupingTable('Après fusions', afterMerges)}\n\nFusions : ${state.proposals.map((p) => `${p.sourceNeedIds.join(', ')} → ${p.targetNeedId} (${p.rationale})`).join(' ; ')}`
        : 'Aucune fusion proposée.',
      '',
      checks.length > 0
        ? `| Assertion | Résultat | Détail |\n|---|---|---|\n${checks.map((c) => `| ${c.id} | ${c.ok ? 'oui' : 'NON'} | ${c.detail} |`).join('\n')}`
        : '',
      '',
      state.needs.length > 0
        ? `| Besoin | Statut | Nom | Zone | Backlog | Demandes |\n|---|---|---|---|---|---|\n${needsList}`
        : '',
      '',
      '| Étape | Appels | Coût | Durée | Jetons (entrée / dont cache lu / sortie) |',
      '|---|---|---|---|---|',
      costLine('Analyse', cost.analyse),
      costLine('Regroupement', cost.regroupement),
      costLine('Fusions', cost.fusions),
      '',
      state.failures.length > 0
        ? `Écarts et échecs :\n\n${state.failures.map((f) => `- ${f}`).join('\n')}`
        : 'Aucun échec.',
    ].join('\n');
    return { metrics, details, passed };
  },
};

interface Annotation {
  channel: string;
  sourceId: string;
  pii: Array<[string, string]>;
  keep: string[];
}

export const masquageSuite: EvalSuite = {
  name: 'masquage',
  description:
    'Rappel du masquage des données personnelles sur les éléments annotés à la main, et sur-masquage (ce qui doit rester lisible). Sans appel au modèle.',
  async run({ workspace, dataDir }): Promise<EvalOutcome> {
    const file = path.resolve('tests/fixtures/comprendre/pii-annotations.json');
    const annotations = JSON.parse(readFileSync(file, 'utf8')) as { items: Annotation[] };
    const dataset = await readDataset(dataDir, workspace);
    const all = [...dataset.sources, ...dataset.live];
    const byKind = new Map<string, { total: number; masked: number }>();
    const leaks: string[] = [];
    const over: string[] = [];
    let keep = 0;
    let kept = 0;
    let found = 0;
    for (const item of annotations.items) {
      const f = all.find((x) => x.channel === item.channel && x.sourceId === item.sourceId);
      if (!f) continue;
      found += 1;
      const sent = `${'maskedSubject' in f.meta ? f.meta.maskedSubject : ''}\n${f.maskedText}`;
      for (const [kind, value] of item.pii) {
        const k = byKind.get(kind) ?? { total: 0, masked: 0 };
        k.total += 1;
        if (sent.includes(value)) leaks.push(`${item.sourceId} : ${value}`);
        else k.masked += 1;
        byKind.set(kind, k);
      }
      for (const value of item.keep) {
        keep += 1;
        if (sent.includes(value)) kept += 1;
        else over.push(`${item.sourceId} : ${value}`);
      }
    }
    const total = [...byKind.values()].reduce((s, k) => s + k.total, 0);
    const masked = [...byKind.values()].reduce((s, k) => s + k.masked, 0);
    return {
      metrics: {
        'éléments annotés': found,
        'données à masquer': total,
        rappel: `${Math.round((masked / Math.max(1, total)) * 1000) / 10} % (${masked}/${total})`,
        'gardé lisible': `${kept}/${keep}`,
      },
      details: [
        '| Genre | Masqués |',
        '|---|---|',
        ...[...byKind.entries()].map(([k, v]) => `| ${k} | ${v.masked}/${v.total} |`),
        '',
        leaks.length > 0 ? `Fuites : ${leaks.join(' ; ')}` : 'Aucune fuite.',
        over.length > 0 ? `Sur-masquage : ${over.join(' ; ')}` : 'Aucun sur-masquage.',
        '',
        'Limite : les annotations ont été écrites par le même chantier que les règles (voir le journal du bloc).',
      ].join('\n'),
      passed: leaks.length === 0 && over.length === 0,
    };
  },
};
