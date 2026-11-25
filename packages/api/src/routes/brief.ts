/**
 * API of the brief of the day (`/api/brief`), the home page.
 * - `GET /brief`: the view: the facts computed now, the brief to show (written for these facts, or
 *   an older one marked « stale », or the template of the current facts while none is written),
 *   the moves since the reference photo, the evidence, the cost of the day, the writing running.
 * - `POST /brief/regenerate` `{ force?, trigger? }`: starts the writing (job `brief.write`, lane
 *   `brief`) and answers 202 `{ job }`; without `force`, a brief that already exists for the
 *   current facts is kept (no call). The « courrier du jour » calls it once the arrivals are
 *   scored (`trigger: 'courrier'`), by the route or by `regenerateBrief(deps, …)` in the server.
 *
 * The briefs are kept in the Store (collection `briefs`): 20 at most, keyed by their facts. A
 * restart of the server keeps them, and « Revenir au matin de la démo » puts back the brief of the
 * demo state (`data/demo/etat/briefs.json`, written by `pnpm demo:enregistrer`).
 */

import type { AiClient } from '@popilot/ai/client.ts';
import { briefMaterial, templateBrief, writeBrief } from '@popilot/ai/pipelines/brief/generate.ts';
import type { BriefInput } from '@popilot/core/brief/context.ts';
import { type BriefComputation, computeBrief, factChanges } from '@popilot/core/brief/facts.ts';
import {
  type Brief,
  type BriefJobResult,
  BriefRegenerateRequestSchema,
  type BriefTrigger,
  type BriefView,
  BriefViewSchema,
} from '@popilot/core/brief/schema.ts';
import { ComprendreStateSchema } from '@popilot/core/comprendre.ts';
import type { JobView } from '@popilot/core/job.ts';
import { PrioritizationStateSchema } from '@popilot/core/prioritization.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import type { Store } from '@popilot/core/store.ts';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppDeps } from '../app.ts';
import { type JobContext, type Jobs, jobRunnerFor } from '../jobs.ts';

/** Kind of the writing job. */
export const BRIEF_JOB_KIND = 'brief.write';
/** Briefs kept per Store. */
export const MAX_BRIEFS = 20;
/** Why nothing is written yet. */
const NOTHING_TO_WRITE =
  'Aucun retour analysé pour l’instant : le brief attend l’analyse des feedbacks (« Tout analyser »).';

/** What the service needs. */
export interface BriefServiceDeps {
  store: Store;
  ai: AiClient;
  /** Clock of the app (the date of a brief). */
  clock: () => Date;
  /** Real time, for the cost of the day (the ledger is dated in real time); `clock` by default. */
  realClock?: () => Date;
  jobs: Jobs;
}

/** Options of a writing. */
export interface BriefJobOptions {
  /** Writes again even when a brief exists for the current facts. */
  force?: boolean;
  trigger?: BriefTrigger;
}

/** The id after those already given (`B-001`, `B-002`…). */
export function nextBriefId(briefs: readonly Brief[]): string {
  const last = Math.max(0, ...briefs.map((b) => Number(/^B-(\d+)$/.exec(b.id)?.[1] ?? 0)));
  return `B-${String(last + 1).padStart(3, '0')}`;
}

/**
 * The briefs with a new one at the end, under the next id (given at the moment it is kept, so
 * that two writings never share one), the oldest dropped beyond `MAX_BRIEFS`.
 */
export function keepBrief(briefs: readonly Brief[], brief: Brief): Brief[] {
  return [...briefs, { ...brief, id: nextBriefId(briefs) }].slice(-MAX_BRIEFS);
}

/** The newest brief written for these facts. */
function writtenFor(briefs: readonly Brief[], factsKey: string): Brief | undefined {
  return briefs.filter((b) => b.factsKey === factsKey).at(-1);
}

/** The brief of the day: facts, view, writing. */
export class BriefService {
  private readonly deps: BriefServiceDeps;

  constructor(deps: BriefServiceDeps) {
    this.deps = deps;
  }

  /** What the facts are computed from: the collections of the Store, the ledger, the clock. */
  async input(): Promise<BriefInput> {
    const { store } = this.deps;
    const [workspace, feedbacks, analyses, needs, prioritization, stories, comprendre, ledger] =
      await Promise.all([
        store.get('workspace'),
        store.get('feedbacks'),
        store.get('analyses'),
        store.get('needs'),
        store.get('prioritization'),
        store.get('stories'),
        store.get('comprendre'),
        this.deps.ai.ledger.readAll(),
      ]);
    return {
      workspace,
      feedbacks,
      analyses,
      needs,
      // Parsed like the route of « Arbitrer » does: a collection never written comes back as its
      // initial value, without the defaults of the schema (`objectiveFocus`, `devFixture`).
      prioritization: PrioritizationStateSchema.parse(prioritization),
      stories,
      mergeProposals: ComprendreStateSchema.parse(comprendre).mergeProposals,
      ledger,
      // The cost of the day is real money: the day of the ledger, not of the demo.
      now: (this.deps.realClock ?? this.deps.clock)(),
    };
  }

  /** The facts of now, and their key. */
  async compute(): Promise<{
    input: BriefInput;
    computation: BriefComputation;
    factsKey: string;
  }> {
    const input = await this.input();
    const computation = computeBrief(input);
    const { factsKey } = briefMaterial({ workspace: input.workspace, facts: computation.facts });
    return { input, computation, factsKey };
  }

  /** `GET /api/brief`. */
  async view(): Promise<BriefView> {
    const [{ input, computation, factsKey }, briefs] = await Promise.all([
      this.compute(),
      this.deps.store.get('briefs'),
    ]);
    const fresh = writtenFor(briefs, factsKey);
    const latest = briefs.at(-1);
    let status: BriefView['status'];
    let brief: Brief | null;
    if (computation.empty) {
      status = 'empty';
      brief = null;
    } else if (fresh) {
      status = 'fresh';
      brief = fresh;
    } else {
      // No brief for these facts: the template of the current facts is shown (its figures are
      // those of now), with the last brief named when there is one (« stale »).
      status = latest ? 'stale' : 'missing';
      brief = templateBrief(
        { workspace: input.workspace, facts: computation.facts },
        { id: 'B-000', trigger: 'auto', now: this.deps.clock, failure: null },
      );
    }
    const baseline = computation.reference.baseline;
    return BriefViewSchema.parse({
      status,
      demoToday: input.workspace.demoToday,
      brief,
      facts: computation.facts,
      moves: computation.reference.moves,
      baseline: baseline
        ? { id: baseline.id, label: baseline.label, takenAt: baseline.takenAt }
        : null,
      window: computation.reference.window,
      weightsLabel: computation.weightsLabel,
      evidence: computation.evidence,
      names: computation.names,
      summary: computation.summary,
      costToday: computation.costToday,
      job: this.deps.jobs.list({ kind: BRIEF_JOB_KIND, active: true })[0] ?? null,
      previous:
        status === 'stale' && latest
          ? { id: latest.id, createdAt: latest.createdAt, source: latest.source }
          : null,
      changedSinceBrief:
        status === 'stale' && latest ? factChanges(latest.facts, computation.facts) : [],
      devFixture: input.prioritization.devFixture,
      highlights: computation.highlights,
      arbitrage: computation.arbitrage,
    });
  }

  /** Writes the brief of the current facts (the body of the job; scripts may call it directly). */
  async write(options: BriefJobOptions = {}, ctx?: JobContext): Promise<BriefJobResult> {
    ctx?.step('Calcul des faits');
    const { input, computation, factsKey } = await this.compute();
    if (computation.empty) throw new HTTPException(409, { message: NOTHING_TO_WRITE });
    ctx?.advance(1, `${plural(computation.facts.length, 'fait calculé', 'faits calculés')}`);
    const briefs = await this.deps.store.get('briefs');
    const existing = options.force ? undefined : writtenFor(briefs, factsKey);
    if (existing) {
      ctx?.advance(2, 'Brief déjà à jour pour ces faits');
      return {
        briefId: existing.id,
        source: existing.source,
        generated: false,
        costUsd: 0,
        durationMs: 0,
        failure: existing.failure,
      };
    }
    ctx?.step('Rédaction par l’IA, puis contrôles du code');
    const { brief: written, meta } = await writeBrief(
      this.deps.ai,
      { workspace: input.workspace, facts: computation.facts },
      {
        id: nextBriefId(briefs),
        trigger: options.trigger ?? 'manual',
        now: this.deps.clock,
        ...(ctx ? { abortSignal: ctx.signal } : {}),
      },
    );
    if (meta) ctx?.addCall(meta);
    const kept = await this.deps.store.update('briefs', (all) => keepBrief(all, written));
    const brief = kept.at(-1) ?? written;
    if (brief.failure) ctx?.log(`Brief écrit par gabarit : ${brief.failure}`, 'warning');
    else if (brief.verification.repairs.length > 0)
      ctx?.log(
        `Le code a demandé une correction au modèle : ${brief.verification.repairs.join(' ; ')}`,
        'warning',
      );
    ctx?.advance(
      2,
      brief.source === 'ai' ? 'Brief rédigé et vérifié' : 'Brief écrit par gabarit (sans IA)',
    );
    return {
      briefId: brief.id,
      source: brief.source,
      generated: true,
      costUsd: meta?.costUsd ?? 0,
      durationMs: meta?.durationMs ?? 0,
      failure: brief.failure,
    };
  }

  /**
   * Starts the writing job. A job still waiting is returned instead (it reads the facts when it
   * starts); a running one is not: it may have read the facts before an import, so a new job
   * is queued behind it (same lane), and finds the brief already written when nothing changed.
   */
  start(options: BriefJobOptions = {}): JobView {
    const queued = this.deps.jobs
      .list({ kind: BRIEF_JOB_KIND, active: true })
      .find((j) => j.status === 'queued');
    if (queued) return queued;
    return this.deps.jobs.start({
      kind: BRIEF_JOB_KIND,
      label: 'Rédaction du brief du jour',
      lane: 'brief',
      total: 3,
      run: (ctx) => this.write(options, ctx),
    });
  }

  /** True while no feedback is analyzed (nothing to write about). */
  async isEmpty(): Promise<boolean> {
    return (await this.deps.store.get('analyses')).length === 0;
  }
}

/** The service of the brief of an app. */
export function briefService(deps: AppDeps): BriefService {
  const clock = deps.clock ?? (() => new Date());
  return new BriefService({
    store: deps.store,
    ai: deps.ai,
    clock,
    realClock: deps.realClock ?? clock,
    jobs: jobRunnerFor(deps.store),
  });
}

/**
 * Starts the writing of the brief from the server (the end of the « courrier du jour »): returns
 * the job; `jobRunnerFor(deps.store).wait(job.id)` waits for it.
 */
export function regenerateBrief(deps: AppDeps, options: BriefJobOptions = {}): JobView {
  return briefService(deps).start(options);
}

/** The routes, mounted under `/api`. */
export function briefRoutes(deps: AppDeps): Hono {
  const app = new Hono();
  app.get('/brief', async (c) => c.json(await briefService(deps).view()));
  app.post('/brief/regenerate', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      body = {};
    }
    const request = BriefRegenerateRequestSchema.parse(body ?? {});
    const service = briefService(deps);
    if (await service.isEmpty()) throw new HTTPException(409, { message: NOTHING_TO_WRITE });
    return c.json({ job: service.start(request) }, 202);
  });
  return app;
}
