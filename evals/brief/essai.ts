/**
 * One brief written for real on a state of the development dataset (mise au point du prompt, on
 * the morning state only: the state after the live arrivals is kept for the measure).
 *
 *   node evals/brief/essai.ts [matin|direct] [--effort=low|medium] [--modele=claude-sonnet-5-5]
 *
 * Prints the brief, the checks of the code and the cost; the answer goes to the ledger of the
 * worktree like every call.
 */
import type { Effort } from '@popilot/ai/config.ts';
import { writeBrief } from '@popilot/ai/pipelines/brief/generate.ts';
import { computeBrief } from '@popilot/core/brief/facts.ts';
import { createAiClientFromConfig } from '../../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../../src/node/env.ts';
import { fixtureState } from '../../tests/fixtures/brief/etats.ts';

loadDotEnv();
const args = process.argv.slice(2);
const moment = args.includes('direct') ? 'direct' : 'matin';
const effort = args.find((a) => a.startsWith('--effort='))?.slice(9) as Effort | undefined;
const model = args.find((a) => a.startsWith('--modele='))?.slice(9);
const ai = createAiClientFromConfig(readConfig());
const input = fixtureState({ live: moment === 'direct' });
const { facts } = computeBrief(input);
const { brief, meta } = await writeBrief(
  ai,
  { workspace: input.workspace, facts },
  {
    id: 'B-ESSAI',
    trigger: 'eval',
    now: () => new Date(),
    ...(effort ? { effort } : {}),
    ...(model ? { model } : {}),
  },
);
console.log(`Source : ${brief.source}${brief.failure ? ` (${brief.failure})` : ''}`);
for (const [i, p] of brief.points.entries())
  console.log(
    `\n${i + 1}. ${p.title}\n   ${p.text}\n   faits : ${p.factIds.join(', ')} ; preuves : ${p.evidenceIds.join(', ')} ; lien : ${p.link.href}`,
  );
console.log('\nÀ décider :');
for (const d of brief.decisions)
  console.log(`- ${d.question}\n  ${d.stakes}\n  faits : ${d.factIds.join(', ')} ; ${d.link.href}`);
console.log('\nContrôles :', brief.verification);
if (meta)
  console.log(
    `Appel : ${meta.model}, ${meta.costUsd.toFixed(4)} $, ${(meta.durationMs / 1000).toFixed(1)} s, jetons`,
    meta.tokens,
    meta.replayed ? '(rejoué)' : '',
  );
