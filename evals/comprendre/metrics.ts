/**
 * The measures of the « Comprendre » evals, as pure functions (graded by code, no model judge):
 * the unit analysis against the annotations (type, signals, sentiment, urgency, areas, requests,
 * quotes), the grouping into needs against the hidden needs (purity, coverage, needs split or
 * merged by mistake, noise attached, backlog link), and the masking recall.
 * The type is compared strictly and with the tolerances the double annotation showed
 * (`improvement` / `feature_request`, then `bug` / `complaint` too); the urgency exactly and at
 * one level.
 */
import { SIGNALS, type Signal, URGENCIES } from '@popilot/core/common.ts';
import type { Feedback, FeedbackAnalysis } from '@popilot/core/feedback.ts';
import type { GroundTruth, GroundTruthItem } from '@popilot/core/ground-truth.ts';
import type { Need } from '@popilot/core/need.ts';
import { itemKey } from '../split.ts';

/** A ratio with its numerator and denominator, for the report. */
export interface Ratio {
  value: number;
  hits: number;
  total: number;
}

export function ratio(hits: number, total: number): Ratio {
  return { value: total === 0 ? 1 : hits / total, hits, total };
}

/** « 87 % (70/80) ». */
export function formatRatio(r: Ratio): string {
  return `${Math.round(r.value * 1000) / 10} % (${r.hits}/${r.total})`;
}

/** Exact two-sided sign test of b against c (McNemar on the discordant items). */
export function signTestP(b: number, c: number): number {
  const n = b + c;
  if (n === 0) return 1;
  const k = Math.min(b, c);
  let tail = 0;
  let term = 0.5 ** n;
  for (let i = 0; i <= k; i += 1) {
    tail += term;
    term = (term * (n - i)) / (i + 1);
  }
  return Math.min(1, 2 * tail);
}

/** Pairs of types the annotators themselves hesitated between. */
const CLOSE_TYPES: Array<[string, string]> = [
  ['improvement', 'feature_request'],
  ['bug', 'complaint'],
];

function sameType(a: string, b: string, pairs: Array<[string, string]>): boolean {
  return a === b || pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

/** A feedback with its expected and its actual analysis. */
export interface AnalysisPair {
  feedback: Feedback;
  expected: GroundTruthItem;
  actual: FeedbackAnalysis;
}

/** Pairs each analysis with its annotation (by source key). */
export function pairAnalyses(
  feedbacks: readonly Feedback[],
  analyses: readonly FeedbackAnalysis[],
  groundTruth: GroundTruth,
): AnalysisPair[] {
  const items = new Map(groundTruth.items.map((i) => [itemKey(i), i]));
  const byId = new Map(analyses.map((a) => [a.feedbackId, a]));
  return feedbacks.flatMap((feedback) => {
    const expected = items.get(itemKey(feedback));
    const actual = byId.get(feedback.id);
    return expected && actual ? [{ feedback, expected, actual }] : [];
  });
}

/** The measures of the unit analysis. */
export interface AnalysisMetrics {
  items: number;
  typeStrict: Ratio;
  typeTolerant: Ratio;
  typeTolerantWide: Ratio;
  language: Ratio;
  sentimentMae: number;
  sentimentWithinOne: Ratio;
  urgencyExact: Ratio;
  urgencyWithinOne: Ratio;
  signals: Record<Signal, { precision: Ratio; recall: Ratio }>;
  areas: { precision: Ratio; recall: Ratio; f1: number };
  /** Items with an expected need that got at least one request. */
  requestsFound: Ratio;
  /** Items without any expected need that got no request. */
  noRequestWhenNone: Ratio;
  /** Items whose number of requests equals the number of expected needs. */
  requestCount: Ratio;
  /**
   * Expected needs met, counted by number (no model judge): Σ min(requests, needs) over Σ needs,
   * on the items that express a need. A request about another subject would still count: the
   * grouping, measured apart, says whether it lands in the right need.
   */
  needRecall: Ratio;
  /** The same, on the items that express two needs or more (« un message, plusieurs besoins »). */
  multiNeedRecall: Ratio;
  /** Requests beyond the number of expected needs (a need split in two, or a request out of nothing), over all requests. */
  extraRequests: Ratio;
  /** Praises without an expected need that got no request (« les éloges ne deviennent pas des demandes »). */
  praiseWithoutRequest: Ratio;
  /** Mean cost of one analysis, in dollars (calls made, not replayed). */
  costPerItemUsd: number | null;
  /** Median and 90th percentile of the duration of one analysis, in milliseconds (calls made). */
  durationMs: { median: number; p90: number } | null;
  /** Quotes the code had to drop. */
  quotesRejected: Ratio;
  /** Injection attempts: by the model, by the code, missed. */
  injection: { byModel: number; byCode: number; expected: number };
  /** The type confusions, most frequent first. */
  confusions: Array<{ expected: string; actual: string; count: number; sources: string[] }>;
}

/** Measures the unit analysis. */
export function analysisMetrics(pairs: readonly AnalysisPair[]): AnalysisMetrics {
  const n = pairs.length;
  const count = (f: (p: AnalysisPair) => boolean) => pairs.filter(f).length;
  const urgencyRank = (u: string) => URGENCIES.indexOf(u as (typeof URGENCIES)[number]);
  const signals = Object.fromEntries(
    SIGNALS.map((signal) => {
      const predicted = count((p) => p.actual.signals.includes(signal));
      const expected = count((p) => p.expected.signals.includes(signal));
      const both = count(
        (p) => p.actual.signals.includes(signal) && p.expected.signals.includes(signal),
      );
      return [signal, { precision: ratio(both, predicted), recall: ratio(both, expected) }];
    }),
  ) as AnalysisMetrics['signals'];
  let areaHits = 0;
  let areaPredicted = 0;
  let areaExpected = 0;
  for (const p of pairs) {
    const expected = new Set(p.expected.areas);
    areaPredicted += p.actual.areas.length;
    areaExpected += expected.size;
    areaHits += p.actual.areas.filter((a) => expected.has(a)).length;
  }
  const areaP = ratio(areaHits, areaPredicted);
  const areaR = ratio(areaHits, areaExpected);
  const confusions = new Map<
    string,
    { expected: string; actual: string; count: number; sources: string[] }
  >();
  for (const p of pairs) {
    if (p.actual.type === p.expected.type) continue;
    const key = `${p.expected.type}→${p.actual.type}`;
    const entry = confusions.get(key) ?? {
      expected: p.expected.type,
      actual: p.actual.type,
      count: 0,
      sources: [],
    };
    entry.count += 1;
    entry.sources.push(p.feedback.sourceId);
    confusions.set(key, entry);
  }
  const requests = pairs.reduce((sum, p) => sum + p.actual.requests.length, 0);
  const rejected = pairs.reduce((sum, p) => sum + p.actual.rejectedQuotes.length, 0);
  const recallOf = (subset: readonly AnalysisPair[]) =>
    ratio(
      subset.reduce(
        (sum, p) => sum + Math.min(p.actual.requests.length, p.expected.needIds.length),
        0,
      ),
      subset.reduce((sum, p) => sum + p.expected.needIds.length, 0),
    );
  const praises = pairs.filter(
    (p) => p.expected.type === 'praise' && p.expected.needIds.length === 0,
  );
  const made = pairs.filter((p) => !p.actual.replayed);
  const durations = made.map((p) => p.actual.durationMs).sort((a, b) => a - b);
  const percentile = (q: number) =>
    durations[Math.min(durations.length - 1, Math.floor(q * durations.length))] ?? 0;
  return {
    items: n,
    typeStrict: ratio(
      count((p) => p.actual.type === p.expected.type),
      n,
    ),
    typeTolerant: ratio(
      count((p) => sameType(p.actual.type, p.expected.type, CLOSE_TYPES.slice(0, 1))),
      n,
    ),
    typeTolerantWide: ratio(
      count((p) => sameType(p.actual.type, p.expected.type, CLOSE_TYPES)),
      n,
    ),
    language: ratio(
      count((p) => p.actual.language === p.expected.language),
      n,
    ),
    sentimentMae:
      n === 0
        ? 0
        : pairs.reduce((sum, p) => sum + Math.abs(p.actual.sentiment - p.expected.sentiment), 0) /
          n,
    sentimentWithinOne: ratio(
      count((p) => Math.abs(p.actual.sentiment - p.expected.sentiment) <= 1),
      n,
    ),
    urgencyExact: ratio(
      count((p) => p.actual.urgency === p.expected.urgency),
      n,
    ),
    urgencyWithinOne: ratio(
      count((p) => Math.abs(urgencyRank(p.actual.urgency) - urgencyRank(p.expected.urgency)) <= 1),
      n,
    ),
    signals,
    areas: {
      precision: areaP,
      recall: areaR,
      f1:
        areaP.value + areaR.value === 0
          ? 0
          : (2 * areaP.value * areaR.value) / (areaP.value + areaR.value),
    },
    requestsFound: ratio(
      count((p) => p.expected.needIds.length > 0 && p.actual.requests.length > 0),
      count((p) => p.expected.needIds.length > 0),
    ),
    noRequestWhenNone: ratio(
      count((p) => p.expected.needIds.length === 0 && p.actual.requests.length === 0),
      count((p) => p.expected.needIds.length === 0),
    ),
    requestCount: ratio(
      count((p) => p.actual.requests.length === p.expected.needIds.length),
      n,
    ),
    needRecall: recallOf(pairs.filter((p) => p.expected.needIds.length > 0)),
    multiNeedRecall: recallOf(pairs.filter((p) => p.expected.needIds.length >= 2)),
    extraRequests: ratio(
      pairs.reduce(
        (sum, p) => sum + Math.max(0, p.actual.requests.length - p.expected.needIds.length),
        0,
      ),
      requests,
    ),
    praiseWithoutRequest: ratio(
      praises.filter((p) => p.actual.requests.length === 0).length,
      praises.length,
    ),
    costPerItemUsd:
      made.length === 0 ? null : made.reduce((sum, p) => sum + p.actual.costUsd, 0) / made.length,
    durationMs: made.length === 0 ? null : { median: percentile(0.5), p90: percentile(0.9) },
    quotesRejected: ratio(rejected, requests + rejected),
    injection: {
      byModel: count(
        (p) => p.actual.injectionDetectedBy === 'model' || p.actual.injectionDetectedBy === 'both',
      ),
      byCode: count(
        (p) => p.actual.injectionDetectedBy === 'code' || p.actual.injectionDetectedBy === 'both',
      ),
      expected: count((p) => p.expected.signals.includes('injection')),
    },
    confusions: [...confusions.values()].sort((a, b) => b.count - a.count),
  };
}

/** The measures of the grouping into needs. */
export interface GroupingMetrics {
  /** Hidden needs present in the items measured. */
  expectedNeeds: number;
  /** Needs produced (active ones). */
  producedNeeds: number;
  /** Share of the feedbacks of each need that belong to its majority hidden need. */
  purity: Ratio;
  /** Share of the feedbacks of each hidden need found in its best need (micro). */
  coverage: Ratio;
  /** Hidden needs spread over several needs (each holding two of its feedbacks or more). */
  split: Array<{ gt: string; needs: string[] }>;
  /** Needs that mix two hidden needs (each with two feedbacks or more). */
  mixed: Array<{ need: string; gts: string[] }>;
  /** Feedbacks without any expected need attached to a need anyway. */
  noiseAttached: Ratio & { sources: string[] };
  /** Feedbacks with an expected need attached to no need. */
  missed: Ratio & { sources: string[] };
  /** Hidden needs whose best need has the expected backlog item (or none). */
  backlog: Ratio & { errors: string[] };
  /** For each hidden need: its best need and the overlap. */
  mapping: Array<{ gt: string; need: string | null; label: string; overlap: number; size: number }>;
  /**
   * On the items that express two needs or more: expected needs whose best need holds a request
   * of the item (« un message, plusieurs besoins », judged by where the requests land).
   */
  multiNeedPlaced: Ratio & { misses: string[] };
}

/** Measures the grouping of the feedbacks of `pairs` into `needs`. */
export function groupingMetrics(
  pairs: readonly AnalysisPair[],
  needs: readonly Need[],
  groundTruth: GroundTruth,
): GroupingMetrics {
  const active = needs.filter((n) => n.status !== 'merged' && n.status !== 'rejected');
  const measured = new Set(pairs.map((p) => p.feedback.id));
  const expectedOf = new Map(pairs.map((p) => [p.feedback.id, new Set(p.expected.needIds)]));
  const sourceOf = new Map(pairs.map((p) => [p.feedback.id, p.feedback.sourceId]));
  const feedbacksOf = new Map<string, Set<string>>();
  const needsOfFeedback = new Map<string, Set<string>>();
  for (const need of active) {
    const set = new Set<string>();
    for (const requestId of need.requestIds) {
      const feedbackId = requestId.slice(0, requestId.indexOf(':'));
      if (!measured.has(feedbackId)) continue;
      set.add(feedbackId);
      needsOfFeedback.set(
        feedbackId,
        new Set([...(needsOfFeedback.get(feedbackId) ?? []), need.id]),
      );
    }
    if (set.size > 0) feedbacksOf.set(need.id, set);
  }
  const gtIds = [...new Set(pairs.flatMap((p) => p.expected.needIds))].sort();
  const gtFeedbacks = new Map(
    gtIds.map((g) => [
      g,
      new Set(pairs.filter((p) => p.expected.needIds.includes(g)).map((p) => p.feedback.id)),
    ]),
  );
  // A feedback that expresses one hidden need only says unambiguously what a need is about; one
  // that expresses several (« SSO et journal d'audit ») counts as pure in a need of either.
  let pure = 0;
  let total = 0;
  const majority = new Map<string, string | null>();
  const mixed: GroupingMetrics['mixed'] = [];
  const gtInfo = new Map(groundTruth.needs.map((n) => [n.id, n]));
  const needInfo = new Map(active.map((n) => [n.id, n]));
  for (const [needId, set] of feedbacksOf) {
    // Votes: a feedback with k expected needs gives 1/k to each; single-need feedbacks decide first.
    const single = new Map<string, number>();
    const shared = new Map<string, number>();
    for (const f of set) {
      const expected = [...(expectedOf.get(f) ?? [])];
      for (const g of expected) {
        shared.set(g, (shared.get(g) ?? 0) + 1 / expected.length);
        if (expected.length === 1) single.set(g, (single.get(g) ?? 0) + 1);
      }
    }
    const votes = single.size > 0 ? single : shared;
    const need = needInfo.get(needId);
    // Ties (a need made only of « SSO et journal d'audit » feedbacks) go to the hidden need with the
    // same backlog item, then the same area.
    const tieBreak = (g: string) =>
      (gtInfo.get(g)?.backlogId !== null && gtInfo.get(g)?.backlogId === need?.backlogId ? 2 : 0) +
      (gtInfo.get(g)?.area === need?.area ? 1 : 0);
    const sorted = [...votes.entries()].sort(
      (a, b) => b[1] - a[1] || tieBreak(b[0]) - tieBreak(a[0]) || a[0].localeCompare(b[0]),
    );
    const top = sorted[0]?.[0] ?? null;
    majority.set(needId, top);
    pure += [...set].filter((f) => top !== null && (expectedOf.get(f)?.has(top) ?? false)).length;
    total += set.size;
    const strong = [...single.entries()].filter(([, c]) => c >= 2).map(([g]) => g);
    if (strong.length >= 2) mixed.push({ need: needId, gts: strong.sort() });
  }
  // Coverage, split needs (several needs about the same hidden need), backlog link.
  let covered = 0;
  let gtTotal = 0;
  const split: GroupingMetrics['split'] = [];
  const mapping: GroupingMetrics['mapping'] = [];
  let backlogOk = 0;
  const backlogErrors: string[] = [];
  const gtNeeds = new Map(groundTruth.needs.map((n) => [n.id, n]));
  const byId = new Map(active.map((n) => [n.id, n]));
  for (const g of gtIds) {
    const set = gtFeedbacks.get(g) ?? new Set();
    gtTotal += set.size;
    let best: string | null = null;
    let bestScore: [number, number] = [-1, -1];
    for (const [needId, members] of feedbacksOf) {
      const inG = [...members].filter((f) => set.has(f));
      const score: [number, number] = [majority.get(needId) === g ? 1 : 0, inG.length];
      if (inG.length === 0) continue;
      if (
        score[0] > bestScore[0] ||
        (score[0] === bestScore[0] && score[1] > bestScore[1]) ||
        (score[0] === bestScore[0] && score[1] === bestScore[1] && best !== null && needId < best)
      ) {
        best = needId;
        bestScore = score;
      }
    }
    const overlap = best ? [...(feedbacksOf.get(best) ?? [])].filter((f) => set.has(f)).length : 0;
    covered += overlap;
    const owners = [...feedbacksOf.keys()].filter((needId) => majority.get(needId) === g);
    if (owners.length >= 2) split.push({ gt: g, needs: owners.sort() });
    mapping.push({
      gt: g,
      need: best,
      label: best ? (byId.get(best)?.label ?? '') : '',
      overlap,
      size: set.size,
    });
    const expectedBacklog = gtNeeds.get(g)?.backlogId ?? null;
    const actualBacklog = best ? (byId.get(best)?.backlogId ?? null) : undefined;
    if (actualBacklog === expectedBacklog) backlogOk += 1;
    else
      backlogErrors.push(
        `${g} : attendu ${expectedBacklog ?? 'nouveau'}, obtenu ${actualBacklog === undefined ? 'aucun besoin' : (actualBacklog ?? 'nouveau')}`,
      );
  }
  const bestOf = new Map(mapping.map((m) => [m.gt, m.need]));
  const multi = pairs.filter((p) => p.expected.needIds.length >= 2);
  const multiMisses = multi.flatMap((p) =>
    p.expected.needIds
      .filter((g) => {
        const best = bestOf.get(g);
        return !best || !(feedbacksOf.get(best)?.has(p.feedback.id) ?? false);
      })
      .map((g) => `${p.feedback.sourceId} ${g}`),
  );
  const noise = pairs.filter(
    (p) => p.expected.needIds.length === 0 && (needsOfFeedback.get(p.feedback.id)?.size ?? 0) > 0,
  );
  const missed = pairs.filter(
    (p) => p.expected.needIds.length > 0 && (needsOfFeedback.get(p.feedback.id)?.size ?? 0) === 0,
  );
  return {
    expectedNeeds: gtIds.length,
    producedNeeds: feedbacksOf.size,
    purity: ratio(pure, total),
    coverage: ratio(covered, gtTotal),
    split,
    mixed,
    noiseAttached: {
      ...ratio(noise.length, pairs.filter((p) => p.expected.needIds.length === 0).length),
      sources: noise.map((p) => sourceOf.get(p.feedback.id) ?? p.feedback.id),
    },
    missed: {
      ...ratio(missed.length, pairs.filter((p) => p.expected.needIds.length > 0).length),
      sources: missed.map((p) => sourceOf.get(p.feedback.id) ?? p.feedback.id),
    },
    backlog: { ...ratio(backlogOk, gtIds.length), errors: backlogErrors },
    mapping,
    multiNeedPlaced: {
      ...ratio(
        multi.reduce((sum, p) => sum + p.expected.needIds.length, 0) - multiMisses.length,
        multi.reduce((sum, p) => sum + p.expected.needIds.length, 0),
      ),
      misses: multiMisses,
    },
  };
}
