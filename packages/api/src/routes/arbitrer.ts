/**
 * API of the « Arbitrer » block (`/api/prioritization…`) and the service behind it. The server
 * assembles the items (facts, inputs with provenance) from the needs and their figures (the
 * function of « Comprendre », `computeNeedViews`), the feedbacks, analyses and stories of the
 * Store, plus what this block stores (the model's proposals, the PO's corrections, the weights,
 * the photos); the browser ranks them with the same pure functions, so the sliders re-rank
 * instantly. The service is shared by the routes, the « courrier du jour » and the demo script.
 *
 * - `GET /prioritization`: everything the page needs (`PrioritizationViewSchema`).
 * - `PUT /prioritization/weights`: the weights and the objective in focus.
 * - `PUT /prioritization/items/:id/inputs`: a correction of the PO (with its note).
 * - `DELETE /prioritization/items/:id/inputs/:input`: back to the proposal (`?objectiveId=O2`).
 * - `POST /prioritization/items/:id/score`: asks the model (`score_item`), `{ data, ai }`.
 * - `POST /prioritization/score`: « Tout scorer », a long task (`jobs.ts`), `202 { job }`.
 * - `POST /prioritization/snapshots`: a photo of the ranking; `GET …/snapshots/:id`.
 */

import type { AiClient } from '@popilot/ai/client.ts';
import { scoreItem } from '@popilot/ai/pipelines/arbitrer/score-item.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import { ObjectiveIdSchema } from '@popilot/core/common.ts';
import { computeNeedViews } from '@popilot/core/needs/stats.ts';
import {
  InputKeySchema,
  OverrideRequestSchema,
  type PoOverride,
  type PrioritizationState,
  PrioritizationStateSchema,
  type PrioritizationView,
  PrioritizationViewSchema,
  type PriorityItem,
  type RankingSnapshot,
  RICE_CONFIDENCES,
  RICE_IMPACTS,
  SnapshotRequestSchema,
  WeightsUpdateSchema,
} from '@popilot/core/prioritization.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import { buildPriorityItems, type ScoringContext } from '@popilot/core/scoring/items.ts';
import { makeSnapshot } from '@popilot/core/scoring/snapshot.ts';
import {
  matchingPreset,
  presetById,
  presetFocus,
  WEIGHT_MAX,
  WEIGHT_PRESETS,
} from '@popilot/core/scoring/weighted.ts';
import type { Store } from '@popilot/core/store.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { type JobContext, jobRunnerFor } from '../jobs.ts';

/** Photos kept at most (the oldest go first). */
export const MAX_SNAPSHOTS = 30;

/** Lane of the scoring jobs. */
export const ARBITRER_LANE = 'arbitrer';

/** Proposals asked at the same time after the first one (which writes the prompt cache alone). */
export const SCORE_CONCURRENCY = 3;

/** What the service needs. */
export interface ArbitrerDeps {
  /** App state. */
  store: Store;
  /** Model layer. */
  ai: AiClient;
  /** Clock. */
  clock?: () => Date;
}

/** One item the model could not score, and why (in French). */
export interface ScoreFailure {
  id: string;
  title: string;
  message: string;
}

/** What « Tout scorer » did. */
export interface ScoreRunResult {
  /** Items scored. */
  scored: string[];
  /** Items that failed. */
  failed: ScoreFailure[];
}

const notFound = (id: string) =>
  new HTTPException(404, { message: `Item inconnu : ${id}. Rechargez la page.` });
const badRequest = (message: string) => new HTTPException(400, { message });

/** Checks the value of a correction against its scale; throws a 400 in words. */
export function validateOverride(
  input: PoOverride['input'],
  value: PoOverride['value'],
  objectiveId: string | null,
  objectives: readonly string[],
): void {
  const isNumber = typeof value === 'number' && Number.isFinite(value);
  switch (input) {
    case 'reach':
      if (!isNumber || value < 0 || !Number.isInteger(value))
        throw badRequest('La portée est un nombre entier de comptes, 0 ou plus.');
      return;
    case 'impact':
      if (!isNumber || !(RICE_IMPACTS as readonly number[]).includes(value))
        throw badRequest('L’impact se choisit sur l’échelle 3, 2, 1, 0,5 ou 0,25.');
      return;
    case 'confidence':
      if (!isNumber || !(RICE_CONFIDENCES as readonly number[]).includes(value))
        throw badRequest('La confiance vaut 100 %, 80 % ou 50 % (1, 0,8 ou 0,5).');
      return;
    case 'effort':
      if (!isNumber || value <= 0 || value > 200)
        throw badRequest('L’effort est un nombre de points, entre 0 et 200.');
      return;
    case 'moscow':
      if (typeof value !== 'string')
        throw badRequest('La catégorie MoSCoW vaut must, should, could ou wont.');
      return;
    case 'alignment':
      if (objectiveId === null || !objectives.includes(objectiveId))
        throw badRequest('Précisez l’objectif (objectiveId) de l’alignement modifié.');
      if (!isNumber || !Number.isInteger(value) || value < 0 || value > 3)
        throw badRequest('L’alignement est une note entière de 0 à 3.');
      return;
  }
}

/** Items the model should (re)score: no proposal yet, or a proposal older than new evidence. */
export function itemsToScore(items: readonly PriorityItem[]): PriorityItem[] {
  return items.filter((i) => i.proposal === null || i.proposal.newEvidenceIds.length > 0);
}

/** The weights in use: the store's untouched initial weights mean « Équilibré ». */
export function effectiveWeights(state: PrioritizationState, workspace: Workspace) {
  const objectiveIds = workspace.objectives.map((o) => o.id);
  const untouched =
    state.presetId === null &&
    state.objectiveFocus === null &&
    Object.values(state.weights).every((w) => w === 1);
  if (untouched) {
    const balanced = presetById('balanced');
    return {
      weights: { ...balanced.weights },
      objectiveFocus: null,
      presetId: 'balanced' as const,
    };
  }
  const focus =
    state.objectiveFocus !== null && objectiveIds.includes(state.objectiveFocus)
      ? state.objectiveFocus
      : null;
  return {
    weights: state.weights,
    objectiveFocus: focus,
    presetId: state.presetId ?? matchingPreset(state.weights, focus, objectiveIds),
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The operations of the block, on the Store. */
export class ArbitrerService {
  private readonly store: Store;
  private readonly ai: AiClient;
  private readonly clock: () => Date;

  constructor(deps: ArbitrerDeps) {
    this.store = deps.store;
    this.ai = deps.ai;
    this.clock = deps.clock ?? (() => new Date());
  }

  async readState(): Promise<PrioritizationState> {
    return PrioritizationStateSchema.parse(await this.store.get('prioritization'));
  }

  updateState(change: (s: PrioritizationState) => PrioritizationState) {
    return this.store.update('prioritization', (raw) =>
      change(PrioritizationStateSchema.parse(raw)),
    );
  }

  /** Everything the items are built from, the needs' figures by the function of « Comprendre ». */
  async context(state?: PrioritizationState): Promise<ScoringContext> {
    const [current, workspace, needs, feedbacks, analyses, stories] = await Promise.all([
      state ? Promise.resolve(state) : this.readState(),
      this.store.get('workspace'),
      this.store.get('needs'),
      this.store.get('feedbacks'),
      this.store.get('analyses'),
      this.store.get('stories'),
    ]);
    return {
      workspace,
      needs: computeNeedViews(needs, { workspace, feedbacks, analyses }),
      feedbacks,
      analyses,
      stories,
      records: current.items,
    };
  }

  /** The items as they stand. */
  async items(): Promise<PriorityItem[]> {
    return buildPriorityItems(await this.context()).items;
  }

  /** The page's view. */
  async view(): Promise<PrioritizationView> {
    const state = await this.readState();
    const context = await this.context(state);
    const { workspace } = context;
    const { items, excluded } = buildPriorityItems(context);
    const objectiveIds = workspace.objectives.map((o) => o.id);
    const weights = effectiveWeights(state, workspace);
    const baseline = state.snapshots.at(-1) ?? null;
    return PrioritizationViewSchema.parse({
      items,
      excluded,
      ...weights,
      presets: WEIGHT_PRESETS.map((p) => ({ ...p, objectiveFocus: presetFocus(p, objectiveIds) })),
      objectives: workspace.objectives.map((o) => ({ id: o.id, label: o.label, target: o.target })),
      team: {
        velocityPointsPerSprint: workspace.team.velocityPointsPerSprint,
        sprintWeeks: workspace.team.sprintWeeks,
        capacityPoints: workspace.team.cycle.capacityPoints,
        sprints: workspace.team.cycle.sprints,
        cycleLabel: workspace.team.cycle.label,
      },
      snapshots: state.snapshots.map((s) => ({
        id: s.id,
        takenAt: s.takenAt,
        trigger: s.trigger,
        label: s.label,
      })),
      baseline,
      demoToday: workspace.demoToday,
      devFixture: state.devFixture,
      references: workspace.backlog
        .filter((b) => b.isReference && b.storyPoints !== null)
        .map((b) => ({ id: b.id, title: b.title, points: b.storyPoints ?? 0 })),
    });
  }

  /** One item and its context; a 404 when unknown. */
  async item(id: string): Promise<{ item: PriorityItem; context: ScoringContext }> {
    const context = await this.context();
    const item = buildPriorityItems(context).items.find((i) => i.id === id);
    if (!item) throw notFound(id);
    return { item, context };
  }

  /** Asks the model for its proposal on one item and keeps it. */
  async score(
    id: string,
    options: { abortSignal?: AbortSignal } = {},
  ): Promise<{ item: PriorityItem; meta: AiCallMeta }> {
    const { item, context } = await this.item(id);
    const { proposal, meta } = await scoreItem(this.ai, item, context.workspace, {
      now: this.clock,
      ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
    });
    await this.updateState((s) => {
      const record = s.items.find((r) => r.itemId === id) ?? {
        itemId: id,
        proposal: null,
        overrides: [],
      };
      return { ...s, items: [...s.items.filter((r) => r.itemId !== id), { ...record, proposal }] };
    });
    return { item: (await this.item(id)).item, meta };
  }

  /**
   * Scores several items: the first call alone (it writes the prompt cache, read by the next ones
   * for a tenth of the price), then `SCORE_CONCURRENCY` at a time. A failure does not stop the
   * others; a cancelled job keeps what is done.
   */
  async scoreItems(ids: readonly string[], ctx: JobContext): Promise<ScoreRunResult> {
    const items = await this.items();
    const byId = new Map(items.map((i) => [i.id, i]));
    const todo = ids.filter((id) => byId.has(id));
    const result: ScoreRunResult = { scored: [], failed: [] };
    const one = async (id: string) => {
      if (ctx.signal.aborted) return;
      const title = byId.get(id)?.title ?? id;
      ctx.step(`Score de « ${title} »`);
      try {
        const { meta } = await this.score(id, { abortSignal: ctx.signal });
        ctx.addCall(meta);
        result.scored.push(id);
        ctx.advance(1, `${plural(result.scored.length, 'item scoré', 'items scorés')}`);
      } catch (error) {
        if (ctx.signal.aborted) return;
        result.failed.push({ id, title, message: errorMessage(error) });
        ctx.log(`« ${title} » : ${errorMessage(error)}`, 'warning');
        ctx.advance(1);
      }
    };
    const [first, ...rest] = todo;
    if (first) await one(first);
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(SCORE_CONCURRENCY, rest.length) }, async () => {
        while (next < rest.length && !ctx.signal.aborted) {
          const id = rest[next];
          next += 1;
          if (id) await one(id);
        }
      }),
    );
    return result;
  }

  /** Takes a photo of the ranking (frozen inputs of every item, with the weights in use). */
  async snapshot(request: {
    trigger: RankingSnapshot['trigger'];
    label: string;
  }): Promise<RankingSnapshot> {
    const state = await this.readState();
    const context = await this.context(state);
    const { items } = buildPriorityItems(context);
    const weights = effectiveWeights(state, context.workspace);
    let taken: RankingSnapshot | undefined;
    await this.updateState((s) => {
      const number =
        Math.max(0, ...s.snapshots.map((x) => Number(/^P-(\d+)$/.exec(x.id)?.[1] ?? 0))) + 1;
      taken = makeSnapshot(
        items.map((i) => i.row),
        {
          id: `P-${String(number).padStart(3, '0')}`,
          takenAt: this.clock().toISOString(),
          trigger: request.trigger,
          label: request.label,
          weights: weights.weights,
          objectiveFocus: weights.objectiveFocus,
        },
      );
      return { ...s, snapshots: [...s.snapshots, taken].slice(-MAX_SNAPSHOTS) };
    });
    if (!taken) throw new Error('photo non enregistrée');
    return taken;
  }
}

async function jsonBody(c: { req: { json(): Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return {};
  }
}

/** The routes, mounted under `/api`. */
export function arbitrerRoutes(deps: ArbitrerDeps): Hono {
  const clock = deps.clock ?? (() => new Date());
  const service = new ArbitrerService(deps);
  const jobs = () => jobRunnerFor(deps.store);
  const app = new Hono();

  app.get('/prioritization', async (c) => c.json(await service.view()));

  app.put('/prioritization/weights', async (c) => {
    const body = WeightsUpdateSchema.parse(await c.req.json());
    const workspace = await deps.store.get('workspace');
    const objectiveIds = workspace.objectives.map((o) => o.id);
    if (body.objectiveFocus !== null && !objectiveIds.includes(body.objectiveFocus))
      throw badRequest(`Objectif inconnu : ${body.objectiveFocus}.`);
    const weights = Object.fromEntries(
      Object.entries(body.weights).map(([k, v]) => [k, Math.min(WEIGHT_MAX, Math.max(0, v))]),
    ) as typeof body.weights;
    const presetId = matchingPreset(weights, body.objectiveFocus, objectiveIds);
    await service.updateState((s) => ({
      ...s,
      weights,
      objectiveFocus: body.objectiveFocus,
      presetId,
    }));
    return c.json({ weights, objectiveFocus: body.objectiveFocus, presetId });
  });

  app.put('/prioritization/items/:id/inputs', async (c) => {
    const id = c.req.param('id');
    const body = OverrideRequestSchema.parse(await c.req.json());
    const { context } = await service.item(id);
    const objectiveIds = context.workspace.objectives.map((o) => o.id);
    validateOverride(body.input, body.value, body.objectiveId, objectiveIds);
    const override: PoOverride = {
      input: body.input,
      objectiveId: body.input === 'alignment' ? body.objectiveId : null,
      value: body.value,
      note: body.note,
      at: clock().toISOString(),
    };
    await service.updateState((s) => {
      const record = s.items.find((r) => r.itemId === id) ?? {
        itemId: id,
        proposal: null,
        overrides: [],
      };
      const overrides = [
        ...record.overrides.filter(
          (o) => !(o.input === override.input && o.objectiveId === override.objectiveId),
        ),
        override,
      ];
      return {
        ...s,
        items: [...s.items.filter((r) => r.itemId !== id), { ...record, overrides }],
      };
    });
    return c.json((await service.item(id)).item);
  });

  app.delete('/prioritization/items/:id/inputs/:input', async (c) => {
    const id = c.req.param('id');
    const input = InputKeySchema.parse(c.req.param('input'));
    const objectiveId = ObjectiveIdSchema.nullable().parse(c.req.query('objectiveId') ?? null);
    await service.item(id);
    await service.updateState((s) => ({
      ...s,
      items: s.items.map((r) =>
        r.itemId === id
          ? {
              ...r,
              overrides: r.overrides.filter(
                (o) =>
                  !(
                    o.input === input &&
                    o.objectiveId === (input === 'alignment' ? objectiveId : null)
                  ),
              ),
            }
          : r,
      ),
    }));
    return c.json((await service.item(id)).item);
  });

  app.post('/prioritization/items/:id/score', async (c) => {
    const { item, meta } = await service.score(c.req.param('id'));
    return c.json({ data: item, ai: [meta] });
  });

  // « Tout scorer » : the items given, or every item without an up-to-date proposal.
  app.post('/prioritization/score', async (c) => {
    const body = z
      .object({ itemIds: z.array(z.string().min(1)).max(200).nullable().default(null) })
      .strict()
      .parse(await jsonBody(c));
    const running = jobs().active('arbitrer.score');
    if (running) return c.json({ job: running }, 202);
    const items = await service.items();
    const ids = body.itemIds ?? itemsToScore(items).map((i) => i.id);
    const known = new Set(items.map((i) => i.id));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length > 0) throw badRequest(`Items inconnus : ${unknown.join(', ')}.`);
    const job = jobs().start({
      kind: 'arbitrer.score',
      label: `Scorer ${plural(ids.length, 'item')}`,
      lane: ARBITRER_LANE,
      total: ids.length,
      run: (ctx) => service.scoreItems(ids, ctx),
    });
    return c.json({ job }, 202);
  });

  app.post('/prioritization/snapshots', async (c) => {
    const body = SnapshotRequestSchema.parse(await jsonBody(c));
    const snapshot = await service.snapshot(body);
    return c.json({
      id: snapshot.id,
      takenAt: snapshot.takenAt,
      trigger: snapshot.trigger,
      label: snapshot.label,
    });
  });

  app.get('/prioritization/snapshots/:id', async (c) => {
    const id = z.string().min(1).parse(c.req.param('id'));
    const snapshot = (await service.readState()).snapshots.find((s) => s.id === id);
    if (!snapshot) throw new HTTPException(404, { message: `Photo inconnue : ${id}.` });
    return c.json(snapshot);
  });

  return app;
}
