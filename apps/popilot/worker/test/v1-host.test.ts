/**
 * The V1's API as POpilot's Worker serves it, under Node: `SqlStore` seeded from the V1 demo
 * state, the durable runner driven by alarms rung by hand, the recordings of `data/replay` read
 * like the Worker's static files. What `AgentWorld` adds (WebSocket, alarm, access) is tested end
 * to end by `scripts/v2/smoke-portage.ts`.
 */
import { CourrierViewSchema } from '@popilot/core/courrier.ts';
import { JobResponseSchema } from '@popilot/core/job.ts';
import { describe, expect, it } from 'vitest';
import { AssetCassettes, type GuardApi } from '../src/ai/worker-ai.ts';
import { Journal } from '../src/runs/journal.ts';
import { DurableRunner } from '../src/runs/runner.ts';
import { V1Host } from '../src/v1-host.ts';
import { COPILOT_QUESTION, repoFiles, worldSql } from './helpers.ts';

/** A guard that must not be asked: everything is replayed. */
const noGuard: GuardApi = new Proxy({} as GuardApi, {
  get: (_target, name) => async () => {
    if (name === 'providerMonthUsd') return 0;
    if (name === 'anthropicPausedUntil') return null;
    throw new Error(`garde appelée en rejeu : ${String(name)}`);
  },
});

function v1World() {
  const sql = worldSql();
  const journal = new Journal(sql, {});
  const runner = new DurableRunner({
    sql,
    journal,
    scheduleSoon: () => undefined,
    broadcast: () => undefined,
  });
  const files = repoFiles();
  const meta = new Map<string, string>();
  const host = new V1Host({
    sql,
    world: 'wtest',
    files,
    runner,
    guard: () => noGuard,
    providers: {
      configured: { anthropic: false, openai: false },
      anthropic: () => null,
      openai: () => null,
    },
    cassettes: new AssetCassettes(files),
    openaiMonthlyCapUsd: 30,
    meta: { get: (k) => meta.get(k) ?? null, set: (k, v) => void meta.set(k, v) },
  });
  const request = async (method: string, path: string, body?: unknown) => {
    const app = await host.app('replay');
    const res = await app.request(path, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    runner.flush();
    return { status: res.status, body: (await res.json()) as unknown };
  };
  const alarms = async () => {
    let n = 0;
    for (; n < 500; n++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (!runner.hasWork()) break;
      await runner.tick();
    }
    return n;
  };
  return { sql, runner, files, host, request, alarms, journal };
}

describe('l’API de la V1 sur le Worker (SqlStore, tâches durables, rejeu)', () => {
  it('sert les écrans de la V1 sur l’état de démo', async () => {
    const w = v1World();
    const health = await w.request('GET', '/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toMatchObject({
      ok: true,
      llm: { mode: 'replay' },
      store: { seedSource: 'demo' },
    });
    for (const path of [
      '/api/comprendre/needs',
      '/api/comprendre/feedbacks',
      '/api/prioritization',
      '/api/stories',
      '/api/brief',
      '/api/courrier',
    ]) {
      const res = await w.request('GET', path);
      expect(res.status, path).toBe(200);
    }
  });

  it('joue le courrier du jour jusqu’au bout, en rejeu, à 0 $, un appel par alarme', async () => {
    const w = v1World();
    const started = await w.request('POST', '/api/courrier', {});
    expect(started.status).toBe(202);
    const { job } = JobResponseSchema.parse(started.body);
    const alarms = await w.alarms();
    const done = await w.runner.wait(job.id);
    expect(done.error).toBeNull();
    expect(done.status).toBe('succeeded');
    expect(done.cost.calls).toBeGreaterThan(3);
    expect(done.cost.replayed).toBe(done.cost.calls);
    expect(done.cost.usd).toBe(0);
    // Each model call took its own alarm (and the brief, another task, its own).
    expect(alarms).toBeGreaterThan(done.cost.calls);
    expect(w.runner.steps(job.id).every((s) => s.replayed)).toBe(true);
    const view = CourrierViewSchema.parse((await w.request('GET', '/api/courrier')).body);
    expect(view.lastRun?.status).toBe('succeeded');
    expect(view.lastRun?.feedbackIds.length).toBeGreaterThan(0);
    const types = w.journal.since(0).map((e) => e.type);
    expect(types.filter((t) => t === 'run.ended').length).toBeGreaterThanOrEqual(2);
    // A whole run of a dozen alarm steps: 5 s is too tight on the 2-core Mac under load (5,08 s seen on 24/11).
  }, 30_000);

  it('dit qu’une réponse n’est pas enregistrée, sans appeler le modèle', async () => {
    const w = v1World();
    const res = await w.request('POST', '/api/comprendre/feedbacks/paste', {
      text: 'Bonjour, un message que personne n’a jamais enregistré, 23/11/2026 à 21 h 47.',
    });
    expect(res.status).toBe(202);
    const { job } = JobResponseSchema.parse(res.body);
    await w.alarms();
    const done = await w.runner.wait(job.id);
    expect(done.status).toBe('failed');
    expect(done.error?.message).toMatch(/Pas de réponse enregistrée/);
  });

  it('répond au copilote en flux, rejoué', async () => {
    const w = v1World();
    const app = await w.host.app('replay');
    const res = await app.request('/api/copilot', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [COPILOT_QUESTION] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/event-stream/);
    const text = await res.text();
    expect(text).toMatch(/"type":"text-delta"/);
    expect(text).not.toMatch(/Pas de réponse enregistrée/);
    expect(text).toMatch(/"replayed":true/);
  });

  it('sert les outils de la V1 par son MCP (HTTP sans état)', async () => {
    const w = v1World();
    const rpc = async (method: string, params: unknown) => {
      const res = await w.host.mcp(
        new Request('https://popilot.test/mcp', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
            'mcp-protocol-version': '2025-06-18',
          },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        }),
      );
      const text = await res.text();
      const data = text.startsWith('{') ? text : (/^data: (.*)$/m.exec(text)?.[1] ?? '{}');
      return { status: res.status, body: JSON.parse(data) as { result?: Record<string, unknown> } };
    };
    const list = await rpc('tools/list', {});
    expect(list.status).toBe(200);
    const tools = (list.body.result?.tools ?? []) as Array<{ name: string }>;
    expect(tools.length).toBeGreaterThan(5);
    const first = tools[0]?.name ?? '';
    expect(first).not.toBe('');
  });
});
