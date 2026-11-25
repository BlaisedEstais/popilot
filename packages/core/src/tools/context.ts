/**
 * What the copilot's tools read, and what is computed once per question from it: the figures of
 * the needs (bloc « Comprendre », `computeNeedViews`), the items to prioritize (bloc « Arbitrer »,
 * `buildPriorityItems`) ranked with the weights of the « Priorisation » page, and lookups by id.
 * Pure: the server builds it from the Store, the evals and the tests from their datasets, the MCP
 * server from the same Store. Every tool of one answer reads the same snapshot.
 */
import type { Channel } from '../common.ts';
import type { Feedback, FeedbackAnalysis } from '../feedback.ts';
import type { Need, NeedView } from '../need.ts';
import { computeNeedViews, indexNeedContext, type NeedIndex } from '../needs/stats.ts';
import type {
  ExcludedItem,
  PrioritizationState,
  PriorityItem,
  WeightPresetId,
  Weights,
} from '../prioritization.ts';
import { buildPriorityItems } from '../scoring/items.ts';
import { type Rankings, rankAll } from '../scoring/ranking.ts';
import { matchingPreset, presetById } from '../scoring/weighted.ts';
import type { UserStory } from '../story.ts';
import type { Account, Prospect, Workspace } from '../workspace.ts';

/** The collections the tools read (the same as the Store's). */
export interface ToolData {
  workspace: Workspace;
  feedbacks: readonly Feedback[];
  analyses: readonly FeedbackAnalysis[];
  needs: readonly Need[];
  prioritization: PrioritizationState;
  stories: readonly UserStory[];
}

/** The weights a ranking is made with. */
export interface RankingWeights {
  weights: Weights;
  /** Objective the alignment is measured on, or null for the best of all objectives. */
  objectiveFocus: string | null;
  /** Preset these weights come from, or null for weights set by hand. */
  presetId: WeightPresetId | null;
}

/** The data, with what every tool needs computed once. */
export interface ToolIndex {
  data: ToolData;
  /** Lookups of the « Comprendre » block. */
  needIndex: NeedIndex;
  /** Every need with its figures (merged and rejected ones included). */
  needViews: NeedView[];
  needById: ReadonlyMap<string, NeedView>;
  feedbackById: ReadonlyMap<string, Feedback>;
  analysisByFeedback: ReadonlyMap<string, FeedbackAnalysis>;
  /** Active needs (proposed or accepted) that a feedback expresses. */
  needsOfFeedback: ReadonlyMap<string, string[]>;
  accounts: ReadonlyMap<string, Account>;
  prospects: ReadonlyMap<string, Prospect>;
  /** Items to prioritize, as the « Priorisation » page builds them. */
  items: PriorityItem[];
  /** Items left out of the ranking (in progress), with the reason. */
  excluded: ExcludedItem[];
  itemById: ReadonlyMap<string, PriorityItem>;
  /** The item of each active need (`N-002` → `JAL-134`, `N-001` → `N-001`). */
  itemOfNeed: ReadonlyMap<string, string>;
  /** The weights of the « Priorisation » page. */
  current: RankingWeights;
  /** The three rankings with the page's weights. */
  rankings: Rankings;
}

/**
 * The weights the « Priorisation » page uses (same rule as its API): untouched initial weights
 * mean « Équilibré »; otherwise the stored weights, with the preset they amount to.
 */
export function effectiveWeights(state: PrioritizationState, workspace: Workspace): RankingWeights {
  const objectiveIds = workspace.objectives.map((o) => o.id);
  const untouched =
    state.presetId === null &&
    state.objectiveFocus === null &&
    Object.values(state.weights).every((w) => w === 1);
  if (untouched) {
    const balanced = presetById('balanced');
    return { weights: { ...balanced.weights }, objectiveFocus: null, presetId: 'balanced' };
  }
  const focus =
    state.objectiveFocus !== null && objectiveIds.includes(state.objectiveFocus)
      ? state.objectiveFocus
      : null;
  return {
    weights: state.weights,
    objectiveFocus: focus,
    presetId: state.presetId ?? matchingPreset(state.weights, focus, objectiveIds),
  };
}

/** True for a need the PO still works with (proposed or accepted). */
export function isLiveNeed(need: Pick<Need, 'status'>): boolean {
  return need.status === 'proposed' || need.status === 'accepted';
}

/** Builds the index of one snapshot of the data. */
export function buildToolIndex(data: ToolData): ToolIndex {
  const needIndex = indexNeedContext({
    workspace: data.workspace,
    feedbacks: data.feedbacks,
    analyses: data.analyses,
  });
  const needViews = computeNeedViews(data.needs, needIndex);
  const needsOfFeedback = new Map<string, string[]>();
  for (const need of needViews) {
    if (!isLiveNeed(need)) continue;
    for (const id of need.stats.feedbackIds) {
      const list = needsOfFeedback.get(id) ?? [];
      if (!list.includes(need.id)) list.push(need.id);
      needsOfFeedback.set(id, list);
    }
  }
  const { items, excluded } = buildPriorityItems({
    workspace: data.workspace,
    needs: needViews,
    feedbacks: data.feedbacks,
    analyses: data.analyses,
    stories: data.stories,
    records: data.prioritization.items,
  });
  const itemOfNeed = new Map<string, string>();
  for (const item of items) for (const needId of item.needIds) itemOfNeed.set(needId, item.id);
  const current = effectiveWeights(data.prioritization, data.workspace);
  const rankings = rankAll(
    items.map((i) => i.row),
    {
      weights: current.weights,
      objectiveFocus: current.objectiveFocus,
      team: data.workspace.team,
    },
  );
  return {
    data,
    needIndex,
    needViews,
    needById: new Map(needViews.map((n) => [n.id, n])),
    feedbackById: needIndex.feedbacks,
    analysisByFeedback: needIndex.analyses,
    needsOfFeedback,
    accounts: needIndex.accounts,
    prospects: needIndex.prospects,
    items,
    excluded,
    itemById: new Map(items.map((i) => [i.id, i])),
    itemOfNeed,
    current,
    rankings,
  };
}

/** Folds a text for a search: lower case, no accents, typographic apostrophes as plain ones. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘ʼ]/g, "'").toLowerCase();
}

/** The words of a text, folded. */
export function wordsOf(text: string): string[] {
  return fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w !== '');
}

/** The words of a search (two letters at least), folded. */
export function searchWords(query: string): string[] {
  return wordsOf(query).filter((w) => w.length >= 2);
}

/** True when a word of the text starts with this word of the search (« lent » finds « lenteurs »). */
export function hasWord(words: readonly string[], wanted: string): boolean {
  return words.some((w) => w.startsWith(wanted));
}

/** True when every word of the search starts a word of the text. */
export function hasAllWords(words: readonly string[], wanted: readonly string[]): boolean {
  return wanted.every((q) => hasWord(words, q));
}

/** French names of the channels. */
export const CHANNEL_LABEL: Record<Channel, string> = {
  email: 'mail',
  ticket: 'ticket',
  comment: 'commentaire in-app',
  nps: 'réponse NPS',
  sales_note: 'note commerciale',
};

/** The deep link of an id in the app (a feedback, a need, an item, a story), or null. */
export function linkOf(id: string, index?: Pick<ToolIndex, 'itemById'>): string | null {
  if (/^FB-\d{4,}$/.test(id)) return `/feedbacks?fb=${id}`;
  if (/^US-\d{3,}$/.test(id)) return `/stories?story=${id}`;
  if (/^JAL-\d+$/.test(id)) return `/priorisation?item=${id}`;
  if (/^N-\d{3,}$/.test(id)) {
    // A new need is an item of its own: its rank is on « Priorisation », its evidence on « Besoins ».
    return `/besoins?besoin=${id}`;
  }
  return index?.itemById.has(id) ? `/priorisation?item=${id}` : null;
}
