/**
 * `JalonWorld`, Jalon's Durable Object for one world at one generation: the envelope around
 * `JalonStore` (the logic, tested on Node). It seeds the world's tasks at its first use, runs each
 * change in one transaction (the task, the tasks it pushes, their lines of the change feed), and
 * forgets the world 30 days after its last change, like every app of the demo.
 */
import { DurableObject } from 'cloudflare:workers';
import { migrate } from '@popilot/platform/sql';
import { WORLD_TTL_DAYS } from '@popilot/platform/world';
import type { Actor } from '@popilot/tool-kit/store';
import { jalon } from '@popilot/world-data/jalon';
import type { Env } from './env.ts';
import {
  JalonError,
  JalonStore,
  MIGRATIONS,
  type Task,
  type TaskPatch,
  type TaskUpdate,
} from './store.ts';

const TTL_MS = WORLD_TTL_DAYS * 86_400_000;

/** An answer across the RPC boundary (a thrown class does not cross it with its fields). */
export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; code: string; message: string };

export class JalonWorld extends DurableObject<Env> {
  private readonly store: JalonStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    migrate(ctx.storage.sql, MIGRATIONS);
    this.store = new JalonStore(ctx.storage.sql, jalon);
  }

  private async ready(): Promise<void> {
    const before = this.ctx.storage.sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM meta')
      .one().n;
    this.store.ensureSeeded();
    if (Number(before) === 0) await this.ctx.storage.setAlarm(Date.now() + TTL_MS);
  }

  async tasks(projectId?: string): Promise<Task[]> {
    await this.ready();
    return this.store.tasks(projectId);
  }

  async task(id: string): Promise<Task | null> {
    await this.ready();
    return this.store.task(id);
  }

  async updateTask(id: string, patch: TaskPatch, actor: Actor = 'po'): Promise<Result<TaskUpdate>> {
    await this.ready();
    try {
      const value = this.ctx.storage.transactionSync(() => this.store.updateTask(id, patch, actor));
      if (value.changes.length > 0) await this.ctx.storage.setAlarm(Date.now() + TTL_MS);
      return { ok: true, value };
    } catch (error) {
      if (error instanceof JalonError)
        return { ok: false, status: error.status, code: error.code, message: error.message };
      throw error;
    }
  }

  async changes(since: number, limit?: number) {
    await this.ready();
    return this.store.changes(since, limit);
  }

  override async alarm(): Promise<void> {
    // Untouched for WORLD_TTL_DAYS: the world is forgotten (its next visit seeds it again).
    await this.ctx.storage.deleteAll();
    migrate(this.ctx.storage.sql, MIGRATIONS);
  }
}
