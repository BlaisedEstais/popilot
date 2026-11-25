/**
 * `pnpm ai:ping`: one tiny model call (Claude Haiku 5.5, a few dozen tokens, well under a cent)
 * to check the key, the structured output and the ledger. `LLM_MODE=record pnpm ai:ping` also
 * records the answer in `data/replay/healthcheck/`; `LLM_MODE=replay pnpm ai:ping` replays it.
 */

import { AiError } from '@popilot/ai/errors.ts';
import { z } from 'zod';
import { createAiClientFromConfig } from '../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../src/node/env.ts';

loadDotEnv();
const config = readConfig();
const ai = createAiClientFromConfig(config);

const Pong = z.object({
  /** Always true. */
  ok: z.boolean(),
  /** The English word for « boussole ». */
  word: z.string(),
  /** How sure the model is, from 1 to 5. */
  confidence: z.number().int().min(1).max(5),
});

try {
  const { output, meta } = await ai.runTask({
    task: 'healthcheck',
    instructions: 'Tu vérifies que le service répond. Réponds uniquement au format demandé.',
    prompt: 'Mets ok à true, donne le mot anglais pour « boussole », et ta confiance de 1 à 5.',
    schema: Pong,
  });
  console.log('Réponse :', output);
  console.log(
    `Appel : ${meta.provider} ${meta.model}, ${meta.tokens.input} jetons en entrée, ${meta.tokens.output} en sortie, ` +
      `${meta.costUsd.toFixed(6)} $, ${meta.durationMs} ms${meta.replayed ? ' (rejoué)' : ''}.`,
  );
} catch (error) {
  console.error(error instanceof AiError ? `Échec (${error.kind}) : ${error.message}` : error);
  process.exitCode = 1;
}
