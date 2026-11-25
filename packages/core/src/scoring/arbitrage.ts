/**
 * The arbitration of the Must when they pass the DSDM ceiling (60 % of the cycle): instead of one
 * candidate (the lowest ranked Must with the weights of the moment), every Must with what taking
 * it out of the cycle would cost (points freed, accounts and ARR concerned, potential ARR, accounts
 * that threaten to leave, the objective it serves) and the weights under which it is the last
 * Must, the one the ceiling rule would move first. The PO decides; the code only lays out the
 * choice. Pure: the brief, the « MoSCoW et capacité » tab and the tests compute the same thing.
 */
import { z } from 'zod';
import type { PriorityItem, WeightPresetId } from '../prioritization.ts';
import { capacityCheck } from './moscow.ts';
import { presetRanks, type RankingSettings, rankAll } from './ranking.ts';
import { matchingPreset, WEIGHT_PRESETS } from './weighted.ts';

/** One Must that could leave the cycle, and what it would cost. */
export const MustOptionSchema = z.object({
  itemId: z.string().min(1),
  title: z.string().min(1),
  /** Effort, in points: what moving it frees. */
  points: z.number().positive(),
  /** Rank with the current weights (weighted score). */
  rank: z.number().int().min(1),
  /** Accounts concerned (90 days) and their ARR. */
  accounts: z.number().int().min(0),
  arrEUR: z.number().min(0),
  /** Prospects whose deal waits for it, and their potential ARR. */
  prospects: z.number().int().min(0),
  potentialArrEUR: z.number().min(0),
  /** Organisations that threaten to leave over it. */
  churn: z.array(z.string()),
  /** The objective it serves best (score 2 or 3 out of 3), or null. */
  objective: z.object({ id: z.string(), score: z.number() }).nullable(),
  /** Labels of the presets of weights under which it is the last Must. */
  lastUnder: z.array(z.string()),
  /** Moving it alone brings the Must under the ceiling. */
  enough: z.boolean(),
});
export type MustOption = z.infer<typeof MustOptionSchema>;

/** The arbitration, when the Must pass their ceiling. */
export const MustArbitrageSchema = z.object({
  /** Points of Must, and the ceiling (60 % of the cycle). */
  mustPoints: z.number().min(0),
  ceiling: z.number().min(0),
  /** Points of the cycle. */
  capacity: z.number().min(0),
  /** Points to take out of the Must, at least. */
  overflow: z.number().min(0),
  /** The Must, best ranked first with the current weights. */
  options: z.array(MustOptionSchema),
  /** Label of the current weights (« Équilibré »), or null for weights of the PO's own. */
  weightsLabel: z.string().nullable(),
});
export type MustArbitrage = z.infer<typeof MustArbitrageSchema>;

/** The arbitration of the Must, or null when they fit under the ceiling. Pure. */
export function mustArbitrage(
  items: readonly PriorityItem[],
  settings: RankingSettings,
  objectiveIds: readonly string[],
): MustArbitrage | null {
  const rows = items.map((i) => i.row);
  const rankings = rankAll(rows, settings);
  const cap = capacityCheck(rows, rankings.moscow, settings.team);
  if (cap.points.must <= cap.ceilings.must) return null;
  const rank = (id: string) => rankings.weighted.rank.get(id) ?? Number.MAX_SAFE_INTEGER;
  const musts = items
    .filter((i) => i.row.moscow === 'must' && i.row.effortPoints !== null)
    .sort((a, b) => rank(a.id) - rank(b.id));
  // Under each preset, the Must ranked lowest: the one the ceiling rule would move first.
  const byPreset = presetRanks(rows, settings.team, objectiveIds);
  const lastUnder = new Map<string, string[]>();
  for (const preset of WEIGHT_PRESETS) {
    const ranks = byPreset.get(preset.id as WeightPresetId);
    if (!ranks || musts.length === 0) continue;
    const last = [...musts].sort(
      (a, b) =>
        (ranks.get(b.id) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(a.id) ?? Number.MAX_SAFE_INTEGER),
    )[0];
    if (last) lastUnder.set(last.id, [...(lastUnder.get(last.id) ?? []), preset.label]);
  }
  const overflow = cap.points.must - cap.ceilings.must;
  const presetId = matchingPreset(settings.weights, settings.objectiveFocus, objectiveIds);
  return {
    mustPoints: cap.points.must,
    ceiling: cap.ceilings.must,
    capacity: cap.capacityPoints,
    overflow,
    weightsLabel: WEIGHT_PRESETS.find((p) => p.id === presetId)?.label ?? null,
    options: musts.map((item) => {
      const best = [...item.alignment]
        .filter((a) => a.score >= 2)
        .sort((a, b) => b.score - a.score || a.objectiveId.localeCompare(b.objectiveId))[0];
      const points = item.row.effortPoints as number;
      return {
        itemId: item.id,
        title: item.title,
        points,
        rank: rank(item.id),
        accounts: item.row.reach,
        arrEUR: item.row.arrEUR,
        prospects: item.facts.prospects.length,
        potentialArrEUR: item.row.potentialArrEUR,
        churn: [...item.facts.urgency.churn],
        objective: best ? { id: best.objectiveId, score: best.score } : null,
        lastUnder: lastUnder.get(item.id) ?? [],
        enough: points >= overflow,
      };
    }),
  };
}
