/**
 * `node evals/formaliser/essai.ts <item> [--out fichier.json]`: writes the story of one item of
 * the block's dev dataset (`tests/fixtures/formaliser/jeu.json`), with the real chain, and prints
 * its steps, its cost and its checks. For the prompt tuning on the « dev » items only. Use
 * `LLM_MODE=record` to keep the answers (`data/replay/`), `LLM_MODE=replay` to read them again.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { writeStory } from '@popilot/ai/pipelines/formaliser/pipeline.ts';
import { FeedbackAnalysisSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { NeedSchema } from '@popilot/core/need.ts';
import { scenariosText } from '@popilot/core/stories/export.ts';
import { buildStoryInput } from '@popilot/core/stories/input.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import { z } from 'zod';
import { createAiClientFromConfig } from '../../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../../src/node/env.ts';

loadDotEnv();
const config = readConfig();
const [itemId = 'N-901'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const outAt = process.argv.indexOf('--out');
const out = outAt > 0 ? process.argv[outAt + 1] : undefined;

const workspace = WorkspaceSchema.parse(
  JSON.parse(readFileSync(path.join(config.demoDir, 'workspace.json'), 'utf8')),
);
const jeu = z
  .object({
    feedbacks: z.array(FeedbackSchema),
    analyses: z.array(FeedbackAnalysisSchema),
    needs: z.array(NeedSchema),
  })
  .parse(JSON.parse(readFileSync('tests/fixtures/formaliser/jeu.json', 'utf8')));
const data = { workspace, ...jeu };
const input = buildStoryInput(data, itemId);
const ai = createAiClientFromConfig(config);
const t0 = Date.now();
const result = await writeStory(
  {
    ai,
    workspace,
    feedbackTexts: new Map(jeu.feedbacks.map((f) => [f.id, f.maskedText])),
    now: () => new Date(),
    onStep: (u) =>
      console.log(
        `[${Math.round((Date.now() - t0) / 1000)} s] ${u.id} ${u.status}${u.note ? ` : ${u.note}` : ''}${u.meta ? ` (${u.meta.model}, ${u.meta.costUsd.toFixed(4)} $, ${Math.round(u.meta.durationMs / 1000)} s, ${u.meta.tokens.input} + ${u.meta.tokens.cacheRead} lus en cache + ${u.meta.tokens.cacheWrite} écrits / ${u.meta.tokens.output} sortie${u.meta.replayed ? ', rejoué' : ''})` : ''}`,
      ),
  },
  input,
  { id: 'US-001', existing: null },
);
const cost = result.metas.reduce((s, m) => s + m.costUsd, 0);
console.log(
  `\n${result.story.title} : ${result.story.estimation.points} points, ${cost.toFixed(4)} $ en tout, ${Math.round((Date.now() - t0) / 1000)} s`,
);
console.log(
  `En tant que ${result.story.asA}, je veux ${result.story.iWant}, afin de ${result.story.soThat}.`,
);
console.log(`\n${scenariosText(result.story)}\n`);
for (const c of result.checks.filter((x) => !x.ok))
  console.log(`contrôle en échec : ${c.label} : ${c.details.join(' ; ')}`);
for (const f of result.story.generation.review?.findings ?? [])
  console.log(
    `${f.id} ${f.severity} ${f.section} : ${f.problem} → ${f.resolution} ${f.resolutionNote}`,
  );
if (out) writeFileSync(out, `${JSON.stringify(result.story, null, 2)}\n`);
