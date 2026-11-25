/**
 * The states the brief is developed and tested on, built from the development dataset of
 * « Arbitrer » (`tests/fixtures/arbitrer`: real feedbacks of `data/demo`, their analyses, 14 needs,
 * the model's real proposals): the morning (sources only) and after the live arrivals, with the
 * photo « Avant le courrier du jour » taken in the morning, as `charger.ts --direct --photo` does.
 * Never shown as the demo state.
 */
import type { BriefInput } from '@popilot/core/brief/facts.ts';
import { rankingContext } from '@popilot/core/brief/ranking.ts';
import type { PrioritizationState } from '@popilot/core/prioritization.ts';
import { makeSnapshot } from '@popilot/core/scoring/snapshot.ts';
import { presetById } from '@popilot/core/scoring/weighted.ts';
import { readArbitrerFixture, readFixtureProposals } from '../arbitrer/jeu.ts';

/** Server clock of the fixtures (only the cost of the day depends on it). */
export const FIXTURE_NOW = new Date('2026-11-27T11:00:00+01:00');

/** Options of a state. */
export interface StateOptions {
  /** After the live arrivals (`true`) or the morning (`false`). */
  live: boolean;
  /** With the model's recorded proposals (default) or none. */
  proposals?: boolean;
  /** Photos of the ranking: none, the morning one (`matin`, taken after the morning ranking). */
  photo?: 'aucune' | 'matin';
}

/** A state of the development dataset, as the brief reads it. */
export function fixtureState(options: StateOptions): BriefInput {
  const fx = readArbitrerFixture();
  const withProposals = options.proposals ?? true;
  const pick = (live: boolean) => {
    const feedbacks = fx.feedbacks.filter((f) => live || !f.live);
    const kept = new Set(feedbacks.map((f) => f.id));
    return {
      feedbacks,
      analyses: fx.analyses.filter((a) => kept.has(a.feedbackId)),
      needs: fx.needs
        .map((n) => ({
          ...n,
          requestIds: n.requestIds.filter((r) => kept.has(r.split(':')[0] ?? '')),
        }))
        .filter((n) => n.requestIds.length > 0),
    };
  };
  const balanced = presetById('balanced');
  const prioritization = (records: PrioritizationState['items']): PrioritizationState => ({
    items: records,
    weights: { ...balanced.weights },
    objectiveFocus: null,
    presetId: 'balanced',
    snapshots: [],
    devFixture: null,
  });
  const morningRecords = withProposals ? readFixtureProposals('matin') : [];
  const morning = pick(false);
  const snapshots: PrioritizationState['snapshots'] = [];
  if ((options.photo ?? (options.live ? 'matin' : 'aucune')) === 'matin') {
    const ctx = rankingContext({
      workspace: fx.workspace,
      ...morning,
      prioritization: prioritization(morningRecords),
      stories: [],
    });
    snapshots.push(
      makeSnapshot(
        ctx.items.map((i) => i.row),
        {
          id: 'P-001',
          takenAt: `${fx.workspace.demoToday}T09:00:00+01:00`,
          trigger: options.live ? 'live' : 'manual',
          label: options.live ? 'Avant le courrier du jour' : 'Matin',
          weights: balanced.weights,
          objectiveFocus: null,
        },
      ),
    );
  }
  const records = withProposals
    ? readFixtureProposals(options.live ? 'direct' : 'matin')
    : morningRecords;
  const state = options.live ? pick(true) : morning;
  return {
    workspace: fx.workspace,
    ...state,
    prioritization: { ...prioritization(records), snapshots },
    stories: [],
    mergeProposals: [],
    ledger: [],
    now: FIXTURE_NOW,
  };
}
