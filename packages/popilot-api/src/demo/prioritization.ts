/**
 * The V1's prioritization view, computed in the browser by the V1 core on the V1 demo state
 * (`data/demo/workspace.json` and `data/demo/etat/*.json`), the way the V1 server builds it
 * (`src/server/routes/arbitrer.ts`, `ArbitrerService.view`). The portage serves the same view under
 * `/popilot/api/prioritization`; this one keeps the screen alive before it.
 */

import { FeedbackAnalysisSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { NeedSchema } from '@popilot/core/need.ts';
import { computeNeedViews } from '@popilot/core/needs/stats.ts';
import {
  type PrioritizationState,
  PrioritizationStateSchema,
  type PrioritizationView,
  PrioritizationViewSchema,
  type WeightsUpdate,
} from '@popilot/core/prioritization.ts';
import { buildPriorityItems } from '@popilot/core/scoring/items.ts';
import { makeSnapshot } from '@popilot/core/scoring/snapshot.ts';
import {
  matchingPreset,
  presetById,
  presetFocus,
  WEIGHT_PRESETS,
} from '@popilot/core/scoring/weighted.ts';
import { UserStorySchema } from '@popilot/core/story.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import { z } from 'zod';
import analysesJson from '../../../../data/demo/etat/analyses.json' with { type: 'json' };
import feedbacksJson from '../../../../data/demo/etat/feedbacks.json' with { type: 'json' };
import needsJson from '../../../../data/demo/etat/needs.json' with { type: 'json' };
import prioritizationJson from '../../../../data/demo/etat/prioritization.json' with {
  type: 'json',
};
import storiesJson from '../../../../data/demo/etat/stories.json' with { type: 'json' };
import workspaceJson from '../../../../data/demo/workspace.json' with { type: 'json' };

const workspace = WorkspaceSchema.parse(workspaceJson);
const feedbacks = z.array(FeedbackSchema).parse(feedbacksJson);
const analyses = z.array(FeedbackAnalysisSchema).parse(analysesJson);
const needs = z.array(NeedSchema).parse(needsJson);
const stories = z.array(UserStorySchema).parse(storiesJson);
const initialState = PrioritizationStateSchema.parse(prioritizationJson);

export class DemoPrioritization {
  private state: PrioritizationState = structuredClone(initialState);

  private effective() {
    const objectiveIds = workspace.objectives.map((o) => o.id);
    const s = this.state;
    const untouched =
      s.presetId === null &&
      s.objectiveFocus === null &&
      Object.values(s.weights).every((w) => w === 1);
    if (untouched) {
      const balanced = presetById('balanced');
      return {
        weights: { ...balanced.weights },
        objectiveFocus: null,
        presetId: 'balanced' as const,
      };
    }
    const focus =
      s.objectiveFocus !== null && objectiveIds.includes(s.objectiveFocus)
        ? s.objectiveFocus
        : null;
    return {
      weights: s.weights,
      objectiveFocus: focus,
      presetId: s.presetId ?? matchingPreset(s.weights, focus, objectiveIds),
    };
  }

  private context() {
    return {
      workspace,
      needs: computeNeedViews(needs, { workspace, feedbacks, analyses }),
      feedbacks,
      analyses,
      stories,
      records: this.state.items,
    };
  }

  view(): PrioritizationView {
    const { items, excluded } = buildPriorityItems(this.context());
    const objectiveIds = workspace.objectives.map((o) => o.id);
    return PrioritizationViewSchema.parse({
      items,
      excluded,
      ...this.effective(),
      presets: WEIGHT_PRESETS.map((p) => ({ ...p, objectiveFocus: presetFocus(p, objectiveIds) })),
      objectives: workspace.objectives.map((o) => ({ id: o.id, label: o.label, target: o.target })),
      team: {
        velocityPointsPerSprint: workspace.team.velocityPointsPerSprint,
        sprintWeeks: workspace.team.sprintWeeks,
        capacityPoints: workspace.team.cycle.capacityPoints,
        sprints: workspace.team.cycle.sprints,
        cycleLabel: workspace.team.cycle.label,
      },
      snapshots: this.state.snapshots.map((s) => ({
        id: s.id,
        takenAt: s.takenAt,
        trigger: s.trigger,
        label: s.label,
      })),
      baseline: this.state.snapshots.at(-1) ?? null,
      demoToday: workspace.demoToday,
      devFixture: this.state.devFixture,
      references: workspace.backlog
        .filter((b) => b.isReference && b.storyPoints !== null)
        .map((b) => ({ id: b.id, title: b.title, points: b.storyPoints ?? 0 })),
    });
  }

  saveWeights(update: WeightsUpdate): WeightsUpdate {
    this.state = {
      ...this.state,
      weights: update.weights,
      objectiveFocus: update.objectiveFocus,
      presetId: update.presetId ?? null,
    };
    return update;
  }

  snapshot(label: string, takenAt: string): { id: string; label: string } {
    const { items } = buildPriorityItems(this.context());
    const snap = makeSnapshot(
      items.map((i) => i.row),
      {
        id: `snap-${this.state.snapshots.length + 1}`,
        takenAt,
        trigger: 'manual',
        label,
        ...this.effective(),
      },
    );
    this.state = { ...this.state, snapshots: [...this.state.snapshots, snap] };
    return { id: snap.id, label: snap.label };
  }

  snapshotById(id: string) {
    return this.state.snapshots.find((s) => s.id === id) ?? null;
  }
}
