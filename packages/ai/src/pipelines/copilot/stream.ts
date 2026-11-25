/**
 * One answer of the copilot, streamed to the panel: the conversation (with the page each
 * question was asked from) goes to the `copilot` task with the tools; the text, the tool calls
 * and their results stream as they come (AI SDK UI message stream); at the end, the code checks
 * the answer (ids, figures, quotes against what the tools returned) and sends the checks and the
 * cost of the call. The model never writes anything: the cards it proposes are applied by the PO.
 */

import type { AiCallMeta } from '@popilot/core/api.ts';
import { CHAT_LIMITS, type CopilotMetadata } from '@popilot/core/tools/chat.ts';
import type { ToolIndex } from '@popilot/core/tools/context.ts';
import { ToolInputError } from '@popilot/core/tools/errors.ts';
import { describePage, type PageContext, PageContextSchema } from '@popilot/core/tools/page.ts';
import { toolPromptTexts } from '@popilot/core/tools/registry.ts';
import { type AnswerChecks, checkAnswer } from '@popilot/core/tools/verify.ts';
import {
  convertToModelMessages,
  createUIMessageStream,
  InvalidToolInputError,
  isStepCount,
  NoSuchToolError,
  type ToolSet,
  toUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
} from 'ai';
import type { AiClient } from '../../client.ts';
import type { Effort } from '../../config.ts';
import { AiError } from '../../errors.ts';
import { copilotInstructions, PAGE_NOTE_PREFIX, pageNote } from './prompts.ts';

/** Steps of one answer at most (tool rounds, then the text). */
export const MAX_STEPS = 6;

/** What an answer needs. */
export interface CopilotAnswerOptions {
  ai: AiClient;
  /** The snapshot of the data the tools read. */
  index: ToolIndex;
  /** The tools on that snapshot (`copilotTools(index)`). */
  tools: ToolSet;
  /** The conversation, as the panel sends it (user and assistant messages only). */
  messages: UIMessage[];
  /** Cancels the call (the PO stopped it, or closed the page). */
  abortSignal?: AbortSignal;
  /** Another model or effort than the task's (evals). */
  model?: string;
  effort?: Effort;
  /** Called at the end with the checks and the call summary (evals, logs). */
  onDone?: (result: CopilotAnswerResult) => void;
}

/** What one answer gave, for the evals and the logs. */
export interface CopilotAnswerResult {
  text: string;
  toolCalls: Array<{ toolName: string; input: unknown; output: unknown; error: string | null }>;
  checks: AnswerChecks | null;
  meta: AiCallMeta | null;
  error: string | null;
}

/** True for an error of one tool call (the model reads it and may call again), not of the answer. */
export function isToolError(error: unknown): boolean {
  return (
    error instanceof ToolInputError ||
    InvalidToolInputError.isInstance(error) ||
    NoSuchToolError.isInstance(error) ||
    (error instanceof Error && error.name === 'ZodError')
  );
}

/** The message of an error, in French, for the panel (and for the model, for a tool's error). */
export function errorText(error: unknown): string {
  if (error instanceof AiError || error instanceof ToolInputError) return error.message;
  if (InvalidToolInputError.isInstance(error))
    return `Paramètres refusés par l’outil ${error.toolName} : ${error.message.slice(0, 300)}`;
  if (NoSuchToolError.isInstance(error)) return `Outil inconnu : ${error.toolName}.`;
  if (error instanceof Error && error.name === 'ZodError')
    return 'Le résultat de l’outil ne respecte pas son schéma (erreur de Boussole).';
  if (error instanceof Error && error.name === 'AbortError') return 'Réponse interrompue.';
  return 'Le copilote n’a pas pu répondre (erreur interne). Réessayez, ou posez la question autrement.';
}

/** The call summary, without waiting forever for a stream that was stopped. */
async function settled<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T | null> {
  if (signal?.aborted) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), 10_000);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** The page a message was asked from, if its metadata says it. */
export function pageOf(message: UIMessage): PageContext | null {
  const meta = message.metadata as CopilotMetadata | undefined;
  const parsed = PageContextSchema.safeParse(meta?.page);
  return parsed.success ? parsed.data : null;
}

/** The last messages, starting with a question (a long conversation costs no more). */
export function recentMessages(messages: UIMessage[], max: number = CHAT_LIMITS.maxMessages) {
  const kept = messages.slice(-max);
  const firstQuestion = kept.findIndex((m) => m.role === 'user');
  return firstQuestion <= 0 ? kept : kept.slice(firstQuestion);
}

/** Each question with the page it was asked from, as a first line the model reads. */
export function withPageNotes(messages: UIMessage[], index: ToolIndex): UIMessage[] {
  return messages.map((m) => {
    if (m.role !== 'user') return m;
    const page = pageOf(m);
    if (!page) return m;
    return {
      ...m,
      parts: [{ type: 'text', text: pageNote(describePage(index, page)) }, ...m.parts],
    };
  });
}

/** The texts of the questions (what the PO wrote, and the page notes). */
export function questionTexts(messages: UIMessage[]): string[] {
  return messages
    .filter((m) => m.role === 'user')
    .flatMap((m) => m.parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])));
}

/** Outputs of the tools in earlier answers (what the model was given before). */
export function earlierOutputs(messages: UIMessage[]): unknown[] {
  return messages.flatMap((m) =>
    m.role !== 'assistant'
      ? []
      : m.parts.flatMap((p) =>
          p.type.startsWith('tool-') && 'state' in p && p.state === 'output-available'
            ? [(p as { output: unknown }).output]
            : [],
        ),
  );
}

/** What one answer of a copilot needs, whatever its data (the V1's, or POpilot's V2 world). */
export interface CopilotStreamOptions {
  ai: AiClient;
  /** The instructions (stable for a dataset: the prompt cache and the replay depend on it). */
  instructions: string;
  /** The tools, on one snapshot of the data. */
  tools: ToolSet;
  /** The conversation, ready for the model (kept messages, page notes if any). */
  conversation: UIMessage[];
  /**
   * The code's checks of the answer (ids, figures, quotes, attributions), given the text and what
   * the model was given: the outputs of every tool of the conversation, and the conversation.
   */
  check: (input: {
    answer: string;
    outputs: unknown[];
    conversation: UIMessage[];
    toolCalls: number;
  }) => AnswerChecks;
  abortSignal?: AbortSignal;
  model?: string;
  effort?: Effort;
  onDone?: (result: CopilotAnswerResult) => void;
}

/**
 * The streamed answer of a copilot (a UI message stream, for `createUIMessageStreamResponse`): the
 * `copilot` task with the tools, the text and the tool calls as they come, then the checks of the
 * code (`data-checks`) and the call's cost (`finish`). The V1's (`copilotAnswer`) and the V2's
 * (POpilot's Worker) give their own instructions, tools and checks.
 */
export function streamCopilotAnswer(options: CopilotStreamOptions): ReadableStream<UIMessageChunk> {
  const { ai, tools, instructions, conversation } = options;
  return createUIMessageStream({
    onError: errorText,
    execute: async ({ writer }) => {
      const result: CopilotAnswerResult = {
        text: '',
        toolCalls: [],
        checks: null,
        meta: null,
        error: null,
      };
      const messages = await convertToModelMessages(conversation, {
        tools,
        ignoreIncompleteToolCalls: true,
      });
      const { result: stream, meta } = ai.streamTask({
        task: 'copilot',
        instructions,
        messages,
        tools,
        stopWhen: isStepCount(MAX_STEPS),
        ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
        ...(options.model ? { model: options.model } : {}),
        ...(options.effort ? { effort: options.effort } : {}),
      });
      const ui = toUIMessageStream({
        stream: stream.stream,
        sendReasoning: false,
        sendFinish: false,
        onError: (error) => {
          const text = errorText(error);
          // A tool that refuses its input is part of the answer (the model reads why), not a failure.
          if (!isToolError(error)) result.error ??= text;
          return text;
        },
      });
      for await (const chunk of ui) writer.write(chunk);

      let steps: Awaited<typeof stream.steps> = [];
      try {
        steps = await stream.steps;
      } catch (error) {
        result.error ??= errorText(error);
      }
      result.meta = await settled(meta, options.abortSignal);
      result.text = steps.map((s) => s.text).join('\n');
      result.toolCalls = steps.flatMap((s) =>
        s.content.flatMap((part): CopilotAnswerResult['toolCalls'] => {
          if (part.type === 'tool-result')
            return [
              { toolName: part.toolName, input: part.input, output: part.output, error: null },
            ];
          if (part.type === 'tool-error')
            return [
              {
                toolName: part.toolName,
                input: part.input,
                output: null,
                error: part.error instanceof Error ? part.error.message : String(part.error),
              },
            ];
          return [];
        }),
      );
      if (result.error === null) {
        result.checks = options.check({
          answer: result.text,
          outputs: [
            ...earlierOutputs(conversation),
            ...result.toolCalls.flatMap((c) => (c.error === null ? [c.output] : [])),
          ],
          conversation,
          toolCalls: result.toolCalls.length,
        });
        writer.write({ type: 'data-checks', data: result.checks });
      }
      const metadata: CopilotMetadata = result.meta ? { ai: result.meta } : {};
      writer.write({ type: 'finish', messageMetadata: metadata });
      options.onDone?.(result);
    },
  });
}

/** The streamed answer of the V1's copilot (a UI message stream, for `createUIMessageStreamResponse`). */
export function copilotAnswer(options: CopilotAnswerOptions): ReadableStream<UIMessageChunk> {
  const { index } = options;
  const instructions = copilotInstructions(index.data.workspace);
  const conversation = withPageNotes(recentMessages(options.messages), index);
  return streamCopilotAnswer({
    ai: options.ai,
    instructions,
    tools: options.tools,
    conversation,
    check: ({ answer, outputs, conversation: asked, toolCalls }) =>
      checkAnswer({
        answer,
        index,
        outputs,
        texts: [instructions, ...toolPromptTexts(), ...questionTexts(asked)],
        context: questionTexts(asked).filter((t) => t.startsWith(PAGE_NOTE_PREFIX)),
        toolCalls,
      }),
    ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
    ...(options.model ? { model: options.model } : {}),
    ...(options.effort ? { effort: options.effort } : {}),
    ...(options.onDone ? { onDone: options.onDone } : {}),
  });
}
