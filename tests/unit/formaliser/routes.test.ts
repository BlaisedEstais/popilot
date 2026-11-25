import { createApp } from '@popilot/api/app.ts';
import { JobResponseSchema, type JobView } from '@popilot/core/job.ts';
import { MemoryStore } from '@popilot/core/store.ts';
import {
  RunStartedSchema,
  SplitResponseSchema,
  StoriesResponseSchema,
  StoryJobResultSchema,
  StoryResponseSchema,
} from '@popilot/core/stories/api.ts';
import { describe, expect, it } from 'vitest';
import { answers, createTestAi, jsonResult, type Step } from '../../helpers/ai.ts';
import { demoWorkspace, ganttCritique, ganttDraft, ganttRevision, jeu } from './factory.ts';

function setup(...steps: Step[]) {
  const { feedbacks, analyses, needs } = jeu();
  const t = createTestAi({ anthropic: answers(...steps) });
  const store = new MemoryStore({ workspace: demoWorkspace(), feedbacks, analyses, needs });
  const app = createApp({ store, ai: t.ai, version: '0.1.0', clock: t.now });
  return { app, store, t };
}

const json = (body: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** Polls a writing job until it ends (the fake models answer at once). */
async function waitRun(app: ReturnType<typeof setup>['app'], run: JobView): Promise<JobView> {
  for (let i = 0; i < 200; i += 1) {
    const res = await app.request(`/api/jobs/${run.id}`);
    const current = JobResponseSchema.parse(await res.json()).job;
    if (current.status !== 'queued' && current.status !== 'running') return current;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('la rédaction ne finit pas');
}

describe('API des stories', () => {
  it('liste les items à formaliser, avec leurs retours', async () => {
    const { app } = setup();
    const body = StoriesResponseSchema.parse(await (await app.request('/api/stories')).json());
    expect(body.stories).toEqual([]);
    expect(body.data).toEqual({ feedbacks: 39, analyses: 39, needs: 3 });
    expect(body.candidates.find((c) => c.itemId === 'N-901')).toMatchObject({
      kind: 'need',
      feedbackCount: 15,
      accountCount: 9,
    });
  });

  it('rédige en arrière-plan, étape par étape, puis enregistre le brouillon', async () => {
    const { app } = setup(
      jsonResult(ganttDraft()),
      jsonResult(ganttCritique()),
      jsonResult(ganttRevision()),
    );
    const res = await app.request('/api/stories/drafts', json({ itemId: 'N-901' }));
    expect(res.status).toBe(202);
    const started = RunStartedSchema.parse(await res.json()).job;
    expect(started.steps.map((s) => s.label)).toEqual([
      'Rédaction',
      'Relecture',
      'Révision',
      'Contrôles',
    ]);
    expect(started.kind).toBe('formaliser.draft');
    const run = await waitRun(app, started);
    expect(run).toMatchObject({ status: 'succeeded', error: null });
    expect(StoryJobResultSchema.parse(run.result).storyId).toBe('US-001');
    expect(run.steps.map((s) => [s.id, s.status])).toEqual([
      ['write', 'done'],
      ['critique', 'done'],
      ['revise', 'done'],
      ['checks', 'done'],
    ]);
    expect(run.cost.calls).toBe(3);
    const story = StoryResponseSchema.parse(
      await (await app.request('/api/stories/US-001')).json(),
    ).data;
    expect(story).toMatchObject({ itemId: 'N-901', status: 'draft', version: 1 });
    const list = StoriesResponseSchema.parse(await (await app.request('/api/stories')).json());
    expect(list.candidates.find((c) => c.itemId === 'N-901')?.storyId).toBe('US-001');
    expect(list.jobs[0]?.id).toBe(run.id);
  });

  it('dit en mots pourquoi une rédaction échoue', async () => {
    const { app } = setup(new Error('panne'));
    const started = RunStartedSchema.parse(
      await (await app.request('/api/stories/drafts', json({ itemId: 'JAL-134' }))).json(),
    ).job;
    const run = await waitRun(app, started);
    expect(run.status).toBe('failed');
    expect(run.steps[0]?.status).toBe('error');
    expect(run.error?.message).toBeTruthy();
    expect((await app.request('/api/stories/drafts', json({ itemId: 'JAL-999' }))).status).toBe(
      404,
    );
    expect((await app.request('/api/stories/drafts', json({ nimporte: 'quoi' }))).status).toBe(400);
  });

  it('applique les modifications du PO sur la bonne version, et refuse les autres', async () => {
    const { app } = setup(
      jsonResult(ganttDraft()),
      jsonResult(ganttCritique()),
      jsonResult(ganttRevision()),
    );
    await waitRun(
      app,
      RunStartedSchema.parse(
        await (await app.request('/api/stories/drafts', json({ itemId: 'N-901' }))).json(),
      ).job,
    );
    const patch = (baseVersion: number, p: unknown) =>
      app.request('/api/stories/US-001', { ...json({ baseVersion, patch: p }), method: 'PATCH' });
    const ok = await patch(1, { section: 'estimation', points: 8 });
    expect(ok.status).toBe(200);
    const edited = StoryResponseSchema.parse(await ok.json()).data;
    expect(edited.estimation).toMatchObject({ points: 8, origin: 'po', proposedPoints: 13 });
    expect(edited.version).toBe(2);
    // Plus gros que JAL-131 (8 points) mais 8 points : le contrôle le dit, la story est quand même enregistrée.
    expect(edited.invest.find((c) => c.criterion === 'estimable')).toMatchObject({
      ok: false,
      source: 'code',
    });
    const stale = await patch(1, { section: 'questions', openQuestions: ['Q ?'] });
    expect(stale.status).toBe(409);
    expect(
      (
        await patch(2, {
          section: 'story',
          title: 'T',
          personaId: 'astronaute',
          asA: 'a',
          iWant: 'b',
          soThat: 'c',
          situation: '',
        })
      ).status,
    ).toBe(400);
  });

  it('crée les stories découpées, une fois', async () => {
    const { app } = setup(
      jsonResult(ganttDraft()),
      jsonResult(ganttCritique()),
      jsonResult(ganttRevision()),
    );
    await waitRun(
      app,
      RunStartedSchema.parse(
        await (await app.request('/api/stories/drafts', json({ itemId: 'N-901' }))).json(),
      ).job,
    );
    const res = await app.request('/api/stories/US-001/split', { method: 'POST' });
    expect(res.status).toBe(201);
    const { parent, created } = SplitResponseSchema.parse(await res.json()).data;
    expect(created.map((s) => [s.id, s.status, s.parentId, s.estimation.points])).toEqual([
      ['US-002', 'sketch', 'US-001', 8],
      ['US-003', 'sketch', 'US-001', 5],
    ]);
    expect(parent.split?.createdStoryIds).toEqual(['US-002', 'US-003']);
    expect((await app.request('/api/stories/US-001/split', { method: 'POST' })).status).toBe(409);
    // Une esquisse ne se réécrit pas section par section : on la rédige d’abord.
    expect(
      (
        await app.request(
          '/api/stories/US-002/regenerate',
          json({ section: 'context', instruction: null }),
        )
      ).status,
    ).toBe(409);
  });
});
