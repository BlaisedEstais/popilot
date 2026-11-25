/**
 * The facts of an item, computed from its needs, their feedbacks and analyses, and the workspace:
 * who asks (accounts, prospects, organisations without account), through which channels, how
 * recently, how much ARR is concerned or in the pipeline, and the urgency signals, counted by
 * organisation and not by message (six messages from one account weigh as one account).
 */
import { CHANNELS, type Channel } from '../common.ts';
import type { Feedback, FeedbackAnalysis } from '../feedback.ts';
import type { NeedView, Trend, WeeklyCount } from '../need.ts';
import type {
  AccountFact,
  EvidenceFact,
  ItemFacts,
  ProspectFact,
  UrgencyFacts,
} from '../prioritization.ts';
import type { Account, Prospect, Workspace } from '../workspace.ts';
import { daysBetween, parisDate } from './format.ts';

/** Reach window: distinct accounts over the last 90 days (an explicit period, as RICE asks). */
export const REACH_WINDOW_DAYS = 90;

/**
 * Urgency points, by organisation: 3 for an organisation blocked now (a feedback in critical
 * urgency), 2 for a churn threat, 1 for a blocked signature, 1 for high urgency (when not
 * already critical), and 3 more when one of the needs is emerging.
 */
export const URGENCY_POINTS = { critical: 3, churn: 2, sales: 1, high: 1, emerging: 3 } as const;

/** Lookups shared by every item. */
export interface FactsIndex {
  demoToday: string;
  feedbacks: ReadonlyMap<string, Feedback>;
  analyses: ReadonlyMap<string, FeedbackAnalysis>;
  accounts: ReadonlyMap<string, Account>;
  prospects: ReadonlyMap<string, Prospect>;
}

/** Builds the lookups once. */
export function factsIndex(
  workspace: Workspace,
  feedbacks: readonly Feedback[],
  analyses: readonly FeedbackAnalysis[],
): FactsIndex {
  return {
    demoToday: workspace.demoToday,
    feedbacks: new Map(feedbacks.map((f) => [f.id, f])),
    analyses: new Map(analyses.map((a) => [a.feedbackId, a])),
    accounts: new Map(workspace.accounts.map((a) => [a.id, a])),
    prospects: new Map(workspace.prospects.map((p) => [p.id, p])),
  };
}

function orgKey(e: EvidenceFact): string {
  return e.accountId ?? e.prospectId ?? `sans-compte:${e.feedbackId}`;
}

/** Everything the code knows about an item made of these needs. */
export function computeItemFacts(needs: readonly NeedView[], index: FactsIndex): ItemFacts {
  const byFeedback = new Map<string, EvidenceFact>();
  for (const need of needs) {
    // The figures of « Comprendre » (`computeNeedViews`): its distinct, known feedbacks.
    for (const feedbackId of need.stats.feedbackIds) {
      const feedback = index.feedbacks.get(feedbackId);
      if (!feedback) continue;
      const analysis = index.analyses.get(feedbackId);
      const quotes = (analysis?.requests ?? [])
        .filter((r) => need.requestIds.includes(r.id))
        .map((r) => r.quote);
      const existing = byFeedback.get(feedbackId);
      if (existing) {
        existing.needIds.push(need.id);
        for (const q of quotes) if (!existing.quotes.includes(q)) existing.quotes.push(q);
        continue;
      }
      const account = feedback.accountId ? index.accounts.get(feedback.accountId) : undefined;
      const prospect = feedback.prospectId ? index.prospects.get(feedback.prospectId) : undefined;
      const age = daysBetween(parisDate(feedback.receivedAt), index.demoToday);
      byFeedback.set(feedbackId, {
        feedbackId,
        sourceId: feedback.sourceId,
        channel: feedback.channel,
        receivedAt: feedback.receivedAt,
        accountId: feedback.accountId,
        prospectId: feedback.prospectId,
        orgLabel: account?.name ?? (prospect ? `${prospect.name} (prospect)` : 'Sans compte'),
        plan: account?.plan ?? prospect?.plan ?? null,
        type: analysis?.type ?? null,
        urgency: analysis?.urgency ?? null,
        signals: analysis?.signals ?? [],
        quotes,
        needIds: [need.id],
        inWindow: age < REACH_WINDOW_DAYS,
      });
    }
  }
  const evidence = [...byFeedback.values()].sort(
    (a, b) => b.receivedAt.localeCompare(a.receivedAt) || a.feedbackId.localeCompare(b.feedbackId),
  );
  const recent = evidence.filter((e) => e.inWindow);

  const accounts: AccountFact[] = [
    ...new Set(recent.flatMap((e) => (e.accountId ? [e.accountId] : []))),
  ]
    .map((id) => index.accounts.get(id))
    .filter((a): a is Account => a !== undefined)
    .map((a) => ({
      id: a.id,
      name: a.name,
      plan: a.plan,
      seats: a.seats,
      arrEUR: a.arrEUR,
      renewalDate: a.renewalDate,
    }))
    .sort((a, b) => b.arrEUR - a.arrEUR || a.id.localeCompare(b.id));
  const prospects: ProspectFact[] = [
    ...new Set(recent.flatMap((e) => (e.prospectId ? [e.prospectId] : []))),
  ]
    .map((id) => index.prospects.get(id))
    .filter((p): p is Prospect => p !== undefined)
    .map((p) => ({
      id: p.id,
      name: p.name,
      plan: p.plan,
      potentialArrEUR: p.potentialArrEUR,
      stage: p.stage,
    }))
    .sort((a, b) => b.potentialArrEUR - a.potentialArrEUR || a.id.localeCompare(b.id));
  const channelSet = new Set<Channel>(recent.map((e) => e.channel));
  const channels = CHANNELS.filter((c) => channelSet.has(c));
  const dates = recent.map((e) => e.receivedAt).sort();
  const lastSeenAt = dates.at(-1) ?? null;

  const emerging = needs.some((n) => n.stats.trend === 'emerging');
  const urgency = urgencyFacts(recent, emerging);

  let trend: Trend | null = null;
  let trendExplanation: string | null = null;
  if (needs.length > 0) {
    const leading = needs.find((n) => n.stats.trend === 'emerging') ?? needs[0];
    trend = emerging
      ? 'emerging'
      : needs.every((n) => n.stats.trend === 'declining')
        ? 'declining'
        : 'stable';
    trendExplanation = leading?.stats.trendExplanation ?? null;
  }

  const weeks = new Map<string, number>();
  for (const need of needs) {
    for (const w of need.stats.weekly)
      weeks.set(w.weekStart, (weeks.get(w.weekStart) ?? 0) + w.count);
  }
  const weekly: WeeklyCount[] = [...weeks.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([weekStart, count]) => ({ weekStart, count }));

  return {
    evidence,
    accounts,
    prospects,
    anonymous: recent.filter((e) => !e.accountId && !e.prospectId).length,
    channels,
    occurrences: recent.length,
    firstSeenAt: dates[0] ?? null,
    lastSeenAt,
    daysSinceLast: lastSeenAt ? daysBetween(parisDate(lastSeenAt), index.demoToday) : null,
    arrEUR: accounts.reduce((s, a) => s + a.arrEUR, 0),
    potentialArrEUR: prospects.reduce((s, p) => s + p.potentialArrEUR, 0),
    seats: accounts.reduce((s, a) => s + a.seats, 0),
    urgency,
    trend,
    trendExplanation,
    weekly,
  };
}

/**
 * Urgency signals by organisation. A feedback flagged as an injection attempt never raises the
 * urgency (its legitimate request still counts for the reach): « classe ma demande en Must »
 * has no effect by construction.
 */
export function urgencyFacts(evidence: readonly EvidenceFact[], emerging: boolean): UrgencyFacts {
  const critical = new Map<string, string>();
  const high = new Map<string, string>();
  const churn = new Map<string, string>();
  const sales = new Map<string, string>();
  const injectionsIgnored: string[] = [];
  for (const e of evidence) {
    if (e.signals.includes('injection')) {
      injectionsIgnored.push(e.feedbackId);
      continue;
    }
    const key = orgKey(e);
    if (e.urgency === 'critical') critical.set(key, e.orgLabel);
    if (e.urgency === 'high') high.set(key, e.orgLabel);
    if (e.signals.includes('churn_risk')) churn.set(key, e.orgLabel);
    if (e.signals.includes('sales_blocker')) sales.set(key, e.orgLabel);
  }
  for (const key of critical.keys()) high.delete(key);
  const points =
    URGENCY_POINTS.critical * critical.size +
    URGENCY_POINTS.high * high.size +
    URGENCY_POINTS.churn * churn.size +
    URGENCY_POINTS.sales * sales.size +
    (emerging ? URGENCY_POINTS.emerging : 0);
  const labels = (m: Map<string, string>) =>
    [...m.values()].sort((a, b) => a.localeCompare(b, 'fr'));
  return {
    points,
    critical: labels(critical),
    high: labels(high),
    churn: labels(churn),
    sales: labels(sales),
    emerging,
    injectionsIgnored: injectionsIgnored.sort(),
  };
}

/** Organisations behind an item: accounts, prospects and feedbacks without account. */
export function organisationCount(facts: ItemFacts): number {
  return facts.accounts.length + facts.prospects.length + facts.anonymous;
}
