/**
 * What a story is written from, gathered by code: the item to formalize (a backlog item, or a
 * need that no backlog item covers yet), the needs behind it, their verbatims (the quotes of the
 * extracted requests, contract A → C), the figures of the need (computed here, never by the
 * model) and the numbers found in all of it. The key verbatims come from distinct accounts first,
 * the biggest first, so that one loud account cannot fill the evidence. Pure.
 */
import type { Channel, PlanId, Signal } from '../common.ts';
import type { ExtractedRequest, Feedback, FeedbackAnalysis } from '../feedback.ts';
import type { Need } from '../need.ts';
import type { SplitStory, UserStory } from '../story.ts';
import type { Area, BacklogItem, Workspace } from '../workspace.ts';
import { numberSet } from './numbers.ts';

/** The app data a story is written from. */
export interface StoryData {
  /** Company context. */
  workspace: Workspace;
  /** Normalized feedbacks. */
  feedbacks: readonly Feedback[];
  /** Their analyses (extracted requests and quotes). */
  analyses: readonly FeedbackAnalysis[];
  /** Needs. */
  needs: readonly Need[];
}

/** One verbatim given to the writer: an exact quote, the feedback it comes from, and who said it. */
export interface StoryVerbatim {
  /** Feedback quoted. */
  feedbackId: string;
  /** Exact substring of the feedback's masked text. */
  quote: string;
  /** The request, as the analysis worded it. */
  statement: string;
  /** Whole masked text of the feedback (context for the writer). */
  text: string;
  /** Channel. */
  channel: Channel;
  /** When it was received. */
  receivedAt: string;
  /** Account, or null. */
  accountId: string | null;
  /** Prospect, or null. */
  prospectId: string | null;
  /** Name of the account or prospect, or « sans compte ». */
  who: string;
  /** Plan of the account or prospect, or null. */
  plan: PlanId | null;
  /** ARR of the account, or potential ARR of the prospect, in euros (0 when unknown). */
  weightEUR: number;
  /** Business signals of the feedback's analysis (`churn_risk`, `sales_blocker`…). */
  signals: Signal[];
}

/** Figures of the need, computed from all its verbatims. */
export interface StoryFacts {
  /** Distinct feedbacks. */
  feedbackCount: number;
  /** Distinct customer accounts. */
  accountCount: number;
  /** Distinct prospects. */
  prospectCount: number;
  /** Accounts by plan, biggest plan first. */
  accountsByPlan: Array<{ plan: PlanId; count: number }>;
  /** Feedbacks by channel, most frequent first. */
  channels: Array<{ channel: Channel; count: number }>;
  /** ARR of the accounts concerned, in euros. */
  arrEUR: number;
  /** Potential ARR of the prospects concerned, in euros. */
  potentialArrEUR: number;
  /** First and last occurrence, or null. */
  firstSeenAt: string | null;
  lastSeenAt: string | null;
}

/** A slice of a split, when the story to write is one of them. */
export interface StorySliceInput {
  /** Story that was split. */
  parentId: string;
  /** Slice number, from 1. */
  index: number;
  /** Number of slices. */
  count: number;
  /** The slice as the split proposed it. */
  slice: SplitStory;
  /** SPIDR pattern of the split. */
  pattern: string;
}

/** Everything the writer receives about the item. */
export interface StoryInput {
  /** Item id: a backlog id, or a need id. */
  itemId: string;
  /** Backlog item, or need without backlog item. */
  kind: 'backlog' | 'need';
  /** Backlog item, or null. */
  backlogItem: BacklogItem | null;
  /** Needs behind the item (accepted or proposed). */
  needs: Need[];
  /** Title of the item. */
  title: string;
  /** Description of the item (the backlog's, or the need's). */
  description: string;
  /** Product area. */
  area: Area | null;
  /** Key verbatims, in the order given to the writer. */
  verbatims: StoryVerbatim[];
  /** Verbatims of the need in all (the key ones are a selection). */
  totalVerbatims: number;
  /** Figures of the need. */
  facts: StoryFacts;
  /** The slice to write, when the story comes from a split; else null. */
  slice: StorySliceInput | null;
  /** Numbers found in all of it (to tell sourced figures from proposed ones). */
  knownNumbers: string[];
}

/** A candidate item for « Rédiger la story ». */
export interface StoryCandidate {
  /** Item id (backlog id or need id). */
  itemId: string;
  /** Backlog item, or need without backlog item. */
  kind: 'backlog' | 'need';
  /** Title. */
  title: string;
  /** Product area id. */
  area: string;
  /** Backlog status, or null for a need. */
  backlogStatus: BacklogItem['status'] | null;
  /** Backlog estimate, or null. */
  backlogPoints: number | null;
  /** Needs behind it. */
  needIds: string[];
  /** Feedbacks behind it. */
  feedbackCount: number;
  /** Distinct accounts behind it. */
  accountCount: number;
  /** Story already written for it, or null. */
  storyId: string | null;
}

const PLAN_ORDER: PlanId[] = ['enterprise', 'business', 'pro', 'free'];

/** Needs that still count (not rejected, not merged into another). */
function liveNeeds(needs: readonly Need[]): Need[] {
  return needs.filter((n) => n.status === 'proposed' || n.status === 'accepted');
}

/**
 * True when a quote is an exact substring of a feedback, as written or as the model saw it
 * (`untrusted(…)` turns « < » and « > » into « ‹ » and « › »).
 */
export function isExactQuote(text: string, quote: string): boolean {
  return text.includes(quote) || text.replaceAll('<', '‹').replaceAll('>', '›').includes(quote);
}

/** The needs behind an item: those attached to the backlog item, or the need itself. */
export function needsOfItem(itemId: string, needs: readonly Need[]): Need[] {
  const live = liveNeeds(needs);
  if (/^JAL-\d+$/.test(itemId)) return live.filter((n) => n.backlogId === itemId);
  return live.filter((n) => n.id === itemId);
}

/** Every verbatim of the needs, joined with its feedback and account (one per feedback). */
export function verbatimsOfNeeds(needs: readonly Need[], data: StoryData): StoryVerbatim[] {
  const analyses = new Map(data.analyses.map((a) => [a.feedbackId, a]));
  const feedbacks = new Map(data.feedbacks.map((f) => [f.id, f]));
  const accounts = new Map(data.workspace.accounts.map((a) => [a.id, a]));
  const prospects = new Map(data.workspace.prospects.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const out: StoryVerbatim[] = [];
  for (const need of needs) {
    for (const requestId of need.requestIds) {
      const feedbackId = requestId.split(':')[0] ?? '';
      if (seen.has(feedbackId)) continue;
      const feedback = feedbacks.get(feedbackId);
      const analysis = analyses.get(feedbackId);
      const request: ExtractedRequest | undefined = analysis?.requests.find(
        (r) => r.id === requestId,
      );
      // The quote must be an exact substring of the text the model saw (A's guard, checked again).
      if (!feedback || !request || !isExactQuote(feedback.maskedText, request.quote)) continue;
      seen.add(feedbackId);
      const account = feedback.accountId ? accounts.get(feedback.accountId) : undefined;
      const prospect = feedback.prospectId ? prospects.get(feedback.prospectId) : undefined;
      out.push({
        feedbackId,
        quote: request.quote,
        statement: request.statement,
        text: feedback.maskedText,
        channel: feedback.channel,
        receivedAt: feedback.receivedAt,
        accountId: feedback.accountId,
        prospectId: feedback.prospectId,
        who: account?.name ?? prospect?.name ?? 'sans compte',
        plan: account?.plan ?? prospect?.plan ?? null,
        weightEUR: account?.arrEUR ?? prospect?.potentialArrEUR ?? 0,
        signals: analysis?.signals ?? [],
      });
    }
  }
  return out;
}

/** Who a verbatim speaks for: its account, its prospect, or itself. */
function entityOf(v: StoryVerbatim): string {
  return v.accountId ?? v.prospectId ?? v.feedbackId;
}

/** True when the feedback puts a deal or a renewal at stake. */
function isBusinessCritical(v: StoryVerbatim): boolean {
  return v.signals.includes('sales_blocker') || v.signals.includes('churn_risk');
}

/**
 * The key verbatims: one per account or prospect first, those that put a deal or a renewal at
 * stake first, then the biggest ARR (within an account: a deal at stake, a figure, then the
 * longest quote), then the others by date, up to `max`.
 */
export function selectKeyVerbatims(verbatims: readonly StoryVerbatim[], max = 15): StoryVerbatim[] {
  const score = (v: StoryVerbatim) =>
    (isBusinessCritical(v) ? 2 : 0) + (/\d/.test(v.quote) ? 1 : 0);
  const byPreference = [...verbatims].sort(
    (a, b) =>
      score(b) - score(a) ||
      b.quote.length - a.quote.length ||
      b.receivedAt.localeCompare(a.receivedAt) ||
      a.feedbackId.localeCompare(b.feedbackId),
  );
  const firstOfEntity = new Map<string, StoryVerbatim>();
  for (const v of byPreference)
    if (!firstOfEntity.has(entityOf(v))) firstOfEntity.set(entityOf(v), v);
  const leaders = [...firstOfEntity.values()].sort(
    (a, b) =>
      Number(isBusinessCritical(b)) - Number(isBusinessCritical(a)) ||
      b.weightEUR - a.weightEUR ||
      b.receivedAt.localeCompare(a.receivedAt) ||
      a.feedbackId.localeCompare(b.feedbackId),
  );
  const chosen = leaders.slice(0, max);
  const taken = new Set(chosen.map((v) => v.feedbackId));
  const rest = [...verbatims]
    .filter((v) => !taken.has(v.feedbackId))
    .sort(
      (a, b) =>
        b.receivedAt.localeCompare(a.receivedAt) || a.feedbackId.localeCompare(b.feedbackId),
    );
  return [...chosen, ...rest].slice(0, max);
}

/** The figures of the need, from all its verbatims. */
export function factsOf(verbatims: readonly StoryVerbatim[], workspace: Workspace): StoryFacts {
  const accounts = new Map(workspace.accounts.map((a) => [a.id, a]));
  const prospects = new Map(workspace.prospects.map((p) => [p.id, p]));
  const accountIds = [...new Set(verbatims.flatMap((v) => (v.accountId ? [v.accountId] : [])))];
  const prospectIds = [...new Set(verbatims.flatMap((v) => (v.prospectId ? [v.prospectId] : [])))];
  const byPlan = new Map<PlanId, number>();
  for (const id of accountIds) {
    const plan = accounts.get(id)?.plan;
    if (plan) byPlan.set(plan, (byPlan.get(plan) ?? 0) + 1);
  }
  const byChannel = new Map<Channel, number>();
  for (const v of verbatims) byChannel.set(v.channel, (byChannel.get(v.channel) ?? 0) + 1);
  const dates = verbatims.map((v) => v.receivedAt).sort();
  return {
    feedbackCount: verbatims.length,
    accountCount: accountIds.length,
    prospectCount: prospectIds.length,
    accountsByPlan: PLAN_ORDER.filter((p) => byPlan.has(p)).map((plan) => ({
      plan,
      count: byPlan.get(plan) ?? 0,
    })),
    channels: [...byChannel.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([channel, count]) => ({ channel, count })),
    arrEUR: accountIds.reduce((sum, id) => sum + (accounts.get(id)?.arrEUR ?? 0), 0),
    potentialArrEUR: prospectIds.reduce(
      (sum, id) => sum + (prospects.get(id)?.potentialArrEUR ?? 0),
      0,
    ),
    firstSeenAt: dates[0] ?? null,
    lastSeenAt: dates.at(-1) ?? null,
  };
}

/** Euros as the model may write them: the exact figure, and in thousands (« 315 k€ »). */
function euroForms(eur: number): string[] {
  if (eur === 0) return ['0'];
  const k = eur / 1000;
  return [
    String(Math.round(eur)),
    String(Math.round(k)),
    k.toLocaleString('fr-FR', { maximumFractionDigits: 1, useGrouping: false }),
  ];
}

/** An error of the input (unknown item…), with a French message. */
export class StoryInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoryInputError';
  }
}

/** Gathers what the writer receives about an item. Throws `StoryInputError` for an unknown item. */
export function buildStoryInput(
  data: StoryData,
  itemId: string,
  options: { maxVerbatims?: number; slice?: StorySliceInput | null } = {},
): StoryInput {
  const { workspace } = data;
  const backlogItem = workspace.backlog.find((b) => b.id === itemId) ?? null;
  const needs = needsOfItem(itemId, data.needs);
  if (!backlogItem && needs.length === 0)
    throw new StoryInputError(
      `Item inconnu : ${itemId} (ni dans le backlog, ni parmi les besoins).`,
    );
  const primaryNeed = needs[0] ?? null;
  const title = backlogItem?.title ?? primaryNeed?.label ?? itemId;
  const description = backlogItem?.description ?? primaryNeed?.description ?? '';
  const areaId = backlogItem?.area ?? primaryNeed?.area ?? null;
  const area = workspace.product.areas.find((a) => a.id === areaId) ?? null;
  const all = verbatimsOfNeeds(needs, data);
  const verbatims = selectKeyVerbatims(all, options.maxVerbatims ?? 15);
  const facts = factsOf(all, workspace);
  const slice = options.slice ?? null;
  const knownNumbers = numberSet([
    title,
    description,
    ...needs.flatMap((n) => [n.label, n.description]),
    ...verbatims.flatMap((v) => [v.quote, v.text]),
    String(backlogItem?.storyPoints ?? ''),
    String(facts.feedbackCount),
    String(facts.accountCount),
    String(facts.prospectCount),
    ...facts.accountsByPlan.map((p) => String(p.count)),
    ...facts.channels.map((c) => String(c.count)),
    ...euroForms(facts.arrEUR),
    ...euroForms(facts.potentialArrEUR),
    ...(slice
      ? [slice.slice.title, slice.slice.iWant, slice.slice.scope, String(slice.slice.points)]
      : []),
  ]);
  return {
    itemId,
    kind: backlogItem ? 'backlog' : 'need',
    backlogItem,
    needs,
    title,
    description,
    area,
    verbatims,
    totalVerbatims: all.length,
    facts,
    slice,
    knownNumbers: [...knownNumbers].sort(),
  };
}

/** The items a story can be written from: open backlog items, and needs without backlog item. */
export function listStoryCandidates(
  data: StoryData,
  stories: readonly UserStory[],
): StoryCandidate[] {
  const storyOf = (itemId: string) =>
    [...stories]
      .filter((s) => s.itemId === itemId && s.parentId === null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.id ?? null;
  const count = (needs: Need[]) => {
    const verbatims = verbatimsOfNeeds(needs, data);
    return {
      feedbackCount: verbatims.length,
      accountCount: new Set(verbatims.flatMap((v) => (v.accountId ? [v.accountId] : []))).size,
    };
  };
  const fromNeeds: StoryCandidate[] = liveNeeds(data.needs)
    .filter((n) => n.backlogId === null)
    .map(
      (n): StoryCandidate => ({
        itemId: n.id,
        kind: 'need',
        title: n.label,
        area: n.area,
        backlogStatus: null,
        backlogPoints: null,
        needIds: [n.id],
        ...count([n]),
        storyId: storyOf(n.id),
      }),
    );
  const fromBacklog: StoryCandidate[] = data.workspace.backlog
    .filter((b) => b.status !== 'done')
    .map((b): StoryCandidate => {
      const needs = needsOfItem(b.id, data.needs);
      return {
        itemId: b.id,
        kind: 'backlog',
        title: b.title,
        area: b.area,
        backlogStatus: b.status,
        backlogPoints: b.storyPoints,
        needIds: needs.map((n) => n.id),
        ...count(needs),
        storyId: storyOf(b.id),
      };
    });
  return [...fromNeeds, ...fromBacklog].sort(
    (a, b) =>
      b.accountCount - a.accountCount ||
      b.feedbackCount - a.feedbackCount ||
      a.itemId.localeCompare(b.itemId),
  );
}
