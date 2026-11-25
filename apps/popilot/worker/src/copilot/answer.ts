/**
 * One answer of the V2 copilot: its instructions, what the model reads about its tools, and the
 * stream of an answer on a snapshot of the world. Shared by the route (`routes.ts`), the recording
 * script and the tests, so that all send the same requests to the model; without the Worker's HTTP
 * helpers, so that Node imports it as it is.
 */
import type { AiClient } from '@popilot/ai/client.ts';
import { copilotV2Instructions } from '@popilot/ai/pipelines/copilot/prompts-v2.ts';
import {
  type CopilotAnswerResult,
  questionTexts,
  recentMessages,
  streamCopilotAnswer,
} from '@popilot/ai/pipelines/copilot/stream.ts';
import { COPILOT_INPUTS, COPILOT_TOOL_NAMES } from '@popilot/popilot-api';
import type { UIMessage } from 'ai';
import { z } from 'zod';
import { cycleLimits, PRODUCT } from '../orchestration/product.ts';
import { checkV2Answer } from './checks.ts';
import type { CopilotSnapshot } from './snapshot.ts';
import { COPILOT_TOOLS, copilotTools } from './tools.ts';

/** The instructions of the V2 copilot (stable: the product of `@popilot/world-data`). */
export const COPILOT_INSTRUCTIONS = copilotV2Instructions({
  description: PRODUCT.description,
  today: PRODUCT.today,
  horizons: PRODUCT.horizons,
  cycle: cycleLimits(),
});

/** What the model reads about its tools: the checks count their figures and phrases as given. */
export const TOOL_PROMPT_TEXTS: readonly string[] = COPILOT_TOOL_NAMES.flatMap((name) => [
  COPILOT_TOOLS[name].description,
  JSON.stringify(z.toJSONSchema(COPILOT_INPUTS[name])),
]);

/**
 * One answer of the V2 copilot on a snapshot of the world, as a UI message stream: the route's,
 * and the recording script's (`scripts/v2/copilote-enregistrer.ts`), so that both send the same
 * requests to the model (the replay finds the answers recorded under Node).
 */
export function copilotStream(options: {
  ai: AiClient;
  snapshot: CopilotSnapshot;
  tools?: ReturnType<typeof copilotTools>;
  /** The conversation, validated (questions and answers only). */
  messages: UIMessage[];
  abortSignal?: AbortSignal;
  onDone?: (result: CopilotAnswerResult) => void;
}) {
  const { snapshot } = options;
  return streamCopilotAnswer({
    ai: options.ai,
    instructions: COPILOT_INSTRUCTIONS,
    tools: options.tools ?? copilotTools(snapshot),
    conversation: recentMessages(options.messages),
    check: ({ answer: text, outputs, conversation: asked, toolCalls }) =>
      checkV2Answer({
        answer: text,
        snapshot,
        outputs,
        texts: [COPILOT_INSTRUCTIONS, ...TOOL_PROMPT_TEXTS, ...questionTexts(asked)],
        toolCalls,
      }),
    ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
    ...(options.onDone ? { onDone: options.onDone } : {}),
  });
}
