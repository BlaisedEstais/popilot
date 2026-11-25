/**
 * Long tasks of the server, in memory: « Tout analyser », « Importer le courrier du jour »,
 * « Tout scorer », the writing of a story… A route starts a job and answers at once with its id;
 * the browser follows it with `GET /api/jobs/:id` (every second while it runs) and sees its
 * progress, its cost (the model calls it made) and its log, then its result or its error in
 * French. Jobs of the same lane run one after the other (two consolidations never write the same
 * needs at the same time); a job can be cancelled (its `signal` is aborted, the work done is kept).
 * Nothing survives a restart of the server: a job is a convenience for the screen, the state is in
 * the Store. Shared by the three blocks (see `docs/architecture.md` § « Tâches longues »).
 * Two runners behind one interface (`Jobs`): in memory for the V1 (`JobRunner`, here), and on
 * POpilot's Worker the durable one of `apps/popilot/worker` (runs and steps in the world's
 * Durable Object, one model call per alarm), registered for its Store with `setJobRunner`.
 */

import { AiError } from '@popilot/ai/errors.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import { isJobActive, type JobLogEntry, type JobStep, type JobView } from '@popilot/core/job.ts';
import { roundUsd } from '@popilot/core/ledger.ts';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';

/** What a running job may do. */
export interface JobContext {
  /** Aborted when the job is cancelled: pass it to the model calls, check it between steps. */
  readonly signal: AbortSignal;
  /** Sets the number of steps (null when unknown). */
  setTotal(total: number | null): void;
  /** Marks steps as done, with the current step in French. */
  advance(steps?: number, message?: string): void;
  /** Says what is being done, without counting a step. */
  step(message: string): void;
  /** Adds a model call to the cost of the job. */
  addCall(meta: AiCallMeta): void;
  /** Writes a line in the log of the job (kept: the last 50). */
  log(message: string, level?: JobLogEntry['level']): void;
  /** Names the steps of a chain (shown one by one by the panel). */
  defineSteps(steps: ReadonlyArray<{ id: string; label: string }>): void;
  /** Updates one step (its status, its note, its cost and duration). */
  updateStep(id: string, patch: Partial<Omit<JobStep, 'id' | 'label'>>): void;
}

/** A job to start. */
export interface JobSpec<T> {
  /** Kind (`comprendre.analyze`). */
  kind: string;
  /** What it does, in French. */
  label: string;
  /** Jobs of the same lane run one after the other (by default, the kind). */
  lane?: string;
  /** Steps planned, if known. */
  total?: number | null;
  /** What the job is about (`JAL-134`, `US-002`), or nothing. */
  ref?: string | null;
  /** Named steps of a chain, shown pending from the start (see `JobContext.updateStep`). */
  steps?: ReadonlyArray<{ id: string; label: string }>;
  /** The work. Its result must be JSON (it is sent to the browser). */
  run(ctx: JobContext): Promise<T>;
}

interface JobRecord {
  view: JobView;
  controller: AbortController;
  done: Promise<JobView>;
}

/** Log lines kept per job. */
const LOG_LINES = 50;

/**
 * A job that failed for a reason it can say in the PO's words (the only analysis of a pasted
 * message failed…): its message is shown as it is, not as an internal error.
 */
export class JobFailure extends Error {
  /** Machine-readable code (`analysis_failed`). */
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'JobFailure';
    this.code = code;
  }
}

/** The error of a job, as the browser sees it. */
function jobError(error: unknown): { code: string; message: string } {
  if (error instanceof JobFailure) return { code: error.code, message: error.message };
  if (error instanceof AiError) return { code: error.kind, message: error.message };
  if (error instanceof HTTPException) return { code: 'invalid_request', message: error.message };
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'internal', message: `Erreur interne : ${message}` };
}

/** What the routes ask of a job runner (the V1's in memory, or the Worker's durable one). */
export interface Jobs {
  /** Starts a job (queued behind the jobs of its lane) and returns its view at once. */
  start<T>(spec: JobSpec<T>): JobView;
  /** A job, or undefined. */
  get(id: string): JobView | undefined;
  /** The jobs, newest first, optionally of one kind, lane or still active. */
  list(filter?: { kind?: string; lane?: string; active?: boolean }): JobView[];
  /** The job of this kind still queued or running, if any (to avoid starting it twice). */
  active(kind: string): JobView | undefined;
  /** Asks a job to stop. */
  cancel(id: string): JobView | undefined;
  /** Waits for a job to end (tests, scripts, the courrier waiting for the brief). */
  wait(id: string): Promise<JobView>;
}

/** Runs and remembers jobs in memory (the last `keep` ones). */
export class JobRunner implements Jobs {
  private readonly jobs = new Map<string, JobRecord>();
  private readonly lanes = new Map<string, Promise<unknown>>();
  private readonly clock: () => Date;
  private readonly newId: () => string;
  private readonly keep: number;

  constructor(options: { clock?: () => Date; newId?: () => string; keep?: number } = {}) {
    this.clock = options.clock ?? (() => new Date());
    this.newId = options.newId ?? (() => crypto.randomUUID());
    this.keep = options.keep ?? 30;
  }

  private now(): string {
    return this.clock().toISOString();
  }

  /** Starts a job (queued behind the jobs of its lane) and returns its view at once. */
  start<T>(spec: JobSpec<T>): JobView {
    const id = this.newId();
    const lane = spec.lane ?? spec.kind;
    const controller = new AbortController();
    const view: JobView = {
      id,
      kind: spec.kind,
      label: spec.label,
      lane,
      ref: spec.ref ?? null,
      steps: (spec.steps ?? []).map((st) => ({
        id: st.id,
        label: st.label,
        status: 'pending' as const,
        note: '',
        costUsd: 0,
        durationMs: 0,
      })),
      status: 'queued',
      createdAt: this.now(),
      startedAt: null,
      finishedAt: null,
      progress: { done: 0, total: spec.total ?? null, message: 'En attente' },
      cost: { usd: 0, calls: 0, replayed: 0 },
      log: [],
      result: null,
      error: null,
    };
    const log = (message: string, level: JobLogEntry['level'] = 'info') => {
      view.log.push({ at: this.now(), level, message });
      if (view.log.length > LOG_LINES) view.log.splice(0, view.log.length - LOG_LINES);
    };
    const ctx: JobContext = {
      signal: controller.signal,
      setTotal: (total) => {
        view.progress.total = total;
      },
      advance: (steps = 1, message) => {
        view.progress.done += steps;
        if (view.progress.total !== null && view.progress.done > view.progress.total)
          view.progress.total = view.progress.done;
        if (message !== undefined) view.progress.message = message;
      },
      step: (message) => {
        view.progress.message = message;
      },
      addCall: (meta) => {
        view.cost.usd = roundUsd(view.cost.usd + meta.costUsd);
        view.cost.calls += 1;
        if (meta.replayed) view.cost.replayed += 1;
      },
      log,
      defineSteps: (steps) => {
        view.steps = steps.map((st) => ({
          id: st.id,
          label: st.label,
          status: 'pending',
          note: '',
          costUsd: 0,
          durationMs: 0,
        }));
      },
      updateStep: (id, patch) => {
        const step = view.steps.find((st) => st.id === id);
        if (step) Object.assign(step, patch);
      },
    };
    const previous = this.lanes.get(lane) ?? Promise.resolve();
    const done = previous
      .catch(() => undefined)
      .then(async () => {
        if (controller.signal.aborted) {
          view.status = 'cancelled';
          view.finishedAt = this.now();
          view.progress.message = 'Annulée avant de commencer';
          return view;
        }
        view.status = 'running';
        view.startedAt = this.now();
        view.progress.message = 'En cours';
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
            view.error = jobError(error);
            view.progress.message = 'Échec';
            log(view.error.message, 'error');
          }
        }
        view.finishedAt = this.now();
        return view;
      });
    this.lanes.set(lane, done);
    this.jobs.set(id, { view, controller, done });
    this.prune();
    return this.snapshot(view);
  }

  /** Forgets the oldest finished jobs beyond `keep`. */
  private prune(): void {
    const finished = [...this.jobs.values()].filter((j) => !isJobActive(j.view));
    const excess = this.jobs.size - this.keep;
    for (const job of finished.slice(0, Math.max(0, excess))) this.jobs.delete(job.view.id);
  }

  private snapshot(view: JobView): JobView {
    return structuredClone(view);
  }

  /** A job, or undefined. */
  get(id: string): JobView | undefined {
    const job = this.jobs.get(id);
    return job ? this.snapshot(job.view) : undefined;
  }

  /** The jobs, newest first, optionally of one kind, lane or still active. */
  list(filter: { kind?: string; lane?: string; active?: boolean } = {}): JobView[] {
    return [...this.jobs.values()]
      .map((j) => j.view)
      .filter((v) => (filter.kind ? v.kind === filter.kind : true))
      .filter((v) => (filter.lane ? v.lane === filter.lane : true))
      .filter((v) => (filter.active === undefined ? true : isJobActive(v) === filter.active))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((v) => this.snapshot(v));
  }

  /** The job of this kind still queued or running, if any (to avoid starting it twice). */
  active(kind: string): JobView | undefined {
    return this.list({ kind, active: true })[0];
  }

  /** Asks a job to stop. */
  cancel(id: string): JobView | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    if (isJobActive(job.view)) job.controller.abort();
    return this.snapshot(job.view);
  }

  /** Waits for a job to end (tests, scripts). */
  async wait(id: string): Promise<JobView> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Tâche inconnue : ${id}`);
    return this.snapshot(await job.done);
  }
}

const runners = new WeakMap<object, Jobs>();

/** Gives a Store its own job runner (POpilot's Worker: the durable one), before its first job. */
export function setJobRunner(owner: object, runner: Jobs): void {
  runners.set(owner, runner);
}

/**
 * The job runner of an app, one per Store: the dev server builds the Hono app again at each
 * request, with the same Store, and must find its jobs again. In memory unless `setJobRunner`
 * gave the Store another one.
 */
export function jobRunnerFor(owner: object): Jobs {
  let runner = runners.get(owner);
  if (!runner) {
    runner = new JobRunner();
    runners.set(owner, runner);
  }
  return runner;
}

/** `GET /jobs`, `GET /jobs/:id`, `POST /jobs/:id/cancel` (mounted under `/api`). */
export function jobRoutes(deps: { store: object }): Hono {
  const app = new Hono();
  const runner = () => jobRunnerFor(deps.store);
  app.get('/jobs', (c) => {
    const kind = c.req.query('kind');
    const active = z.enum(['0', '1']).optional().catch(undefined).parse(c.req.query('active'));
    return c.json({
      jobs: runner().list({
        ...(kind ? { kind } : {}),
        ...(active ? { active: active === '1' } : {}),
      }),
    });
  });
  app.get('/jobs/:id', (c) => {
    const job = runner().get(c.req.param('id'));
    if (!job)
      throw new HTTPException(404, { message: 'Tâche introuvable (le serveur a pu redémarrer).' });
    return c.json({ job });
  });
  app.post('/jobs/:id/cancel', (c) => {
    const job = runner().cancel(c.req.param('id'));
    if (!job) throw new HTTPException(404, { message: 'Tâche introuvable.' });
    return c.json({ job });
  });
  return app;
}
