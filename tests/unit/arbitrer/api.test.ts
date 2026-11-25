import { createApp } from '@popilot/api/app.ts';
import { AiCallMetaSchema, ApiErrorBodySchema } from '@popilot/core/api.ts';
import {
  PrioritizationViewSchema,
  type PriorityItem,
  PriorityItemSchema,
  RankingSnapshotSchema,
  type ScoreItemDraft,
} from '@popilot/core/prioritization.ts';
import { MemoryStore } from '@popilot/core/store.ts';
import type { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { readArbitrerFixture } from '../../fixtures/arbitrer/jeu.ts';
import { answers, createTestAi, jsonResult } from '../../helpers/ai.ts';

function setup(anthropic: MockLanguageModelV4 | null = null) {
  const fx = readArbitrerFixture();
  const feedbacks = fx.feedbacks.filter((f) => !f.live);
  const kept = new Set(feedbacks.map((f) => f.id));
  const analyses = fx.analyses.filter((a) => kept.has(a.feedbackId));
  const needs = fx.needs
    .map((n) => ({ ...n, requestIds: n.requestIds.filter((r) => kept.has(r.split(':')[0] ?? '')) }))
    .filter((n) => n.requestIds.length > 0);
  const store = new MemoryStore({ workspace: fx.workspace, feedbacks, analyses, needs });
  const t = createTestAi({ anthropic });
  const app = createApp({ store, ai: t.ai, version: '0.1.0', clock: t.now });
  return { app, t, store };
}

const json = (body: unknown, method = 'PUT') => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

function draft(feedbackId: string): ScoreItemDraft {
  return {
    impact: {
      level: 'massif',
      rationale: 'Les gros plannings ne s’ouvrent plus.',
      feedbackIds: [feedbackId],
    },
    moscow: {
      category: 'must',
      ifNotDone: 'Les conducteurs de travaux restent sur Excel.',
      workaround: null,
      rule: 'Must : régression bloquante',
    },
    alignment: [
      { objectiveId: 'O1', score: 2, rationale: 'Des PME sont touchées.' },
      { objectiveId: 'O2', score: 3, rationale: 'Deux comptes Enterprise.' },
      { objectiveId: 'O3', score: 0, rationale: 'Aucun lien.' },
    ],
    effort: {
      points: 8,
      anchors: [
        { backlogId: 'JAL-131', points: 8, comparison: 'similar' },
        { backlogId: 'JAL-127', points: 13, comparison: 'smaller' },
      ],
      rationale: 'Comparable au glisser-déposer du Gantt v2.',
    },
    reasons: [{ text: '9 comptes clients touchés.', feedbackIds: [feedbackId] }],
    wouldChangeIf: ['Un correctif qui règle les gros plannings.'],
  };
}

describe('API de la priorisation', () => {
  it('GET /api/prioritization rend une vue validée : items, poids « Équilibré », capacité, items écartés', async () => {
    const { app } = setup();
    const res = await app.request('/api/prioritization');
    expect(res.status).toBe(200);
    const view = PrioritizationViewSchema.parse(await res.json());
    expect(view.items).toHaveLength(15);
    expect(view.presetId).toBe('balanced');
    expect(view.weights.demand).toBe(3);
    expect(view.team.capacityPoints).toBe(64);
    expect(view.excluded.map((e) => e.id)).toEqual(['JAL-138']);
    expect(view.presets.find((p) => p.id === 'enterprise')?.objectiveFocus).toBe('O2');
    expect(view.baseline).toBeNull();
  });

  it('PUT /api/prioritization/weights garde les poids et reconnaît le preset', async () => {
    const { app } = setup();
    const res = await app.request(
      '/api/prioritization/weights',
      json({
        weights: { demand: 1, value: 5, alignment: 5, urgency: 2, ease: 1 },
        objectiveFocus: 'O2',
        presetId: null,
      }),
    );
    expect(await res.json()).toMatchObject({ presetId: 'enterprise', objectiveFocus: 'O2' });
    const view = PrioritizationViewSchema.parse(
      await (await app.request('/api/prioritization')).json(),
    );
    expect(view).toMatchObject({ presetId: 'enterprise', objectiveFocus: 'O2' });
    const bad = await app.request(
      '/api/prioritization/weights',
      json({ weights: view.weights, objectiveFocus: 'O9', presetId: null }),
    );
    expect(bad.status).toBe(400);
    expect(ApiErrorBodySchema.parse(await bad.json()).error.message).toBe('Objectif inconnu : O9.');
  });

  it('une correction du PO, avec sa note, puis le retour à la proposition', async () => {
    const { app } = setup();
    const res = await app.request(
      '/api/prioritization/items/N-001/inputs',
      json({ input: 'effort', value: 8, note: 'Estimé avec l’équipe ce matin.' }),
    );
    expect(res.status).toBe(200);
    const item: PriorityItem = PriorityItemSchema.parse(await res.json());
    expect(item.rice.effort).toMatchObject({
      value: 8,
      origin: 'po',
      rationale: 'Estimé avec l’équipe ce matin.',
    });
    expect(item.row.confidence).toBe(1);
    const back = PriorityItemSchema.parse(
      await (
        await app.request('/api/prioritization/items/N-001/inputs/effort', { method: 'DELETE' })
      ).json(),
    );
    expect(back.rice.effort.origin).toBe('pending');
  });

  it('refuse une valeur hors échelle, une note absente, un item inconnu, en mots', async () => {
    const { app } = setup();
    const impact = await app.request(
      '/api/prioritization/items/N-001/inputs',
      json({ input: 'impact', value: 1.5, note: 'Test' }),
    );
    expect(impact.status).toBe(400);
    expect(ApiErrorBodySchema.parse(await impact.json()).error.message).toContain(
      '3, 2, 1, 0,5 ou 0,25',
    );
    const noNote = await app.request(
      '/api/prioritization/items/N-001/inputs',
      json({ input: 'reach', value: 3, note: ' ' }),
    );
    expect(ApiErrorBodySchema.parse(await noNote.json()).error.code).toBe('invalid_request');
    const unknown = await app.request(
      '/api/prioritization/items/JAL-999/inputs',
      json({ input: 'reach', value: 3, note: 'Test' }),
    );
    expect(unknown.status).toBe(404);
    expect(ApiErrorBodySchema.parse(await unknown.json()).error.code).toBe('not_found');
  });

  it('POST …/score demande sa proposition au modèle, la garde et rend le coût de l’appel', async () => {
    const { app: probe } = setup();
    const view = PrioritizationViewSchema.parse(
      await (await probe.request('/api/prioritization')).json(),
    );
    const gantt = view.items.find((i) => i.id === 'N-001');
    const fid = gantt?.facts.evidence[0]?.feedbackId ?? '';
    const { app } = setup(
      answers(jsonResult(draft(fid), { input: 2_000, output: 800 }, 'claude-opus-5-5')),
    );
    const res = await app.request('/api/prioritization/items/N-001/score', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: unknown; ai: unknown[] };
    const item = PriorityItemSchema.parse(body.data);
    expect(item.proposal).toMatchObject({ model: 'claude-opus-5-5', newEvidenceIds: [] });
    expect(item.rice.impact).toMatchObject({ value: 3, origin: 'model' });
    expect(item.moscow).toMatchObject({ category: 'must', origin: 'model' });
    expect(AiCallMetaSchema.parse(body.ai[0]).task).toBe('score_item');
    const after = PrioritizationViewSchema.parse(
      await (await app.request('/api/prioritization')).json(),
    );
    expect(after.items.find((i) => i.id === 'N-001')?.rice.effort).toMatchObject({
      value: 8,
      origin: 'model',
    });
  });

  it('sans clé ni enregistrement, l’erreur du modèle remonte en mots', async () => {
    const { app } = setup(null);
    const res = await app.request('/api/prioritization/items/N-001/score', { method: 'POST' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const body = ApiErrorBodySchema.parse(await res.json());
    expect(body.error.message.length).toBeGreaterThan(10);
  });

  it('une photo du classement, puis sa relecture', async () => {
    const { app } = setup();
    const res = await app.request(
      '/api/prioritization/snapshots',
      json({ label: 'Avant le courrier du jour', trigger: 'live' }, 'POST'),
    );
    expect(await res.json()).toMatchObject({
      id: 'P-001',
      trigger: 'live',
      label: 'Avant le courrier du jour',
    });
    const snapshot = RankingSnapshotSchema.parse(
      await (await app.request('/api/prioritization/snapshots/P-001')).json(),
    );
    expect(snapshot.rows).toHaveLength(15);
    const view = PrioritizationViewSchema.parse(
      await (await app.request('/api/prioritization')).json(),
    );
    expect(view.baseline?.id).toBe('P-001');
    expect(view.snapshots).toHaveLength(1);
    expect((await app.request('/api/prioritization/snapshots/P-999')).status).toBe(404);
  });
});
