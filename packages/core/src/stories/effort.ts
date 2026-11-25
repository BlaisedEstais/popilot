/**
 * The effort of an item as its stories give it, for the prioritization (contract B ↔ C: the PO
 * first, then the story's estimate, then the backlog's points, then the model's estimate in
 * `score_item`). A split item weighs the sum of the stories created from it. Pure.
 */
import type { UserStory } from '../story.ts';

/** The effort of an item, from its stories. */
export interface StoryEffort {
  /** Points. */
  points: number;
  /** Stories it comes from. */
  storyIds: string[];
  /** True when the PO set the points of one of them. */
  setByPo: boolean;
  /** Where the figure comes from, in French (« estimation de la story US-002 »). */
  rationale: string;
}

/**
 * The effort of an item from its stories, or null when none was written. The latest top-level
 * story counts; once split into created stories, their sum counts instead.
 */
export function storyEffortForItem(
  stories: readonly UserStory[],
  itemId: string,
): StoryEffort | null {
  const parent = [...stories]
    .filter((s) => s.itemId === itemId && s.parentId === null && s.status !== 'sketch')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (!parent) return null;
  const children = stories.filter((s) => parent.split?.createdStoryIds.includes(s.id));
  if (children.length > 0) {
    const points = children.reduce((sum, s) => sum + s.estimation.points, 0);
    return {
      points,
      storyIds: children.map((s) => s.id),
      setByPo: children.some((s) => s.estimation.origin === 'po'),
      rationale: `somme des stories découpées de ${parent.id} (${children.map((s) => `${s.id} : ${s.estimation.points}`).join(', ')})`,
    };
  }
  return {
    points: parent.estimation.points,
    storyIds: [parent.id],
    setByPo: parent.estimation.origin === 'po',
    rationale: `estimation de la story ${parent.id}${parent.estimation.origin === 'po' ? ' (fixée par le PO)' : ' par comparaison aux stories de référence'}`,
  };
}
