/**
 * The API of the « Comprendre » block (`/api/comprendre/*`) and the service behind it.
 * The service reads the dataset (`data/demo/`, or the small test dataset), imports the feedbacks,
 * analyzes them, consolidates their requests into needs, and applies the PO's actions on the
 * needs; the long operations run as jobs (`src/server/jobs.ts`). Every write goes through the
 * Store, collection by collection, on the current state (an action of the PO during a job is not
 * lost). Phase 3 composes the same service methods (live arrival → rescoring → diff).
 *
 * Routes (answers validated in the browser by the schemas of `src/core/comprendre.ts`):
 * - `GET  /comprendre/feedbacks`               the inbox (feedback, analysis, needs)
 * - `POST /comprendre/feedbacks/import`        imports the sources (no model call)
 * - `POST /comprendre/feedbacks/paste`         a message pasted by the PO (job)
 * - `POST /comprendre/feedbacks/:id/analyze`   « Réanalyser » one feedback (job)
 * - `POST /comprendre/analyze`                 « Tout analyser » (job: import, analysis, needs, merges)
 * - `POST /comprendre/consolidate`             places the pending requests, proposes merges (job)
 * - `GET  /comprendre/live`, `POST /comprendre/live/next`   « Importer le courrier du jour » (job)
 * - `GET  /comprendre/needs`                   needs with figures and evidence, merge proposals
 * - `PATCH /comprendre/needs/:id`              rename, accept, reject, change the backlog item
 * - `POST /comprendre/needs/:id/merge`         merge into another need
 * - `POST /comprendre/proposals/:id`           accept or dismiss a merge proposal
 */

import type { AiClient } from '@popilot/ai/client.ts';
import {
  type AnalysisOutcome,
  analyzeFeedbacks,
  type ConsolidationTarget,
  consolidateRequests,
  proposeMerges,
  sanitizeDecision,
} from '@popilot/ai/pipelines/comprendre/index.ts';
import { CHANNEL_WORDS } from '@popilot/core/brief/format.ts';
import { FeedbackIdSchema, NeedIdSchema } from '@popilot/core/common.ts';
import {
  type ComprendreState,
  type FeedbackRow,
  type FeedbacksResponse,
  type ImportResult,
  initialComprendreState,
  type LiveStatus,
  type NeedDetail,
  NeedMergeSchema,
  NeedPatchSchema,
  type NeedsResponse,
  PasteFeedbackSchema,
  ProposalDecisionSchema,
} from '@popilot/core/comprendre.ts';
import {
  type Feedback,
  type FeedbackAnalysis,
  feedbackIdOfRequest,
} from '@popilot/core/feedback.ts';
import type { Need } from '@popilot/core/need.ts';
import { needEvidence, requestsById } from '@popilot/core/needs/evidence.ts';
import {
  applyConsolidation,
  changeNeed,
  detachFeedback,
  isActive,
  mergeNeeds,
  NeedOperationError,
  notesAfterMerge,
  pendingRequestIds,
} from '@popilot/core/needs/operations.ts';
import { computeNeedViews, indexNeedContext } from '@popilot/core/needs/stats.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import type { Store } from '@popilot/core/store.ts';
import { buildDataset, type Dataset, type DatasetFiles } from '@popilot/ingest/dataset.ts';
import { feedbackIdAt, sourceKey } from '@popilot/ingest/normalize.ts';
import { normalizePasted } from '@popilot/ingest/paste.ts';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { type JobContext, JobFailure, jobRunnerFor } from '../jobs.ts';

/** Lane of the jobs of the block: they run one after the other. */
export const COMPRENDRE_LANE = 'comprendre';

/**
 * The files of the dataset the state was seeded from (`demo`: `data/demo`; `fixture`: the small
 * test dataset): read from the disk by the V1 (`src/node/dataset.ts`), from the Worker's static
 * files by POpilot.
 */
export type DatasetSource = (source: 'demo' | 'fixture') => Promise<DatasetFiles>;

/** What the service needs. */
export interface ComprendreDeps {
  /** App state. */
  store: Store;
  /** Model layer. */
  ai: AiClient;
  /** Clock. */
  clock?: () => Date;
  /** The dataset's files (needed to import the sources and the live arrivals). */
  datasetFiles?: DatasetSource;
}

/** Options of the service. */
export interface ComprendreOptions {
  /** Feedbacks analyzed at the same time (the model layer limits the calls as well). */
  concurrency?: number;
}

const datasets = new WeakMap<DatasetSource, Map<string, Promise<Dataset>>>();

function readStateOr(state: ComprendreState | undefined): ComprendreState {
  return state ?? initialComprendreState();
}

/** The operations of the block, on the Store. */
export class ComprendreService {
  private readonly store: Store;
  private readonly ai: AiClient;
  private readonly clock: () => Date;
  private readonly options: ComprendreOptions;
  private readonly datasetFiles: DatasetSource | undefined;

  constructor(deps: ComprendreDeps, options: ComprendreOptions = {}) {
    this.store = deps.store;
    this.ai = deps.ai;
    this.clock = deps.clock ?? (() => new Date());
    this.options = options;
    this.datasetFiles = deps.datasetFiles;
  }

  private now(): string {
    return this.clock().toISOString();
  }

  /** The feedbacks of the dataset the state was seeded from (built once per source and process). */
  async dataset(): Promise<Dataset> {
    const files = this.datasetFiles;
    if (!files)
      throw new Error('Jeu de données indisponible : le serveur ne sait pas où lire ses fichiers.');
    const seedSource = (await this.store.info()).seedSource === 'demo' ? 'demo' : 'fixture';
    const workspace = await this.store.get('workspace');
    const key = `${seedSource}|${workspace.demoToday}|${workspace.accounts.length}`;
    let cache = datasets.get(files);
    if (!cache) {
      cache = new Map();
      datasets.set(files, cache);
    }
    let promise = cache.get(key);
    if (!promise) {
      promise = files(seedSource).then((f) => buildDataset(f, workspace));
      cache.set(key, promise);
      promise.catch(() => cache.delete(key));
    }
    return promise;
  }

  private async state(): Promise<ComprendreState> {
    return readStateOr(await this.store.get('comprendre'));
  }

  // ---------- reading ----------

  /** The inbox. */
  async feedbacksView(): Promise<FeedbacksResponse> {
    const [feedbacks, analyses, needs, state, dataset] = await Promise.all([
      this.store.get('feedbacks'),
      this.store.get('analyses'),
      this.store.get('needs'),
      this.state(),
      this.dataset(),
    ]);
    const byFeedback = new Map(analyses.map((a) => [a.feedbackId, a]));
    const needsOf = new Map<string, string[]>();
    for (const need of needs) {
      if (need.status === 'merged') continue;
      for (const requestId of need.requestIds) {
        const id = feedbackIdOfRequest(requestId);
        const list = needsOf.get(id) ?? [];
        if (!list.includes(need.id)) list.push(need.id);
        needsOf.set(id, list);
      }
    }
    const items: FeedbackRow[] = [...feedbacks]
      .sort(
        (a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt) || b.id.localeCompare(a.id),
      )
      .map((feedback) => ({
        feedback,
        analysis: byFeedback.get(feedback.id) ?? null,
        needIds: needsOf.get(feedback.id) ?? [],
      }));
    const imported = new Set(feedbacks.map(sourceKey));
    return {
      items,
      summary: {
        total: feedbacks.length,
        analyzed: feedbacks.filter((f) => byFeedback.has(f.id)).length,
        live: feedbacks.filter((f) => f.live).length,
        pendingRequests: pendingRequestIds(analyses, needs, state.requestNotes).length,
        notImported: dataset.sources.filter((f) => !imported.has(sourceKey(f))).length,
      },
    };
  }

  /** The needs with their figures and evidence. */
  async needsView(): Promise<NeedsResponse> {
    const [workspace, feedbacks, analyses, needs, state] = await Promise.all([
      this.store.get('workspace'),
      this.store.get('feedbacks'),
      this.store.get('analyses'),
      this.store.get('needs'),
      this.state(),
    ]);
    const index = indexNeedContext({ workspace, feedbacks, analyses });
    const requests = requestsById(index);
    const rationale = new Map(state.requestNotes.map((n) => [n.requestId, n.rationale]));
    const rank = (n: Need) => (isActive(n) ? 0 : n.status === 'rejected' ? 1 : 2);
    const views = computeNeedViews(needs, index)
      .map(
        (view): NeedDetail => ({
          ...view,
          evidence: needEvidence(view, index, requests).map((e) => ({
            ...e,
            rationale: rationale.get(e.requestId) ?? null,
          })),
        }),
      )
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          b.stats.feedbackIds.length - a.stats.feedbackIds.length ||
          a.id.localeCompare(b.id),
      );
    const setAside = state.requestNotes
      .filter((n) => n.needId === null)
      .map((n) => ({
        requestId: n.requestId,
        feedbackId: feedbackIdOfRequest(n.requestId),
        statement: requests.get(n.requestId)?.statement ?? n.requestId,
        rationale: n.rationale,
      }));
    return {
      needs: views,
      proposals: [...state.mergeProposals].sort(
        (a, b) =>
          Number(a.status !== 'pending') - Number(b.status !== 'pending') ||
          a.id.localeCompare(b.id),
      ),
      pendingRequests: pendingRequestIds(analyses, needs, state.requestNotes).length,
      setAside,
      lastConsolidatedAt: state.lastConsolidatedAt,
    };
  }

  /** The planned live arrivals and those already imported. */
  async liveStatus(): Promise<LiveStatus> {
    const [dataset, feedbacks] = await Promise.all([this.dataset(), this.store.get('feedbacks')]);
    const byKey = new Map(feedbacks.map((f) => [sourceKey(f), f.id]));
    const items = dataset.live.map((f, i) => ({
      rank: i + 1,
      channel: f.channel,
      sourceId: f.sourceId,
      feedbackId: byKey.get(sourceKey(f)) ?? null,
    }));
    return {
      total: items.length,
      imported: items.filter((i) => i.feedbackId !== null).length,
      items,
    };
  }

  // ---------- import ----------

  /** Adds feedbacks that are not there yet (same source item = same feedback). */
  private async addFeedbacks(incoming: readonly Feedback[]): Promise<Feedback[]> {
    const added: Feedback[] = [];
    await this.store.update('feedbacks', (current) => {
      const known = new Set(current.map(sourceKey));
      const knownIds = new Set(current.map((f) => f.id));
      for (const f of incoming) {
        if (known.has(sourceKey(f)) || knownIds.has(f.id)) continue;
        added.push(f);
      }
      return [...current, ...added];
    });
    return added;
  }

  /** Imports the source items of the dataset (no model call). */
  async importSources(): Promise<ImportResult> {
    const dataset = await this.dataset();
    const added = await this.addFeedbacks(dataset.sources);
    const total = (await this.store.get('feedbacks')).length;
    return {
      imported: added.length,
      alreadyThere: dataset.sources.length - added.length,
      total,
      issues: dataset.issues,
    };
  }

  /** Imports the next `count` live arrivals, in their order. */
  async importNextLive(count = 1): Promise<Feedback[]> {
    const dataset = await this.dataset();
    const feedbacks = await this.store.get('feedbacks');
    const known = new Set(feedbacks.map(sourceKey));
    const next = dataset.live.filter((f) => !known.has(sourceKey(f))).slice(0, Math.max(1, count));
    return this.addFeedbacks(next);
  }

  /** Adds a message pasted by the PO (its id comes after every id of the dataset). */
  async addPasted(message: z.infer<typeof PasteFeedbackSchema>): Promise<Feedback> {
    const [dataset, workspace] = await Promise.all([this.dataset(), this.store.get('workspace')]);
    if (message.accountId && !workspace.accounts.some((a) => a.id === message.accountId))
      throw new HTTPException(400, { message: `Compte inconnu : ${message.accountId}.` });
    let created: Feedback | undefined;
    await this.store.update('feedbacks', (current) => {
      const maxId = Math.max(
        dataset.sources.length + dataset.live.length,
        ...current.map((f) => Number(f.id.slice(3)) || 0),
      );
      const manual = current.filter((f) => f.sourceId.startsWith('manuel-')).length;
      const draft = normalizePasted(
        { text: message.text, channel: message.channel, accountId: message.accountId },
        {
          workspace,
          people: dataset.people,
          sourceId: `manuel-${String(manual + 1).padStart(3, '0')}`,
          now: this.clock(),
        },
      );
      created = { ...draft, id: feedbackIdAt(maxId + 1) } as Feedback;
      return [...current, created];
    });
    if (!created) throw new Error('message non enregistré');
    return created;
  }

  // ---------- analysis ----------

  /** Analyzes feedbacks and stores each analysis as soon as it arrives. */
  async analyze(feedbacks: readonly Feedback[], ctx: JobContext): Promise<AnalysisOutcome[]> {
    const workspace = await this.store.get('workspace');
    const existing = new Set((await this.store.get('analyses')).map((a) => a.feedbackId));
    let done = 0;
    return analyzeFeedbacks(this.ai, workspace, feedbacks, {
      concurrency: this.options.concurrency ?? 4,
      abortSignal: ctx.signal,
      now: this.clock(),
      onOutcome: async (outcome) => {
        done += 1;
        if (outcome.ok) {
          ctx.addCall(outcome.meta);
          await this.saveAnalysis(outcome.analysis, existing.has(outcome.feedbackId));
        } else {
          ctx.log(`${outcome.feedbackId} : ${outcome.message}`, 'warning');
        }
        ctx.advance(1, `Analyse des feedbacks : ${done} sur ${feedbacks.length}`);
      },
    });
  }

  /** Stores an analysis; a feedback analyzed again first loses its old requests in the needs. */
  private async saveAnalysis(analysis: FeedbackAnalysis, replacing: boolean): Promise<void> {
    if (replacing) {
      // Each collection is changed from its current value (analyses run four at a time).
      const at = this.now();
      await this.store.update(
        'needs',
        (needs) => detachFeedback(needs, [], analysis.feedbackId, at).needs,
      );
      await this.store.update('comprendre', (s) => {
        const current = readStateOr(s);
        return {
          ...current,
          requestNotes: detachFeedback([], current.requestNotes, analysis.feedbackId, at).notes,
        };
      });
    }
    await this.store.update('analyses', (all) => [
      ...all.filter((a) => a.feedbackId !== analysis.feedbackId),
      analysis,
    ]);
  }

  /** The Store as the target of a consolidation (decisions applied to the current needs). */
  private target(): ConsolidationTarget {
    return {
      read: async () => {
        const [workspace, feedbacks, analyses, needs, state] = await Promise.all([
          this.store.get('workspace'),
          this.store.get('feedbacks'),
          this.store.get('analyses'),
          this.store.get('needs'),
          this.state(),
        ]);
        return { needs, notes: state.requestNotes, context: { workspace, feedbacks, analyses } };
      },
      apply: async (decision, requestIds, at) => {
        let created: string[] = [];
        let notes: ComprendreState['requestNotes'] = [];
        await this.store.update('needs', (needs) => {
          const { decision: clean } = sanitizeDecision(decision, needs, requestIds);
          const applied = applyConsolidation(needs, [], clean, at);
          created = applied.created;
          notes = applied.notes;
          return applied.needs;
        });
        // The notes of these requests replace their old ones, on the current state.
        const placed = new Set(notes.map((n) => n.requestId));
        await this.store.update('comprendre', (s) => {
          const current = readStateOr(s);
          return {
            ...current,
            requestNotes: [
              ...current.requestNotes.filter((n) => !placed.has(n.requestId)),
              ...notes,
            ],
            lastConsolidatedAt: at,
          };
        });
        return created;
      },
    };
  }

  /** Places the pending requests into needs. */
  async consolidatePending(ctx: JobContext): Promise<{ placed: number; created: string[] }> {
    const [workspace, analyses, needs, state] = await Promise.all([
      this.store.get('workspace'),
      this.store.get('analyses'),
      this.store.get('needs'),
      this.state(),
    ]);
    const pendingIds = new Set(pendingRequestIds(analyses, needs, state.requestNotes));
    if (pendingIds.size === 0) return { placed: 0, created: [] };
    const feedbacks = await this.store.get('feedbacks');
    const date = new Map(feedbacks.map((f) => [f.id, Date.parse(f.receivedAt)]));
    const pending = analyses
      .flatMap((a) => a.requests)
      .filter((r) => pendingIds.has(r.id))
      .sort(
        (a, b) =>
          (date.get(feedbackIdOfRequest(a.id)) ?? 0) - (date.get(feedbackIdOfRequest(b.id)) ?? 0) ||
          a.id.localeCompare(b.id),
      );
    const result = await consolidateRequests(this.ai, workspace, this.target(), pending, {
      abortSignal: ctx.signal,
      now: this.clock,
      onBatch: ({ done, total, meta, created, dropped }) => {
        ctx.addCall(meta);
        ctx.advance(1, `Regroupement en besoins : ${plural(done, 'demande')} sur ${total}`);
        if (created.length > 0) ctx.log(`Nouveaux besoins : ${created.join(', ')}`);
        for (const message of dropped) ctx.log(message, 'warning');
      },
    });
    return { placed: result.placed, created: result.created };
  }

  /** Re-reads the needs and stores the merges the model proposes. */
  async proposeMergesNow(ctx: JobContext): Promise<number> {
    const [workspace, feedbacks, analyses, needs, state] = await Promise.all([
      this.store.get('workspace'),
      this.store.get('feedbacks'),
      this.store.get('analyses'),
      this.store.get('needs'),
      this.state(),
    ]);
    const context = { workspace, feedbacks, analyses };
    const views = computeNeedViews(needs, context);
    ctx.step('Relecture des besoins : fusions possibles');
    const { proposals, meta } = await proposeMerges(
      this.ai,
      workspace,
      views,
      context,
      state.mergeProposals,
      { now: this.clock(), abortSignal: ctx.signal },
    );
    if (meta) ctx.addCall(meta);
    if (proposals.length > 0) {
      await this.store.update('comprendre', (s) => {
        const current = readStateOr(s);
        return { ...current, mergeProposals: [...current.mergeProposals, ...proposals] };
      });
      ctx.log(
        `${proposals.length > 1 ? `${proposals.length} fusions proposées` : '1 fusion proposée'}, à valider dans « Besoins ».`,
      );
    }
    ctx.advance(1);
    return proposals.length;
  }

  /** Number of consolidation calls for `n` pending requests (for the progress bar). */
  private async consolidationSteps(extraRequests = 0): Promise<number> {
    const [analyses, needs, state] = await Promise.all([
      this.store.get('analyses'),
      this.store.get('needs'),
      this.state(),
    ]);
    const pending = pendingRequestIds(analyses, needs, state.requestNotes).length + extraRequests;
    return Math.ceil(pending / 30);
  }

  // ---------- jobs ----------

  /** « Tout analyser » : import, analysis of what is missing (or all), needs, merges. */
  async runAnalyzeAll(ctx: JobContext, options: { force?: boolean } = {}) {
    ctx.step('Import des sources');
    const imported = await this.importSources();
    if (imported.imported > 0)
      ctx.log(`${plural(imported.imported, 'feedback importé', 'feedbacks importés')}.`);
    for (const issue of imported.issues) ctx.log(issue, 'warning');
    const [feedbacks, analyses] = await Promise.all([
      this.store.get('feedbacks'),
      this.store.get('analyses'),
    ]);
    const done = new Set(analyses.map((a) => a.feedbackId));
    const todo = options.force ? feedbacks : feedbacks.filter((f) => !done.has(f.id));
    ctx.setTotal(todo.length + Math.ceil((todo.length * 1.1) / 30) + 1);
    const outcomes = todo.length > 0 ? await this.analyze(todo, ctx) : [];
    if (ctx.signal.aborted) return this.summary(outcomes, 0, [], 0);
    ctx.setTotal(todo.length + (await this.consolidationSteps()) + 1);
    const consolidated = await this.consolidatePending(ctx);
    if (ctx.signal.aborted)
      return this.summary(outcomes, consolidated.placed, consolidated.created, 0);
    // Nothing new: the needs were already read again after the last change (idempotent).
    const changed = outcomes.length > 0 || consolidated.placed > 0;
    const proposals = changed ? await this.proposeMergesNow(ctx) : 0;
    if (!changed) ctx.advance(1, 'Rien de nouveau à analyser');
    return this.summary(outcomes, consolidated.placed, consolidated.created, proposals);
  }

  /** Places the pending requests, then proposes merges. */
  async runConsolidate(ctx: JobContext) {
    ctx.setTotal((await this.consolidationSteps()) + 1);
    const consolidated = await this.consolidatePending(ctx);
    const proposals = ctx.signal.aborted ? 0 : await this.proposeMergesNow(ctx);
    return this.summary([], consolidated.placed, consolidated.created, proposals);
  }

  /** « Importer le courrier du jour » : the next live arrival(s), analyzed and placed. */
  async runLive(ctx: JobContext, count = 1) {
    ctx.step('Arrivée du courrier');
    const added = await this.importNextLive(count);
    if (added.length === 0) {
      ctx.log('Toutes les arrivées prévues pour la démo sont déjà importées.');
      return { ...this.summary([], 0, [], 0), feedbackIds: [] as string[] };
    }
    ctx.log(
      `${added.length > 1 ? 'Arrivés' : 'Arrivé'} : ${added.map((f) => `${f.id} (${CHANNEL_WORDS[f.channel][0]})`).join(', ')}`,
    );
    ctx.setTotal(added.length + 1);
    const outcomes = await this.analyze(added, ctx);
    const consolidated = ctx.signal.aborted
      ? { placed: 0, created: [] as string[] }
      : await this.consolidatePending(ctx);
    return {
      ...this.summary(outcomes, consolidated.placed, consolidated.created, 0),
      feedbackIds: added.map((f) => f.id),
    };
  }

  /**
   * A pasted message: stored, analyzed, placed. When its analysis fails, the job fails too, with
   * the reason in words (the message stays stored, to be analyzed again from its sheet).
   */
  async runPaste(ctx: JobContext, message: z.infer<typeof PasteFeedbackSchema>) {
    const feedback = await this.addPasted(message);
    ctx.log(`Message enregistré : ${feedback.id}.`);
    ctx.setTotal(2);
    const outcomes = await this.analyze([feedback], ctx);
    const failure = outcomes.find((o) => !o.ok);
    if (failure && !failure.ok && !ctx.signal.aborted) {
      const reason = failure.message.trim().replace(/([^.!?…])$/, '$1.');
      throw new JobFailure(
        'analysis_failed',
        `${reason} Le message est gardé (${feedback.id}) : vous pourrez l’analyser depuis sa fiche.`,
      );
    }
    const consolidated = ctx.signal.aborted
      ? { placed: 0, created: [] as string[] }
      : await this.consolidatePending(ctx);
    return {
      ...this.summary(outcomes, consolidated.placed, consolidated.created, 0),
      feedbackIds: [feedback.id],
    };
  }

  /** « Réanalyser » one feedback, then place its new requests. */
  async runReanalyze(ctx: JobContext, feedbackId: string) {
    const feedback = (await this.store.get('feedbacks')).find((f) => f.id === feedbackId);
    if (!feedback)
      throw new HTTPException(404, { message: `Feedback introuvable : ${feedbackId}.` });
    ctx.setTotal(2);
    const outcomes = await this.analyze([feedback], ctx);
    const consolidated = ctx.signal.aborted
      ? { placed: 0, created: [] as string[] }
      : await this.consolidatePending(ctx);
    return {
      ...this.summary(outcomes, consolidated.placed, consolidated.created, 0),
      feedbackIds: [feedbackId],
    };
  }

  private summary(
    outcomes: readonly AnalysisOutcome[],
    placed: number,
    created: readonly string[],
    proposals: number,
  ) {
    return {
      analyzed: outcomes.filter((o) => o.ok).length,
      failed: outcomes.filter((o) => !o.ok).map((o) => o.feedbackId),
      placed,
      createdNeeds: [...created],
      proposals,
    };
  }

  // ---------- actions of the PO ----------

  private async detail(id: string): Promise<NeedDetail> {
    const view = (await this.needsView()).needs.find((n) => n.id === id);
    if (!view) throw new HTTPException(404, { message: `Besoin introuvable : ${id}.` });
    return view;
  }

  /** Renames, accepts, rejects a need, or changes its backlog item. */
  async patchNeed(id: string, patch: z.infer<typeof NeedPatchSchema>): Promise<NeedDetail> {
    const workspace = await this.store.get('workspace');
    const backlog = new Set(workspace.backlog.map((b) => b.id));
    await this.store.update('needs', (needs) => {
      try {
        return changeNeed(needs, id, patch, this.now(), backlog);
      } catch (error) {
        throw operationError(error);
      }
    });
    return this.detail(id);
  }

  /** Merges a need into another (the PO's action). */
  async mergeNeed(sourceId: string, targetId: string): Promise<NeedDetail> {
    const at = this.now();
    let moved: string[] = [];
    await this.store.update('needs', (needs) => {
      moved = needs.find((n) => n.id === sourceId)?.requestIds ?? [];
      try {
        return mergeNeeds(needs, sourceId, targetId, at);
      } catch (error) {
        throw operationError(error);
      }
    });
    await this.store.update('comprendre', (s) => {
      const current = readStateOr(s);
      return {
        ...current,
        requestNotes: notesAfterMerge(current.requestNotes, moved, sourceId, targetId, at),
        // A pending proposal about the merged need no longer holds.
        mergeProposals: current.mergeProposals.map((p) =>
          p.status === 'pending' && [p.targetNeedId, ...p.sourceNeedIds].includes(sourceId)
            ? { ...p, status: 'dismissed' as const, decidedAt: at }
            : p,
        ),
      };
    });
    return this.detail(targetId);
  }

  /** Accepts (merges) or dismisses a merge proposal. */
  async decideProposal(id: string, action: 'accept' | 'dismiss'): Promise<NeedsResponse> {
    const state = await this.state();
    const proposal = state.mergeProposals.find((p) => p.id === id);
    if (!proposal) throw new HTTPException(404, { message: `Proposition introuvable : ${id}.` });
    if (proposal.status !== 'pending')
      throw new HTTPException(409, { message: `La proposition ${id} a déjà été traitée.` });
    if (action === 'accept') {
      for (const source of proposal.sourceNeedIds)
        await this.mergeNeed(source, proposal.targetNeedId);
    }
    const at = this.now();
    await this.store.update('comprendre', (s) => {
      const current = readStateOr(s);
      return {
        ...current,
        mergeProposals: current.mergeProposals.map((p) =>
          p.id === id
            ? {
                ...p,
                status: action === 'accept' ? ('accepted' as const) : ('dismissed' as const),
                decidedAt: at,
              }
            : p,
        ),
      };
    });
    return this.needsView();
  }
}

/** A need operation that does not make sense becomes a 400 with its French message. */
function operationError(error: unknown): unknown {
  if (error instanceof NeedOperationError) {
    const notFound = error.message.startsWith('Besoin introuvable');
    return new HTTPException(notFound ? 404 : 400, { message: error.message });
  }
  return error;
}

async function body<T>(c: { req: { json(): Promise<unknown> } }, schema: z.ZodType<T>): Promise<T> {
  let value: unknown;
  try {
    value = await c.req.json();
  } catch {
    value = {};
  }
  return schema.parse(value);
}

/** The routes of the block, mounted under `/api`. */
export function comprendreRoutes(deps: ComprendreDeps, options: ComprendreOptions = {}): Hono {
  const app = new Hono();
  const service = new ComprendreService(deps, options);
  const jobs = () => jobRunnerFor(deps.store);
  const startJob = <T>(kind: string, label: string, run: (ctx: JobContext) => Promise<T>) => {
    const running = jobs().active(kind);
    if (running) return running;
    return jobs().start({ kind, label, lane: COMPRENDRE_LANE, run });
  };

  app.get('/comprendre/feedbacks', async (c) => c.json(await service.feedbacksView()));
  app.post('/comprendre/feedbacks/import', async (c) => c.json(await service.importSources()));
  app.post('/comprendre/feedbacks/paste', async (c) => {
    const message = await body(c, PasteFeedbackSchema);
    const job = jobs().start({
      kind: 'comprendre.paste',
      label: 'Analyse du message collé',
      lane: COMPRENDRE_LANE,
      run: (ctx) => service.runPaste(ctx, message),
    });
    return c.json({ job }, 202);
  });
  app.post('/comprendre/feedbacks/:id/analyze', async (c) => {
    const id = FeedbackIdSchema.parse(c.req.param('id'));
    const job = jobs().start({
      kind: 'comprendre.reanalyze',
      label: `Nouvelle analyse de ${id}`,
      lane: COMPRENDRE_LANE,
      run: (ctx) => service.runReanalyze(ctx, id),
    });
    return c.json({ job }, 202);
  });
  app.post('/comprendre/analyze', async (c) => {
    const { force } = await body(c, z.object({ force: z.boolean().default(false) }).strict());
    const job = startJob(
      'comprendre.analyze',
      force ? 'Nouvelle analyse de tous les feedbacks' : 'Analyse des feedbacks',
      (ctx) => service.runAnalyzeAll(ctx, { force }),
    );
    return c.json({ job }, 202);
  });
  app.post('/comprendre/consolidate', async (c) => {
    const job = startJob('comprendre.consolidate', 'Regroupement des demandes en besoins', (ctx) =>
      service.runConsolidate(ctx),
    );
    return c.json({ job }, 202);
  });
  app.get('/comprendre/live', async (c) => c.json(await service.liveStatus()));
  app.post('/comprendre/live/next', async (c) => {
    const { count } = await body(
      c,
      z.object({ count: z.number().int().min(1).max(10).default(1) }).strict(),
    );
    const job = startJob('comprendre.live', 'Courrier du jour', (ctx) =>
      service.runLive(ctx, count),
    );
    return c.json({ job }, 202);
  });
  app.get('/comprendre/needs', async (c) => c.json(await service.needsView()));
  app.patch('/comprendre/needs/:id', async (c) => {
    const id = NeedIdSchema.parse(c.req.param('id'));
    return c.json(await service.patchNeed(id, await body(c, NeedPatchSchema)));
  });
  app.post('/comprendre/needs/:id/merge', async (c) => {
    const id = NeedIdSchema.parse(c.req.param('id'));
    const { intoId } = await body(c, NeedMergeSchema);
    return c.json(await service.mergeNeed(id, intoId));
  });
  app.post('/comprendre/proposals/:id', async (c) => {
    const { action } = await body(c, ProposalDecisionSchema);
    return c.json(await service.decideProposal(c.req.param('id'), action));
  });
  return app;
}
