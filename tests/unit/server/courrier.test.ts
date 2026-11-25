import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '@popilot/api/app.ts';
import { jobRunnerFor } from '@popilot/api/jobs.ts';
import { BriefViewSchema } from '@popilot/core/brief/schema.ts';
import {
  CourrierStateSchema,
  CourrierViewSchema,
  describeArrivals,
  initialCourrierState,
} from '@popilot/core/courrier.ts';
import { demoClock } from '@popilot/core/demo-clock.ts';
import { JobResponseSchema, type JobView } from '@popilot/core/job.ts';
import { parisDayOf } from '@popilot/core/needs/dates.ts';
import { PrioritizationViewSchema } from '@popilot/core/prioritization.ts';
import { MemoryStore, type Store } from '@popilot/core/store.ts';
import { MockLanguageModelV4 } from 'ai/test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readConfig } from '../../../src/node/env.ts';
import { JsonFileStore } from '../../../src/node/store.ts';
import { createAppContext } from '../../../src/server/context.ts';
import { createTestAi, jsonResult } from '../../helpers/ai.ts';
import {
  defaultAnalysis,
  FIXTURE_DIR,
  fakeComprendreModel,
  fixtureDatasets,
  promptTexts,
  requestIdsOf,
  workspaceOf,
} from '../comprendre/helpers.ts';

/** A proposal of `score_item` that passes the checks of the code on the small dataset. */
const SCORE = {
  impact: { level: 'fort', rationale: 'Des comptes clients sont gênés.', feedbackIds: [] },
  moscow: {
    category: 'should',
    ifNotDone: 'Les équipes contournent à la main.',
    workaround: 'Un export manuel.',
    rule: 'Should : important, un contournement existe',
  },
  alignment: [
    { objectiveId: 'O1', score: 1, rationale: 'Lien indirect.' },
    { objectiveId: 'O2', score: 2, rationale: 'Lien direct.' },
  ],
  effort: {
    points: 5,
    anchors: [
      { backlogId: 'JAL-101', points: 3, comparison: 'larger' },
      { backlogId: 'JAL-102', points: 5, comparison: 'similar' },
    ],
    rationale: 'Comparable à la seconde story de référence.',
  },
  reasons: [{ text: 'Des comptes attendent ce besoin.', feedbackIds: [] }],
  wouldChangeIf: ['Un contournement simple.'],
};

function setup(options: { failScores?: boolean } = {}) {
  const fake = fakeComprendreModel({
    consolidate: (user) => {
      const ids = requestIdsOf(user);
      const known = user.includes('- N-001 ');
      return {
        newNeeds: known
          ? []
          : [
              {
                key: 'nouveau-1',
                label: 'Gantt lent sur les gros plannings',
                description: 'Les gros plannings plantent.',
                area: 'gantt',
                backlogId: null,
                backlogRationale: 'Aucun item.',
              },
            ],
        assignments: ids.map((requestId) => ({
          requestId,
          decision: known ? 'existing' : 'new',
          needRef: known ? 'N-001' : 'nouveau-1',
          rationale: 'Décision de test.',
        })),
      };
    },
  });
  // The fake model of « Comprendre », plus the proposals of « Arbitrer ».
  const scored: string[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: async (call) => {
      const { system, user } = promptTexts(call);
      if (system.startsWith('Tu aides le Product Owner')) {
        scored.push(/Item à évaluer : « (.*?) »/.exec(user)?.[1] ?? '?');
        if (options.failScores) throw new Error('panne du modèle');
        return jsonResult(SCORE);
      }
      return fake.model.doGenerate(call);
    },
  });
  const t = createTestAi({ anthropic: model });
  const store = new MemoryStore({ workspace: workspaceOf(FIXTURE_DIR) });
  const app = createApp({
    store,
    ai: t.ai,
    version: '0.1.0',
    clock: t.now,
    datasetFiles: fixtureDatasets,
  });
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await app.request(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, body: (await res.json()) as unknown };
  };
  const job = async (url: string, body: unknown = {}): Promise<JobView> => {
    const res = await call('POST', url, body);
    expect(res.status).toBe(202);
    return jobRunnerFor(store).wait(JobResponseSchema.parse(res.body).job.id);
  };
  return { call, job, store, scored };
}

// The whole chain runs (analysis, grouping, scoring with fake models): slow on a loaded Mac.
describe('le courrier du jour', { timeout: 60_000 }, () => {
  it('prend une photo avant, analyse et place les arrivées, réévalue les items touchés et garde le passage', async () => {
    const { call, job, store, scored } = setup();
    await job('/api/comprendre/analyze');
    await job('/api/prioritization/score');
    scored.length = 0;
    const before = CourrierViewSchema.parse((await call('GET', '/api/courrier')).body);
    expect(before.live).toMatchObject({ total: 1, imported: 0 });
    expect(before.arrivals[0]).toMatchObject({ feedbackId: null, analysis: null });
    expect(before.lastRun).toBeNull();

    const done = await job('/api/courrier');
    expect(done.status).toBe('succeeded');
    expect(done.result).toMatchObject({
      id: 'C-001',
      status: 'succeeded',
      feedbackIds: ['FB-0007'],
      // The app has the brief of the day (chantier 2): the courrier writes it again and waits for it.
      brief: 'regenerated',
      rescoreFailures: [],
    });
    // Only the item whose evidence changed is scored again (the Gantt need, N-001).
    expect(scored).toEqual(['Gantt lent sur les gros plannings']);
    expect(done.progress.done).toBe(done.progress.total);

    const view = CourrierViewSchema.parse((await call('GET', '/api/courrier')).body);
    expect(view.live.imported).toBe(1);
    expect(view.lastRun?.beforeSnapshotId).toBe('P-001');
    const arrival = view.arrivals[0];
    expect(arrival?.feedbackId).toBe('FB-0007');
    expect(arrival?.analysis?.requests[0]).toMatchObject({ needId: 'N-001', createdNeed: false });
    expect(arrival?.analysis?.injection).toBe(true);
    expect(view.top[0]).toMatchObject({ rank: 1 });
    expect(view.moves?.some((m) => m.causes.some((c) => c.text.includes('FB-0007')))).toBe(true);

    // The photo taken before is the reference of « Ce qui a bougé » (no photo after it).
    const prioritization = PrioritizationViewSchema.parse(
      (await call('GET', '/api/prioritization')).body,
    );
    expect(prioritization.baseline?.label).toBe('Avant le courrier du jour');
    expect((await store.get('courrier')).runs).toHaveLength(1);
    // The brief written again is kept in the Store and says what asked for it.
    expect((await store.get('briefs')).at(-1)?.trigger).toBe('courrier');

    const again = await call('POST', '/api/courrier');
    expect(again.status).toBe(409);
    expect((again.body as { error: { message: string } }).error.message).toContain('déjà arrivé');
  });

  it('un item que le modèle ne peut pas scorer n’arrête pas le courrier', async () => {
    const { job } = setup({ failScores: true });
    await job('/api/comprendre/analyze');
    const done = await job('/api/courrier');
    expect(done.status).toBe('succeeded');
    const run = done.result as { rescored: string[]; rescoreFailures: Array<{ id: string }> };
    expect(run.rescored).toEqual([]);
    expect(run.rescoreFailures.map((f) => f.id)).toEqual(['N-001']);
    expect(done.log.some((l) => l.level === 'warning' && l.message.includes('Gantt lent'))).toBe(
      true,
    );
  });

  it('refuse de partir sans retours importés', async () => {
    const { call } = setup();
    const res = await call('POST', '/api/courrier');
    expect(res.status).toBe(409);
  });

  it('garde la carte du dernier passage, rechargement compris, jusqu’à ce que le PO la ferme', async () => {
    const { call, store } = setup();
    expect((await call('POST', '/api/courrier/close', {})).status).toBe(404);
    // A run kept before the card could be closed (no `closedAt` in the file): still to show.
    const kept = CourrierStateSchema.parse({
      version: 1,
      runs: [
        {
          id: 'C-001',
          startedAt: '2026-11-27T08:19:00.000Z',
          endedAt: '2026-11-27T08:19:03.000Z',
          status: 'succeeded',
          beforeSnapshotId: 'P-001',
          feedbackIds: ['FB-0007'],
          createdNeeds: [],
          rescored: [],
          rescoreFailures: [],
          brief: 'regenerated',
          briefMessage: null,
          cost: { usd: 0, calls: 2, replayed: 2 },
          error: null,
        },
      ],
    });
    await store.set('courrier', kept);
    const shown = CourrierViewSchema.parse((await call('GET', '/api/courrier')).body);
    expect(shown.lastRun).toMatchObject({ id: 'C-001', closedAt: null });
    // Another run than the last one: nothing is closed.
    expect((await call('POST', '/api/courrier/close', { id: 'C-002' })).status).toBe(404);
    const closed = await call('POST', '/api/courrier/close', { id: 'C-001' });
    expect(closed.status).toBe(200);
    const after = CourrierViewSchema.parse((await call('GET', '/api/courrier')).body);
    expect(after.lastRun?.closedAt).toEqual(expect.any(String));
    // « Revenir au matin » forgets the runs: no card.
    expect((await call('POST', '/api/reset')).status).toBe(200);
    expect(CourrierViewSchema.parse((await call('GET', '/api/courrier')).body).lastRun).toBeNull();
  });
});

describe('describeArrivals', () => {
  it('dit pour chaque arrivée qui l’envoie, ce que l’analyse en a tiré et où vont ses demandes', () => {
    const workspace = workspaceOf(FIXTURE_DIR);
    const account = workspace.accounts[0];
    if (!account) throw new Error('compte');
    const views = describeArrivals({
      live: {
        total: 2,
        imported: 1,
        items: [
          { rank: 1, channel: 'comment', sourceId: 'c-1', feedbackId: 'FB-0001' },
          { rank: 2, channel: 'nps', sourceId: 'nps-1', feedbackId: null },
        ],
      },
      feedbacks: [
        {
          id: 'FB-0001',
          channel: 'comment',
          sourceId: 'c-1',
          receivedAt: '2026-11-27T10:00:00+01:00',
          accountId: account.id,
          accountMatch: 'explicit',
          accountMatchDetail: 'champ du commentaire',
          prospectId: null,
          author: { name: 'Lou', email: null },
          text: 'Lien pour Lou',
          quotedText: '',
          maskedText: 'Lien pour [PERSONNE_1]',
          masking: { entities: [{ token: '[PERSONNE_1]', kind: 'person', value: 'Lou' }] },
          live: true,
          meta: { page: '/projets', rating: null },
        },
      ] as never,
      analyses: [
        {
          feedbackId: 'FB-0001',
          type: 'feature_request',
          urgency: 'low',
          sentiment: 0,
          signals: [],
          summary: 'Un lien de partage.',
          injectionQuote: null,
          requests: [{ id: 'FB-0001:r1', statement: 'Partager', quote: 'Lien pour [PERSONNE_1]' }],
        },
      ] as never,
      needs: [
        {
          id: 'N-004',
          label: 'Partager l’avancement',
          status: 'proposed',
          requestIds: ['FB-0001:r1'],
        },
      ] as never,
      workspace,
      createdNeeds: ['N-004'],
    });
    expect(views[0]).toMatchObject({
      who: account.name,
      analysis: {
        requests: [
          {
            quote: 'Lien pour Lou',
            needId: 'N-004',
            needLabel: 'Partager l’avancement',
            createdNeed: true,
          },
        ],
      },
    });
    expect(views[1]).toMatchObject({ feedbackId: null, who: null, analysis: null });
    expect(initialCourrierState()).toEqual({ version: 1, runs: [] });
  });
});

/** Starts a job through an app and waits for its end. */
async function runJob(app: ReturnType<typeof createApp>, store: Store, url: string, body = {}) {
  const res = await app.request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  expect(res.status).toBe(202);
  const done = await jobRunnerFor(store).wait(JobResponseSchema.parse(await res.json()).job.id);
  expect(done.status).toBe('succeeded');
  return done;
}

// One clock for the demo (review of the 19/11, § 3.1). The script dates the demo state on the day
// of the demo; a server on the real clock dated the photo « Avant le courrier du jour » on the
// real day, before the morning's analyses: the brief then counted as « arrived since the photo »
// every morning feedback that is the evidence of no item. This test fails with two clocks.
describe('une seule horloge, du script au serveur', { timeout: 60_000 }, () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('le brief d’après le courrier ne compte que les arrivées, même joué avant le jour de la démo', async () => {
    // The real day: the 19/11, before the day of the demo (the 27/11). The real time the clocks
    // run with moves one second at each reading, so that every date written is a new one.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-19T04:00:00Z'));
    let ticks = 0;
    const now = () => {
      ticks += 1;
      return Date.parse('2026-11-19T04:00:00Z') + ticks * 1000;
    };
    const runtimeDir = mkdtempSync(path.join(tmpdir(), 'boussole-horloge-'));
    // The small test dataset (one arrival), as the state of the server: no `data/demo` here.
    const noDemo = path.join(runtimeDir, 'pas-de-demo');
    const workspace = workspaceOf(FIXTURE_DIR);
    // Every feedback asks for something, except the NPS answer (praise): the evidence of no item.
    const fake = fakeComprendreModel({
      analyze: (user) =>
        user.includes('canal="nps"')
          ? { ...defaultAnalysis(user), requests: [], type: 'praise' }
          : defaultAnalysis(user),
    });
    const model = new MockLanguageModelV4({
      doGenerate: async (call) =>
        promptTexts(call).system.startsWith('Tu aides le Product Owner')
          ? jsonResult(SCORE)
          : fake.model.doGenerate(call),
    });
    const t = createTestAi({ anthropic: model });

    // The morning, as `pnpm demo:enregistrer` records it: on its clock, the clock of the demo.
    const recorded = new JsonFileStore({
      runtimeDir,
      demoDir: noDemo,
      fallbackDemoDir: FIXTURE_DIR,
    });
    const script = createApp({
      store: recorded,
      datasetFiles: fixtureDatasets,
      ai: t.ai,
      version: '0.1.0',
      clock: demoClock(workspace.demoToday, { now }),
    });
    await runJob(script, recorded, '/api/comprendre/analyze');
    await runJob(script, recorded, '/api/prioritization/score');
    const photo = await script.request('/api/prioritization/snapshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trigger: 'manual', label: 'Photo du matin' }),
    });
    expect(photo.ok).toBe(true);

    // The afternoon, on the server, built as `pnpm start` builds it (its own clock).
    const config = readConfig({
      LLM_MODE: 'replay',
      BOUSSOLE_RUNTIME_DIR: runtimeDir,
      BOUSSOLE_DEMO_DIR: noDemo,
    });
    const context = createAppContext(config, { now });
    const server = createApp({ ...context, ai: t.ai });
    await runJob(server, context.store, '/api/courrier');

    const view = BriefViewSchema.parse(await (await server.request('/api/brief')).json());
    expect(view.baseline?.label).toBe('Avant le courrier du jour');
    expect(parisDayOf(view.baseline?.takenAt ?? '')).toBe(workspace.demoToday);
    expect(view.window.kind).toBe('photo');
    // The arrival only, not the morning's praise.
    expect(view.window.feedbackIds).toEqual(['FB-0007']);
  });
});
