/**
 * Helpers of the copilot's tests: the development dataset of « Arbitrer » (real feedbacks of
 * `data/demo`, their analyses, 14 needs, the model's recorded proposals) as tool data or as a
 * memory Store, scripted streamed answers of a fake model (tool calls, then text), and a reader of
 * the UI message stream the API sends.
 */
import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { CRITERIA, type PrioritizationState } from '@popilot/core/prioritization.ts';
import { presetById } from '@popilot/core/scoring/weighted.ts';
import { MemoryStore } from '@popilot/core/store.ts';
import { buildToolIndex, type ToolData, type ToolIndex } from '@popilot/core/tools/index.ts';
import { MockLanguageModelV4 } from 'ai/test';
import { readArbitrerFixture, readFixtureProposals } from '../../fixtures/arbitrer/jeu.ts';

/** The dataset as the tools read it: the morning, or after the live arrivals. */
export function fixtureData(options: { live?: boolean; proposals?: boolean } = {}): ToolData {
  const live = options.live ?? true;
  const fx = readArbitrerFixture();
  const feedbacks = fx.feedbacks.filter((f) => live || !f.live);
  const kept = new Set(feedbacks.map((f) => f.id));
  const needs = fx.needs
    .map((n) => ({ ...n, requestIds: n.requestIds.filter((r) => kept.has(r.split(':')[0] ?? '')) }))
    .filter((n) => n.requestIds.length > 0);
  const balanced = presetById('balanced');
  const prioritization: PrioritizationState = {
    items: options.proposals === false ? [] : readFixtureProposals(live ? 'direct' : 'matin'),
    weights: { ...balanced.weights },
    objectiveFocus: null,
    presetId: 'balanced',
    snapshots: [],
    devFixture: null,
  };
  return {
    workspace: fx.workspace,
    feedbacks,
    analyses: fx.analyses.filter((a) => kept.has(a.feedbackId)),
    needs,
    prioritization,
    stories: [],
  };
}

/** The index of the dataset. */
export function fixtureIndex(options: { live?: boolean; proposals?: boolean } = {}): ToolIndex {
  return buildToolIndex(fixtureData(options));
}

/** The dataset in a memory Store (as the app reads it). */
export function fixtureStore(options: { live?: boolean } = {}): MemoryStore {
  const data = fixtureData(options);
  return new MemoryStore({
    workspace: data.workspace,
    feedbacks: data.feedbacks,
    analyses: data.analyses,
    needs: data.needs,
    prioritization: data.prioritization,
  });
}

const usage = {
  inputTokens: { total: 1_000, noCache: 1_000, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 100, text: 100, reasoning: 0 },
};

/** The parts of a streamed step that calls tools. */
export function toolCallStep(
  calls: Array<{ id: string; name: string; input: unknown }>,
): LanguageModelV4StreamPart[] {
  return [
    { type: 'stream-start', warnings: [] },
    ...calls.map(
      (c): LanguageModelV4StreamPart => ({
        type: 'tool-call',
        toolCallId: c.id,
        toolName: c.name,
        input: JSON.stringify(c.input),
      }),
    ),
    { type: 'finish', usage, finishReason: { unified: 'tool-calls', raw: 'tool_use' } },
  ];
}

/** The parts of a streamed step that writes a text. */
export function textStep(text: string): LanguageModelV4StreamPart[] {
  return [
    { type: 'stream-start', warnings: [] },
    { type: 'text-start', id: 't1' },
    ...text.split(' ').map(
      (w, i): LanguageModelV4StreamPart => ({
        type: 'text-delta',
        id: 't1',
        delta: i === 0 ? w : ` ${w}`,
      }),
    ),
    { type: 'text-end', id: 't1' },
    { type: 'finish', usage, finishReason: { unified: 'stop', raw: 'end_turn' } },
  ];
}

/** A fake model that streams the steps in order (the last one again after), and keeps the prompts. */
export function scripted(steps: LanguageModelV4StreamPart[][]): {
  model: MockLanguageModelV4;
  prompts: unknown[];
} {
  let i = 0;
  const prompts: unknown[] = [];
  const model = new MockLanguageModelV4({
    doStream: async (options) => {
      prompts.push(options.prompt);
      const parts = steps[Math.min(i, steps.length - 1)] ?? [];
      i += 1;
      return {
        stream: new ReadableStream<LanguageModelV4StreamPart>({
          start(controller) {
            for (const part of parts) controller.enqueue(part);
            controller.close();
          },
        }),
      };
    },
  });
  return { model, prompts };
}

/** The chunks of a UI message stream response (server-sent events). */
export async function readChunks(response: Response): Promise<Array<Record<string, unknown>>> {
  const text = await response.text();
  return text
    .split('\n')
    .filter((line) => line.startsWith('data: ') && line !== 'data: [DONE]')
    .map((line) => JSON.parse(line.slice(6)) as Record<string, unknown>);
}

/** A question of the PO, as the panel sends it. */
export function question(text: string, page?: { path: string; search: string }) {
  return {
    id: `q-${text.length}`,
    role: 'user' as const,
    ...(page ? { metadata: { page } } : {}),
    parts: [{ type: 'text', text }],
  };
}

/** True when the weights are the five criteria at the same value. */
export function evenWeights(w: Record<string, number>): boolean {
  return CRITERIA.every((c) => w[c] === w.demand);
}
