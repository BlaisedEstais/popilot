import { templateBrief } from '@popilot/ai/pipelines/brief/generate.ts';
import { createApp } from '@popilot/api/app.ts';
import { jobRunnerFor } from '@popilot/api/jobs.ts';
import { keepBrief, MAX_BRIEFS, nextBriefId, regenerateBrief } from '@popilot/api/routes/brief.ts';
import { ApiErrorBodySchema } from '@popilot/core/api.ts';
import type { BriefDraft } from '@popilot/core/brief/check.ts';
import { computeBrief } from '@popilot/core/brief/facts.ts';
import { type Brief, type BriefView, BriefViewSchema } from '@popilot/core/brief/schema.ts';
import { templateDraft } from '@popilot/core/brief/template.ts';
import { JobResponseSchema } from '@popilot/core/job.ts';
import { MemoryStore } from '@popilot/core/store.ts';
import type { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { fixtureState } from '../../fixtures/brief/etats.ts';
import { answers, createTestAi, jsonResult } from '../../helpers/ai.ts';

function setup(options: { live?: boolean; empty?: boolean; model?: MockLanguageModelV4 } = {}) {
  const state = fixtureState({ live: options.live ?? true });
  const store = new MemoryStore({
    workspace: state.workspace,
    feedbacks: options.empty ? [] : state.feedbacks,
    analyses: options.empty ? [] : state.analyses,
    needs: options.empty ? [] : state.needs,
    prioritization: state.prioritization,
  });
  const draft = structuredClone(templateDraft(computeBrief(state).facts)) as BriefDraft;
  (draft.points[0] as BriefDraft['points'][number]).title = 'Ce que le modèle a écrit';
  const t = createTestAi({ anthropic: options.model ?? answers(jsonResult(draft)) });
  const deps = { store, ai: t.ai, version: '0.1.0', clock: t.now };
  return { app: createApp(deps), deps, store, t };
}

async function view(app: ReturnType<typeof createApp>): Promise<BriefView> {
  const res = await app.request('/api/brief');
  expect(res.status).toBe(200);
  return BriefViewSchema.parse(await res.json());
}

async function regenerate(app: ReturnType<typeof createApp>, body: unknown = {}) {
  return app.request('/api/brief/regenerate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('API du brief du jour', () => {
  it('GET /api/brief montre le gabarit des faits tant qu’aucun brief n’est rédigé', async () => {
    const { app, t } = setup();
    const v = await view(app);
    expect(v.status).toBe('missing');
    expect(v.brief?.source).toBe('template');
    expect(v.brief?.failure).toBeNull();
    expect(v.demoToday).toBe('2026-11-27');
    expect(v.baseline?.label).toBe('Avant le courrier du jour');
    expect(v.window.kind).toBe('photo');
    expect(v.moves.length).toBeGreaterThan(3);
    expect(v.evidence.some((e) => e.feedbackId === 'FB-0090')).toBe(true);
    expect(v.names['JAL-134']).toContain('SSO');
    expect(v.job).toBeNull();
    expect(t.ledger.entries).toHaveLength(0);
  });

  it('POST /api/brief/regenerate rédige par une tâche, puis le brief est à jour', async () => {
    const { app, store } = setup();
    const res = await regenerate(app, { trigger: 'courrier' });
    expect(res.status).toBe(202);
    const { job } = JobResponseSchema.parse(await res.json());
    expect(job.kind).toBe('brief.write');
    const done = await jobRunnerFor(store).wait(job.id);
    expect(done.status).toBe('succeeded');
    expect(done.cost.calls).toBe(1);
    expect(done.result).toMatchObject({ source: 'ai', generated: true, briefId: 'B-001' });
    const v = await view(app);
    expect(v.status).toBe('fresh');
    expect(v.brief?.source).toBe('ai');
    expect(v.brief?.trigger).toBe('courrier');
    expect(v.brief?.points[0]?.title).toBe('Ce que le modèle a écrit');
  });

  it('ne rappelle pas le modèle pour les mêmes faits, sauf « Régénérer »', async () => {
    const { app, store, t } = setup();
    const first = JobResponseSchema.parse(await (await regenerate(app)).json()).job;
    await jobRunnerFor(store).wait(first.id);
    const again = JobResponseSchema.parse(await (await regenerate(app)).json()).job;
    const kept = await jobRunnerFor(store).wait(again.id);
    expect(kept.result).toMatchObject({ generated: false, briefId: 'B-001', costUsd: 0 });
    expect(t.ledger.entries).toHaveLength(1);
    const forced = JobResponseSchema.parse(
      await (await regenerate(app, { force: true })).json(),
    ).job;
    const redone = await jobRunnerFor(store).wait(forced.id);
    expect(redone.result).toMatchObject({ generated: true, briefId: 'B-002' });
    expect(t.ledger.entries).toHaveLength(2);
  });

  it('marque le brief « stale » quand les faits changent, et dit ce qui a changé', async () => {
    const { app, store } = setup();
    const job = JobResponseSchema.parse(await (await regenerate(app)).json()).job;
    await jobRunnerFor(store).wait(job.id);
    await store.update('prioritization', (s) => ({ ...s, snapshots: [] }));
    const v = await view(app);
    expect(v.status).toBe('stale');
    expect(v.previous?.id).toBe('B-001');
    // The figures shown are those of now: the template of the current facts.
    expect(v.brief?.source).toBe('template');
    expect(v.brief?.facts.some((f) => f.kind === 'mouvements')).toBe(false);
    expect(v.changedSinceBrief).toEqual(
      expect.arrayContaining([
        'disparu : Ce qui a bougé depuis la photo « Avant le courrier du jour »',
      ]),
    );
  });

  it('garde ses briefs dans le Store : un redémarrage ne les oublie pas', async () => {
    const { app, deps, store, t } = setup();
    const job = JobResponseSchema.parse(await (await regenerate(app)).json()).job;
    await jobRunnerFor(store).wait(job.id);
    expect((await store.get('briefs')).map((b) => b.id)).toEqual(['B-001']);
    // A new app on the same Store, as after a restart of the server: the brief is there, no call.
    const restarted = createApp({ ...deps });
    const v = await view(restarted);
    expect(v.status).toBe('fresh');
    expect(v.brief?.id).toBe('B-001');
    expect(v.brief?.source).toBe('ai');
    expect(t.ledger.entries).toHaveLength(1);
  });

  it('« Revenir au matin » remet le brief de l’état de démo', async () => {
    const first = setup();
    const job = JobResponseSchema.parse(await (await regenerate(first.app)).json()).job;
    await jobRunnerFor(first.store).wait(job.id);
    const morning = await first.store.get('briefs');
    // The demo state holds the brief of its morning (`data/demo/etat/briefs.json`).
    const state = fixtureState({ live: true });
    const t = createTestAi({
      anthropic: answers(jsonResult(templateDraft(computeBrief(state).facts))),
    });
    const store = new MemoryStore({
      workspace: state.workspace,
      feedbacks: state.feedbacks,
      analyses: state.analyses,
      needs: state.needs,
      prioritization: state.prioritization,
      briefs: morning,
    });
    const app = createApp({ store, ai: t.ai, version: '0.1.0', clock: t.now });
    expect((await view(app)).brief?.id).toBe('B-001');
    const forced = JobResponseSchema.parse(
      await (await regenerate(app, { force: true })).json(),
    ).job;
    await jobRunnerFor(store).wait(forced.id);
    expect((await view(app)).brief?.id).toBe('B-002');
    await store.reset();
    const v = await view(app);
    expect(v.status).toBe('fresh');
    expect(v.brief?.id).toBe('B-001');
    expect(v.brief?.points[0]?.title).toBe('Ce que le modèle a écrit');
  });

  it('numérote ses briefs à la suite et n’en garde que les 20 derniers', () => {
    const state = fixtureState({ live: true });
    const facts = computeBrief(state).facts;
    const brief = templateBrief(
      { workspace: state.workspace, facts },
      {
        id: 'B-000',
        trigger: 'manual',
        now: () => new Date('2026-11-27T08:00:00Z'),
        failure: null,
      },
    );
    let briefs: Brief[] = [];
    for (let i = 0; i < MAX_BRIEFS + 3; i += 1) briefs = keepBrief(briefs, brief);
    expect(nextBriefId([])).toBe('B-001');
    expect(briefs).toHaveLength(MAX_BRIEFS);
    expect(briefs[0]?.id).toBe('B-004');
    expect(briefs.at(-1)?.id).toBe(`B-0${MAX_BRIEFS + 3}`);
  });

  it('se lance aussi depuis le serveur (fin du courrier du jour)', async () => {
    const { deps, store } = setup();
    const runner = jobRunnerFor(store);
    const job = regenerateBrief(deps, { trigger: 'courrier' });
    // While it waits to start, a second request gets the same job (it reads the facts later).
    expect(regenerateBrief(deps).id).toBe(job.id);
    for (let i = 0; i < 100 && runner.get(job.id)?.status === 'queued'; i += 1)
      await new Promise((resolve) => setTimeout(resolve, 5));
    // Once it runs (it may have read the facts before an import), a new job is queued behind it.
    const second = regenerateBrief(deps);
    expect(second.id).not.toBe(job.id);
    expect(regenerateBrief(deps).id).toBe(second.id);
    const done = await runner.wait(job.id);
    expect(done.status).toBe('succeeded');
    const after = await runner.wait(second.id);
    expect(after.result).toMatchObject({ generated: false });
  });

  it('ne rédige rien tant qu’aucun retour n’est analysé, et le dit en mots', async () => {
    const { app, t } = setup({ empty: true });
    const v = await view(app);
    expect(v.status).toBe('empty');
    expect(v.brief).toBeNull();
    const res = await regenerate(app);
    expect(res.status).toBe(409);
    const body = ApiErrorBodySchema.parse(await res.json());
    expect(body.error.message).toContain('Aucun retour analysé');
    expect(t.ledger.entries).toHaveLength(0);
  });

  it('répond aussi sur un état neuf, dont la priorisation n’a jamais été écrite', async () => {
    const t = createTestAi();
    const store = new MemoryStore({ workspace: fixtureState({ live: false }).workspace });
    const app = createApp({ store, ai: t.ai, version: '0.1.0', clock: t.now });
    const v = await view(app);
    expect(v.status).toBe('empty');
    expect(v.devFixture).toBeNull();
    expect(v.weightsLabel).toBe('Équilibré');
    expect(v.facts.some((f) => f.id === 'priorites')).toBe(true);
  });

  it('refuse une requête mal formée, en mots', async () => {
    const { app } = setup();
    const res = await regenerate(app, { trigger: 'n’importe quoi' });
    expect(res.status).toBe(400);
    expect(ApiErrorBodySchema.parse(await res.json()).error.message).toContain('Requête invalide');
  });
});
