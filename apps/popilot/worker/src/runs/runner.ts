/**
 * The long tasks of POpilot, durable, in the world's Durable Object (docs/v2/architecture.md § 6):
 * they replace the V1's tasks in memory (`@popilot/api/jobs.ts`, same interface `Jobs`, so the
 * V1's routes run unchanged), with their runs and steps in `AgentWorld`'s SQL and a numbered
 * journal on the dashboard's channel. The object's alarm is the scheduler: **each alarm grants one
 * model call** to each running task (« une étape par alarme »), so that one invocation stays
 * within the free plan's limits (CPU, 50 sub-requests), however many calls the task makes.
 *
 * Two kinds of tasks, one table:
 * - **V1 tasks** (`start(spec)`, the V1's `JobSpec` with its `run(ctx)`): the function runs in
 *   memory, paced by the alarms (its model calls wait at the gate, `gatedAi`); its view, steps and
 *   log are kept as it goes. Like the V1, the function itself does not survive a restart of the
 *   object (a deployment): the run is then marked as interrupted, with what it had done.
 * - **Stepped tasks** (`defineTask`, `startTask(kind, input)`): a state saved after every step,
 *   one step per alarm, taken up again after a restart. The extension point of the chantiers to
 *   come (enrichment, groups, drafts of answers…): a task registers its kind once, then any route,
 *   trigger or MCP tool starts it by name.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { AiClient, TaskResult } from '@popilot/ai/client.ts';
import type { JobContext, JobSpec, Jobs } from '@popilot/api/jobs.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import { isJobActive, type JobLogEntry, type JobStep, type JobView } from '@popilot/core/job.ts';
import { roundUsd } from '@popilot/core/ledger.ts';
import type { Sql } from '@popilot/platform/sql';
import type { Journal } from './journal.ts';

/** Tables of the runs and their steps (a migration step of `AgentWorld`). */
export const RUN_TABLES = `CREATE TABLE runs (
     id TEXT PRIMARY KEY,
     seq INTEGER NOT NULL,
     kind TEXT NOT NULL,
     lane TEXT NOT NULL,
     flavour TEXT NOT NULL CHECK (flavour IN ('v1', 'stepped')),
     status TEXT NOT NULL,
     view TEXT NOT NULL,
     input TEXT,
     state TEXT,
     steps_done INTEGER NOT NULL DEFAULT 0
   ) WITHOUT ROWID;
   CREATE TABLE steps (
     run_id TEXT NOT NULL,
     n INTEGER NOT NULL,
     at TEXT NOT NULL,
     json TEXT NOT NULL,
     PRIMARY KEY (run_id, n)
   ) WITHOUT ROWID;`;

/** Log lines kept in a run's view (as in the V1). */
const LOG_LINES = 50;
/** Finished runs kept (older ones and their steps are deleted). */
const KEEP_FINISHED = 40;
/** How long an alarm waits for a task to reach its next call after one ended. */
const SETTLE_MS = 1_500;
/** How long an alarm waits for one step at most (a model call has its own time limit). */
const STEP_TIMEOUT_MS = 5 * 60_000;

/** One step of a run as it is kept and shown: a model call, or a step of a stepped task. */
export interface RunStepRecord {
  readonly n: number;
  readonly label: string;
  readonly status: 'done' | 'error';
  readonly task: string | null;
  readonly costUsd: number;
  readonly replayed: boolean;
  readonly durationMs: number;
  readonly note: string;
}

/** What a stepped task may do during a step (the V1's `JobContext`, less the named steps). */
export type StepContext = Pick<
  JobContext,
  'signal' | 'setTotal' | 'advance' | 'step' | 'addCall' | 'log'
>;

/** What a step returns: the state for the next one, or the end and the result. */
export type StepOutcome<S> =
  | { readonly done?: false; readonly state: S; readonly label?: string }
  | { readonly done: true; readonly result: unknown; readonly label?: string };

/** A task made of steps, its state saved between them (one step per alarm, at most one model call). */
export interface TaskDefinition<I, S, D> {
  /** Its kind (`popilot.enrich`), unique. */
  readonly kind: string;
  /** What a run does, in French (« Enrichissement de FB-0042 »). */
  label(input: I): string;
  /** Runs of the same lane run one after the other (by default, the kind). */
  lane?(input: I): string;
  /** What the run is about (`FB-0042`), or null. */
  ref?(input: I): string | null;
  /** The state before the first step. */
  start(input: I, deps: D): S | Promise<S>;
  /** One step. */
  step(state: S, ctx: StepContext, deps: D): Promise<StepOutcome<S>>;
}

/** The kinds of stepped tasks a world knows. */
export class TaskRegistry<D> {
  private readonly defs = new Map<string, TaskDefinition<unknown, unknown, D>>();

  /** Registers a kind (once). */
  define<I, S>(def: TaskDefinition<I, S, D>): this {
    if (this.defs.has(def.kind)) throw new Error(`Tâche déjà déclarée : ${def.kind}`);
    this.defs.set(def.kind, def as unknown as TaskDefinition<unknown, unknown, D>);
    return this;
  }

  get(kind: string): TaskDefinition<unknown, unknown, D> | undefined {
    return this.defs.get(kind);
  }

  kinds(): string[] {
    return [...this.defs.keys()];
  }
}

/** What the runner needs from its Durable Object. */
export interface RunnerHost<D> {
  readonly sql: Sql;
  readonly journal: Journal;
  /** Asks for an alarm as soon as possible (the object keeps its other alarm times). */
  scheduleSoon(): void;
  /** Sends a message to the open dashboards (not kept). */
  broadcast(message: unknown): void;
  /** The stepped tasks this world knows, and what their steps are given. */
  readonly registry?: TaskRegistry<D>;
  readonly deps?: () => D;
  readonly now?: () => Date;
  readonly newId?: () => string;
}

/** The gate of a running V1 task: its model calls wait there for an alarm to let one through. */
class CallGate {
  private readonly waiters: Array<{
    go: (release: () => void) => void;
    stop: (e: unknown) => void;
  }> = [];
  private readonly onWait: () => void;
  private nextWait: Array<() => void> = [];

  constructor(onWait: () => void) {
    this.onWait = onWait;
  }

  get waiting(): number {
    return this.waiters.length;
  }

  /** Waits for its turn; returns the function that frees it (when the call is over). */
  acquire(signal: AbortSignal): Promise<() => void> {
    if (signal.aborted) return Promise.reject(signal.reason);
    return new Promise((go, stop) => {
      const waiter = { go, stop };
      this.waiters.push(waiter);
      signal.addEventListener(
        'abort',
        () => {
          const i = this.waiters.indexOf(waiter);
          if (i >= 0) this.waiters.splice(i, 1);
          stop(signal.reason);
        },
        { once: true },
      );
      for (const notify of this.nextWait.splice(0)) notify();
      this.onWait();
    });
  }

  /** Lets the first waiting call through; resolves when it is over (null: nobody waits). */
  grant(): Promise<void> | null {
    const waiter = this.waiters.shift();
    if (!waiter) return null;
    return new Promise<void>((released) => {
      let freed = false;
      waiter.go(() => {
        if (freed) return;
        freed = true;
        released();
      });
    });
  }

  /** Resolves when a call next waits at the gate. */
  waitsAgain(): Promise<void> {
    if (this.waiters.length > 0) return Promise.resolve();
    return new Promise((resolve) => this.nextWait.push(resolve));
  }
}

/** A V1 task running in memory. */
interface Execution {
  readonly id: string;
  readonly view: JobView;
  readonly controller: AbortController;
  readonly gate: CallGate;
  done: Promise<JobView>;
  steps: number;
  dirty: boolean;
}

type RunRow = {
  id: string;
  seq: number;
  kind: string;
  lane: string;
  flavour: 'v1' | 'stepped';
  status: JobView['status'];
  view: string;
  input: string | null;
  state: string | null;
  steps_done: number;
};

const INTERRUPTED =
  'Tâche interrompue : la démo a redémarré (mise à jour ou mise en veille). Ce qui était fait est gardé ; relancez-la.';

/**
 * Waits for the first of `promises`, `ms` at most. The timer is cleared at once: a timer left
 * running would keep the Durable Object awake (and its duration counted) for nothing.
 */
async function within(ms: number, ...promises: Promise<unknown>[]): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      ...promises,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function errorOf(error: unknown): { code: string; message: string } {
  if (error !== null && typeof error === 'object') {
    const e = error as { name?: unknown; kind?: unknown; code?: unknown; message?: unknown };
    if (e.name === 'JobFailure' && typeof e.code === 'string' && typeof e.message === 'string')
      return { code: e.code, message: e.message };
    if (e.name === 'AiError' && typeof e.kind === 'string' && typeof e.message === 'string')
      return { code: e.kind, message: e.message };
    if (e.name === 'HTTPException' && typeof e.message === 'string')
      return { code: 'invalid_request', message: e.message };
  }
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'internal', message: `Erreur interne : ${message}` };
}

/** The durable runner of one world. */
export class DurableRunner<D = unknown> implements Jobs {
  private readonly host: RunnerHost<D>;
  private readonly sql: Sql;
  private readonly now: () => Date;
  private readonly newId: () => string;
  private readonly als = new AsyncLocalStorage<Execution>();
  /** V1 tasks queued, their function kept until they start. */
  private readonly queued = new Map<string, JobSpec<unknown>>();
  private readonly executions = new Map<string, Execution>();
  private readonly waiters = new Map<string, Array<(view: JobView) => void>>();
  private seq: number;

  constructor(host: RunnerHost<D>) {
    this.host = host;
    this.sql = host.sql;
    this.now = host.now ?? (() => new Date());
    this.newId = host.newId ?? (() => crypto.randomUUID());
    this.seq =
      this.sql.exec<{ seq: number | null }>('SELECT MAX(seq) AS seq FROM runs').one().seq ?? 0;
    this.recoverLost();
  }

  private at(): string {
    return this.now().toISOString();
  }

  // ---------- the V1's interface ----------

  start<T>(spec: JobSpec<T>): JobView {
    const view = this.newView({
      kind: spec.kind,
      label: spec.label,
      lane: spec.lane ?? spec.kind,
      ref: spec.ref ?? null,
      total: spec.total ?? null,
      steps: spec.steps ?? [],
    });
    this.insert(view, 'v1', null, null);
    this.queued.set(view.id, spec as JobSpec<unknown>);
    this.host.journal.append('run.queued', view.id, this.summary(view));
    this.host.scheduleSoon();
    return structuredClone(view);
  }

  get(id: string): JobView | undefined {
    const live = this.executions.get(id);
    if (live) return structuredClone(live.view);
    const row = this.row(id);
    return row ? (JSON.parse(row.view) as JobView) : undefined;
  }

  list(filter: { kind?: string; lane?: string; active?: boolean } = {}): JobView[] {
    const rows = this.sql.exec<RunRow>('SELECT * FROM runs ORDER BY seq DESC').toArray();
    return rows
      .map((r) => this.executions.get(r.id)?.view ?? (JSON.parse(r.view) as JobView))
      .filter((v) => (filter.kind ? v.kind === filter.kind : true))
      .filter((v) => (filter.lane ? v.lane === filter.lane : true))
      .filter((v) => (filter.active === undefined ? true : isJobActive(v) === filter.active))
      .map((v) => structuredClone(v));
  }

  active(kind: string): JobView | undefined {
    return this.list({ kind, active: true })[0];
  }

  cancel(id: string): JobView | undefined {
    const live = this.executions.get(id);
    if (live) {
      live.controller.abort(new Error('annulée'));
      return structuredClone(live.view);
    }
    const row = this.row(id);
    if (!row) return undefined;
    const view = JSON.parse(row.view) as JobView;
    if (isJobActive(view)) {
      this.queued.delete(id);
      view.status = 'cancelled';
      view.finishedAt = this.at();
      view.progress.message = row.status === 'queued' ? 'Annulée avant de commencer' : 'Annulée';
      this.finish(view);
    }
    return view;
  }

  wait(id: string): Promise<JobView> {
    const view = this.get(id);
    if (!view) return Promise.reject(new Error(`Tâche inconnue : ${id}`));
    if (!isJobActive(view)) return Promise.resolve(view);
    return new Promise((resolve) => {
      const list = this.waiters.get(id) ?? [];
      list.push(resolve);
      this.waiters.set(id, list);
    });
  }

  // ---------- stepped tasks ----------

  /** Starts a stepped task of a registered kind; its first step comes at the next alarm. */
  async startTask(kind: string, input: unknown): Promise<JobView> {
    const def = this.host.registry?.get(kind);
    if (!def || !this.host.deps) throw new Error(`Tâche inconnue : ${kind}`);
    const state = await def.start(input, this.host.deps());
    const view = this.newView({
      kind,
      label: def.label(input),
      lane: def.lane?.(input) ?? kind,
      ref: def.ref?.(input) ?? null,
      total: null,
      steps: [],
    });
    this.insert(view, 'stepped', input, state);
    this.host.journal.append('run.queued', view.id, this.summary(view));
    this.host.scheduleSoon();
    return view;
  }

  // ---------- the model layer, paced ----------

  /**
   * The model layer as the V1's tasks see it: a call made inside a running task waits for an
   * alarm to let it through, and is kept as a step of the run. Outside a task (a page, the
   * copilot), calls go straight through.
   */
  gatedAi(ai: AiClient): AiClient {
    const paced =
      <O extends { task: string }, R>(call: (o: O) => Promise<TaskResult<R>>) =>
      async (o: O): Promise<TaskResult<R>> => {
        const exec = this.als.getStore();
        if (!exec) return call(o);
        const release = await exec.gate.acquire(exec.controller.signal);
        try {
          const result = await call(o);
          this.recordStep(exec, o.task, result.meta, null);
          return result;
        } catch (error) {
          this.recordStep(exec, o.task, null, error);
          throw error;
        } finally {
          release();
        }
      };
    return {
      get mode() {
        return ai.mode;
      },
      ledger: ai.ledger,
      setMode: (mode) => ai.setMode(mode),
      runTask: paced((o) => ai.runTask(o)),
      runText: paced((o) => ai.runText(o)),
      streamTask: (o) => ai.streamTask(o),
      status: () => ai.status(),
    } as AiClient;
  }

  // ---------- the scheduler ----------

  /** Whether an alarm has something to do. */
  hasWork(): boolean {
    for (const exec of this.executions.values()) if (exec.gate.waiting > 0) return true;
    return this.startable().length > 0 || this.steppedRunning().length > 0;
  }

  /**
   * One turn of the alarm: starts the tasks whose lane is free, lets one model call through for
   * each running V1 task, runs one step of each running stepped task.
   */
  async tick(): Promise<void> {
    const startable = this.startable();
    const running = this.steppedRunning();
    const turns: Promise<unknown>[] = [];
    // A model call for each V1 task already running, then the time for it to reach its next one.
    for (const exec of this.executions.values()) {
      const released = exec.gate.grant();
      if (released === null) continue;
      turns.push(released.then(() => within(SETTLE_MS, exec.gate.waitsAgain(), exec.done)));
    }
    // The tasks whose lane is free start (a V1 task runs until its first model call).
    for (const row of startable)
      turns.push(row.flavour === 'v1' ? this.launch(row) : this.stepTask(row));
    // One step of each stepped task under way.
    for (const row of running) turns.push(this.stepTask(row));
    await within(STEP_TIMEOUT_MS, Promise.allSettled(turns));
    this.flush();
  }

  /** Runs queued whose lane has nothing running, the oldest of each lane. */
  private startable(): RunRow[] {
    const rows = this.sql
      .exec<RunRow>("SELECT * FROM runs WHERE status IN ('queued', 'running') ORDER BY seq")
      .toArray();
    const busy = new Set(rows.filter((r) => r.status === 'running').map((r) => r.lane));
    const out: RunRow[] = [];
    for (const row of rows) {
      if (row.status !== 'queued' || busy.has(row.lane)) continue;
      if (row.flavour === 'v1' && !this.queued.has(row.id)) continue;
      busy.add(row.lane);
      out.push(row);
    }
    return out;
  }

  private steppedRunning(): RunRow[] {
    return this.sql
      .exec<RunRow>(
        "SELECT * FROM runs WHERE flavour = 'stepped' AND status = 'running' ORDER BY seq",
      )
      .toArray();
  }

  /** Starts a V1 task: its function runs until its first model call (or its end). */
  private launch(row: RunRow): Promise<unknown> {
    const spec = this.queued.get(row.id);
    if (!spec) return Promise.resolve();
    this.queued.delete(row.id);
    const view = JSON.parse(row.view) as JobView;
    const controller = new AbortController();
    const exec: Execution = {
      id: row.id,
      view,
      controller,
      gate: new CallGate(() => this.host.scheduleSoon()),
      done: Promise.resolve(view),
      steps: 0,
      dirty: true,
    };
    view.status = 'running';
    view.startedAt = this.at();
    view.progress.message = 'En cours';
    this.executions.set(row.id, exec);
    this.save(view, 'running');
    this.host.journal.append('run.started', view.id, this.summary(view));
    const ctx = this.contextOf(exec);
    exec.done = this.als.run(exec, async () => {
      try {
        const result = await spec.run(ctx);
        view.result = (result ?? null) as unknown;
        view.status = controller.signal.aborted ? 'cancelled' : 'succeeded';
        view.progress.message = controller.signal.aborted ? 'Annulée' : 'Terminée';
      } catch (error) {
        if (controller.signal.aborted) {
          view.status = 'cancelled';
          view.progress.message = 'Annulée';
        } else {
          view.status = 'failed';
          for (const step of view.steps) if (step.status === 'running') step.status = 'error';
          view.error = errorOf(error);
          view.progress.message = 'Échec';
          this.pushLog(exec, view.error.message, 'error');
        }
      }
      view.finishedAt = this.at();
      this.executions.delete(row.id);
      this.finish(view);
      return structuredClone(view);
    });
    return within(SETTLE_MS, exec.gate.waitsAgain(), exec.done);
  }

  /** One step of a stepped task (its state saved after it). */
  private async stepTask(row: RunRow): Promise<void> {
    const def = this.host.registry?.get(row.kind);
    const view = JSON.parse(row.view) as JobView;
    if (!def || !this.host.deps) {
      view.status = 'failed';
      view.error = { code: 'unknown_task', message: `Tâche inconnue : ${row.kind}` };
      view.finishedAt = this.at();
      this.finish(view);
      return;
    }
    if (row.status === 'queued') {
      view.status = 'running';
      view.startedAt = this.at();
      view.progress.message = 'En cours';
      this.host.journal.append('run.started', view.id, this.summary(view));
    }
    const controller = new AbortController();
    const exec: Execution = {
      id: row.id,
      view,
      controller,
      gate: new CallGate(() => undefined),
      done: Promise.resolve(view),
      steps: row.steps_done,
      dirty: true,
    };
    const ctx = this.contextOf(exec);
    const started = this.now().getTime();
    const before = view.cost.usd;
    const replayedBefore = view.cost.replayed;
    const callsBefore = view.cost.calls;
    try {
      const outcome = await def.step(
        JSON.parse(row.state ?? 'null') as unknown,
        ctx,
        this.host.deps(),
      );
      exec.steps += 1;
      this.keepStep(row.id, {
        n: exec.steps,
        label: outcome.label ?? view.progress.message,
        status: 'done',
        task: null,
        costUsd: roundUsd(view.cost.usd - before),
        replayed:
          view.cost.calls > callsBefore &&
          view.cost.replayed - replayedBefore === view.cost.calls - callsBefore,
        durationMs: Math.max(0, this.now().getTime() - started),
        note: '',
      });
      if (outcome.done) {
        view.result = (outcome.result ?? null) as unknown;
        view.status = 'succeeded';
        view.progress.message = 'Terminée';
        view.finishedAt = this.at();
        this.finish(view);
      } else {
        this.sql.exec(
          "UPDATE runs SET status = 'running', view = ?, state = ?, steps_done = ? WHERE id = ?",
          JSON.stringify(view),
          JSON.stringify(outcome.state ?? null),
          exec.steps,
          row.id,
        );
        this.host.broadcast({ type: 'run', view: this.summary(view) });
      }
    } catch (error) {
      view.status = 'failed';
      view.error = errorOf(error);
      view.progress.message = 'Échec';
      view.finishedAt = this.at();
      this.pushLog(exec, view.error.message, 'error');
      this.finish(view);
    }
  }

  // ---------- bookkeeping ----------

  private contextOf(exec: Execution): JobContext {
    const view = exec.view;
    const changed = () => {
      exec.dirty = true;
      this.host.broadcast({ type: 'run', view: this.summary(view) });
    };
    return {
      signal: exec.controller.signal,
      setTotal: (total) => {
        view.progress.total = total;
        changed();
      },
      advance: (steps = 1, message) => {
        view.progress.done += steps;
        if (view.progress.total !== null && view.progress.done > view.progress.total)
          view.progress.total = view.progress.done;
        if (message !== undefined) view.progress.message = message;
        changed();
      },
      step: (message) => {
        view.progress.message = message;
        changed();
      },
      addCall: (meta: AiCallMeta) => {
        view.cost.usd = roundUsd(view.cost.usd + meta.costUsd);
        view.cost.calls += 1;
        if (meta.replayed) view.cost.replayed += 1;
        changed();
      },
      log: (message, level = 'info') => {
        this.pushLog(exec, message, level);
        changed();
      },
      defineSteps: (steps) => {
        view.steps = steps.map((st) => ({
          id: st.id,
          label: st.label,
          status: 'pending',
          note: '',
          costUsd: 0,
          durationMs: 0,
        }));
        changed();
      },
      updateStep: (id, patch: Partial<Omit<JobStep, 'id' | 'label'>>) => {
        const step = view.steps.find((st) => st.id === id);
        if (step) Object.assign(step, patch);
        changed();
      },
    };
  }

  private pushLog(exec: Execution, message: string, level: JobLogEntry['level']): void {
    exec.view.log.push({ at: this.at(), level, message });
    if (exec.view.log.length > LOG_LINES) exec.view.log.splice(0, exec.view.log.length - LOG_LINES);
    exec.dirty = true;
    this.host.journal.append('run.log', exec.id, { level, message });
  }

  /** A model call of a V1 task, kept as a step of its run. */
  private recordStep(exec: Execution, task: string, meta: AiCallMeta | null, error: unknown): void {
    exec.steps += 1;
    const step: RunStepRecord = {
      n: exec.steps,
      label: exec.view.progress.message,
      status: meta ? 'done' : 'error',
      task,
      costUsd: meta?.costUsd ?? 0,
      replayed: meta?.replayed ?? false,
      durationMs: meta?.durationMs ?? 0,
      note: meta ? '' : errorOf(error).message,
    };
    this.keepStep(exec.id, step);
    exec.dirty = true;
    this.flushOne(exec);
  }

  private keepStep(runId: string, step: RunStepRecord): void {
    this.sql.exec(
      'INSERT INTO steps (run_id, n, at, json) VALUES (?, ?, ?, ?) ON CONFLICT (run_id, n) DO NOTHING',
      runId,
      step.n,
      this.at(),
      JSON.stringify(step),
    );
    this.host.journal.append('run.step', runId, step);
  }

  /** The steps kept for a run (its model calls, in order). */
  steps(runId: string): RunStepRecord[] {
    return this.sql
      .exec<{ json: string }>('SELECT json FROM steps WHERE run_id = ? ORDER BY n', runId)
      .toArray()
      .map((r) => JSON.parse(r.json) as RunStepRecord);
  }

  private flushOne(exec: Execution): void {
    if (!exec.dirty) return;
    exec.dirty = false;
    this.save(exec.view, exec.view.status, exec.steps);
  }

  /** Saves the views changed since the last save (once per alarm, and at each step). */
  flush(): void {
    for (const exec of this.executions.values()) this.flushOne(exec);
  }

  private save(view: JobView, status: JobView['status'], steps?: number): void {
    if (steps === undefined)
      this.sql.exec(
        'UPDATE runs SET status = ?, view = ? WHERE id = ?',
        status,
        JSON.stringify(view),
        view.id,
      );
    else
      this.sql.exec(
        'UPDATE runs SET status = ?, view = ?, steps_done = ? WHERE id = ?',
        status,
        JSON.stringify(view),
        steps,
        view.id,
      );
  }

  /** A run is over: saved, told, its waiters woken, the next of its lane can start. */
  private finish(view: JobView): void {
    this.save(view, view.status);
    this.sql.exec('UPDATE runs SET state = NULL WHERE id = ?', view.id);
    this.host.journal.append('run.ended', view.id, {
      ...this.summary(view),
      error: view.error,
    });
    this.host.broadcast({ type: 'run', view: this.summary(view) });
    for (const resolve of this.waiters.get(view.id) ?? []) resolve(structuredClone(view));
    this.waiters.delete(view.id);
    this.prune();
    if (this.startable().length > 0) this.host.scheduleSoon();
  }

  private prune(): void {
    const old = this.sql
      .exec<{ id: string }>(
        "SELECT id FROM runs WHERE status NOT IN ('queued', 'running') ORDER BY seq DESC LIMIT -1 OFFSET ?",
        KEEP_FINISHED,
      )
      .toArray();
    for (const { id } of old) {
      this.sql.exec('DELETE FROM steps WHERE run_id = ?', id);
      this.sql.exec('DELETE FROM runs WHERE id = ?', id);
    }
  }

  /** V1 tasks left queued or running by a previous life of the object: their function is gone. */
  private recoverLost(): void {
    const lost = this.sql
      .exec<RunRow>(
        "SELECT * FROM runs WHERE flavour = 'v1' AND status IN ('queued', 'running') ORDER BY seq",
      )
      .toArray();
    for (const row of lost) {
      const view = JSON.parse(row.view) as JobView;
      view.status = 'failed';
      view.finishedAt = this.at();
      view.progress.message = 'Interrompue';
      view.error = { code: 'interrupted', message: INTERRUPTED };
      this.save(view, 'failed');
      this.host.journal.append('run.ended', view.id, { ...this.summary(view), error: view.error });
    }
  }

  private row(id: string): RunRow | undefined {
    return this.sql.exec<RunRow>('SELECT * FROM runs WHERE id = ?', id).toArray()[0];
  }

  private newView(spec: {
    kind: string;
    label: string;
    lane: string;
    ref: string | null;
    total: number | null;
    steps: ReadonlyArray<{ id: string; label: string }>;
  }): JobView {
    return {
      id: this.newId(),
      kind: spec.kind,
      label: spec.label,
      lane: spec.lane,
      ref: spec.ref,
      steps: spec.steps.map((st) => ({
        id: st.id,
        label: st.label,
        status: 'pending' as const,
        note: '',
        costUsd: 0,
        durationMs: 0,
      })),
      status: 'queued',
      createdAt: this.at(),
      startedAt: null,
      finishedAt: null,
      progress: { done: 0, total: spec.total, message: 'En attente' },
      cost: { usd: 0, calls: 0, replayed: 0 },
      log: [],
      result: null,
      error: null,
    };
  }

  private insert(view: JobView, flavour: 'v1' | 'stepped', input: unknown, state: unknown): void {
    this.seq += 1;
    this.sql.exec(
      `INSERT INTO runs (id, seq, kind, lane, flavour, status, view, input, state)
       VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, ?)`,
      view.id,
      this.seq,
      view.kind,
      view.lane,
      flavour,
      JSON.stringify(view),
      input === null ? null : JSON.stringify(input),
      state === null ? null : JSON.stringify(state),
    );
  }

  /** What the dashboard is told of a run (its view without its result). */
  private summary(view: JobView) {
    return {
      id: view.id,
      kind: view.kind,
      label: view.label,
      lane: view.lane,
      ref: view.ref,
      status: view.status,
      progress: view.progress,
      cost: view.cost,
      steps: view.steps,
      createdAt: view.createdAt,
      startedAt: view.startedAt,
      finishedAt: view.finishedAt,
    };
  }
}
