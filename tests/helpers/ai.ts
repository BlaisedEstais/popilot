/**
 * Test helpers for the model layer: a client wired to fake models (no network, no cost), with
 * a memory ledger, a fake clock and instant waits. The blocks use it to test their pipelines:
 *
 *   const t = createTestAi({ anthropic: answers(jsonResult({ type: 'bug' })) });
 *   const { output } = await t.ai.runTask({ task: 'analyze_feedback', … });
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { LanguageModelV4GenerateResult, LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { type AiClient, createAiClient } from '@popilot/ai/client.ts';
import type { TaskConfig, TaskName } from '@popilot/ai/config.ts';
import { MemoryLedger } from '@popilot/ai/ledger.ts';
import { createLimiter } from '@popilot/ai/limiter.ts';
import type { SpendGuard } from '@popilot/ai/model.ts';
import { MemoryProviderState } from '@popilot/ai/provider-state.ts';
import { APICallError } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { CassetteStore } from '../../src/node/ai.ts';
import type { LlmMode } from '../../src/node/env.ts';

/** Usage of a fake answer. */
export interface FakeUsage {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
}

function usage(u: FakeUsage = {}) {
  const input = u.input ?? 100;
  const cacheRead = u.cacheRead ?? 0;
  const cacheWrite = u.cacheWrite ?? 0;
  const output = u.output ?? 20;
  return {
    inputTokens: { total: input + cacheRead + cacheWrite, noCache: input, cacheRead, cacheWrite },
    outputTokens: { total: output, text: output, reasoning: 0 },
  };
}

/** A fake answer made of one text. */
export function textResult(
  text: string,
  u?: FakeUsage,
  modelId?: string,
): LanguageModelV4GenerateResult {
  return {
    content: [{ type: 'text', text }],
    finishReason: { unified: 'stop', raw: 'end_turn' },
    usage: usage(u),
    warnings: [],
    ...(modelId ? { response: { modelId } } : {}),
  };
}

/** A fake answer made of a JSON value (structured output). */
export function jsonResult(
  value: unknown,
  u?: FakeUsage,
  modelId?: string,
): LanguageModelV4GenerateResult {
  return textResult(JSON.stringify(value), u, modelId);
}

/** The stream parts of a fake streamed text. */
export function textStreamParts(text: string, u?: FakeUsage): LanguageModelV4StreamPart[] {
  return [
    { type: 'stream-start', warnings: [] },
    { type: 'text-start', id: 't1' },
    ...text.split(' ').map(
      (word, i): LanguageModelV4StreamPart => ({
        type: 'text-delta',
        id: 't1',
        delta: i === 0 ? word : ` ${word}`,
      }),
    ),
    { type: 'text-end', id: 't1' },
    { type: 'finish', usage: usage(u), finishReason: { unified: 'stop', raw: 'end_turn' } },
  ];
}

/** An HTTP error of a provider, as the AI SDK throws it. */
export function apiError(
  status: number,
  body: unknown = {},
  headers?: Record<string, string>,
): APICallError {
  const responseBody = typeof body === 'string' ? body : JSON.stringify(body);
  return new APICallError({
    message: `HTTP ${status} ${responseBody}`,
    url: 'https://api.example.test/v1/messages',
    requestBodyValues: {},
    statusCode: status,
    responseBody,
    ...(headers ? { responseHeaders: headers } : {}),
    isRetryable: status === 429 || status >= 500,
  });
}

/** Anthropic's answer when the credits are spent. */
export function billingError(): APICallError {
  return apiError(402, {
    type: 'error',
    error: { type: 'billing_error', message: 'Your credit balance is too low.' },
  });
}

/** One step of a fake model: an answer, or an error to throw. */
export type Step = LanguageModelV4GenerateResult | Error;

/** A fake model that answers the steps in order (the last one is repeated). */
export function answers(...steps: Step[]): MockLanguageModelV4 {
  let i = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const step = steps[Math.min(i, steps.length - 1)];
      i += 1;
      if (step === undefined) throw new Error('aucune réponse prévue');
      if (step instanceof Error) throw step;
      return step;
    },
  });
}

/** A fake model that streams the given parts. */
export function streams(parts: LanguageModelV4StreamPart[]): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream<LanguageModelV4StreamPart>({
        start(controller) {
          for (const part of parts) controller.enqueue(part);
          controller.close();
        },
      }),
    }),
  });
}

/** Options of the test client. */
export interface TestAiOptions {
  /** Fake Anthropic model (null: no key). */
  anthropic?: MockLanguageModelV4 | null;
  /** Fake OpenAI model (null: no key). */
  openai?: MockLanguageModelV4 | null;
  /** Mode (live by default). */
  mode?: LlmMode;
  /** Recordings directory (a new temporary one by default). */
  replayDir?: string;
  /** Start of the fake clock. */
  now?: Date;
  /** Monthly cap of the backup. */
  openaiMonthlyCapUsd?: number;
  /** Settings of the tasks. */
  tasks?: Record<TaskName, TaskConfig>;
  /** Spending guard asked before each real call (POpilot's Worker). */
  spend?: SpendGuard;
}

/** A test client and its parts, to look inside after the call. */
export interface TestAi {
  ai: AiClient;
  ledger: MemoryLedger;
  state: MemoryProviderState;
  cassettes: CassetteStore;
  /** Waits asked between attempts, in milliseconds. */
  sleeps: number[];
  /** Moves the fake clock forward. */
  advance(ms: number): void;
  /** Current time of the fake clock. */
  now(): Date;
}

/** Creates a test client. */
export function createTestAi(options: TestAiOptions = {}): TestAi {
  const ledger = new MemoryLedger();
  const state = new MemoryProviderState();
  const cassettes = new CassetteStore(
    options.replayDir ?? mkdtempSync(path.join(tmpdir(), 'boussole-replay-')),
  );
  const sleeps: number[] = [];
  let time = (options.now ?? new Date('2026-11-27T09:00:00.000Z')).getTime();
  let ids = 0;
  const anthropic = options.anthropic === undefined ? null : options.anthropic;
  const openai = options.openai === undefined ? null : options.openai;
  const ai = createAiClient({
    mode: options.mode ?? 'live',
    cassettes,
    ledger,
    state,
    providers: {
      configured: { anthropic: anthropic !== null, openai: openai !== null },
      anthropic: () => anthropic,
      openai: () => openai,
    },
    limiter: createLimiter(2),
    openaiMonthlyCapUsd: options.openaiMonthlyCapUsd ?? 30,
    retry: { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1_000 },
    clock: () => new Date(time),
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    random: () => 0.5,
    newId: () => {
      ids += 1;
      return `id-${ids}`;
    },
    ...(options.tasks ? { tasks: options.tasks } : {}),
    ...(options.spend ? { spend: options.spend } : {}),
  });
  return {
    ai,
    ledger,
    state,
    cassettes,
    sleeps,
    advance: (ms) => {
      time += ms;
    },
    now: () => new Date(time),
  };
}
