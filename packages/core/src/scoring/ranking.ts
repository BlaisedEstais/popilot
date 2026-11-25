/**
 * Rankings by framework, from the same rows: RICE (score, then reach), weighted score (with the
 * PO's weights), MoSCoW (category, then the weighted score inside a category, since MoSCoW says
 * nothing of the order within a class). Ties are broken the same way everywhere, so the ranks
 * are deterministic (same inputs, same ranks), on the server and in the browser.
 */
import type { Framework, Moscow, ScoringRow, WeightPresetId, Weights } from '../prioritization.ts';
import type { Team } from '../workspace.ts';
import { riceScore } from './rice.ts';
import { presetFocus, WEIGHT_PRESETS, type WeightedScore, weightedScores } from './weighted.ts';

/** Order of the MoSCoW categories (unclassified last). */
export const MOSCOW_ORDER: Record<Moscow | 'none', number> = {
  must: 0,
  should: 1,
  could: 2,
  wont: 3,
  none: 4,
};

/** One ranking. */
export interface Ranking {
  framework: Framework;
  /** Item ids, best first. */
  order: string[];
  /** Rank of each item, 1 being the top. */
  rank: Map<string, number>;
}

/** The three rankings and the scores behind them. */
export interface Rankings {
  rice: Ranking;
  weighted: Ranking;
  moscow: Ranking;
  riceScores: Map<string, number | null>;
  weightedScores: Map<string, WeightedScore>;
}

/** What the rankings depend on besides the rows. */
export interface RankingSettings {
  weights: Weights;
  objectiveFocus: string | null;
  team: Team;
}

function desc(a: number | null | undefined, b: number | null | undefined): number {
  const x = a ?? Number.NEGATIVE_INFINITY;
  const y = b ?? Number.NEGATIVE_INFINITY;
  return x === y ? 0 : y > x ? 1 : -1;
}

function ranking(framework: Framework, order: string[]): Ranking {
  return { framework, order, rank: new Map(order.map((id, i) => [id, i + 1])) };
}

/** Ranks the rows with the three frameworks. */
export function rankAll(rows: readonly ScoringRow[], settings: RankingSettings): Rankings {
  const riceScores = new Map(rows.map((r) => [r.itemId, riceScore(r, settings.team)]));
  const weighted = weightedScores(rows, settings.weights, settings.objectiveFocus);
  const w = (id: string) => weighted.get(id)?.score ?? null;
  const rice = (id: string) => riceScores.get(id) ?? null;
  const byTitle = (a: ScoringRow, b: ScoringRow) =>
    a.title.localeCompare(b.title, 'fr') || a.itemId.localeCompare(b.itemId);
  const riceOrder = [...rows]
    .sort(
      (a, b) =>
        desc(rice(a.itemId), rice(b.itemId)) ||
        desc(a.reach, b.reach) ||
        desc(w(a.itemId), w(b.itemId)) ||
        byTitle(a, b),
    )
    .map((r) => r.itemId);
  const weightedOrder = [...rows]
    .sort(
      (a, b) =>
        desc(w(a.itemId), w(b.itemId)) ||
        desc(rice(a.itemId), rice(b.itemId)) ||
        desc(a.reach, b.reach) ||
        byTitle(a, b),
    )
    .map((r) => r.itemId);
  const moscowOrder = [...rows]
    .sort(
      (a, b) =>
        MOSCOW_ORDER[a.moscow ?? 'none'] - MOSCOW_ORDER[b.moscow ?? 'none'] ||
        desc(w(a.itemId), w(b.itemId)) ||
        desc(rice(a.itemId), rice(b.itemId)) ||
        byTitle(a, b),
    )
    .map((r) => r.itemId);
  return {
    rice: ranking('rice', riceOrder),
    weighted: ranking('weighted', weightedOrder),
    moscow: ranking('moscow', moscowOrder),
    riceScores,
    weightedScores: weighted,
  };
}

/** Rank of every item under each preset (how robust a rank is to the choice of weights). */
export function presetRanks(
  rows: readonly ScoringRow[],
  team: Team,
  objectiveIds: readonly string[],
): Map<WeightPresetId, Map<string, number>> {
  const result = new Map<WeightPresetId, Map<string, number>>();
  for (const preset of WEIGHT_PRESETS) {
    const r = rankAll(rows, {
      weights: preset.weights,
      objectiveFocus: presetFocus(preset, objectiveIds),
      team,
    });
    result.set(preset.id, r.weighted.rank);
  }
  return result;
}

/** Distance in ranks from which two frameworks are said to disagree: 20 % of the list, at least 3. */
export function divergenceThreshold(count: number): number {
  return Math.max(3, Math.ceil(count * 0.2));
}
