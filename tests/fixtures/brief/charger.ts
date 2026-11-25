/**
 * Loads a state of the brief's development dataset into the app state, to work on the home page
 * (never the demo state: the page says so). Use a runtime directory of its own:
 *
 *   BOUSSOLE_RUNTIME_DIR=data/runtime/jeu-brief node tests/fixtures/brief/charger.ts [matin|direct]
 *   BOUSSOLE_RUNTIME_DIR=data/runtime/jeu-brief LLM_MODE=replay scripts/lourd.sh pnpm dev
 *
 * `matin`: the sources only; `direct` (default): after the live arrivals, with the photo
 * « Avant le courrier du jour ». `pnpm reset` (same directory) goes back to the demo dataset.
 */
import { loadDotEnv, readConfig } from '../../../src/node/env.ts';
import { JsonFileStore } from '../../../src/node/store.ts';
import { fixtureState } from './etats.ts';

loadDotEnv();
const config = readConfig();
const live = !process.argv.slice(2).includes('matin');
const state = fixtureState({ live });
const store = new JsonFileStore({
  runtimeDir: config.runtimeDir,
  demoDir: config.demoDir,
  fallbackDemoDir: config.fallbackDemoDir,
});
await store.set('workspace', state.workspace);
await store.set('feedbacks', [...state.feedbacks]);
await store.set('analyses', [...state.analyses]);
await store.set('needs', [...state.needs]);
await store.set('stories', []);
await store.set('prioritization', {
  ...state.prioritization,
  devFixture: {
    label: `tests/fixtures/brief, ${live ? 'après le courrier du jour' : 'matin'}`,
    loadedAt: new Date().toISOString(),
  },
});
console.log(
  `Jeu factice du brief chargé dans ${config.runtimeDir} : ${state.feedbacks.length} feedbacks, ${state.needs.length} besoins, ${state.prioritization.snapshots.length} photo(s).`,
);
