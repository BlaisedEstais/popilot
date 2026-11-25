/**
 * The state of the « Priorisation » page: the weights (kept locally so that the sliders re-rank
 * at once, saved a moment later), and everything computed from the view by the pure functions of
 * `src/core/scoring` (rankings, capacity check, divergences, diff since the last photo).
 */

import type {
  PrioritizationView,
  PriorityItem,
  WeightPresetId,
  Weights,
} from '@popilot/core/prioritization.ts';
import { allDivergences, type ExplainContext } from '@popilot/core/scoring/explain.ts';
import { capacityCheck } from '@popilot/core/scoring/moscow.ts';
import { rankAll } from '@popilot/core/scoring/ranking.ts';
import { diffRankings } from '@popilot/core/scoring/snapshot.ts';
import { matchingPreset } from '@popilot/core/scoring/weighted.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSaveWeights } from './hooks.ts';
import { CHANNEL_LABEL, teamOf } from './labels.ts';

/** How long the rank deltas stay visible after a change of weights. */
const DELTA_MS = 4_000;

export function useBoard(view: PrioritizationView) {
  const team = useMemo(() => teamOf(view), [view]);
  const [weights, setWeightsState] = useState<Weights>(view.weights);
  const [focus, setFocusState] = useState<string | null>(view.objectiveFocus);
  const [previous, setPrevious] = useState<Map<string, number> | null>(null);
  const save = useSaveWeights();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const deltaTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const objectiveIds = useMemo(() => view.objectives.map((o) => o.id), [view.objectives]);
  const rows = useMemo(() => view.items.map((i) => i.row), [view.items]);
  const byId = useMemo(() => new Map(view.items.map((i) => [i.id, i])), [view.items]);

  const settings = useMemo(
    () => ({ weights, objectiveFocus: focus, team }),
    [weights, focus, team],
  );
  const rankings = useMemo(() => rankAll(rows, settings), [rows, settings]);
  const presetId: WeightPresetId | null = useMemo(
    () => matchingPreset(weights, focus, objectiveIds),
    [weights, focus, objectiveIds],
  );
  const capacity = useMemo(
    () => capacityCheck(rows, rankings.moscow, team),
    [rows, rankings, team],
  );
  const explainContext: ExplainContext = useMemo(
    () => ({ items: view.items, rankings, settings, objectives: view.objectives }),
    [view.items, rankings, settings, view.objectives],
  );
  const divergences = useMemo(() => allDivergences(explainContext), [explainContext]);
  const evidenceLabel = useMemo(() => {
    const labels = new Map<string, string>();
    for (const item of view.items)
      for (const e of item.facts.evidence)
        labels.set(e.feedbackId, `${CHANNEL_LABEL[e.channel].toLowerCase()}, ${e.orgLabel}`);
    return (id: string) => labels.get(id) ?? 'retour';
  }, [view.items]);
  const diffs = useMemo(() => {
    if (!view.baseline) return null;
    const options = {
      weights,
      objectiveFocus: focus,
      team,
      fromSnapshotId: view.baseline.id,
      toSnapshotId: 'current',
      label: evidenceLabel,
    };
    return {
      weighted: diffRankings(view.baseline.rows, rows, { ...options, framework: 'weighted' }),
      rice: diffRankings(view.baseline.rows, rows, { ...options, framework: 'rice' }),
      moscow: diffRankings(view.baseline.rows, rows, { ...options, framework: 'moscow' }),
    };
  }, [view.baseline, rows, weights, focus, team, evidenceLabel]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(deltaTimer.current);
    },
    [],
  );

  const commit = (nextWeights: Weights, nextFocus: string | null) => {
    setPrevious(rankings.weighted.rank);
    clearTimeout(deltaTimer.current);
    deltaTimer.current = setTimeout(() => setPrevious(null), DELTA_MS);
    setWeightsState(nextWeights);
    setFocusState(nextFocus);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      save.mutate({
        weights: nextWeights,
        objectiveFocus: nextFocus,
        presetId: matchingPreset(nextWeights, nextFocus, objectiveIds),
      });
    }, 600);
  };

  return {
    view,
    team,
    rows,
    byId,
    weights,
    focus,
    presetId,
    rankings,
    previous,
    capacity,
    explainContext,
    divergences,
    diffs,
    saving: save.isPending,
    saveError: save.error,
    setWeight: (criterion: keyof Weights, value: number) =>
      commit({ ...weights, [criterion]: value }, focus),
    setFocus: (next: string | null) => commit(weights, next),
    applyPreset: (id: WeightPresetId) => {
      const preset = view.presets.find((p) => p.id === id);
      if (preset) commit({ ...preset.weights }, preset.objectiveFocus);
    },
    item: (id: string): PriorityItem | undefined => byId.get(id),
  };
}

export type Board = ReturnType<typeof useBoard>;
