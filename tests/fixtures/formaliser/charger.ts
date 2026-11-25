/**
 * Loads the block's dev dataset into a separate app state, to work on the « Stories » page
 * before the « Comprendre » block fills the real one. Never the demo state: it goes in its own
 * directory (`data/runtime/jeu-formaliser` by default), with stories given as JSON files if any.
 *
 *   node tests/fixtures/formaliser/charger.ts [story.json…]
 *   BOUSSOLE_RUNTIME_DIR=data/runtime/jeu-formaliser LLM_MODE=replay pnpm dev
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FeedbackAnalysisSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { NeedSchema } from '@popilot/core/need.ts';
import { UserStorySchema } from '@popilot/core/story.ts';
import { z } from 'zod';
import { loadDotEnv, readConfig } from '../../../src/node/env.ts';
import { JsonFileStore } from '../../../src/node/store.ts';

loadDotEnv();
const config = readConfig({
  ...process.env,
  BOUSSOLE_RUNTIME_DIR: process.env.BOUSSOLE_RUNTIME_DIR ?? 'data/runtime/jeu-formaliser',
});
const jeu = z
  .object({
    feedbacks: z.array(FeedbackSchema),
    analyses: z.array(FeedbackAnalysisSchema),
    needs: z.array(NeedSchema),
  })
  .parse(JSON.parse(readFileSync(path.resolve('tests/fixtures/formaliser/jeu.json'), 'utf8')));
const stories = process.argv.slice(2).map((file, i) => {
  const story = UserStorySchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  return { ...story, id: `US-${String(i + 1).padStart(3, '0')}` };
});

const store = new JsonFileStore({
  runtimeDir: config.runtimeDir,
  demoDir: config.demoDir,
  fallbackDemoDir: config.fallbackDemoDir,
});
await store.reset();
await store.set('feedbacks', jeu.feedbacks);
await store.set('analyses', jeu.analyses);
await store.set('needs', jeu.needs);
await store.set('stories', stories);
console.log(
  `Jeu factice du bloc Formaliser chargé dans ${config.runtimeDir} : ${jeu.feedbacks.length} retours, ${jeu.needs.length} besoins, ${stories.length} stories. Ce n’est pas l’état de démo.`,
);
