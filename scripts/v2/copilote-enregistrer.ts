/**
 * Records the answers of the V2 copilot to its suggested questions, under Node, on POpilot's world
 * as the Worker builds it (the same code, hence the same requests to the model): the state
 * « avant », then the world after the live test S1 (« Petit », replayed at 0 $), before any decision
 * in « À valider ». Writes the new answers to `data/replay/copilot/` (to commit) and, for each,
 * the calls of its tool loop with a hash of what the model read of each result
 * (`apps/popilot/worker/src/copilot/recorded.json`): the Worker suggests a question only where
 * those readings are the same (`questions.ts`).
 *
 *   node scripts/v2/copilote-enregistrer.ts [--mode record|replay] [--etats avant,S1]
 *        [--questions test,churn,sso,gantt,cycle] [--plafond 3]
 *
 * - `--mode record` (by default): a recorded answer is replayed, a missing one is asked for real
 *   (real money: each answer's cost is printed, the total stops at `--plafond` dollars) and written;
 * - `--mode replay`: 0 $, every answer must be found, and the manifest must suggest it: the check
 *   the tests and the smoke make, here with the answers printed.
 * The model's calls are in `data/runtime/ledger.jsonl`.
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { createAiClient } from '@popilot/ai/client.ts';
import { RETRY } from '@popilot/ai/config.ts';
import { createLimiter } from '@popilot/ai/limiter.ts';
import type { CopilotAnswerResult } from '@popilot/ai/pipelines/copilot/stream.ts';
import { INITIAL_AI_STATE } from '@popilot/ai/provider-state.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import { safeValidateUIMessages, type UIMessage } from 'ai';
import { AssetCassettes, createWorkerAi } from '../../apps/popilot/worker/src/ai/worker-ai.ts';
import {
  COPILOT_INSTRUCTIONS,
  copilotStream,
} from '../../apps/popilot/worker/src/copilot/answer.ts';
import {
  COPILOT_QUESTIONS,
  errorHash,
  outputHash,
  promptHash,
  RECORDED,
  type Recorded,
  type Recording,
  replayableQuestions,
} from '../../apps/popilot/worker/src/copilot/questions.ts';
import { CopilotSnapshot } from '../../apps/popilot/worker/src/copilot/snapshot.ts';
import { copilotTools } from '../../apps/popilot/worker/src/copilot/tools.ts';
import { repoFiles } from '../../apps/popilot/worker/test/helpers.ts';
import { testWorld } from '../../apps/popilot/worker/test/orchestration-harness.ts';
import { CassetteStore, FileLedger, FileProviderState } from '../../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../../src/node/env.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const MANIFEST = path.join(ROOT, 'apps/popilot/worker/src/copilot/recorded.json');
const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const mode = (option('mode') ?? 'record') as 'record' | 'replay';
const states = (option('etats') ?? 'avant,S1').split(',').filter(Boolean);
const keys = (option('questions') ?? Object.keys(COPILOT_QUESTIONS).join(','))
  .split(',')
  .filter(Boolean) as Array<keyof typeof COPILOT_QUESTIONS>;
const cap = Number(option('plafond') ?? 3);

loadDotEnv(ROOT);
process.env.LLM_MODE = mode;
const config = readConfig(process.env, ROOT);

/** The copilot's model layer: the demo's recordings, real calls in `record` only. */
const copilotAi = createAiClient({
  mode: config.llmMode,
  cassettes: new CassetteStore(path.join(ROOT, 'data', 'replay')),
  ledger: new FileLedger(path.join(config.runtimeDir, 'ledger.jsonl')),
  state: new FileProviderState(path.join(config.runtimeDir, 'ai-state.json')),
  providers: createProviderModels({
    anthropic: config.anthropicApiKey,
    openai: config.openaiApiKey,
  }),
  limiter: createLimiter(1),
  openaiMonthlyCapUsd: config.openaiMonthlyCapUsd,
  retry: RETRY,
  clock: () => new Date(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
  newId: () => randomUUID(),
  log: (line) => console.warn(line),
});

/** The orchestration's model layer: always the replay (S1 is recorded), never a real call. */
function orchestrationAi() {
  return createWorkerAi({
    mode: 'replay',
    cassettes: new AssetCassettes(repoFiles()),
    ledger: { append: async () => undefined, readAll: async () => [], monthUsd: async () => 0 },
    state: {
      get: async () => INITIAL_AI_STATE,
      anthropicPausedUntil: async () => null,
      pauseAnthropic: async () => undefined,
      resumeAnthropic: async () => undefined,
    },
    providers: createProviderModels({}),
    spend: {
      reserve: async () => ({ ok: false, message: 'Aucun appel réel pour l’orchestration ici.' }),
      settle: async () => undefined,
      cancel: async () => undefined,
    },
    openaiMonthlyCapUsd: 0,
    log: () => undefined,
  });
}

/** One question asked as the screen asks it (first message of a conversation, page Copilote). */
async function ask(snapshot: CopilotSnapshot, question: string): Promise<CopilotAnswerResult> {
  const tools = copilotTools(snapshot);
  const validated = await safeValidateUIMessages({
    messages: [
      {
        id: 'q1',
        role: 'user',
        metadata: { page: { path: '/copilote', search: '' } },
        parts: [{ type: 'text', text: question }],
      },
    ],
    tools,
  });
  if (!validated.success) throw new Error(validated.error.message);
  let done: CopilotAnswerResult | null = null;
  const stream = copilotStream({
    ai: copilotAi,
    snapshot,
    tools,
    messages: validated.data as UIMessage[],
    onDone: (r) => {
      done = r;
    },
  });
  const reader = stream.getReader();
  while (!(await reader.read()).done) {
    // The chunks are what the screen reads; the result comes with `onDone`.
  }
  if (!done) throw new Error('réponse sans fin');
  return done;
}

const manifest: Recorded = {
  promptHash: await promptHash(COPILOT_INSTRUCTIONS),
  recordedAt: RECORDED.recordedAt,
  recordings: RECORDED.promptHash === '' ? [] : [...RECORDED.recordings],
};
if (RECORDED.promptHash !== '' && RECORDED.promptHash !== manifest.promptHash) {
  console.log(
    'Les consignes ou les outils ont changé depuis le dernier enregistrement : le manifeste repart de zéro.',
  );
  manifest.recordings = [];
}

let spent = 0;
let failures = 0;
console.log(`Copilote V2, mode ${mode}, états ${states.join(', ')}, plafond ${cap} $\n`);
for (const state of states) {
  const world = testWorld(orchestrationAi());
  if (state !== 'avant') await world.play(state);
  for (const key of keys) {
    const question = COPILOT_QUESTIONS[key];
    if (spent >= cap) {
      console.log(`Plafond atteint (${spent.toFixed(3)} $) : « ${question} » non posée.`);
      continue;
    }
    const snapshot = new CopilotSnapshot(world.o);
    const result = await ask(snapshot, question);
    const cost = result.meta?.replayed ? 0 : (result.meta?.costUsd ?? 0);
    spent += cost;
    console.log(`── ${state} · ${question}`);
    console.log(
      `   ${result.toolCalls.map((c) => `${c.toolName}(${JSON.stringify(c.input)})`).join(' → ')}`,
    );
    if (result.error) {
      failures++;
      console.log(`   ✗ ${result.error}\n`);
      continue;
    }
    const checks = result.checks;
    console.log(
      `   ${result.meta?.replayed ? 'rejoué, 0 $' : `${cost.toFixed(4)} $`} · ${result.meta?.durationMs} ms · contrôles ${checks?.ok ? 'OK' : `à revoir : ${JSON.stringify({ refs: checks?.citations.filter((c) => c.status !== 'verified'), figures: checks?.figures.unknown, quotes: checks?.quotes.unfound, attributions: checks?.attributions.misattributed.map((m) => m.reason) })}`}`,
    );
    console.log(`${result.text.replace(/^/gm, '   │ ')}\n`);
    const recording: Recording = {
      question,
      state,
      calls: await Promise.all(
        result.toolCalls.map(async (c) => ({
          tool: c.toolName,
          input: c.input,
          output: c.error === null ? await outputHash(c.output) : await errorHash(c.error),
        })),
      ),
      costUsd: result.meta?.original?.costUsd ?? result.meta?.costUsd ?? 0,
      checksOk: checks?.ok ?? false,
    };
    if (result.toolCalls.some((c) => c.error !== null))
      console.log('   (un outil a refusé un appel : la boucle le relit, le rejeu aussi)');
    manifest.recordings = [
      ...manifest.recordings.filter((r) => !(r.question === question && r.state === state)),
      recording,
    ];
    if (mode === 'replay') {
      const offered = await replayableQuestions(
        new CopilotSnapshot(world.o),
        COPILOT_INSTRUCTIONS,
        manifest,
      );
      if (!offered.includes(question)) {
        failures++;
        console.log('   ✗ le manifeste ne la propose pas dans cet état');
      }
    }
  }
}
if (failures === 0) {
  if (mode === 'record') manifest.recordedAt = new Date().toISOString().slice(0, 10);
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  // In the repository's format (Biome checks it with the code).
  spawnSync('pnpm', ['exec', 'biome', 'format', '--write', MANIFEST], { cwd: ROOT });
  console.log(
    `Manifeste écrit : ${path.relative(ROOT, MANIFEST)} (${manifest.recordings.length} réponses).`,
  );
}
console.log(`Dépensé : ${spent.toFixed(4)} $${failures > 0 ? ` · ${failures} échec(s)` : ''}`);
process.exit(failures > 0 ? 1 : 0);
