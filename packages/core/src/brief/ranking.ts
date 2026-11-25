/**
 * The ranking the brief speaks of: the same items and the same pure functions as the
 * « Priorisation » page (`src/core/scoring/`), with the weights the PO saved, so that the brief
 * and the page always agree. The needs' figures come from the « Comprendre » block
 * (`computeNeedViews`).
 */
import type { Feedback, FeedbackAnalysis } from '../feedback.ts';
import type { Need, NeedView } from '../need.ts';
import { computeNeedViews } from '../needs/stats.ts';
import type {
  PrioritizationState,
  PriorityItem,
  WeightPresetId,
  Weights,
} from '../prioritization.ts';
import { buildPriorityItems } from '../scoring/items.ts';
import { type CapacityCheck, capacityCheck } from '../scoring/moscow.ts';
import { type Rankings, rankAll } from '../scoring/ranking.ts';
import { matchingPreset, presetById } from '../scoring/weighted.ts';
import type { UserStory } from '../story.ts';
import type { Workspace } from '../workspace.ts';

/** The weights the ranking uses. */
export interface RankingWeights {
  weights: Weights;
  objectiveFocus: string | null;
  presetId: WeightPresetId | null;
}

/**
 * The weights in use, read like the API of « Arbitrer » does (`arbitrerRoutes`): the untouched
 * initial weights of the Store mean « Équilibré »; otherwise the saved weights and focus.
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

/** Everything the brief reads of the state. */
export interface BriefState {
  workspace: Workspace;
  feedbacks: readonly Feedback[];
  analyses: readonly FeedbackAnalysis[];
  needs: readonly Need[];
  prioritization: PrioritizationState;
  stories: readonly UserStory[];
}

/** The ranking of the state, as the « Priorisation » page computes it. */
export interface RankingContext {
  needViews: NeedView[];
  items: PriorityItem[];
  byId: Map<string, PriorityItem>;
  /** Item of each need. */
  itemOfNeed: Map<string, PriorityItem>;
  settings: RankingWeights;
  rankings: Rankings;
  capacity: CapacityCheck;
}

/** Builds the ranking of a state. */
export function rankingContext(state: BriefState): RankingContext {
  const { workspace } = state;
  const needViews = computeNeedViews(state.needs, {
    workspace,
    feedbacks: state.feedbacks,
    analyses: state.analyses,
  });
  const { items } = buildPriorityItems({
    workspace,
    needs: needViews,
    feedbacks: state.feedbacks,
    analyses: state.analyses,
    stories: state.stories,
    records: state.prioritization.items,
  });
  const settings = effectiveWeights(state.prioritization, workspace);
  const rows = items.map((i) => i.row);
  const rankings = rankAll(rows, {
    weights: settings.weights,
    objectiveFocus: settings.objectiveFocus,
    team: workspace.team,
  });
  const itemOfNeed = new Map<string, PriorityItem>();
  for (const item of items) for (const id of item.needIds) itemOfNeed.set(id, item);
  return {
    needViews,
    items,
    byId: new Map(items.map((i) => [i.id, i])),
    itemOfNeed,
    settings,
    rankings,
    capacity: capacityCheck(rows, rankings.moscow, workspace.team),
  };
}
