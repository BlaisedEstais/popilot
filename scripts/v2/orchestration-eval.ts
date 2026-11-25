/**
 * Plays a live scenario through POpilot's orchestration under Node (the same code and the same
 * requests to the model as the Worker), then measures it against the scenario's ground truth.
 *
 *   node scripts/v2/orchestration-eval.ts S1 [S2…] [--mode replay|record|hybrid|live]
 *        [--models read_arrival=claude-haiku-5-5,link_requests=claude-opus-5-5]
 *        [--only read_arrival,link_requests] [--replay-dir data/replay-evals] [--label haiku]
 *        [--report] [--drafts] [--contenu]
 *
 * - `--mode replay` (by default): the recorded answers only, 0 $; `record`: the recorded answers when
 *   they exist, else a real call whose answer is written in the replay dir (to commit, for the demo's
 *   replay); `live`: real calls, nothing written.
 * - `--models`: another model for some tasks (the comparisons: their answers go to another replay dir,
 *   `--replay-dir data/replay-evals`, never to the demo's).
 * - `--only`: the tasks allowed to call the model; the others fail at once (the steps after them say
 *   so), to measure a step without paying the next ones.
 * - `--report`: the measures written in `evals/rapports/2026-11-23-orchestration-<label>.md`.
 * - `--promote`: every recorded answer this run used is copied into `data/replay` (the demo's replay,
 *   served by the Worker): the measures are made in `data/replay-evals`, the configuration chosen is
 *   then promoted without paying it again.
 *
 * Costs: the real calls are in `data/runtime/ledger.jsonl`; the script prints what this run spent.
 */

import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { AiClient, RunTaskOptions } from '@popilot/ai/client.ts';
import { createAiClient } from '@popilot/ai/client.ts';
import { RETRY } from '@popilot/ai/config.ts';
import { AiError } from '@popilot/ai/errors.ts';
import { createLimiter } from '@popilot/ai/limiter.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import type { Cassette, Cassettes } from '@popilot/ai/replay.ts';
import { measureScenario, report } from '../../apps/popilot/worker/test/eval-metrics.ts';
import { testWorld } from '../../apps/popilot/worker/test/orchestration-harness.ts';
import { truthOf } from '../../apps/popilot/worker/test/truth.ts';
import { CassetteStore, FileLedger, FileProviderState } from '../../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../../src/node/env.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const scenarios = args.filter((a, i) => /^S\d$/.test(a) && !args[i - 1]?.startsWith('--'));
const mode = (option('mode') ?? 'replay') as 'replay' | 'record' | 'hybrid' | 'live';
const models = Object.fromEntries(
  (option('models') ?? '')
    .split(',')
    .filter(Boolean)
    .map((pair) => pair.split('=') as [string, string]),
);
const only = option('only')?.split(',').filter(Boolean) ?? null;
const label = option('label') ?? (Object.keys(models).length > 0 ? 'comparaison' : 'reference');

loadDotEnv(ROOT);
process.env.LLM_MODE = mode;
if (option('replay-dir')) process.env.LLM_REPLAY_DIR = option('replay-dir');
const config = readConfig(process.env, ROOT);
const store = new CassetteStore(config.replayDir);
const demo = new CassetteStore(path.join(ROOT, 'data', 'replay'));
const promote = args.includes('--promote');
let promoted = 0;
/** The recordings of the replay dir; with `--promote`, each one used is copied into the demo's. */
const cassettes: Cassettes = {
  load: async (task, fp) => {
    const c = await store.load(task, fp);
    if (c && promote && store.dir !== demo.dir && !existsSync(demo.fileOf(task, fp))) {
      mkdirSync(path.dirname(demo.fileOf(task, fp)), { recursive: true });
      copyFileSync(store.fileOf(task, fp), demo.fileOf(task, fp));
      promoted++;
    }
    return c;
  },
  save: async (c: Cassette) => {
    await store.save(c);
    if (promote && store.dir !== demo.dir) {
      await demo.save(c);
      promoted++;
    }
  },
  count: (task) => store.count(task),
};
const base = createAiClient({
  mode: config.llmMode,
  cassettes,
  ledger: new FileLedger(path.join(config.runtimeDir, 'ledger.jsonl')),
  state: new FileProviderState(path.join(config.runtimeDir, 'ai-state.json')),
  providers: createProviderModels({
    anthropic: config.anthropicApiKey,
    openai: config.openaiApiKey,
  }),
  limiter: createLimiter(2),
  openaiMonthlyCapUsd: config.openaiMonthlyCapUsd,
  retry: RETRY,
  clock: () => new Date(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
  newId: () => randomUUID(),
  log: (line) => console.warn(line),
});

/** The model layer, with the models of the comparison and the tasks allowed. */
const ai: AiClient = {
  get mode() {
    return base.mode;
  },
  ledger: base.ledger,
  setMode: (m) => base.setMode(m),
  runTask: <T>(o: RunTaskOptions<T>) => {
    if (only && !only.includes(o.task))
      return Promise.reject(
        new AiError('config', `Tâche ${o.task} non demandée dans cette mesure (--only).`, {
          task: o.task,
        }),
      );
    const model = models[o.task];
    return base.runTask(model ? { ...o, model } : o);
  },
  runText: (o) => base.runText(o),
  streamTask: (o) => base.streamTask(o),
  status: () => base.status(),
};

const before = (await base.ledger.readAll()).length;
const sections: string[] = [];
for (const id of scenarios.length > 0 ? scenarios : ['S1']) {
  const t0 = Date.now();
  const w = testWorld(ai);
  await w.play(id);
  const measures = measureScenario(w.o, truthOf(id));
  const errors = w.o.store
    .list<{ id: string; steps: Array<{ status: string; label: string; detail: string | null }> }>(
      'v2.runs',
    )
    .flatMap((r) =>
      r.steps.filter((s) => s.status === 'error').map((s) => `${r.id} ${s.label} : ${s.detail}`),
    );
  const text = `${report(`${id} (${label})`, measures)}${errors.length > 0 ? `\n\nÉtapes en erreur :\n\n${errors.map((e) => `- ${e}`).join('\n')}` : ''}`;
  sections.push(text);
  if (args.includes('--drafts'))
    for (const b of w.o.store.list<{
      drafts: Array<{
        mode: string;
        to: { name: string };
        subject: string;
        body: string;
        customerReply: string | null;
      }>;
    }>('v2.batches'))
      for (const d of b.drafts)
        console.log(
          `\n--- ${d.mode} → ${d.to.name} : ${d.subject}\n${d.body}${d.customerReply ? `\n[proposition au client]\n${d.customerReply}` : ''}`,
        );
  // `--contenu`: what a PM rereads (« À valider » with its explanations, the drafts, the stories).
  if (args.includes('--contenu')) {
    for (const g of w.o.store.list<{
      title: string;
      category: string;
      summary: string;
      explanation: string;
      items: Array<{
        kind: string;
        flag: string | null;
        draft?: {
          mode: string;
          to: { name: string };
          subject: string;
          body: string;
          customerReply: string | null;
        };
      }>;
    }>('v2.review')) {
      console.log(`\n=== [${g.category}] ${g.title}\n${g.summary}\n\n${g.explanation}`);
      for (const i of g.items)
        if (i.kind === 'draft' && i.draft)
          console.log(
            `\n--- brouillon ${i.draft.mode} → ${i.draft.to.name}${i.flag ? ` (${i.flag})` : ''} : ${i.draft.subject}\n${i.draft.body}${i.draft.customerReply ? `\n[proposition au client]\n${i.draft.customerReply}` : ''}`,
          );
    }
    for (const t of w.o.store.tickets().filter((x) => x.updatedAt === '2026-11-27' && x.story))
      console.log(
        `\n=== story ${t.id} ${t.title}\nEn tant que ${t.story?.asA}, je veux ${t.story?.iWant}, afin de ${t.story?.soThat}\n${t.story?.context}\n${(t.story?.acceptanceCriteria ?? []).map((c) => `- ${c.title} : ${c.steps.map((x) => `${x.keyword} ${x.text}`).join(' / ')}`).join('\n')}`,
      );
  }
  console.log(`\n${text}\n\n(${Math.round((Date.now() - t0) / 1000)} s)`);
  w.sql.close();
}
const entries = (await base.ledger.readAll()).slice(before);
const spent = entries.reduce((n, e) => n + (e.replayed ? 0 : e.costUsd), 0);
const byModel = new Map<string, { calls: number; usd: number }>();
for (const e of entries) {
  const k = `${e.task} · ${e.model}${e.replayed ? ' (rejoué)' : ''}`;
  const v = byModel.get(k) ?? { calls: 0, usd: 0 };
  byModel.set(k, { calls: v.calls + 1, usd: v.usd + (e.replayed ? 0 : e.costUsd) });
}
const costs = [
  `Coût de cette mesure : ${spent.toFixed(4)} $ (${entries.filter((e) => !e.replayed).length} appels réels, ${entries.filter((e) => e.replayed).length} rejoués).`,
  '',
  ...[...byModel.entries()].map(([k, v]) => `- ${k} : ${v.calls} appel(s), ${v.usd.toFixed(4)} $`),
].join('\n');
console.log(`\n${costs}${promote ? `\n${promoted} réponse(s) copiée(s) dans data/replay.` : ''}`);
if (args.includes('--report')) {
  const dir = path.join(ROOT, 'evals', 'rapports');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `2026-11-23-orchestration-${label}.md`);
  writeFileSync(
    file,
    `# Orchestration de POpilot : mesures contre la vérité terrain (${label})\n\n> 🤖 **Mémoire des agents.** Écrit par \`node scripts/v2/orchestration-eval.ts\` le 23/11/2026 (mode ${mode}${
      Object.keys(models).length > 0
        ? `, modèles : ${Object.entries(models)
            .map(([k, v]) => `${k}=${v}`)
            .join(', ')}`
        : ''
    }${only ? `, tâches : ${only.join(', ')}` : ''}).\n\n${sections.join('\n\n')}\n\n## Coût\n\n${costs}\n`,
  );
  console.log(`Rapport : ${path.relative(ROOT, file)}`);
}
