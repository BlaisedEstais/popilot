/**
 * The figures of a need (`NeedStats`), computed from its requests, their feedbacks and analyses,
 * and the workspace (accounts, prospects, demoToday). Deterministic and pure: the API, the
 * « Arbitrer » block and the evals call the same function, so that every screen shows the same
 * figures. Nothing here comes from the model.
 */
import { CHANNELS, type Channel, PLAN_IDS, URGENCIES, type Urgency } from '../common.ts';
import { type Feedback, type FeedbackAnalysis, feedbackIdOfRequest } from '../feedback.ts';
import type { Need, NeedStats, NeedView } from '../need.ts';
import type { Account, Prospect, Workspace } from '../workspace.ts';
import { parisDayOf } from './dates.ts';
import { trendOf, weeklySeries } from './trend.ts';

/** What the figures are computed from. */
export interface NeedContext {
  /** The company context (accounts, prospects, `demoToday`). */
  workspace: Workspace;
  /** Every feedback. */
  feedbacks: readonly Feedback[];
  /** Every analysis. */
  analyses: readonly FeedbackAnalysis[];
}

/** The same, indexed once for many needs. */
export interface NeedIndex {
  /** The company context. */
  workspace: Workspace;
  /** Feedbacks by id. */
  feedbacks: ReadonlyMap<string, Feedback>;
  /** Analyses by feedback id. */
  analyses: ReadonlyMap<string, FeedbackAnalysis>;
  /** Accounts by id. */
  accounts: ReadonlyMap<string, Account>;
  /** Prospects by id. */
  prospects: ReadonlyMap<string, Prospect>;
}

/** Indexes a context. */
export function indexNeedContext(context: NeedContext | NeedIndex): NeedIndex {
  if (context.feedbacks instanceof Map) return context as NeedIndex;
  const ctx = context as NeedContext;
  return {
    workspace: ctx.workspace,
    feedbacks: new Map(ctx.feedbacks.map((f) => [f.id, f])),
    analyses: new Map(ctx.analyses.map((a) => [a.feedbackId, a])),
    accounts: new Map(ctx.workspace.accounts.map((a) => [a.id, a])),
    prospects: new Map(ctx.workspace.prospects.map((p) => [p.id, p])),
  };
}

/** The feedbacks behind a need: distinct, known, oldest first (ties by id). */
export function feedbacksOfNeed(need: Pick<Need, 'requestIds'>, index: NeedIndex): Feedback[] {
  const seen = new Set<string>();
  const list: Feedback[] = [];
  for (const requestId of need.requestIds) {
    const id = feedbackIdOfRequest(requestId);
    if (seen.has(id)) continue;
    seen.add(id);
    const feedback = index.feedbacks.get(id);
    if (feedback) list.push(feedback);
  }
  return list.sort(
    (a, b) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt) || a.id.localeCompare(b.id),
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** The figures of one need. */
export function computeNeedStats(need: Need, context: NeedContext | NeedIndex): NeedStats {
  const index = indexNeedContext(context);
  const today = index.workspace.demoToday;
  const feedbacks = feedbacksOfNeed(need, index);

  const accounts = [
    ...new Set(feedbacks.map((f) => f.accountId).filter((id): id is string => id !== null)),
  ]
    .map((id) => index.accounts.get(id))
    .filter((a): a is Account => a !== undefined)
    .sort((a, b) => b.arrEUR - a.arrEUR || a.id.localeCompare(b.id));
  const prospects = [
    ...new Set(feedbacks.map((f) => f.prospectId).filter((id): id is string => id !== null)),
  ]
    .map((id) => index.prospects.get(id))
    .filter((p): p is Prospect => p !== undefined)
    .sort((a, b) => b.potentialArrEUR - a.potentialArrEUR || a.id.localeCompare(b.id));

  const days = feedbacks.map((f) => parisDayOf(f.receivedAt));
  const { trend, explanation, figures } = trendOf(days, today);

  const channels = CHANNELS.filter((c: Channel) => feedbacks.some((f) => f.channel === c));
  const planCounts = Object.fromEntries(
    PLAN_IDS.map((plan) => [plan, accounts.filter((a) => a.plan === plan).length]),
  ) as NeedStats['planCounts'];

  const analyses = feedbacks
    .map((f) => index.analyses.get(f.id))
    .filter((a): a is FeedbackAnalysis => a !== undefined);
  const signalCounts = {
    churn_risk: analyses.filter((a) => a.signals.includes('churn_risk')).length,
    sales_blocker: analyses.filter((a) => a.signals.includes('sales_blocker')).length,
    quantified: analyses.filter((a) => a.signals.includes('quantified')).length,
    injection: analyses.filter((a) => a.signals.includes('injection')).length,
  };
  const urgencyCounts = Object.fromEntries(
    URGENCIES.map((u) => [u, analyses.filter((a) => a.urgency === u).length]),
  ) as NeedStats['urgencyCounts'];
  const maxUrgency =
    [...URGENCIES].reverse().find((u: Urgency) => urgencyCounts[u] > 0) ?? (null as Urgency | null);
  const meanSentiment =
    analyses.length === 0
      ? null
      : round2(analyses.reduce((sum, a) => sum + a.sentiment, 0) / analyses.length);

  const first = feedbacks[0];
  const last = feedbacks.at(-1);
  return {
    feedbackIds: feedbacks.map((f) => f.id),
    accountIds: accounts.map((a) => a.id),
    prospectIds: prospects.map((p) => p.id),
    arrEUR: accounts.reduce((sum, a) => sum + a.arrEUR, 0),
    potentialArrEUR: prospects.reduce((sum, p) => sum + p.potentialArrEUR, 0),
    seats: accounts.reduce((sum, a) => sum + a.seats, 0),
    firstSeenAt: first?.receivedAt ?? need.createdAt,
    lastSeenAt: last?.receivedAt ?? need.createdAt,
    weekly: weeklySeries(days, today),
    trend,
    trendExplanation: explanation,
    trendFigures: figures,
    channels,
    planCounts,
    signalCounts,
    urgencyCounts,
    maxUrgency,
    meanSentiment,
  };
}

/** Every need with its figures, in the order given. */
export function computeNeedViews(
  needs: readonly Need[],
  context: NeedContext | NeedIndex,
): NeedView[] {
  const index = indexNeedContext(context);
  return needs.map((need) => ({ ...need, stats: computeNeedStats(need, index) }));
}
