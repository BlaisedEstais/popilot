/** Small builders for the tests of « Arbitrer ». */
import type { ScoringRow } from '@popilot/core/prioritization.ts';
import type { Team } from '@popilot/core/workspace.ts';

/** The team of the demo: 26 points per 2-week sprint (13 points per team-week), 64-point cycle. */
export const TEAM: Team = {
  velocityPointsPerSprint: 26,
  sprintWeeks: 2,
  cycle: { label: 'Cycle hiver', sprints: 3, capacityPoints: 64 },
};

/** A scoring row with sensible defaults. */
export function row(itemId: string, partial: Partial<ScoringRow> = {}): ScoringRow {
  return {
    itemId,
    title: partial.title ?? `Item ${itemId}`,
    reach: 3,
    reachUsers: 30,
    impact: 1,
    confidence: 0.8,
    effortPoints: 5,
    moscow: 'should',
    alignment: [
      { objectiveId: 'O1', score: 1 },
      { objectiveId: 'O2', score: 0 },
      { objectiveId: 'O3', score: 0 },
    ],
    arrEUR: 10_000,
    potentialArrEUR: 0,
    urgency: { points: 0, critical: 0, high: 0, churn: 0, sales: 0, emerging: false },
    trend: 'stable',
    evidenceIds: [],
    ...partial,
  };
}

/** The text with the French no-break spaces of `Intl` turned into plain spaces (for readable assertions). */
export function plain(text: string | undefined): string {
  return (text ?? '').replace(/[\u00a0\u202f]/g, ' ');
}
