/**
 * Test helpers of the « Comprendre » block: the small dataset of `tests/fixtures/demo/` read the
 * way the app reads it, and a fake model that answers the three prompts of the block from what
 * they contain (no network, no cost).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { LanguageModelV4CallOptions } from '@ai-sdk/provider';
import { type Workspace, WorkspaceSchema } from '@popilot/core/workspace.ts';
import type { Dataset } from '@popilot/ingest/dataset.ts';
import { MockLanguageModelV4 } from 'ai/test';
import { datasetSource, readDataset } from '../../../src/node/dataset.ts';
import { jsonResult } from '../../helpers/ai.ts';

/** The small test dataset. */
export const FIXTURE_DIR = path.resolve('tests/fixtures/demo');
/** The demo dataset (tests that need it are skipped when it is missing). */
export const DEMO_DIR = path.resolve('data/demo');

/** The dataset files the server reads, as `pnpm start` reads them (the small dataset for a test state). */
export const fixtureDatasets = datasetSource({ demoDir: DEMO_DIR, fallbackDemoDir: FIXTURE_DIR });

/** The workspace of a dataset directory. */
export function workspaceOf(dir: string): Workspace {
  return WorkspaceSchema.parse(JSON.parse(readFileSync(path.join(dir, 'workspace.json'), 'utf8')));
}

/** The feedbacks of a dataset directory. */
export async function datasetOf(dir: string): Promise<{ workspace: Workspace; dataset: Dataset }> {
  const workspace = workspaceOf(dir);
  return { workspace, dataset: await readDataset(dir, workspace) };
}

/** The system text, the first user text and the last one (a repair request) of a call. */
export function promptTexts(options: LanguageModelV4CallOptions): {
  system: string;
  user: string;
  last: string;
  repair: boolean;
} {
  let system = '';
  let user = '';
  let last = '';
  let repair = false;
  for (const message of options.prompt) {
    if (message.role === 'system') system += message.content;
    if (message.role === 'assistant') repair = true;
    if (message.role === 'user') {
      last = message.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n');
      if (user === '') user = last;
    }
  }
  return { system, user, last, repair };
}

/** The text inside the first `<feedback …>` tag of a prompt. */
export function feedbackText(user: string): string {
  const m = /<feedback[^>]*>\n([\s\S]*?)\n<\/feedback>/.exec(user);
  return m?.[1] ?? '';
}

/** The first sentence of a text (an exact substring). */
export function firstSentence(text: string): string {
  const line = text.split('\n').find((l) => l.trim().split(/\s+/).length >= 3) ?? text;
  const end = line.search(/[.!?](\s|$)/);
  return (end > 0 ? line.slice(0, end + 1) : line).trim();
}

/** What the fake model was asked, in order. */
export interface FakeCall {
  kind: 'analyze' | 'consolidate' | 'merge' | 'other';
  /** The first user text (the request). */
  user: string;
  /** The last user text (the repair request on a second round). */
  last: string;
  /** True on a repair round. */
  repair: boolean;
}

/** Answers of the fake model, by kind of prompt (each gets the user text). */
export interface FakeAnswers {
  analyze?: (user: string, call: FakeCall, n: number) => unknown;
  consolidate?: (user: string, call: FakeCall, n: number) => unknown;
  merge?: (user: string, call: FakeCall, n: number) => unknown;
}

/** A default analysis: one request quoting the first sentence. */
export function defaultAnalysis(user: string, area = 'gantt') {
  const text = feedbackText(user);
  const quote = firstSentence(text);
  return {
    language: 'fr',
    summary: 'Résumé de test.',
    requests: quote ? [{ statement: 'Demande de test', quote }] : [],
    injectionQuote: null,
    type: 'feature_request',
    signals: [],
    sentiment: 0,
    urgency: 'low',
    areas: [area],
    rationale: 'Justification de test.',
    confidence: 0.8,
  };
}

/** The request ids of a consolidation prompt. */
export function requestIdsOf(user: string): string[] {
  return [...user.matchAll(/<feedback id="(FB-\d+:r\d+)"/g)].map((m) => m[1] as string);
}

/** A default consolidation: every request into one new need. */
export function defaultConsolidation(user: string) {
  const ids = requestIdsOf(user);
  return {
    newNeeds: [
      {
        key: 'nouveau-1',
        label: 'Besoin de test',
        description: 'Un besoin créé par le faux modèle.',
        area: 'gantt',
        backlogId: null,
        backlogRationale: 'Aucun item ne correspond.',
      },
    ],
    assignments: ids.map((requestId) => ({
      requestId,
      decision: 'new',
      needRef: 'nouveau-1',
      rationale: 'Même sujet.',
    })),
  };
}

/** A fake model that recognizes the prompts of the block. */
export function fakeComprendreModel(answers: FakeAnswers = {}): {
  model: MockLanguageModelV4;
  calls: FakeCall[];
} {
  const calls: FakeCall[] = [];
  const counts = { analyze: 0, consolidate: 0, merge: 0, other: 0 };
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      const { system, user, last, repair } = promptTexts(options);
      const kind: FakeCall['kind'] = system.startsWith('Tu analyses')
        ? 'analyze'
        : system.startsWith('Tu regroupes')
          ? 'consolidate'
          : system.startsWith('Tu relis')
            ? 'merge'
            : 'other';
      const call: FakeCall = { kind, user, last, repair };
      calls.push(call);
      counts[kind] += 1;
      const n = counts[kind];
      if (kind === 'analyze')
        return jsonResult(answers.analyze ? answers.analyze(user, call, n) : defaultAnalysis(user));
      if (kind === 'consolidate')
        return jsonResult(
          answers.consolidate ? answers.consolidate(user, call, n) : defaultConsolidation(user),
        );
      if (kind === 'merge')
        return jsonResult(answers.merge ? answers.merge(user, call, n) : { merges: [] });
      return jsonResult({});
    },
  });
  return { model, calls };
}
