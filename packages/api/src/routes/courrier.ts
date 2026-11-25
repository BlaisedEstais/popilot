/**
 * « Le courrier du jour » (`/api/courrier`) : the live arrivals of the demo as one long task
 * (`jobs.ts`), in the lane of « Comprendre » (it never runs during an analysis):
 * 1. a photo of the ranking, « Avant le courrier du jour » (the reference of the diff);
 * 2. the arrivals not imported yet, analyzed and grouped (`ComprendreService.runLive`);
 * 3. a new proposal of the model for every item whose evidence changed since the photo, or that
 *    appeared (`ArbitrerService.scoreItems`);
 * 4. the brief of the day written again, when the app has one (`POST /api/brief/regenerate`);
 * 5. the run kept in the Store (collection `courrier`), so that the screen shows each arrival and
 *    the moves after a reload.
 * No photo is taken after: it would become the reference of « Ce qui a bougé » and of the brief,
 * and empty them. The moves are read against the photo taken before.
 *
 * - `GET  /courrier`  the arrivals (what the analysis found, where their requests went), the last
 *   run, and the moves of the weighted ranking since its photo;
 * - `POST /courrier`  starts the run: `202 { job }` (`409` when everything has arrived);
 * - `POST /courrier/close`  closes the card of the last run (`{ id }`: that run only), shown again
 *   after a reload until then: `{ run }` (`404` without a run).
 */

import type { AiClient } from '@popilot/ai/client.ts';
import { AiError } from '@popilot/ai/errors.ts';
import type { Channel } from '@popilot/core/common.ts';
import {
  type CourrierRun,
  CourrierStateSchema,
  type CourrierView,
  describeArrivals,
  initialCourrierState,
} from '@popilot/core/courrier.ts';
import { roundUsd } from '@popilot/core/ledger.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import { decisionHighlights } from '@popilot/core/scoring/highlights.ts';
import { rankAll } from '@popilot/core/scoring/ranking.ts';
import { diffRankings } from '@popilot/core/scoring/snapshot.ts';
import type { Store } from '@popilot/core/store.ts';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { type JobContext, jobRunnerFor } from '../jobs.ts';
import { ArbitrerService, effectiveWeights } from './arbitrer.ts';
import { COMPRENDRE_LANE, ComprendreService, type DatasetSource } from './comprendre.ts';

/** Kind of the job. */
export const COURRIER_KIND = 'courrier.run';

/** Runs kept. */
const KEEP_RUNS = 10;

/** How long the run waits for the brief of the day (it goes on alone after that). */
const BRIEF_WAIT_MS = 180_000;

/** How a channel is named in a cause of the diff (as on the « Priorisation » page). */
const CHANNEL_LABEL: Record<Channel, string> = {
  email: 'Mail',
  ticket: 'Ticket',
  comment: 'Commentaire',
  nps: 'NPS',
  sales_note: 'Note commerciale',
};

/** What the courrier needs. */
export interface CourrierDeps {
  store: Store;
  ai: AiClient;
  clock?: () => Date;
  /** The dataset's files (the live arrivals). */
  datasetFiles?: DatasetSource;
  /** Calls another route of the same app (the brief of chantier 2), or undefined in the tests. */
  callApi?: (path: string, init?: RequestInit) => Response | Promise<Response>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The courrier, on the Store. */
export class CourrierService {
  private readonly deps: CourrierDeps;
  private readonly clock: () => Date;
  readonly comprendre: ComprendreService;
  readonly arbitrer: ArbitrerService;

  constructor(deps: CourrierDeps) {
    this.deps = deps;
    this.clock = deps.clock ?? (() => new Date());
    this.comprendre = new ComprendreService(deps);
    this.arbitrer = new ArbitrerService(deps);
  }

  private async state() {
    return CourrierStateSchema.parse(
      (await this.deps.store.get('courrier')) ?? initialCourrierState(),
    );
  }

  /** The arrivals, the last run and the moves since its photo. */
  async view(): Promise<CourrierView> {
    const [live, feedbacks, analyses, needs, workspace, state, prioritization] = await Promise.all([
      this.comprendre.liveStatus(),
      this.deps.store.get('feedbacks'),
      this.deps.store.get('analyses'),
      this.deps.store.get('needs'),
      this.deps.store.get('workspace'),
      this.state(),
      this.arbitrer.readState(),
    ]);
    const lastRun = state.runs.at(-1) ?? null;
    const arrivals = describeArrivals({
      live,
      feedbacks,
      analyses,
      needs,
      workspace,
      createdNeeds: state.runs.flatMap((r) => r.createdNeeds),
    });
    const before = lastRun
      ? prioritization.snapshots.find((s) => s.id === lastRun.beforeSnapshotId)
      : undefined;
    const items = await this.arbitrer.items();
    const rows = items.map((i) => i.row);
    const weights = effectiveWeights(prioritization, workspace);
    const settings = {
      weights: weights.weights,
      objectiveFocus: weights.objectiveFocus,
      team: workspace.team,
    };
    const labels = new Map<string, string>();
    for (const item of items)
      for (const e of item.facts.evidence)
        labels.set(e.feedbackId, `${CHANNEL_LABEL[e.channel].toLowerCase()}, ${e.orgLabel}`);
    const moves = before
      ? diffRankings(before.rows, rows, {
          ...settings,
          framework: 'weighted',
          fromSnapshotId: before.id,
          toSnapshotId: 'current',
          label: (id) => labels.get(id) ?? 'retour',
        }).changes
      : null;
    const highlights = before
      ? decisionHighlights({ before: before.rows, items, settings, demoToday: workspace.demoToday })
      : [];
    const now = rankAll(rows, settings).weighted.rank;
    const then = before ? rankAll(before.rows, settings).weighted.rank : null;
    const top = items
      .filter((i) => now.has(i.id))
      .map((i) => ({
        itemId: i.id,
        title: i.title,
        rank: now.get(i.id) ?? 0,
        fromRank: then?.get(i.id) ?? null,
      }))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 5);
    return { live, arrivals, lastRun, moves, highlights, top };
  }

  /**
   * Closes the card of the last run (of run `id` only, when given): the screen stops showing it
   * after a reload. Null without such a run.
   */
  async close(id?: string): Promise<CourrierRun | null> {
    let closed: CourrierRun | null = null;
    await this.deps.store.update('courrier', (raw) => {
      const state = CourrierStateSchema.parse(raw ?? initialCourrierState());
      const last = state.runs.at(-1);
      if (!last || (id !== undefined && last.id !== id)) return state;
      closed = { ...last, closedAt: last.closedAt ?? this.clock().toISOString() };
      return { ...state, runs: [...state.runs.slice(0, -1), closed] };
    });
    return closed;
  }

  /** Writes the brief again when the app has one; says what happened. */
  private async regenerateBrief(
    ctx: JobContext,
  ): Promise<{ outcome: CourrierRun['brief']; message: string | null }> {
    if (!this.deps.callApi) return { outcome: 'absent', message: null };
    try {
      const res = await this.deps.callApi('/api/brief/regenerate', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        // The brief keeps what asked for it (« après le courrier du jour » on the home page).
        body: JSON.stringify({ trigger: 'courrier' }),
      });
      if (res.status === 404) return { outcome: 'absent', message: null };
      const body = (await res.json().catch(() => null)) as {
        job?: { id?: string; lane?: string };
        error?: { message?: string };
      } | null;
      if (!res.ok)
        return { outcome: 'failed', message: body?.error?.message ?? `erreur ${res.status}` };
      const started = body?.job;
      // A job of this lane would only start after this run: waiting for it would never end.
      if (started?.id && started.lane !== COMPRENDRE_LANE) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const done = await Promise.race([
          jobRunnerFor(this.deps.store).wait(started.id),
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), BRIEF_WAIT_MS);
          }),
        ]);
        clearTimeout(timer);
        if (done === null)
          return { outcome: 'failed', message: 'le brief tarde : il continue seul' };
        if (done.cost.calls > 0)
          ctx.log(
            `Brief du jour : ${plural(done.cost.calls, 'appel')}, ${done.cost.usd.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} $.`,
          );
        if (done.status !== 'succeeded')
          return { outcome: 'failed', message: done.error?.message ?? 'échec du brief' };
      }
      return { outcome: 'regenerated', message: null };
    } catch (error) {
      return { outcome: 'failed', message: errorMessage(error) };
    }
  }

  /** The run: photo, arrivals, new proposals, brief. */
  async run(ctx: JobContext): Promise<CourrierRun> {
    const startedAt = this.clock().toISOString();
    const cost = { usd: 0, calls: 0, replayed: 0 };
    const counted: JobContext = {
      ...ctx,
      signal: ctx.signal,
      // The steps of the sub-tasks are counted by this run, not by them.
      setTotal: () => undefined,
      addCall: (meta) => {
        cost.usd = roundUsd(cost.usd + meta.costUsd);
        cost.calls += 1;
        if (meta.replayed) cost.replayed += 1;
        ctx.addCall(meta);
      },
    };
    const live = await this.comprendre.liveStatus();
    const waiting = live.total - live.imported;
    // Photo, analysis of each arrival, grouping, new proposals (counted once known), brief.
    ctx.setTotal(1 + waiting + 1 + 1);
    ctx.step('Photo du classement avant le courrier');
    const before = await this.arbitrer.snapshot({
      trigger: 'live',
      label: 'Avant le courrier du jour',
    });
    ctx.advance(1, `Photo ${before.id} prise`);
    const run: CourrierRun = {
      id: 'C-000',
      startedAt,
      endedAt: startedAt,
      status: 'succeeded',
      beforeSnapshotId: before.id,
      feedbackIds: [],
      createdNeeds: [],
      rescored: [],
      rescoreFailures: [],
      brief: 'skipped',
      briefMessage: null,
      cost,
      error: null,
      closedAt: null,
    };
    try {
      const arrived = await this.comprendre.runLive(counted, waiting);
      run.feedbackIds = arrived.feedbackIds;
      run.createdNeeds = arrived.createdNeeds;
      for (const id of arrived.failed) ctx.log(`${id} : analyse impossible`, 'warning');
      ctx.step(
        `${plural(arrived.feedbackIds.length, 'arrivée analysée et regroupée', 'arrivées analysées et regroupées')}`,
      );
      if (!ctx.signal.aborted) {
        const known = new Map(before.rows.map((r) => [r.itemId, r.evidenceIds.join(',')]));
        const items = await this.arbitrer.items();
        const changed = items.filter(
          (i) => i.row.evidenceIds.length > 0 && known.get(i.id) !== i.row.evidenceIds.join(','),
        );
        ctx.setTotal(1 + waiting + 1 + changed.length + 1);
        ctx.log(
          changed.length > 0
            ? `Nouvelles preuves pour ${changed.map((i) => `« ${i.title} »`).join(', ')} : nouvelle proposition de l’IA.`
            : 'Aucun item n’a de nouvelle preuve.',
        );
        const scored = await this.arbitrer.scoreItems(
          changed.map((i) => i.id),
          counted,
        );
        run.rescored = scored.scored;
        run.rescoreFailures = scored.failed;
      }
      if (!ctx.signal.aborted) {
        ctx.step('Brief du jour');
        const brief = await this.regenerateBrief(counted);
        run.brief = brief.outcome;
        run.briefMessage = brief.message;
        if (brief.outcome === 'failed')
          ctx.log(`Brief du jour non réécrit : ${brief.message}`, 'warning');
        ctx.advance(1, brief.outcome === 'regenerated' ? 'Brief du jour réécrit' : 'Terminé');
      }
      run.status = ctx.signal.aborted ? 'cancelled' : 'succeeded';
    } catch (error) {
      run.status = ctx.signal.aborted ? 'cancelled' : 'failed';
      run.error = error instanceof AiError ? error.message : errorMessage(error);
      throw error;
    } finally {
      run.endedAt = this.clock().toISOString();
      await this.deps.store.update('courrier', (raw) => {
        const state = CourrierStateSchema.parse(raw ?? initialCourrierState());
        const number =
          Math.max(0, ...state.runs.map((r) => Number(/^C-(\d+)$/.exec(r.id)?.[1] ?? 0))) + 1;
        run.id = `C-${String(number).padStart(3, '0')}`;
        return { ...state, runs: [...state.runs, run].slice(-KEEP_RUNS) };
      });
    }
    return run;
  }
}

/** The routes, mounted under `/api`. */
export function courrierRoutes(deps: CourrierDeps): Hono {
  const app = new Hono();
  const service = new CourrierService(deps);
  const jobs = () => jobRunnerFor(deps.store);

  app.get('/courrier', async (c) => c.json(await service.view()));

  app.post('/courrier', async (c) => {
    const running = jobs().active(COURRIER_KIND);
    if (running) return c.json({ job: running }, 202);
    const live = await service.comprendre.liveStatus();
    if (live.imported >= live.total)
      throw new HTTPException(409, {
        message:
          'Tout le courrier du jour est déjà arrivé. Pour rejouer la démo, revenez au matin (Réglages, « Revenir au matin de la démo »).',
      });
    const feedbacks = await deps.store.get('feedbacks');
    if (feedbacks.length === 0)
      throw new HTTPException(409, {
        message: 'Importez et analysez d’abord les retours de la démo (page Feedbacks).',
      });
    const job = jobs().start({
      kind: COURRIER_KIND,
      label: 'Courrier du jour',
      lane: COMPRENDRE_LANE,
      run: (ctx) => service.run(ctx),
    });
    return c.json({ job }, 202);
  });

  app.post('/courrier/close', async (c) => {
    const body = z
      .object({ id: z.string().optional() })
      .catch({})
      .parse(await c.req.json().catch(() => ({})));
    const run = await service.close(body.id);
    if (!run) throw new HTTPException(404, { message: 'Aucun courrier du jour à fermer.' });
    return c.json({ run });
  });

  return app;
}
