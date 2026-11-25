/**
 * The weighted score: five criteria brought between 0 and 1, then averaged with the PO's weights.
 * - Demande : accounts concerned (the RICE reach), divided by the largest reach of the list.
 * - Valeur : ARR of the accounts + potential ARR of the prospects, divided by the largest of the
 *   list. Counting accounts (demand) and euros (value) apart keeps both readings visible: the
 *   euros alone would give the big accounts all the say, the accounts alone would ignore them.
 * - Alignement : the model's 0-3 score on the objective in focus, or the best of all objectives
 *   when none is in focus, divided by 3.
 * - Urgence : the urgency points (organisations blocked, churn threats, blocked sales, high
 *   urgency, emerging trend), divided by the largest of the list.
 * - Facilité : 1 − ln(points) ÷ ln(40): 1 point gives 1, 40 points 0, and each doubling of the
 *   effort takes off about 0,19 (a log scale, as the Fibonacci scale is: estimates are relative).
 * A criterion still unknown (alignment before the model's proposal, effort before an estimate) is
 * left out and the weights of the others are rescaled; the score is then marked « partiel ».
 */
import type {
  Criterion,
  ScoringRow,
  WeightPreset,
  WeightPresetId,
  Weights,
} from '../prioritization.ts';
import { CRITERIA } from '../prioritization.ts';

/** Largest weight of a slider. */
export const WEIGHT_MAX = 5;
/** Effort at which the ease reaches 0, in points. */
export const EASE_ZERO_POINTS = 40;

/** Names of the criteria. */
export const CRITERION_LABEL: Record<Criterion, string> = {
  demand: 'Demande',
  value: 'Valeur',
  alignment: 'Alignement',
  urgency: 'Urgence',
  ease: 'Facilité',
};

/** How each criterion is computed, in one sentence (shown next to the sliders). */
export const CRITERION_HELP: Record<Criterion, string> = {
  demand:
    'Comptes clients concernés sur 90 jours, rapportés au besoin le plus demandé de la liste.',
  value:
    'ARR des comptes concernés + ARR potentiel des prospects, rapporté au plus élevé de la liste.',
  alignment:
    'Note de 0 à 3 proposée par le modèle pour l’objectif choisi (ou le meilleur des objectifs), divisée par 3.',
  urgency:
    'Points d’urgence par organisation (3 si bloquée, 2 si elle menace de partir, 1 par vente bloquée, 1 si urgence haute ; +3 si émergent), rapportés au plus urgent.',
  ease: 'Inverse de l’effort sur une échelle logarithmique : 1 point vaut 1, 40 points valent 0.',
};

/** The four presets of weights (sliders from 0 to 5). */
export const WEIGHT_PRESETS: readonly WeightPreset[] = [
  {
    id: 'balanced',
    label: 'Équilibré',
    description: 'Les cinq critères comptent autant : le point de départ de la discussion.',
    weights: { demand: 3, value: 3, alignment: 3, urgency: 3, ease: 3 },
    objectiveFocus: null,
  },
  {
    id: 'retention',
    label: 'Rétention',
    description:
      'Garder les clients : le nombre de comptes concernés et l’urgence (blocages, menaces de départ) d’abord, l’alignement mesuré sur l’objectif de churn (O1).',
    weights: { demand: 5, value: 2, alignment: 3, urgency: 5, ease: 2 },
    objectiveFocus: 'O1',
  },
  {
    id: 'enterprise',
    label: 'Croissance Enterprise',
    description:
      'Signer et étendre les grands comptes : l’ARR en jeu (clients et prospects) et l’objectif Enterprise (O2) d’abord.',
    weights: { demand: 1, value: 5, alignment: 5, urgency: 2, ease: 1 },
    objectiveFocus: 'O2',
  },
  {
    id: 'quick_wins',
    label: 'Quick wins',
    description: 'Livrer vite ce qui sert : la facilité (effort faible) d’abord, puis la demande.',
    weights: { demand: 3, value: 1, alignment: 1, urgency: 1, ease: 5 },
    objectiveFocus: null,
  },
];

/** A preset by id. */
export function presetById(id: WeightPresetId): WeightPreset {
  const preset = WEIGHT_PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`Preset inconnu : ${id}`);
  return preset;
}

/** The objective in focus of a preset, if the workspace has it (else the best of all objectives). */
export function presetFocus(preset: WeightPreset, objectiveIds: readonly string[]): string | null {
  return preset.objectiveFocus !== null && objectiveIds.includes(preset.objectiveFocus)
    ? preset.objectiveFocus
    : null;
}

/** Weights divided by their sum (all zero stays all zero). */
export function normalizedWeights(weights: Weights): Weights {
  const total = CRITERIA.reduce((s, c) => s + (weights[c] ?? 0), 0);
  return Object.fromEntries(
    CRITERIA.map((c) => [c, total === 0 ? 0 : (weights[c] ?? 0) / total]),
  ) as Weights;
}

/** The preset these weights and this focus amount to (same proportions), or null. */
export function matchingPreset(
  weights: Weights,
  focus: string | null,
  objectiveIds: readonly string[],
): WeightPresetId | null {
  const mine = normalizedWeights(weights);
  for (const preset of WEIGHT_PRESETS) {
    const theirs = normalizedWeights(preset.weights);
    const same = CRITERIA.every((c) => Math.abs((mine[c] ?? 0) - (theirs[c] ?? 0)) < 1e-9);
    if (same && presetFocus(preset, objectiveIds) === focus) return preset.id;
  }
  return null;
}

/** Ease of an effort, from 1 (1 point) to 0 (40 points or more). */
export function easeOf(points: number): number {
  const value = 1 - Math.log(Math.max(1, points)) / Math.log(EASE_ZERO_POINTS);
  return Math.min(1, Math.max(0, value));
}

/** Alignment of a row on the objective in focus (or the best one), from 0 to 3; null if unknown. */
export function alignmentOf(row: ScoringRow, focus: string | null): number | null {
  if (row.alignment.length === 0) return null;
  if (focus !== null) return row.alignment.find((a) => a.objectiveId === focus)?.score ?? null;
  return Math.max(...row.alignment.map((a) => a.score));
}

/** One criterion of one item. */
export interface CriterionScore {
  /** The figure before normalization (accounts, euros, 0-3, points, points of effort). */
  raw: number | null;
  /** Between 0 and 1, or null when unknown. */
  value: number | null;
  /** Weight given by the PO (0 to 5). */
  weight: number;
  /** Share of the score this criterion brings (they add up to the score), or null. */
  contribution: number | null;
}

/** The weighted score of an item. */
export interface WeightedScore {
  itemId: string;
  /** Between 0 and 1, or null when no weighted criterion is known. */
  score: number | null;
  /** True when a weighted criterion is unknown (left out). */
  partial: boolean;
  criteria: Record<Criterion, CriterionScore>;
}

/** The weighted score of every row (normalized against the whole list). */
export function weightedScores(
  rows: readonly ScoringRow[],
  weights: Weights,
  focus: string | null,
): Map<string, WeightedScore> {
  const max = (f: (r: ScoringRow) => number) => Math.max(0, ...rows.map(f));
  const maxReach = max((r) => r.reach);
  const maxValue = max((r) => r.arrEUR + r.potentialArrEUR);
  const maxUrgency = max((r) => r.urgency.points);
  const share = (x: number, m: number) => (m === 0 ? 0 : x / m);
  const result = new Map<string, WeightedScore>();
  for (const row of rows) {
    const alignment = alignmentOf(row, focus);
    const raws: Record<Criterion, { raw: number | null; value: number | null }> = {
      demand: { raw: row.reach, value: share(row.reach, maxReach) },
      value: {
        raw: row.arrEUR + row.potentialArrEUR,
        value: share(row.arrEUR + row.potentialArrEUR, maxValue),
      },
      alignment: { raw: alignment, value: alignment === null ? null : alignment / 3 },
      urgency: { raw: row.urgency.points, value: share(row.urgency.points, maxUrgency) },
      ease: {
        raw: row.effortPoints,
        value: row.effortPoints === null ? null : easeOf(row.effortPoints),
      },
    };
    const known = CRITERIA.filter((c) => (weights[c] ?? 0) > 0 && raws[c].value !== null);
    const total = known.reduce((s, c) => s + (weights[c] ?? 0), 0);
    const criteria = Object.fromEntries(
      CRITERIA.map((c) => {
        const weight = weights[c] ?? 0;
        const value = raws[c].value;
        const contribution =
          value === null || total === 0 || weight === 0 ? null : (weight * value) / total;
        return [c, { raw: raws[c].raw, value, weight, contribution }];
      }),
    ) as Record<Criterion, CriterionScore>;
    const score =
      total === 0 ? null : known.reduce((s, c) => s + (criteria[c].contribution ?? 0), 0);
    const partial = CRITERIA.some((c) => (weights[c] ?? 0) > 0 && raws[c].value === null);
    result.set(row.itemId, { itemId: row.itemId, score, partial, criteria });
  }
  return result;
}
