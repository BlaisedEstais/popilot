/**
 * Loads the development dataset of « Arbitrer » into the app state (`data/runtime`), to work on
 * the « Priorisation » screen before the « Comprendre » block exists. The page shows a banner:
 * it is never the demo state. `pnpm reset` goes back to the demo dataset.
 *
 *   node tests/fixtures/arbitrer/charger.ts                 morning, with the recorded proposals
 *   node tests/fixtures/arbitrer/charger.ts --direct        after the live arrivals (rescored items)
 *   node tests/fixtures/arbitrer/charger.ts --direct --photo   same, with a photo of the morning (diff)
 *   … --sans-propositions                                  without any model proposal
 */

import type { PrioritizationState } from '@popilot/core/prioritization.ts';
import { buildPriorityItems } from '@popilot/core/scoring/items.ts';
import { makeSnapshot } from '@popilot/core/scoring/snapshot.ts';
import { presetById } from '@popilot/core/scoring/weighted.ts';
import { loadDotEnv, readConfig } from '../../../src/node/env.ts';
import { JsonFileStore } from '../../../src/node/store.ts';
import { fixtureContext, readArbitrerFixture, readFixtureProposals } from './jeu.ts';

loadDotEnv();
const config = readConfig();
const args = process.argv.slice(2);
const live = args.includes('--direct');
const withProposals = !args.includes('--sans-propositions');
const photo = args.includes('--photo');

const store = new JsonFileStore({
  runtimeDir: config.runtimeDir,
  demoDir: config.demoDir,
  fallbackDemoDir: config.fallbackDemoDir,
});
const fixture = readArbitrerFixture();
const feedbacks = fixture.feedbacks.filter((f) => live || !f.live);
const kept = new Set(feedbacks.map((f) => f.id));
const needs = fixture.needs
  .map((n) => ({ ...n, requestIds: n.requestIds.filter((r) => kept.has(r.split(':')[0] ?? '')) }))
  .filter((n) => n.requestIds.length > 0);
await store.set('workspace', fixture.workspace);
await store.set('feedbacks', feedbacks);
await store.set(
  'analyses',
  fixture.analyses.filter((a) => kept.has(a.feedbackId)),
);
await store.set('needs', needs);

const balanced = presetById('balanced');
const morningRecords = withProposals ? readFixtureProposals('matin') : [];
const records = withProposals ? readFixtureProposals(live ? 'direct' : 'matin') : [];
const snapshots: PrioritizationState['snapshots'] = [];
if (photo) {
  const morning = buildPriorityItems(
    fixtureContext({ live: false, records: morningRecords }),
  ).items;
  snapshots.push(
    makeSnapshot(
      morning.map((i) => i.row),
      {
        id: 'P-001',
        takenAt: `${fixture.workspace.demoToday}T09:00:00+01:00`,
        trigger: 'live',
        label: 'Avant le courrier du jour',
        weights: balanced.weights,
        objectiveFocus: null,
      },
    ),
  );
}
const state: PrioritizationState = {
  items: records,
  weights: { ...balanced.weights },
  objectiveFocus: null,
  presetId: 'balanced',
  snapshots,
  devFixture: {
    label: `tests/fixtures/arbitrer, ${live ? 'après le direct' : 'matin'}${withProposals ? ', propositions enregistrées' : ''}`,
    loadedAt: new Date().toISOString(),
  },
};
await store.set('prioritization', state);
console.log(
  `Jeu factice « Arbitrer » chargé dans ${config.runtimeDir} : ${feedbacks.length} feedbacks, ${needs.length} besoins, ${records.length} propositions${photo ? ', une photo du matin' : ''}.`,
);
