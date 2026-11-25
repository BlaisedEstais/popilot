import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createApp } from '@popilot/api/app.ts';
import { JobRunner, jobRunnerFor } from '@popilot/api/jobs.ts';
import {
  FeedbacksResponseSchema,
  ImportResultSchema,
  jobEndNotice,
  LiveStatusSchema,
  NeedDetailSchema,
  NeedsResponseSchema,
} from '@popilot/core/comprendre.ts';
import { JobResponseSchema, type JobView } from '@popilot/core/job.ts';
import { MemoryStore } from '@popilot/core/store.ts';
import { describe, expect, it } from 'vitest';
import { createTestAi } from '../../helpers/ai.ts';
import { FIXTURE_DIR, fakeComprendreModel, fixtureDatasets, requestIdsOf } from './helpers.ts';

describe('exécuteur de tâches longues', () => {
  it('fait passer les tâches d’une même voie l’une après l’autre, avec progression et coût', async () => {
    const runner = new JobRunner({
      newId: (() => {
        let i = 0;
        return () => `job-${++i}`;
      })(),
    });
    const order: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = runner.start({
      kind: 'a',
      label: 'Première',
      lane: 'voie',
      total: 2,
      run: async (ctx) => {
        order.push('a:début');
        ctx.advance(1, 'étape 1');
        ctx.addCall({
          callId: 'c',
          task: 't',
          provider: 'anthropic',
          model: 'm',
          replayed: false,
          fallback: false,
          calls: 1,
          costUsd: 0.0012,
          durationMs: 10,
          tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
        });
        await gate;
        order.push('a:fin');
        return { ok: true };
      },
    });
    const second = runner.start({
      kind: 'b',
      label: 'Seconde',
      lane: 'voie',
      run: async () => {
        order.push('b');
        return 1;
      },
    });
    expect(first.status).toBe('queued');
    await new Promise((r) => setTimeout(r, 0));
    expect(runner.get(first.id)).toMatchObject({
      status: 'running',
      progress: { done: 1, total: 2, message: 'étape 1' },
      cost: { usd: 0.0012, calls: 1 },
    });
    expect(runner.get(second.id)?.status).toBe('queued');
    expect(runner.active('a')?.id).toBe(first.id);
    release();
    await runner.wait(second.id);
    expect(order).toEqual(['a:début', 'a:fin', 'b']);
    expect(runner.get(first.id)).toMatchObject({ status: 'succeeded', result: { ok: true } });
  });

  it('dit pourquoi une tâche a échoué, et sait l’annuler', async () => {
    const runner = new JobRunner();
    const failing = runner.start({
      kind: 'x',
      label: 'x',
      run: async () => {
        throw new Error('disque plein');
      },
    });
    expect(await runner.wait(failing.id)).toMatchObject({
      status: 'failed',
      error: { code: 'internal', message: 'Erreur interne : disque plein' },
    });
    const long = runner.start({
      kind: 'y',
      label: 'y',
      run: (ctx) =>
        new Promise((resolve) => {
          ctx.signal.addEventListener('abort', () => resolve('interrompue'));
        }),
    });
    await new Promise((r) => setTimeout(r, 0));
    runner.cancel(long.id);
    expect((await runner.wait(long.id)).status).toBe('cancelled');
  });

  it('retrouve les tâches d’une appli reconstruite avec le même Store', () => {
    const store = new MemoryStore({});
    expect(jobRunnerFor(store)).toBe(jobRunnerFor(store));
    expect(jobRunnerFor(new MemoryStore({}))).not.toBe(jobRunnerFor(store));
  });
});

const workspace = JSON.parse(
  readFileSync(path.join(FIXTURE_DIR, 'workspace.json'), 'utf8'),
) as unknown;

function setup() {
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
              {
                key: 'nouveau-2',
                label: 'Partager l’avancement',
                description: 'Montrer l’avancement aux clients.',
                area: 'rapports',
                backlogId: 'JAL-103',
                backlogRationale: 'Item voisin.',
              },
            ],
        assignments: ids.map((requestId, i) => ({
          requestId,
          decision: known ? 'existing' : 'new',
          needRef: known ? 'N-001' : i % 2 === 0 ? 'nouveau-1' : 'nouveau-2',
          rationale: 'Décision de test.',
        })),
      };
    },
    merge: () => ({
      merges: [{ targetNeedId: 'N-001', sourceNeedIds: ['N-002'], rationale: 'Même besoin.' }],
    }),
  });
  const t = createTestAi({ anthropic: fake.model });
  const store = new MemoryStore({ workspace });
  const app = createApp({
    store,
    ai: t.ai,
    version: '0.1.0',
    clock: t.now,
    datasetFiles: fixtureDatasets,
  });
  const runner = jobRunnerFor(store);
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await app.request(url, {
      method,
      ...(body === undefined
        ? {}
        : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
    });
    return { status: res.status, body: (await res.json()) as unknown };
  };
  const job = async (url: string, body?: unknown): Promise<JobView> => {
    const res = await call('POST', url, body);
    expect(res.status).toBe(202);
    const { job: started } = JobResponseSchema.parse(res.body);
    return runner.wait(started.id);
  };
  return { app, store, fake, call, job };
}

describe('API du bloc Comprendre', () => {
  it('importe les sources sans appel au modèle, une seule fois', async () => {
    const { call } = setup();
    const first = ImportResultSchema.parse(
      (await call('POST', '/api/comprendre/feedbacks/import')).body,
    );
    expect(first).toMatchObject({ imported: 6, alreadyThere: 0, total: 6, issues: [] });
    const again = ImportResultSchema.parse(
      (await call('POST', '/api/comprendre/feedbacks/import')).body,
    );
    expect(again).toMatchObject({ imported: 0, alreadyThere: 6, total: 6 });
    const list = FeedbacksResponseSchema.parse(
      (await call('GET', '/api/comprendre/feedbacks')).body,
    );
    expect(list.summary).toMatchObject({ total: 6, analyzed: 0, notImported: 0 });
    const dates = list.items.map((row) => Date.parse(row.feedback.receivedAt));
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
  });

  it('« Tout analyser » : import, analyse, besoins, fusions proposées ; puis rien à refaire', async () => {
    const { call, job, fake } = setup();
    const done = await job('/api/comprendre/analyze', {});
    expect(done.status).toBe('succeeded');
    expect(done.result).toMatchObject({
      analyzed: 6,
      failed: [],
      placed: 6,
      createdNeeds: ['N-001', 'N-002'],
      proposals: 1,
    });
    expect(done.cost.calls).toBe(8);
    expect(done.progress.done).toBe(done.progress.total);
    const feedbacks = FeedbacksResponseSchema.parse(
      (await call('GET', '/api/comprendre/feedbacks')).body,
    );
    expect(feedbacks.summary).toMatchObject({ analyzed: 6, pendingRequests: 0 });
    expect(feedbacks.items.every((row) => row.needIds.length === 1)).toBe(true);
    const needs = NeedsResponseSchema.parse((await call('GET', '/api/comprendre/needs')).body);
    expect(needs.needs.map((n) => n.id).sort()).toEqual(['N-001', 'N-002']);
    expect(needs.needs[0]?.evidence[0]).toMatchObject({ rationale: 'Décision de test.' });
    expect(needs.proposals).toMatchObject([{ id: 'M-001', status: 'pending' }]);
    const calls = fake.calls.length;
    const again = await job('/api/comprendre/analyze', {});
    expect(again.result).toMatchObject({ analyzed: 0, placed: 0 });
    // Idempotent: nothing new, so no model call at all.
    expect(fake.calls.length - calls).toBe(0);
    expect(again.cost.calls).toBe(0);
  });

  it('« Tout réanalyser » remplace les analyses en parallèle sans perdre une seule note', async () => {
    const { call, job } = setup();
    await job('/api/comprendre/analyze', {});
    const again = await job('/api/comprendre/analyze', { force: true });
    expect(again.result).toMatchObject({ analyzed: 6, failed: [], placed: 6 });
    const needs = NeedsResponseSchema.parse((await call('GET', '/api/comprendre/needs')).body);
    expect(needs.pendingRequests).toBe(0);
    const evidence = needs.needs.flatMap((n) => n.evidence);
    expect(evidence).toHaveLength(6);
    expect(evidence.every((e) => e.rationale === 'Décision de test.')).toBe(true);
    expect(needs.setAside).toEqual([]);
  });

  it('les actions du PO : renommer, accepter, rattacher au backlog, fusionner, refuser', async () => {
    const { call, job } = setup();
    await job('/api/comprendre/analyze', {});
    const renamed = await call('PATCH', '/api/comprendre/needs/N-001', {
      label: 'Régression du Gantt',
      status: 'accepted',
      backlogId: 'JAL-104',
    });
    expect(renamed.status).toBe(200);
    expect(NeedDetailSchema.parse(renamed.body)).toMatchObject({
      label: 'Régression du Gantt',
      status: 'accepted',
      backlogId: 'JAL-104',
    });
    expect(
      (await call('PATCH', '/api/comprendre/needs/N-001', { backlogId: 'JAL-999' })).status,
    ).toBe(400);
    expect((await call('PATCH', '/api/comprendre/needs/N-404', { label: 'x' })).status).toBe(404);
    expect((await call('PATCH', '/api/comprendre/needs/N-001', { couleur: 'bleu' })).status).toBe(
      400,
    );
    const accepted = NeedsResponseSchema.parse(
      (await call('POST', '/api/comprendre/proposals/M-001', { action: 'accept' })).body,
    );
    const target = accepted.needs.find((n) => n.id === 'N-001');
    expect(target?.stats.feedbackIds).toHaveLength(6);
    expect(accepted.needs.find((n) => n.id === 'N-002')).toMatchObject({
      status: 'merged',
      mergedInto: 'N-001',
    });
    expect(accepted.proposals[0]?.status).toBe('accepted');
    expect(
      (await call('POST', '/api/comprendre/proposals/M-001', { action: 'dismiss' })).status,
    ).toBe(409);
    const merged = await call('POST', '/api/comprendre/needs/N-002/merge', { intoId: 'N-001' });
    expect(merged.status).toBe(400);
    expect((merged.body as { error: { message: string } }).error.message).toContain(
      'déjà fusionné',
    );
  });

  it('le courrier du jour arrive un par un, est analysé et placé', async () => {
    const { call, job } = setup();
    await job('/api/comprendre/analyze', {});
    const before = LiveStatusSchema.parse((await call('GET', '/api/comprendre/live')).body);
    expect(before).toMatchObject({ total: 1, imported: 0 });
    const done = await job('/api/comprendre/live/next', {});
    expect(done.result).toMatchObject({ analyzed: 1, placed: 1, feedbackIds: ['FB-0007'] });
    const after = LiveStatusSchema.parse((await call('GET', '/api/comprendre/live')).body);
    expect(after.items[0]).toMatchObject({ feedbackId: 'FB-0007' });
    const list = FeedbacksResponseSchema.parse(
      (await call('GET', '/api/comprendre/feedbacks')).body,
    );
    const row = list.items.find((r) => r.feedback.id === 'FB-0007');
    expect(row?.analysis?.signals).toContain('injection');
    expect(row?.needIds).toEqual(['N-001']);
    const nothing = await job('/api/comprendre/live/next', {});
    expect(nothing.result).toMatchObject({ analyzed: 0, feedbackIds: [] });
  });

  it('un message collé est enregistré après le jeu de démo, analysé et placé', async () => {
    const { call, job } = setup();
    await job('/api/comprendre/analyze', {});
    const done = await job('/api/comprendre/feedbacks/paste', {
      text: 'From: Paul Durand <paul@atelier-durand.example>\nSubject: Partage\n\nPouvez-vous ajouter un lien de partage pour nos clients ?\nPaul Durand',
    });
    expect(done.result).toMatchObject({ analyzed: 1, feedbackIds: ['FB-0008'] });
    const list = FeedbacksResponseSchema.parse(
      (await call('GET', '/api/comprendre/feedbacks')).body,
    );
    expect(list.items.find((r) => r.feedback.id === 'FB-0008')?.feedback).toMatchObject({
      sourceId: 'manuel-001',
      accountId: 'ACC-001',
      live: true,
    });
    expect((await call('POST', '/api/comprendre/feedbacks/paste', { text: '' })).status).toBe(400);
  });

  it('un message collé dont l’analyse échoue : la tâche dit « échec » et pourquoi, en mots', async () => {
    const t = createTestAi({ mode: 'replay' });
    const store = new MemoryStore({ workspace });
    const app = createApp({
      store,
      ai: t.ai,
      version: '0.1.0',
      clock: t.now,
      datasetFiles: fixtureDatasets,
    });
    const res = await app.request('/api/comprendre/feedbacks/paste', {
      method: 'POST',
      body: JSON.stringify({ text: 'Bonjour, le Gantt est très lent depuis lundi.' }),
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBe(202);
    const { job: started } = JobResponseSchema.parse(await res.json());
    const done = await jobRunnerFor(store).wait(started.id);
    expect(done.status).toBe('failed');
    expect(done.error?.code).toBe('analysis_failed');
    expect(done.error?.message).toMatch(
      /^Pas de réponse enregistrée pour l’analyse de ce message : passez en Hybride \(Réglages\) pour interroger le modèle\. Le message est gardé \(FB-\d{4}\)/,
    );
    expect(done.error?.message).not.toMatch(/empreinte|LLM_MODE|Erreur interne/);
    expect(jobEndNotice(done)).toEqual({
      level: 'error',
      text: `Analyse du message collé : échec. ${done.error?.message}`,
    });
  });

  it('annonce la fin d’une tâche : « terminé », analyses en échec, ou « échec »', () => {
    const job = { label: 'Analyse des feedbacks', error: null };
    expect(jobEndNotice({ ...job, status: 'succeeded', result: { failed: [] } })).toEqual({
      level: 'success',
      text: 'Analyse des feedbacks : terminé.',
    });
    expect(
      jobEndNotice({ ...job, status: 'succeeded', result: { failed: ['FB-0001', 'FB-0002'] } }),
    ).toEqual({
      level: 'warning',
      text: 'Analyse des feedbacks : terminé, mais 2 analyses ont échoué (voir le journal de la tâche).',
    });
    expect(jobEndNotice({ ...job, status: 'running', result: null })).toBeNull();
    expect(jobEndNotice({ ...job, status: 'cancelled', result: null })).toBeNull();
  });

  it('« Réanalyser » remplace l’analyse et replace les nouvelles demandes', async () => {
    const { call, job } = setup();
    await job('/api/comprendre/analyze', {});
    const done = await job('/api/comprendre/feedbacks/FB-0002/analyze');
    expect(done.result).toMatchObject({ analyzed: 1, placed: 1 });
    const list = FeedbacksResponseSchema.parse(
      (await call('GET', '/api/comprendre/feedbacks')).body,
    );
    expect(list.summary).toMatchObject({ analyzed: 6, pendingRequests: 0 });
    const failed = await job('/api/comprendre/feedbacks/FB-0999/analyze');
    expect(failed).toMatchObject({
      status: 'failed',
      error: { message: 'Feedback introuvable : FB-0999.' },
    });
  });

  it('une tâche inconnue répond 404 en français', async () => {
    const { call } = setup();
    const res = await call('GET', '/api/jobs/inconnue');
    expect(res.status).toBe(404);
    expect((res.body as { error: { message: string } }).error.message).toContain(
      'Tâche introuvable',
    );
  });
});
