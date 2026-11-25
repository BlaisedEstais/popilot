import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AiError } from '@popilot/ai/errors.ts';
import { createApp, errorResponse } from '@popilot/api/app.ts';
import { ApiErrorBodySchema, HealthSchema, LedgerResponseSchema } from '@popilot/core/api.ts';
import { MemoryStore } from '@popilot/core/store.ts';
import { describe, expect, it } from 'vitest';
import { answers, createTestAi, jsonResult } from '../../helpers/ai.ts';

const workspace = JSON.parse(
  readFileSync(path.resolve('tests/fixtures/demo/workspace.json'), 'utf8'),
) as unknown;

function setup() {
  const t = createTestAi({ anthropic: answers(jsonResult({ ok: true })), mode: 'replay' });
  const app = createApp({
    store: new MemoryStore({ workspace }),
    ai: t.ai,
    version: '0.1.0',
    clock: t.now,
  });
  return { app, t };
}

describe('API', () => {
  it('GET /api/health décrit le mode, les fournisseurs et l’état', async () => {
    const { app } = setup();
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = HealthSchema.parse(await res.json());
    expect(body.llm).toMatchObject({
      mode: 'replay',
      anthropic: { configured: true, pausedUntil: null },
      openai: { configured: false, capUsd: 30 },
    });
    expect(body.store).toMatchObject({
      initialized: true,
      seedSource: 'fixture',
      demoToday: '2026-11-27',
    });
  });

  it('PUT /api/llm/mode change le mode des appels sans redémarrer (live, hybrid, replay)', async () => {
    const { app } = setup();
    const put = (mode: string) =>
      app.request('/api/llm/mode', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
    const res = await put('hybrid');
    expect(res.status).toBe(200);
    expect(HealthSchema.shape.llm.parse(await res.json())).toMatchObject({
      mode: 'hybrid',
      defaultMode: 'replay',
      modeLocked: false,
    });
    const health = HealthSchema.parse(await (await app.request('/api/health')).json());
    expect(health.llm.mode).toBe('hybrid');
    const refused = await put('record');
    expect(refused.status).toBe(400);
    expect(ApiErrorBodySchema.parse(await refused.json()).error.code).toBe('invalid_request');
  });

  it('PUT /api/llm/mode est refusé quand le serveur enregistre (LLM_MODE=record)', async () => {
    const t = createTestAi({ mode: 'record' });
    const app = createApp({
      store: new MemoryStore({ workspace }),
      ai: t.ai,
      version: '0.1.0',
      clock: t.now,
    });
    const res = await app.request('/api/llm/mode', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'live' }),
    });
    expect(res.status).toBe(409);
    expect(ApiErrorBodySchema.parse(await res.json()).error.message).toMatch(/figé/);
  });

  it('GET /api/workspace rend le contexte de l’entreprise', async () => {
    const { app } = setup();
    const res = await app.request('/api/workspace');
    expect(((await res.json()) as { company: { name: string } }).company.name).toBe(
      'Jalon (jeu de test)',
    );
  });

  it('GET /api/ledger rend le résumé et les dernières entrées, les plus récentes d’abord', async () => {
    const { app, t } = setup();
    const base = {
      callId: 'c',
      task: 'analyze_feedback',
      provider: 'anthropic' as const,
      model: 'claude-haiku-5-5',
      requestedModel: 'claude-haiku-5-5',
      attempt: 1,
      fallback: false,
      replayed: false,
      tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
      durationMs: 1,
      outcome: 'ok' as const,
      error: null,
      fingerprint: null,
    };
    await t.ledger.append({ ...base, id: 'a', at: '2026-11-27T08:00:00.000Z', costUsd: 0.01 });
    await t.ledger.append({ ...base, id: 'b', at: '2026-11-27T08:30:00.000Z', costUsd: 0.02 });
    const res = await app.request('/api/ledger?limit=1');
    const body = LedgerResponseSchema.parse(await res.json());
    expect(body.summary.total).toMatchObject({ calls: 2, costUsd: 0.03 });
    expect(body.entries.map((e) => e.id)).toEqual(['b']);
  });

  it('une route inconnue répond 404 en JSON', async () => {
    const { app } = setup();
    const res = await app.request('/api/inconnue');
    expect(res.status).toBe(404);
    expect(ApiErrorBodySchema.parse(await res.json()).error.code).toBe('not_found');
  });

  it('POST /api/reset remet l’état à zéro', async () => {
    const { app } = setup();
    const res = await app.request('/api/reset', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { initialized: boolean }).initialized).toBe(true);
  });
});

describe('erreurs de l’API', () => {
  it('traduit une erreur du modèle en statut HTTP et message en français', () => {
    expect(errorResponse(new AiError('budget', 'Plafond atteint', { task: 't' }))).toEqual({
      status: 503,
      body: { error: { code: 'budget', message: 'Plafond atteint' } },
    });
    expect(errorResponse(new AiError('replay_miss', 'x', { task: 't' })).status).toBe(409);
    expect(errorResponse(new Error('boum')).body.error.code).toBe('internal');
  });
});
