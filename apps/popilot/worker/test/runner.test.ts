import type { AiClient, RunTaskOptions, TaskResult } from '@popilot/ai/client.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import type { Sql } from '@popilot/platform/sql';
import { describe, expect, it } from 'vitest';
import { Journal, type JournalEntry } from '../src/runs/journal.ts';
import { DurableRunner, TaskRegistry } from '../src/runs/runner.ts';
import { worldSql } from './helpers.ts';

function meta(task: string): AiCallMeta {
  return {
    callId: crypto.randomUUID(),
    task,
    provider: 'anthropic',
    model: 'claude-haiku-5-5',
    replayed: true,
    fallback: false,
    calls: 1,
    costUsd: 0,
    durationMs: 5,
    tokens: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
  };
}

/** A model layer that answers at once and counts the calls made. */
function fakeAi(calls: string[]): AiClient {
  return {
    mode: 'replay',
    ledger: { append: async () => undefined, readAll: async () => [], monthUsd: async () => 0 },
    setMode: () => undefined,
    runTask: async <T>(o: RunTaskOptions<T>): Promise<TaskResult<T>> => {
      calls.push(o.task);
      return { output: { ok: true } as T, meta: meta(o.task) };
    },
    runText: async (o) => {
      calls.push(o.task);
      return { output: 'texte', meta: meta(o.task) };
    },
    streamTask: () => {
      throw new Error('non');
    },
    status: async () => {
      throw new Error('non');
    },
  } as AiClient;
}

interface Deps {
  readonly ai: AiClient;
}

/** A world: its SQL, its journal, its runner, and an alarm that the test rings by hand. */
function world(sql: Sql = worldSql(), registry?: TaskRegistry<Deps>, calls: string[] = []) {
  const entries: JournalEntry[] = [];
  const journal = new Journal(sql, { onEntry: (e) => entries.push(e) });
  let soon = 0;
  const runner: DurableRunner<Deps> = new DurableRunner<Deps>({
    sql,
    journal,
    scheduleSoon: () => {
      soon++;
    },
    broadcast: () => undefined,
    ...(registry ? { registry } : {}),
    deps: (): Deps => ({ ai: runner.gatedAi(fakeAi(calls)) }),
  });
  const ai = runner.gatedAi(fakeAi(calls));
  /** Rings the alarm until nothing waits; returns how many times it rang. */
  const alarms = async (max = 100) => {
    let n = 0;
    // A task between two calls has not asked for its next turn yet: a few microtasks settle it.
    for (; n < max; n++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (!runner.hasWork()) break;
      await runner.tick();
    }
    return n;
  };
  return { sql, runner, ai, calls, entries, alarms, soon: () => soon };
}

describe('tâches longues durables (une étape par alarme)', () => {
  it('laisse passer un appel au modèle par alarme et garde chaque appel comme une étape', async () => {
    const w = world();
    const job = w.runner.start({
      kind: 'test.trois',
      label: 'Trois appels',
      run: async (ctx) => {
        ctx.setTotal(3);
        for (const task of ['analyze_feedback', 'consolidate_needs', 'score_item'] as const) {
          const { meta: m } = await w.ai.runTask({
            task,
            instructions: 'x',
            prompt: 'y',
            schema: undefined as never,
          });
          ctx.addCall(m);
          ctx.advance(1, `${task} fait`);
        }
        ctx.log('fini');
        return { done: 3 };
      },
    });
    expect(job.status).toBe('queued');
    expect(w.soon()).toBeGreaterThan(0);
    // The first alarm starts the task: it runs until its first call, which waits.
    await w.runner.tick();
    expect(w.calls).toEqual([]);
    await w.runner.tick();
    expect(w.calls).toEqual(['analyze_feedback']);
    await w.runner.tick();
    expect(w.calls).toHaveLength(2);
    await w.alarms();
    const done = await w.runner.wait(job.id);
    expect(done.status).toBe('succeeded');
    expect(done.result).toEqual({ done: 3 });
    expect(done.cost).toEqual({ usd: 0, calls: 3, replayed: 3 });
    expect(w.runner.steps(job.id).map((s) => s.task)).toEqual([
      'analyze_feedback',
      'consolidate_needs',
      'score_item',
    ]);
    expect(w.entries.map((e) => e.type)).toEqual([
      'run.queued',
      'run.started',
      'run.step',
      'run.step',
      'run.step',
      'run.log',
      'run.ended',
    ]);
    // What the routes read, from SQL once the task is over.
    expect(w.runner.get(job.id)?.status).toBe('succeeded');
    expect(w.runner.active('test.trois')).toBeUndefined();
  });

  it('fait passer les tâches d’une même voie l’une après l’autre', async () => {
    const w = world();
    const order: string[] = [];
    const spec = (name: string) => ({
      kind: `test.${name}`,
      label: name,
      lane: 'comprendre',
      run: async () => {
        order.push(`${name} début`);
        await w.ai.runText({ task: 'daily_brief', instructions: 'x', prompt: name });
        order.push(`${name} fin`);
        return null;
      },
    });
    const a = w.runner.start(spec('a'));
    const b = w.runner.start(spec('b'));
    expect(w.runner.list({ lane: 'comprendre', active: true }).map((v) => v.label)).toEqual([
      'b',
      'a',
    ]);
    await w.alarms();
    expect(order).toEqual(['a début', 'a fin', 'b début', 'b fin']);
    expect((await w.runner.wait(a.id)).status).toBe('succeeded');
    expect((await w.runner.wait(b.id)).status).toBe('succeeded');
  });

  it('annule une tâche qui attend son tour, et dit pourquoi une tâche a échoué', async () => {
    const w = world();
    const waiting = w.runner.start({
      kind: 'test.annulee',
      label: 'Annulée',
      run: async () => w.ai.runText({ task: 'daily_brief', instructions: 'x', prompt: 'y' }),
    });
    await w.runner.tick();
    w.runner.cancel(waiting.id);
    expect((await w.runner.wait(waiting.id)).status).toBe('cancelled');
    const failing = w.runner.start({
      kind: 'test.echec',
      label: 'Échec',
      run: async () => {
        throw Object.assign(new Error('Le message est gardé.'), {
          name: 'JobFailure',
          code: 'analysis_failed',
        });
      },
    });
    await w.alarms();
    const failed = await w.runner.wait(failing.id);
    expect(failed.status).toBe('failed');
    expect(failed.error).toEqual({ code: 'analysis_failed', message: 'Le message est gardé.' });
  });

  it('marque interrompue une tâche de la V1 qu’un redémarrage a perdue', async () => {
    const first = world();
    const job = first.runner.start({ kind: 'test.perdue', label: 'Perdue', run: async () => null });
    // The object restarts (a deployment): a new runner on the same SQL.
    const second = world(first.sql);
    const lost = second.runner.get(job.id);
    expect(lost?.status).toBe('failed');
    expect(lost?.error?.code).toBe('interrupted');
    expect(second.runner.hasWork()).toBe(false);
  });

  it('joue une tâche par étapes, reprise après un redémarrage', async () => {
    const registry = new TaskRegistry<Deps>().define<{ from: number }, { left: number }>({
      kind: 'test.compte',
      label: ({ from }) => `Compte à rebours depuis ${from}`,
      start: ({ from }) => ({ left: from }),
      step: async (state, ctx, deps) => {
        const { meta: m } = await deps.ai.runText({
          task: 'healthcheck',
          instructions: 'x',
          prompt: String(state.left),
        });
        ctx.addCall(m);
        return state.left <= 1
          ? { done: true, result: { counted: true }, label: 'Dernière étape' }
          : { state: { left: state.left - 1 }, label: `Reste ${state.left - 1}` };
      },
    });
    const calls: string[] = [];
    const first = world(worldSql(), registry, calls);
    const run = await first.runner.startTask('test.compte', { from: 3 });
    await first.runner.tick();
    expect(calls).toHaveLength(1);
    // Restart between two steps: the state is in SQL, the next object goes on.
    const second = world(first.sql, registry, calls);
    expect(second.runner.get(run.id)?.status).toBe('running');
    await second.alarms();
    const done = second.runner.get(run.id);
    expect(done?.status).toBe('succeeded');
    expect(done?.result).toEqual({ counted: true });
    expect(calls).toHaveLength(3);
    expect(second.runner.steps(run.id).map((s) => s.label)).toEqual([
      'Reste 2',
      'Reste 1',
      'Dernière étape',
    ]);
  });
});
