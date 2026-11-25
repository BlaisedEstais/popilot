/**
 * `pnpm demo:enregistrer` : the state of the demo (`data/demo/etat/`, the morning of the demo,
 * what `pnpm reset` goes back to) and the model's answers the demo needs (`data/replay/`), made
 * by driving the API of the app in-process, exactly as the browser does, in the order of the demo.
 * The same code runs in the app afterwards, so the same requests give the same fingerprints: the
 * demo replays without network, identical, in seconds.
 *
 * Morning (written to `data/demo/etat/`):
 *   1. import of the 159 sources, analysis, grouping into needs, review (merges proposed);
 *   2. a proposal of the model for every item (« Tout scorer »);
 *   3. the stories of the SSO and of the client sharing (the one of the Gantt v2 is written live);
 *   4. a photo of the ranking, « Photo du matin »;
 *   5. the brief of the day (collection `briefs`: « Revenir au matin » puts it back).
 * Afternoon (on copies of the morning, recordings only), the paths a demo can take:
 *   A. as in the demo: the copilot's questions to start with on « Priorisation », the PO accepts
 *      the merge the model proposes for the client sharing (step 2), comes back to « Équilibré »
 *      (step 3), writes the story of the Gantt v2 (step 4), then the courrier du jour (arrivals,
 *      grouping, new proposals, the brief written again: step 5), then two questions to the
 *      copilot from the page of the Gantt v2 (step 6);
 *   B. the same without accepting the merge (nor the copilot);
 *   C. the courrier du jour alone (no merge, no story of the Gantt v2).
 * B and C replay what A recorded and record only what their path alone asks for (the grouping of
 * the courrier without the merge, the new proposals of its items), so that a full recording leaves
 * them replayable; their brief after the courrier is never recorded: the template here (in the
 * app's hybrid mode, a real call), the demo follows A.
 * Another path (another merge accepted, a correction of the PO before the courrier…) changes the
 * requests: in hybrid mode they go to the model, in replay mode they fail (`replay_miss`).
 * The scenario assertions of the ground truth (« Comprendre » and « Arbitrer ») are checked on
 * the real state and written in `evals/rapports/<date>-demo.md` with the cost of the run.
 *
 *   LLM_MODE=record pnpm demo:enregistrer                 everything (morning, then afternoon)
 *   LLM_MODE=record pnpm demo:enregistrer --apres-midi    the brief of the morning (added to
 *                                                         data/demo/etat), then the afternoon,
 *                                                         without redoing the morning
 *   LLM_MODE=replay pnpm demo:enregistrer --verifier      no network: every step must replay, and
 *                                                         the morning must give data/demo/etat again
 *   --seulement=daily_brief                               with record: only these tasks may record;
 *                                                         every other call must replay (or fails)
 * In record mode, an answer already recorded is replayed (free): running the script again only
 * pays for what is new. The work state goes to `data/runtime/demo-enregistrement/` (not committed).
 * Reads `verite-terrain.json` (allowed here: a preparation tool, never the app) to find the items
 * of the stories and to check the assertions.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AiClient } from '@popilot/ai/client.ts';
import { createApp } from '@popilot/api/app.ts';
import { jobRunnerFor } from '@popilot/api/jobs.ts';
import { ArbitrerService } from '@popilot/api/routes/arbitrer.ts';
import {
  askOverApi,
  type RecordedQuestion,
  recordCopilotQuestions,
} from '@popilot/api/tools/demo.ts';
import type { Brief } from '@popilot/core/brief/schema.ts';
import type { CourrierView } from '@popilot/core/courrier.ts';
import { demoClock, latestDateOn } from '@popilot/core/demo-clock.ts';
import { GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import type { JobView } from '@popilot/core/job.ts';
import { roundUsd } from '@popilot/core/ledger.ts';
import { computeNeedViews } from '@popilot/core/needs/stats.ts';
import type { PriorityItem } from '@popilot/core/prioritization.ts';
import { presetById } from '@popilot/core/scoring/weighted.ts';
import type { CollectionName, Store } from '@popilot/core/store.ts';
import { StoryJobResultSchema } from '@popilot/core/stories/api.ts';
import { CopilotInfoSchema } from '@popilot/core/tools/chat.ts';
import type { AnswerChecks } from '@popilot/core/tools/verify.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import {
  type AssertionResult,
  evaluateScenarioAssertions,
  matchGroundTruth,
} from '../evals/arbitrer/assertions.ts';
import { groupingMetrics, pairAnalyses } from '../evals/comprendre/metrics.ts';
import { scenarioChecks } from '../evals/comprendre/suite.ts';
import { createAiClientFromConfig } from '../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../src/node/env.ts';
import { JsonFileStore } from '../src/node/store.ts';
import { appVersion } from '../src/server/context.ts';

/** Collections of the demo state (`data/demo/etat/<name>.json`). */
export const DEMO_STATE: readonly CollectionName[] = [
  'feedbacks',
  'analyses',
  'needs',
  'comprendre',
  'prioritization',
  'stories',
  'briefs',
];

/** Fields that change from one run to the next (dates, durations, costs, ids of calls). */
const VOLATILE = new Set([
  'at',
  'analyzedAt',
  'createdAt',
  'updatedAt',
  'takenAt',
  'decidedAt',
  'lastConsolidatedAt',
  'loadedAt',
  'durationMs',
  'costUsd',
  'replayed',
  'callId',
]);

loadDotEnv();
const config = readConfig();
const args = new Set(process.argv.slice(2));
const afternoonOnly = args.has('--apres-midi');
const verify = args.has('--verifier');
const expectedMode = verify ? 'replay' : 'record';
if (config.llmMode !== expectedMode) {
  console.error(
    verify
      ? 'La vérification se fait sans réseau : LLM_MODE=replay pnpm demo:enregistrer --verifier'
      : 'L’enregistrement se fait en LLM_MODE=record (les réponses déjà enregistrées sont rejouées, sans coût) : LLM_MODE=record pnpm demo:enregistrer',
  );
  process.exit(1);
}

const demoDir = config.demoDir;
const work = path.join(config.runtimeDir, 'demo-enregistrement');
const workspace = WorkspaceSchema.parse(
  JSON.parse(readFileSync(path.join(demoDir, 'workspace.json'), 'utf8')),
);
const gt = GroundTruthSchema.parse(
  JSON.parse(readFileSync(path.join(demoDir, 'verite-terrain.json'), 'utf8')),
);
const recordingAi = createAiClientFromConfig(config);
/** Replay only, for the tasks that must not record (`--seulement`, the brief of B and C). */
const replayAi =
  config.llmMode === 'replay'
    ? recordingAi
    : createAiClientFromConfig({ ...config, llmMode: 'replay' });
/**
 * `--seulement=daily_brief,…`: only these tasks may record; every other call must replay, and
 * fails if its answer is not recorded (for instance: the brief's facts changed, the questions of
 * the copilot must not be recorded again).
 */
const onlyTasks = process.argv
  .find((a) => a.startsWith('--seulement='))
  ?.slice('--seulement='.length)
  .split(',')
  .filter(Boolean);
/** A client that sends each task to the client `pick` chooses for it. */
function routed(pick: (task: string) => AiClient): AiClient {
  return {
    get mode() {
      return recordingAi.mode;
    },
    setMode: (mode) => recordingAi.setMode(mode),
    ledger: recordingAi.ledger,
    runTask: (options) => pick(options.task).runTask(options),
    runText: (options) => pick(options.task).runText(options),
    streamTask: (options) => pick(options.task).streamTask(options),
    status: () => recordingAi.status(),
  };
}
function recordOnly(tasks: ReadonlySet<string>): AiClient {
  return routed((task) => (tasks.has(task) ? recordingAi : replayAi));
}
const ai = onlyTasks && onlyTasks.length > 0 ? recordOnly(new Set(onlyTasks)) : recordingAi;
/**
 * The client of B and C: what A recorded replays (the analyses of the arrivals, the story of the
 * Gantt v2); what only their path asks for records through `ai` (`--seulement` still applies): the
 * grouping of the courrier without the merge, the new proposals of its items. Their brief after
 * the courrier only replays: the template in replay mode (decided on 19/11, the demo follows A).
 */
const otherPathsAi = routed((task) => (task === 'daily_brief' ? replayAi : ai));
const started = Date.now();
// The clock of the demo, the same as the server's (`src/core/demo-clock.ts`): the morning starts at
// 8 a.m. on the day of the demo (from an empty state); the afternoon alone starts after the latest
// date of the demo state, as the server does. The dates of the state and those the app writes
// during the demo are on one clock.
const etatDir = path.join(demoDir, 'etat');
const clock = demoClock(workspace.demoToday, {
  notBefore: afternoonOnly
    ? latestDateOn(
        workspace.demoToday,
        existsSync(etatDir)
          ? readdirSync(etatDir)
              .filter((f) => f.endsWith('.json'))
              .map((f) => readFileSync(path.join(etatDir, f), 'utf8'))
          : [],
      )
    : null,
});
const version = appVersion();

const lines: string[] = [];
function say(text: string): void {
  console.log(text);
  lines.push(text);
}

/** Dollars spent (and calls, replays) since a ledger position. */
async function spentSince(position: number) {
  const entries = (await ai.ledger.readAll()).slice(position);
  return {
    usd: roundUsd(entries.reduce((s, e) => s + e.costUsd, 0)),
    calls: entries.length,
    replayed: entries.filter((e) => e.replayed).length,
    errors: entries.filter((e) => e.outcome === 'error').length,
  };
}

async function ledgerPosition(): Promise<number> {
  return (await ai.ledger.readAll()).length;
}

/** A store seeded from a directory (`workspace.json`, and `etat/` when present). */
async function seededStore(name: string, seedDir: string): Promise<Store> {
  const runtimeDir = path.join(work, name);
  await rm(runtimeDir, { recursive: true, force: true });
  const store = new JsonFileStore({
    runtimeDir,
    demoDir: seedDir,
    fallbackDemoDir: config.fallbackDemoDir,
    clock,
  });
  await store.info();
  return store;
}

type App = ReturnType<typeof createApp>;

async function call<T = unknown>(app: App, method: string, url: string, body?: unknown) {
  const res = await app.request(url, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as T & { error?: { message?: string } };
  return { status: res.status, ok: res.ok, json };
}

async function must<T>(app: App, method: string, url: string, body?: unknown): Promise<T> {
  const res = await call<T>(app, method, url, body);
  if (!res.ok)
    throw new Error(`${method} ${url} : ${res.status} ${res.json?.error?.message ?? ''}`.trim());
  return res.json;
}

/** Starts a job and waits for its end; throws when it did not succeed. */
async function job(store: Store, app: App, url: string, body: unknown = {}): Promise<JobView> {
  const { job: startedJob } = await must<{ job: JobView }>(app, 'POST', url, body);
  const done = await jobRunnerFor(store).wait(startedJob.id);
  if (done.status !== 'succeeded')
    throw new Error(`${done.label} : ${done.error?.message ?? done.status}`);
  return done;
}

/** Writes the story of an item and waits for it (the « Formaliser » chain, 1 to 3 minutes). */
async function writeStory(app: App, store: Store, itemId: string): Promise<JobView> {
  return job(store, app, '/api/stories/drafts', { itemId });
}

/** The story a writing job produced. */
function storyIdOfJob(done: JobView): string {
  return StoryJobResultSchema.parse(done.result).storyId ?? '?';
}

/** The item of a ground-truth need (by its evidence), or of a backlog item. */
function itemOf(items: readonly PriorityItem[], gtNeed: string): PriorityItem | undefined {
  const match = matchGroundTruth(items, gt);
  return items.find((i) => match.get(i.id) === gtNeed);
}

/** The value without its volatile fields, keys sorted (to compare two states). */
function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value === null || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    if (VOLATILE.has(key)) continue;
    out[key] = stable((value as Record<string, unknown>)[key]);
  }
  return out;
}

/**
 * The collection in a fixed order where the order only reflects which call answered first: the
 * analyses (four at a time) and the proposals of the items (three at a time).
 */
function inOrder(name: CollectionName, value: unknown): unknown {
  const by = (key: string) => (a: unknown, b: unknown) =>
    String((a as Record<string, unknown>)[key]).localeCompare(
      String((b as Record<string, unknown>)[key]),
    );
  if (name === 'analyses' && Array.isArray(value)) return [...value].sort(by('feedbackId'));
  if (name === 'prioritization' && value && typeof value === 'object') {
    const state = value as { items?: unknown[] };
    return { ...state, items: [...(state.items ?? [])].sort(by('itemId')) };
  }
  return value;
}

/** True when two values are the same once their volatile fields are left out. */
function same(name: CollectionName, a: unknown, b: unknown): boolean {
  return JSON.stringify(stable(inOrder(name, a))) === JSON.stringify(stable(inOrder(name, b)));
}

type Row = Record<string, unknown>;

/** The fresh records, each replaced by its committed version when it is the same in substance. */
function mergeRows(name: CollectionName, committed: Row[], fresh: Row[], key: string): Row[] {
  const old = new Map(committed.map((r, i) => [String(r[key]), { row: r, index: i }]));
  return fresh
    .map((row) => {
      const before = old.get(String(row[key]));
      return {
        row: before && same(name, [before.row], [row]) ? before.row : row,
        index: before?.index ?? Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((a, b) => a.index - b.index)
    .map((r) => r.row);
}

/**
 * The morning state written again keeps, for what did not change in substance, its first
 * recording: the real cost and « rejoué : non » of the calls, their dates, the order of the
 * records. Only what the current code computes differently is replaced (a photo of the ranking
 * after a change of rule, for instance, keeps the time it was taken). The file then says how the
 * state was really made, and a new recording gives a small, readable diff.
 */
function keepUnchanged(name: CollectionName, committed: unknown, fresh: unknown): unknown {
  if (same(name, committed, fresh)) return committed;
  if (name === 'analyses') return mergeRows(name, committed as Row[], fresh as Row[], 'feedbackId');
  if (name === 'needs' || name === 'stories' || name === 'briefs')
    return mergeRows(name, committed as Row[], fresh as Row[], 'id');
  if (name === 'prioritization') {
    const before = committed as { items: Row[]; snapshots: Row[] };
    const after = fresh as { items: Row[]; snapshots: Row[] };
    return {
      ...after,
      items: mergeRows('prioritization', before.items, after.items, 'itemId'),
      snapshots: after.snapshots.map((snap) => {
        const old = before.snapshots.find((o) => o.id === snap.id && o.label === snap.label);
        if (!old) return snap;
        return JSON.stringify(stable(old)) === JSON.stringify(stable(snap))
          ? old
          : { ...snap, takenAt: old.takenAt };
      }),
    };
  }
  return fresh;
}

function firstDifference(a: unknown, b: unknown, at = ''): string | null {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length)
      return `${at || '(racine)'} : ${a.length} éléments contre ${b.length}`;
    for (let i = 0; i < a.length; i += 1) {
      const d = firstDifference(a[i], b[i], `${at}[${i}]`);
      if (d) return d;
    }
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const d = firstDifference(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
        `${at}.${k}`,
      );
      if (d) return d;
    }
  }
  return `${at || '(racine)'} : ${JSON.stringify(a)?.slice(0, 120)} ≠ ${JSON.stringify(b)?.slice(0, 120)}`;
}

/** The items of a store, as « Arbitrer » builds them. */
function itemsOf(store: Store): Promise<PriorityItem[]> {
  return new ArbitrerService({ store, ai, clock }).items();
}

function assertionLines(title: string, results: readonly AssertionResult[]): void {
  say(`\n${title}\n`);
  say('| Assertion | Résultat | Détail |');
  say('|---|---|---|');
  for (const r of results)
    say(
      `| ${r.id} | ${r.passed === null ? 'non jugée' : r.passed ? 'oui' : 'NON'} | ${r.detail.replaceAll('|', '/')} |`,
    );
}

/** The checks of « Comprendre » on a state after the arrivals. */
async function comprendreChecks(before: Store, after: Store) {
  const [feedbacks0, analyses0, needs0] = await Promise.all([
    before.get('feedbacks'),
    before.get('analyses'),
    before.get('needs'),
  ]);
  const pairs = pairAnalyses(feedbacks0, analyses0, gt);
  const shareNeed = groupingMetrics(pairs, needs0, gt).mapping.find((m) => m.gt === 'GT-04')?.need;
  const views = computeNeedViews(needs0, { workspace, feedbacks: feedbacks0, analyses: analyses0 });
  const beforeLive = {
    needCount: needs0.filter((n) => n.status !== 'merged').length,
    gt04Accounts: views.find((v) => v.id === shareNeed)?.stats.accountIds.length ?? 0,
  };
  const [feedbacks, analyses, needs] = await Promise.all([
    after.get('feedbacks'),
    after.get('analyses'),
    after.get('needs'),
  ]);
  return scenarioChecks(feedbacks, { analyses, needs }, workspace, gt, beforeLive);
}

/**
 * The brief of the morning, written as the first visit of the home page asks for it: it goes into
 * the demo state (collection `briefs`), so that « Revenir au matin » puts it back. Written by the
 * model or it fails (a brief by template in the demo state would hide a problem).
 */
async function briefOfTheMorning(store: Store, app: App): Promise<Brief> {
  const at = await ledgerPosition();
  await job(store, app, '/api/brief/regenerate', { trigger: 'auto' });
  const brief = (await store.get('briefs')).at(-1);
  if (brief?.source !== 'ai')
    throw new Error(`Brief du matin sans IA : ${brief?.failure ?? 'aucun brief écrit'}`);
  say(
    `- Brief du matin : ${brief.id}, rédigé par l’IA${brief.ai?.replayed ? ' (rejoué)' : ''}, ${brief.points.length} points et ${brief.decisions.length} décision(s), ${brief.verification.figures} chiffres et ${brief.verification.ids} identifiants vérifiés par le code, ${brief.verification.repairs.length} relance(s) ; ${JSON.stringify(await spentSince(at))}.`,
  );
  for (const point of brief.points) say(`  - ${point.title}`);
  return brief;
}

/** `--apres-midi`: the brief of the morning, written on the demo state and kept in it. */
async function morningBriefOnly(): Promise<string> {
  const store = await seededStore('matin-brief', demoDir);
  const app = createApp({ store, ai, version, clock });
  say('## Matin : le brief du jour\n');
  await briefOfTheMorning(store, app);
  const file = path.join(demoDir, 'etat', 'briefs.json');
  const fresh: unknown = await store.get('briefs');
  const value = existsSync(file)
    ? keepUnchanged('briefs', JSON.parse(await readFile(file, 'utf8')), fresh)
    : fresh;
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
  say(`\nBrief du matin gardé dans ${path.relative(process.cwd(), file)}.`);
  return demoDir;
}

/** What the checks of the code found wrong in an answer, in words. */
function checkIssues(checks: AnswerChecks): string {
  return [
    ...checks.citations
      .filter((c) => c.status !== 'verified')
      .map((c) => `${c.id} ${c.status === 'unknown' ? 'inconnu' : 'jamais lu par un outil'}`),
    ...checks.attributions.misattributed.map(
      (m) => `${m.reason}, alors que la phrase nomme ${m.named.join(', ')}`,
    ),
    ...checks.figures.unknown.map((f) => `chiffre absent des données : ${f}`),
    ...checks.quotes.unfound.map((q) => `citation introuvable : « ${q} »`),
  ].join(' ; ');
}

/** The answers of the copilot, in the report (a failed answer stops the run). */
function sayQuestions(results: readonly RecordedQuestion[]): void {
  for (const r of results) {
    if (!r.ok) throw new Error(`Copilote, « ${r.question} » : ${r.error}`);
    const checks = r.checks
      ? r.checks.ok
        ? `contrôles du code OK (${r.checks.citations.length} références, ${r.checks.attributions.checked} retours cités pour une organisation nommée, ${r.checks.figures.checked} chiffres)`
        : `contrôles du code à revoir : ${checkIssues(r.checks)}`
      : 'contrôles absents';
    say(
      `- Copilote, page ${r.page.path}${r.page.search}, « ${r.question} » : ${r.replayed ? 'rejoué' : `${r.costUsd.toFixed(4)} $`}, ${checks}.`,
    );
    say(`  > ${r.text.replaceAll('\n', ' ').slice(0, 600)}`);
  }
}

/** The morning: from the sources to the demo state. Returns the directory it seeds from. */
async function morning(): Promise<string> {
  const seedDir = path.join(work, 'graine-matin');
  await rm(seedDir, { recursive: true, force: true });
  await mkdir(seedDir, { recursive: true });
  await cp(path.join(demoDir, 'workspace.json'), path.join(seedDir, 'workspace.json'));
  const store = await seededStore('matin', seedDir);
  const app = createApp({ store, ai, version, clock });
  say('## Matin\n');

  let at = await ledgerPosition();
  let t = Date.now();
  const analyzed = await job(store, app, '/api/comprendre/analyze', { force: false });
  const a = analyzed.result as {
    analyzed: number;
    failed: string[];
    placed: number;
    createdNeeds: string[];
    proposals: number;
  };
  const needs = await store.get('needs');
  say(
    `- Import et analyse : ${a.analyzed} feedbacks analysés (${a.failed.length} échecs${a.failed.length ? ` : ${a.failed.join(', ')}` : ''}), ${a.placed} demandes placées, ${needs.length} besoins, ${a.proposals} fusion(s) proposée(s) ; ${JSON.stringify(await spentSince(at))}, ${Math.round((Date.now() - t) / 1000)} s.`,
  );
  if (a.failed.length > 0) throw new Error(`Analyses en échec : ${a.failed.join(', ')}`);

  at = await ledgerPosition();
  t = Date.now();
  let scored = await job(store, app, '/api/prioritization/score', {});
  let result = scored.result as {
    scored: string[];
    failed: Array<{ id: string; message: string }>;
  };
  if (result.failed.length > 0) {
    say(
      `- Score : ${result.failed.length} échec(s), nouvelle tentative : ${result.failed.map((f) => `${f.id} (${f.message})`).join(' ; ')}`,
    );
    scored = await job(store, app, '/api/prioritization/score', {
      itemIds: result.failed.map((f) => f.id),
    });
    result = scored.result as typeof result;
  }
  const items = await itemsOf(store);
  say(
    `- Score : ${items.filter((i) => i.proposal).length}/${items.length} items proposés par l’IA (${result.failed.length} échecs) ; ${JSON.stringify(await spentSince(at))}, ${Math.round((Date.now() - t) / 1000)} s.`,
  );
  if (result.failed.length > 0)
    throw new Error(`Items non scorés : ${result.failed.map((f) => f.id).join(', ')}`);

  const sso = items.find((i) => i.backlogId === 'JAL-134') ?? itemOf(items, 'GT-02');
  const share = itemOf(items, 'GT-04');
  if (!sso || !share) throw new Error('Items du SSO ou du partage client introuvables.');
  for (const item of [sso, share]) {
    at = await ledgerPosition();
    t = Date.now();
    const run = await writeStory(app, store, item.id);
    say(
      `- Story de « ${item.title} » (${item.id}) : ${storyIdOfJob(run)} ; ${JSON.stringify(await spentSince(at))}, ${Math.round((Date.now() - t) / 1000)} s.`,
    );
  }

  await must(app, 'POST', '/api/prioritization/snapshots', {
    trigger: 'manual',
    label: 'Photo du matin',
  });
  await briefOfTheMorning(store, app);

  const out = path.join(seedDir, 'etat');
  await mkdir(out, { recursive: true });
  for (const name of DEMO_STATE) {
    const fresh: unknown = await store.get(name);
    const file = path.join(demoDir, 'etat', `${name}.json`);
    // In record mode, what did not change keeps its first recording (see `keepUnchanged`).
    const value =
      !verify && existsSync(file)
        ? keepUnchanged(name, JSON.parse(await readFile(file, 'utf8')), fresh)
        : fresh;
    await writeFile(path.join(out, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
  }
  if (verify) {
    say('\nComparaison avec data/demo/etat (sans les dates, durées, coûts) :\n');
    for (const name of DEMO_STATE) {
      const committed = path.join(demoDir, 'etat', `${name}.json`);
      if (!existsSync(committed)) {
        say(`- ${name} : absent de data/demo/etat`);
        continue;
      }
      const d = firstDifference(
        stable(inOrder(name, JSON.parse(await readFile(committed, 'utf8')))),
        stable(inOrder(name, JSON.parse(await readFile(path.join(out, `${name}.json`), 'utf8')))),
      );
      say(`- ${name} : ${d === null ? 'identique' : `différent (${d})`}`);
    }
  } else {
    const target = path.join(demoDir, 'etat');
    await rm(target, { recursive: true, force: true });
    await cp(out, target, { recursive: true });
    say(`\nÉtat du matin écrit dans ${path.relative(process.cwd(), target)}.`);
  }
  return seedDir;
}

/** A path of the demo, from the morning state. */
interface Path {
  /** Work directory and name in the report. */
  name: string;
  title: string;
  /** The PO accepts the merge proposed into the need of the client sharing (step 2). */
  acceptSharingMerge: boolean;
  /** Back to the weights « Équilibré » after the preset « Croissance Enterprise » (step 3). */
  balancedWeights: boolean;
  /** The story of the Gantt v2 is written (step 4). */
  ganttStory: boolean;
  /** The copilot's questions: to start with on « Priorisation », then after the courrier. */
  copilot: boolean;
  /** Records every new answer (A); B and C record only what their path alone asks for. */
  recordsNew: boolean;
}

/**
 * Questions to start with recorded on the page of the Gantt v2 after the courrier: why it is at its
 * rank (first, with Ardanel's signal) and which accounts may leave (Ardanel joins them).
 */
const COPILOT_AFTER_COURRIER = 2;

const PATHS: Path[] = [
  {
    name: 'apres-midi-demo',
    title:
      'A : comme en démo (fusion du partage acceptée, retour à « Équilibré », story du Gantt v2, courrier, copilote)',
    acceptSharingMerge: true,
    balancedWeights: true,
    ganttStory: true,
    copilot: true,
    recordsNew: true,
  },
  {
    name: 'apres-midi-sans-fusion',
    title: 'B : sans accepter la fusion (story du Gantt v2, courrier)',
    acceptSharingMerge: false,
    balancedWeights: false,
    ganttStory: true,
    copilot: false,
    recordsNew: false,
  },
  {
    name: 'apres-midi-courrier-seul',
    title: 'C : le courrier seul (ni fusion ni story du Gantt v2)',
    acceptSharingMerge: false,
    balancedWeights: false,
    ganttStory: false,
    copilot: false,
    recordsNew: false,
  },
];

/** The need that holds most of the ground-truth need `gtNeed` (by its feedbacks). */
async function needOfGroundTruth(store: Store, gtNeed: string): Promise<string | null> {
  const [feedbacks, needs] = await Promise.all([store.get('feedbacks'), store.get('needs')]);
  const expected = new Map(gt.items.map((i) => [`${i.channel}:${i.sourceId}`, i.needIds]));
  const byId = new Map(feedbacks.map((f) => [f.id, f]));
  let best: { id: string; count: number } | null = null;
  for (const need of needs.filter((n) => n.status !== 'merged' && n.status !== 'rejected')) {
    const ids = new Set(need.requestIds.map((r) => r.slice(0, r.indexOf(':'))));
    let count = 0;
    for (const id of ids) {
      const f = byId.get(id);
      if (f && expected.get(`${f.channel}:${f.sourceId}`)?.includes(gtNeed)) count += 1;
    }
    if (count > (best?.count ?? 0)) best = { id: need.id, count };
  }
  return best?.id ?? null;
}

/** One afternoon: a path of the demo from the morning state. */
async function afternoon(seedDir: string, run: Path): Promise<void> {
  const name = run.name;
  const store = await seededStore(name, seedDir);
  const app = createApp({ store, ai: run.recordsNew ? ai : otherPathsAi, version, clock });
  say(`\n## Après-midi ${run.title}\n`);
  let at = await ledgerPosition();
  let t = Date.now();
  if (run.copilot) {
    // The questions to start with of « Priorisation », asked as the panel asks them: the same
    // page and the same state replay them in the demo; any other question goes to the model
    // (hybrid mode).
    sayQuestions(await recordCopilotQuestions(app, { path: '/priorisation', search: '' }));
    say(`  (copilote du matin : ${JSON.stringify(await spentSince(at))})`);
  }
  if (run.acceptSharingMerge) {
    const sharing = await needOfGroundTruth(store, 'GT-04');
    const state = await store.get('comprendre');
    const proposal = state.mergeProposals.find(
      (p) => p.status === 'pending' && p.targetNeedId === sharing,
    );
    if (!proposal) say('- Fusion du partage client : aucune proposition en attente.');
    else {
      await must(app, 'POST', `/api/comprendre/proposals/${proposal.id}`, { action: 'accept' });
      say(
        `- Fusion acceptée par le PO : ${proposal.id}, ${proposal.sourceNeedIds.join(', ')} → ${proposal.targetNeedId} (${proposal.rationale}).`,
      );
    }
  }
  if (run.balancedWeights) {
    // Step 3 shows the preset « Croissance Enterprise », then comes back to « Équilibré » before
    // the courrier (its moves are read with the weights in use): what the page sends.
    const balanced = presetById('balanced');
    await must(app, 'PUT', '/api/prioritization/weights', {
      weights: { ...balanced.weights },
      objectiveFocus: balanced.objectiveFocus,
      presetId: balanced.id,
    });
    say('- Poids « Équilibré » enregistrés par le PO (retour après « Croissance Enterprise »).');
  }
  if (run.ganttStory) {
    const items = await itemsOf(store);
    const gantt = itemOf(items, 'GT-01');
    if (!gantt) throw new Error('Item du Gantt v2 introuvable.');
    at = await ledgerPosition();
    t = Date.now();
    const story = await writeStory(app, store, gantt.id);
    say(
      `- Story du Gantt v2 (${gantt.id}) : ${storyIdOfJob(story)} ; ${JSON.stringify(await spentSince(at))}, ${Math.round((Date.now() - t) / 1000)} s.`,
    );
  }
  const beforeDir = path.join(work, `${name}-avant`);
  await rm(beforeDir, { recursive: true, force: true });
  await cp(path.join(work, name), beforeDir, { recursive: true });
  const before = new JsonFileStore({
    runtimeDir: beforeDir,
    demoDir: seedDir,
    fallbackDemoDir: config.fallbackDemoDir,
    clock,
  });
  const morningItems = await itemsOf(store);

  at = await ledgerPosition();
  t = Date.now();
  const done = await job(store, app, '/api/courrier', {});
  say(
    `- Courrier du jour : ${JSON.stringify(await spentSince(at))}, ${Math.round((Date.now() - t) / 1000)} s ; ${done.log.map((l) => l.message).join(' / ')}`,
  );
  const view = await must<CourrierView>(app, 'GET', '/api/courrier');
  for (const arrival of view.arrivals)
    say(
      `  - ${arrival.rank}. ${arrival.sourceId} (${arrival.who}) : ${arrival.analysis ? `${arrival.analysis.type}, urgence ${arrival.analysis.urgency}${arrival.analysis.injection ? ', injection écartée' : ''} ; ${arrival.analysis.requests.map((r) => `« ${r.statement} » → ${r.needId ?? 'aucun besoin'}${r.createdNeed ? ' (nouveau)' : ''}`).join(' ; ') || 'aucune demande'}` : 'pas analysé'}`,
    );
  say(
    `- Classement pondéré après : ${view.top.map((x) => `${x.rank}. ${x.title} (${x.fromRank ?? 'nouveau'})`).join(' ; ')}`,
  );
  for (const move of (view.moves ?? []).slice(0, 6)) say(`  - ${move.title} : ${move.cause}`);
  // The brief written again at the end of the courrier (the home page after step 5).
  const brief = (await store.get('briefs')).at(-1);
  say(
    `- Brief après le courrier : ${brief ? `${brief.id}, ${brief.source === 'ai' ? `rédigé par l’IA${brief.ai?.replayed ? ' (rejoué)' : ''}, ${brief.verification.repairs.length} relance(s)` : `gabarit (${brief.failure})`}, déclenché par « ${brief.trigger} »` : 'aucun'}.`,
  );
  if (run.recordsNew && brief?.source !== 'ai')
    throw new Error(`Brief après le courrier sans IA : ${brief?.failure ?? 'aucun brief écrit'}`);
  if (run.recordsNew && brief) for (const point of brief.points) say(`  - ${point.title}`);
  if (run.copilot) {
    // Step 6: questions of the jury, from the page of the Gantt v2 (first after the courrier).
    const gantt = itemOf(await itemsOf(store), 'GT-01');
    if (!gantt) throw new Error('Item du Gantt v2 introuvable après le courrier.');
    at = await ledgerPosition();
    const page = { path: '/priorisation', search: `?item=${gantt.id}` };
    const info = CopilotInfoSchema.parse(
      await must(
        app,
        'GET',
        `/api/copilot?path=${encodeURIComponent(page.path)}&search=${encodeURIComponent(page.search)}`,
      ),
    );
    const answers: RecordedQuestion[] = [];
    for (const question of info.suggestions.slice(0, COPILOT_AFTER_COURRIER))
      answers.push(await askOverApi(app, question, page));
    sayQuestions(answers);
    say(`  (copilote après le courrier : ${JSON.stringify(await spentSince(at))})`);
  }

  const afterItems = await itemsOf(store);
  const team = workspace.team;
  const objectiveIds = workspace.objectives.map((o) => o.id);
  assertionLines(
    `Assertions de « Arbitrer » (${run.title.slice(0, 1)})`,
    evaluateScenarioAssertions(
      {
        morning: { items: morningItems, team, objectiveIds },
        afterLive: { items: afterItems, team, objectiveIds },
      },
      gt,
    ),
  );
  const checks = await comprendreChecks(before, store);
  say(`\nAssertions de « Comprendre » (${run.title.slice(0, 1)})\n`);
  say('| Assertion | Résultat | Détail |');
  say('|---|---|---|');
  for (const c of checks)
    say(`| ${c.id} | ${c.ok ? 'oui' : 'NON'} | ${c.detail.replaceAll('|', '/')} |`);
}

const startAt = await ledgerPosition();
say(
  `# Démo : ${verify ? 'vérification sans réseau' : afternoonOnly ? 'enregistrement de l’après-midi' : 'enregistrement'}${onlyTasks?.length ? ` limité à ${onlyTasks.join(', ')}` : ''} (${new Date().toISOString()})\n`,
);
say(`> 🤖 **Mémoire des agents.** Écrit par \`pnpm demo:enregistrer\` (mode ${config.llmMode}).\n`);
await mkdir(work, { recursive: true });
try {
  const seedDir = afternoonOnly ? await morningBriefOnly() : await morning();
  for (const run of PATHS) await afternoon(seedDir, run);
} finally {
  const total = await spentSince(startAt);
  say(
    `\nTotal : ${total.calls} appels au fournisseur ou rejoués (${total.replayed} rejoués, ${total.errors} en échec), ${total.usd.toFixed(4)} $, ${Math.round((Date.now() - started) / 1000)} s.`,
  );
  const day = new Date().toISOString().slice(0, 10);
  const report = path.join(
    'evals',
    'rapports',
    `${day}-demo${verify ? '-verification' : afternoonOnly ? '-apres-midi' : ''}.md`,
  );
  await mkdir(path.dirname(report), { recursive: true });
  await writeFile(report, `${lines.join('\n')}\n`);
  console.log(`Rapport : ${report}`);
}
