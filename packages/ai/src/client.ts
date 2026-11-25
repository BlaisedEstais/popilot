/**
 * The single entry point to call a model: `ai.runTask(…)` (structured answer validated by zod),
 * `ai.runText(…)` (free text) and `ai.streamTask(…)` (streamed, with tools, for the copilot).
 * The task names its model, effort and limits (`config.ts`); this module adds what every call
 * needs: the cached system prompt, the repair try when the answer is invalid, and the summary
 * of the call (`AiCallMeta`: cost, duration, provider, « rejoué »).
 */

import type { AiCallMeta, Health, LlmMode } from '@popilot/core/api.ts';
import { type LedgerEntry, roundUsd } from '@popilot/core/ledger.ts';
import {
  generateText,
  type Instructions,
  isStepCount,
  type ModelMessage,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  type StopCondition,
  streamText,
  type ToolSet,
} from 'ai';
import type { z } from 'zod';
import { type Effort, TASKS, type TaskConfig, type TaskName } from './config.ts';
import { AiError } from './errors.ts';
import type { Ledger } from './ledger.ts';
import { type ModelDeps, TaskModel } from './model.ts';

/** What the task is given: a prompt, or a whole conversation. */
type PromptInput =
  | { prompt: string; messages?: never }
  | { messages: ModelMessage[]; prompt?: never };

/** Options common to every call. */
interface CommonOptions {
  /** Task (its model, effort and limits come from `config.ts`). */
  task: TaskName;
  /** System prompt: stable text first (it is cached), nothing volatile (no real date). */
  instructions: string;
  /** Another Anthropic model than the task's (evals comparing models). */
  model?: string;
  /** Another effort than the task's. */
  effort?: Effort;
  /** Cancels the call. */
  abortSignal?: AbortSignal;
}

/** Options of `runTask`. */
export type RunTaskOptions<T> = CommonOptions &
  PromptInput & {
    /** Schema of the answer (zod). Use `.nullable()` rather than `.optional()`, no `z.record`. */
    schema: z.ZodType<T>;
    /** Extra checks by code (for instance « each quote is in the text »): problems found, in French. */
    check?: (output: T) => string[];
  };

/** Options of `runText`. */
export type RunTextOptions = CommonOptions & PromptInput;

/** Options of `streamTask`. */
export type StreamTaskOptions<TOOLS extends ToolSet> = CommonOptions & {
  /** The conversation. */
  messages: ModelMessage[];
  /** Tools the model may call. */
  tools?: TOOLS;
  /** When to stop the tool loop (5 steps by default). */
  stopWhen?: StopCondition<NoInfer<TOOLS>>;
};

/** The streamed result of `streamText` for a set of tools. */
export type TaskStream<TOOLS extends ToolSet> = ReturnType<typeof streamText<TOOLS>>;

/** A task's answer and the summary of its call. */
export interface TaskResult<T> {
  /** The answer, validated. */
  output: T;
  /** Cost, duration, provider, « rejoué ». */
  meta: AiCallMeta;
}

/** The model layer of the app. */
export interface AiClient {
  /** Mode of the calls (it can change while the server runs: `setMode`). */
  readonly mode: LlmMode;
  /**
   * Switches between live, hybrid and replay until the server restarts. Refused (an `AiError`
   * `config`) for `record`, and when the process was started in `record` (a recording session
   * must not change its nature halfway).
   */
  setMode(mode: Exclude<LlmMode, 'record'>): void;
  /** The ledger. */
  readonly ledger: Ledger;
  /** A structured answer, validated by its schema (one repair try if invalid, then an `AiError`). */
  runTask<T>(options: RunTaskOptions<T>): Promise<TaskResult<T>>;
  /** A free-text answer. */
  runText(options: RunTextOptions): Promise<TaskResult<string>>;
  /**
   * A streamed answer, with tools (copilot), its conversation cached step by step
   * (`CONVERSATION_CACHE`). `meta` resolves when the stream ends.
   */
  streamTask<TOOLS extends ToolSet>(
    options: StreamTaskOptions<TOOLS>,
  ): {
    result: TaskStream<TOOLS>;
    meta: Promise<AiCallMeta>;
  };
  /** State of the providers, for `/api/health`. */
  status(): Promise<Health['llm']>;
}

/** Settings of the client (everything injectable, for the tests). */
export interface AiClientOptions extends Omit<ModelDeps, 'flags'> {
  /** Settings of the tasks (by default `config.ts`). */
  tasks?: Record<TaskName, TaskConfig>;
}

/**
 * Automatic prompt caching of a streamed conversation (Anthropic's top-level `cache_control`):
 * at each step of the tool loop, the breakpoint lands on the last block of the request (the
 * question, then the newest tool results), so step k reads from the cache everything step k-1
 * sent instead of paying it again; only what step k-1 added is written (1.25 × the input price,
 * read back at 0.05 ×). With the breakpoint of the system prompt: 2 of the 4 a request may have.
 * Not used by `runTask`/`runText`: a one-shot request would pay the write and never read it.
 */
export const CONVERSATION_CACHE = { type: 'ephemeral' } as const;

const REPAIR_PREFIX = 'Ta réponse précédente n’est pas valide :';

/** The French message asking the model to fix its answer. */
export function repairPrompt(problems: string[]): string {
  const list = problems
    .slice(0, 10)
    .map((p) => `- ${p}`)
    .join('\n');
  return `${REPAIR_PREFIX}\n${list}\nRenvoie la réponse complète corrigée, au même format, sans rien d’autre.`;
}

/** The problems of an answer against its schema, in a few words each. */
export function schemaProblems<T>(schema: z.ZodType<T>, text: string | undefined): string[] {
  if (!text) return ['réponse vide'];
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return ['le JSON ne se lit pas'];
  }
  const parsed = schema.safeParse(value);
  if (parsed.success) return [];
  return parsed.error.issues
    .slice(0, 10)
    .map((i) => `${i.path.join('.') || '(racine)'} : ${i.message}`);
}

/** Sums the ledger entries of one call into its summary. */
export function summarizeCall(
  task: string,
  callId: string,
  trace: LedgerEntry[],
  durationMs: number,
): AiCallMeta {
  const ok = trace.filter((e) => e.outcome === 'ok');
  const last = ok.at(-1) ?? trace.at(-1);
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 };
  let costUsd = 0;
  for (const e of trace) {
    costUsd += e.costUsd;
    tokens.input += e.tokens.input;
    tokens.output += e.tokens.output;
    tokens.cacheRead += e.tokens.cacheRead;
    tokens.cacheWrite += e.tokens.cacheWrite;
    tokens.reasoning += e.tokens.reasoning;
  }
  const replayed = ok.length > 0 && ok.every((e) => e.replayed);
  const originals = ok.filter((e) => e.original !== undefined);
  const original =
    replayed && originals.length > 0
      ? {
          costUsd: roundUsd(originals.reduce((n, e) => n + (e.original?.costUsd ?? 0), 0)),
          durationMs: originals.reduce((n, e) => n + (e.original?.durationMs ?? 0), 0),
        }
      : undefined;
  return {
    ...(original ? { original } : {}),
    callId,
    task,
    provider: last?.provider ?? 'anthropic',
    model: last?.model ?? 'inconnu',
    replayed,
    fallback: ok.some((e) => e.fallback),
    calls: trace.length,
    costUsd: roundUsd(costUsd),
    durationMs: Math.max(0, Math.round(durationMs)),
    tokens,
  };
}

/** Creates the model layer from injectable parts. */
export function createAiClient(options: AiClientOptions): AiClient {
  const tasks = options.tasks ?? TASKS;
  const deps: ModelDeps = { ...options, flags: { refusalFallbacksRejected: false } };

  const prepare = (o: CommonOptions) => {
    const config = tasks[o.task];
    if (!config)
      throw new AiError('config', `Tâche inconnue : ${String(o.task)}`, { task: String(o.task) });
    const callId = deps.newId();
    const trace: LedgerEntry[] = [];
    const startedAt = deps.clock().getTime();
    const model = new TaskModel(deps, {
      task: o.task,
      callId,
      model: o.model ?? config.model,
      backupModel: config.backupModel,
      timeoutMs: config.timeoutMs,
      trace,
    });
    // The system prompt is cached by Anthropic (5 minutes) once it passes the minimum length.
    const instructions: Instructions = [
      {
        role: 'system',
        content: o.instructions,
        providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
      },
    ];
    const settings = {
      model,
      instructions,
      reasoning: o.effort ?? config.effort,
      maxOutputTokens: config.maxOutputTokens,
      // Retries are ours (TaskModel), so that each attempt is in the ledger and a 402 is never retried.
      maxRetries: 0,
      abortSignal: o.abortSignal,
      providerOptions: {
        anthropic: config.refusalFallbacks ? { fallbacks: 'default' as const } : {},
        // Nothing kept on OpenAI's side; strict schemas (every field required).
        openai: { store: false, strictJsonSchema: true },
      },
    };
    const meta = () => summarizeCall(o.task, callId, trace, deps.clock().getTime() - startedAt);
    return { settings, meta };
  };

  const messagesOf = (o: PromptInput): ModelMessage[] =>
    o.messages ?? [{ role: 'user', content: o.prompt }];

  const startedIn = options.mode;
  return {
    get mode() {
      return deps.mode;
    },
    ledger: options.ledger,

    setMode(mode) {
      if (startedIn === 'record')
        throw new AiError(
          'config',
          'Mode des appels figé : le serveur enregistre les réponses (LLM_MODE=record). Relancez-le sans cette variable pour changer de mode.',
          { task: 'réglages' },
        );
      if ((mode as LlmMode) === 'record')
        throw new AiError(
          'config',
          'L’enregistrement se choisit au démarrage (LLM_MODE=record), pas depuis les réglages.',
          { task: 'réglages' },
        );
      deps.mode = mode;
    },

    async runTask<T>(o: RunTaskOptions<T>): Promise<TaskResult<T>> {
      const { settings, meta } = prepare(o);
      const messages = messagesOf(o);
      let problems: string[] = [];
      let previous = '';
      for (let round = 1; round <= 2; round += 1) {
        const roundMessages: ModelMessage[] =
          round === 1
            ? messages
            : [
                ...messages,
                { role: 'assistant', content: previous },
                { role: 'user', content: repairPrompt(problems) },
              ];
        try {
          const result = await generateText({
            ...settings,
            messages: roundMessages,
            output: Output.object({ schema: o.schema }),
          });
          const output = result.output as T;
          problems = o.check ? o.check(output) : [];
          if (problems.length === 0) return { output, meta: meta() };
          previous = result.text;
        } catch (error) {
          if (NoObjectGeneratedError.isInstance(error)) {
            if (error.finishReason === 'length') {
              throw new AiError(
                'invalid_output',
                `Réponse tronquée : la limite de ${settings.maxOutputTokens} jetons de la tâche ${o.task} est atteinte.`,
                { task: o.task, cause: error },
              );
            }
            if (error.finishReason === 'content-filter') {
              throw new AiError('refused', `Le modèle a refusé de répondre (tâche ${o.task}).`, {
                task: o.task,
                cause: error,
              });
            }
            problems = schemaProblems(o.schema, error.text);
            previous = error.text ?? '';
            continue;
          }
          if (NoOutputGeneratedError.isInstance(error)) {
            throw new AiError(
              'invalid_output',
              `Aucune réponse exploitable du modèle (tâche ${o.task}).`,
              {
                task: o.task,
                cause: error,
              },
            );
          }
          throw error;
        }
      }
      throw new AiError(
        'invalid_output',
        `La réponse du modèle ne respecte pas le format attendu, même après une relance (tâche ${o.task}) : ${problems.slice(0, 3).join(' ; ')}`,
        { task: o.task },
      );
    },

    async runText(o: RunTextOptions): Promise<TaskResult<string>> {
      const { settings, meta } = prepare(o);
      const result = await generateText({ ...settings, messages: messagesOf(o) });
      if (result.finishReason === 'content-filter') {
        throw new AiError('refused', `Le modèle a refusé de répondre (tâche ${o.task}).`, {
          task: o.task,
        });
      }
      return { output: result.text, meta: meta() };
    },

    streamTask<TOOLS extends ToolSet>(o: StreamTaskOptions<TOOLS>) {
      const { settings, meta } = prepare(o);
      let done: (value: AiCallMeta) => void = () => undefined;
      const metaPromise = new Promise<AiCallMeta>((resolve) => {
        done = resolve;
      });
      const result = streamText<TOOLS>({
        ...settings,
        providerOptions: {
          ...settings.providerOptions,
          anthropic: { ...settings.providerOptions.anthropic, cacheControl: CONVERSATION_CACHE },
        },
        messages: o.messages,
        ...(o.tools ? { tools: o.tools } : {}),
        stopWhen: o.stopWhen ?? isStepCount(5),
        onEnd: () => done(meta()),
        onError: () => done(meta()),
      });
      return { result, meta: metaPromise };
    },

    async status() {
      const now = deps.clock();
      return {
        mode: deps.mode,
        defaultMode: startedIn,
        modeLocked: startedIn === 'record',
        anthropic: {
          configured: options.providers.configured.anthropic,
          pausedUntil: await options.state.anthropicPausedUntil(now),
        },
        openai: {
          configured: options.providers.configured.openai,
          monthUsd: await options.ledger.monthUsd('openai', now),
          capUsd: options.openaiMonthlyCapUsd,
        },
      };
    },
  };
}
