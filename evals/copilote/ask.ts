/**
 * One question to the copilot, outside the app (evals, trials): the same function as the API
 * (`copilotAnswer`), its stream read to the end, and what it gave (text, tools called with their
 * results, checks, cost). Also: the data the copilot reads, from the development dataset of
 * « Arbitrer » or from a directory of collections (`data/runtime`, `data/demo/etat`).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { AiClient } from '@popilot/ai/client.ts';
import type { Effort } from '@popilot/ai/config.ts';
import { type CopilotAnswerResult, copilotAnswer } from '@popilot/ai/pipelines/copilot/stream.ts';
import { copilotTools } from '@popilot/api/tools/index.ts';
import { FeedbackAnalysisSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { NeedSchema } from '@popilot/core/need.ts';
import { PrioritizationStateSchema } from '@popilot/core/prioritization.ts';
import { UserStorySchema } from '@popilot/core/story.ts';
import { buildToolIndex, type ToolData, type ToolIndex } from '@popilot/core/tools/index.ts';
import type { PageContext } from '@popilot/core/tools/page.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import type { UIMessage } from 'ai';
import { z } from 'zod';
import { fixtureData } from '../../tests/unit/copilote/helpers.ts';

/** The data of a directory of collections (`<name>.json`); the workspace from `data/demo` if absent. */
export function readStateDir(dir: string, demoDir: string): ToolData {
  const read = (name: string, fallback?: unknown): unknown => {
    try {
      return JSON.parse(readFileSync(path.join(dir, `${name}.json`), 'utf8'));
    } catch (error) {
      if (fallback !== undefined) return fallback;
      throw error;
    }
  };
  const workspace = WorkspaceSchema.parse(
    read('workspace', JSON.parse(readFileSync(path.join(demoDir, 'workspace.json'), 'utf8'))),
  );
  return {
    workspace,
    feedbacks: z.array(FeedbackSchema).parse(read('feedbacks', [])),
    analyses: z.array(FeedbackAnalysisSchema).parse(read('analyses', [])),
    needs: z.array(NeedSchema).parse(read('needs', [])),
    prioritization: PrioritizationStateSchema.parse(
      read('prioritization', {
        items: [],
        weights: { demand: 1, value: 1, alignment: 1, urgency: 1, ease: 1 },
        presetId: null,
        snapshots: [],
      }),
    ),
    stories: z.array(UserStorySchema).parse(read('stories', [])),
  };
}

/** The data the evals read: a directory given, else the development dataset after the live. */
export function evalData(
  stateDir: string | undefined,
  demoDir: string,
): {
  data: ToolData;
  label: string;
} {
  if (stateDir) return { data: readStateDir(stateDir, demoDir), label: stateDir };
  return {
    data: fixtureData({ live: true }),
    label: 'jeu factice du bloc Arbitrer (tests/fixtures/arbitrer), après le direct',
  };
}

/** Asks one question (with the page it is asked from) and reads the answer to the end. */
export async function askCopilot(options: {
  ai: AiClient;
  index: ToolIndex;
  question: string;
  page?: PageContext;
  model?: string;
  effort?: Effort;
}): Promise<CopilotAnswerResult & { ms: number }> {
  const messages: UIMessage[] = [
    {
      id: 'q1',
      role: 'user',
      ...(options.page ? { metadata: { page: options.page } } : {}),
      parts: [{ type: 'text', text: options.question }],
    },
  ];
  let done: CopilotAnswerResult | null = null;
  const t0 = Date.now();
  const stream = copilotAnswer({
    ai: options.ai,
    index: options.index,
    tools: copilotTools(options.index),
    messages,
    ...(options.model ? { model: options.model } : {}),
    ...(options.effort ? { effort: options.effort } : {}),
    onDone: (r) => {
      done = r;
    },
  });
  const chunks: Array<{ type: string; errorText?: string }> = [];
  for await (const chunk of stream) chunks.push(chunk as { type: string; errorText?: string });
  const ms = Date.now() - t0;
  const result = done as CopilotAnswerResult | null;
  if (!result) {
    const error = chunks.find((c) => c.type === 'error')?.errorText ?? 'réponse incomplète';
    return { text: '', toolCalls: [], checks: null, meta: null, error, ms };
  }
  return { ...result, ms };
}

/** The index of the eval's data. */
export function evalIndex(data: ToolData): ToolIndex {
  return buildToolIndex(data);
}
