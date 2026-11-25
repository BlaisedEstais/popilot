/**
 * `consolidate_needs` (Claude Opus 5.5): the new requests are compared with the needs already
 * known (in full in the context while the list stays short; beyond a few hundred needs, a
 * similarity pre-filter would come first, an evolution written in the architecture) and each one
 * is attached to a need, starts a new need (attached to the backlog when it is the same subject),
 * or is set aside, always with a justification. Requests go in batches, oldest first, each batch
 * seeing the needs created by the previous ones. A second pass re-reads all the needs and
 * proposes merges, which the PO accepts or dismisses.
 * The code checks every decision (known request, known need, nothing placed twice or forgotten,
 * backlog item and area that exist); one repair round is asked, then an invalid decision is
 * dropped and its request waits for the next consolidation, rather than failing the batch.
 */

import type { AiCallMeta } from '@popilot/core/api.ts';
import type { MergeProposal, RequestNote } from '@popilot/core/comprendre.ts';
import type { ExtractedRequest } from '@popilot/core/feedback.ts';
import type { Need, NeedView } from '@popilot/core/need.ts';
import { parisDayOf } from '@popilot/core/needs/dates.ts';
import { needEvidence, requestsById } from '@popilot/core/needs/evidence.ts';
import {
  type AssignmentDraft,
  applyConsolidation,
  type ConsolidationDecision,
  consolidationProblems,
  isActive,
  nextProposalId,
} from '@popilot/core/needs/operations.ts';
import { indexNeedContext, type NeedContext } from '@popilot/core/needs/stats.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { z } from 'zod';
import type { AiClient } from '../../client.ts';
import type { Effort } from '../../config.ts';
import { untrusted } from '../../prompt.ts';
import { consolidationInstructions, mergeInstructions } from './prompts.ts';

/** Requests per call: enough to see families of requests, small enough for a quick answer. */
export const CONSOLIDATION_BATCH = 30;

/** Examples of quotes shown for each known need. */
const EXAMPLES_PER_NEED = 3;

/** The schema given to the model for one batch. */
export function consolidationSchema(workspace: Workspace, requestIds: readonly string[]) {
  const areaIds = workspace.product.areas.map((a) => a.id) as [string, ...string[]];
  const backlogIds = workspace.backlog.map((b) => b.id) as [string, ...string[]];
  return z.object({
    newNeeds: z
      .array(
        z.object({
          key: z.string().min(1).describe('Clé provisoire : nouveau-1, nouveau-2…'),
          label: z.string().min(1).describe('Nom court du besoin (8 mots au plus), en français.'),
          description: z
            .string()
            .min(1)
            .describe('Deux ou trois phrases : le problème, qui le vit, ce qui est demandé.'),
          area: z.enum(areaIds).describe('Zone produit principale.'),
          backlogId: z
            .enum(backlogIds)
            .nullable()
            .describe('Item du backlog qui répond à ce besoin, ou null si aucun (nouveau besoin).'),
          backlogRationale: z
            .string()
            .min(1)
            .describe('Pourquoi cet item (et ce qu’il ne couvre pas), ou pourquoi aucun.'),
        }),
      )
      .describe(
        'Les besoins à créer (liste vide si toutes les demandes vont à des besoins connus).',
      ),
    assignments: z
      .array(
        z.object({
          requestId: z
            .enum(requestIds as [string, ...string[]])
            .describe('Identifiant de la demande.'),
          decision: z
            .enum(['existing', 'new', 'ignore'])
            .describe(
              'existing : besoin connu ; new : besoin créé ici ; ignore : pas un besoin produit.',
            ),
          needRef: z
            .string()
            .nullable()
            .describe(
              'Identifiant du besoin connu (N-007) ou clé du nouveau besoin (nouveau-1) ; null pour ignore.',
            ),
          rationale: z.string().min(1).describe('Une phrase courte : pourquoi.'),
        }),
      )
      .describe('Une décision par demande reçue, aucune oubliée.'),
  });
}

/** The schema of the merge pass. */
export function mergeSchema(needIds: readonly string[]) {
  const ids = needIds as [string, ...string[]];
  return z.object({
    merges: z
      .array(
        z.object({
          targetNeedId: z.enum(ids).describe('Le besoin qui reste.'),
          sourceNeedIds: z.array(z.enum(ids)).describe('Les besoins qui y seraient fusionnés.'),
          rationale: z.string().min(1).describe('Une phrase : le problème commun.'),
        }),
      )
      .describe('Fusions proposées ; liste vide si rien n’est à fusionner.'),
  });
}

function needLine(need: Need, examples: string[]): string {
  const status =
    need.status === 'rejected' ? ' [rejeté par le PO : ne pas y rattacher de vraie demande]' : '';
  const backlog = need.backlogId ? `backlog ${need.backlogId}` : 'nouveau (pas dans le backlog)';
  const quotes =
    examples.length > 0 ? ` Exemples : ${examples.map((q) => `« ${q} »`).join(' ; ')}` : '';
  return `- ${need.id} [${need.area}] ${need.label}${status} : ${need.description} (${backlog}, ${need.requestIds.length} demande(s)).${quotes}`;
}

function backlogLines(workspace: Workspace): string {
  return workspace.backlog
    .map(
      (b) =>
        `- ${b.id} [${b.area}] ${b.title} (${b.type}, ${b.status}${b.storyPoints ? `, ${b.storyPoints} pts` : ''})${b.description ? ` : ${b.description}` : ''}`,
    )
    .join('\n');
}

/** The user turn of one batch. */
export function consolidationPrompt(
  workspace: Workspace,
  needs: readonly Need[],
  context: NeedContext,
  batch: readonly ExtractedRequest[],
): string {
  const index = indexNeedContext(context);
  const requests = requestsById(index);
  const known = needs.filter((n) => isActive(n) || n.status === 'rejected');
  const needText =
    known.length === 0
      ? '(aucun besoin pour l’instant : tu crées les premiers)'
      : known
          .map((n) =>
            needLine(
              n,
              needEvidence(n, index, requests)
                .slice(-EXAMPLES_PER_NEED)
                .map((e) => e.quote.slice(0, 200)),
            ),
          )
          .join('\n');
  const requestText = batch
    .map((r) => {
      const feedbackId = r.id.slice(0, r.id.indexOf(':'));
      const feedback = index.feedbacks.get(feedbackId);
      const analysis = index.analyses.get(feedbackId);
      return untrusted(
        {
          id: r.id,
          canal: feedback?.channel ?? 'inconnu',
          date: feedback ? parisDayOf(feedback.receivedAt) : 'inconnue',
          zones: analysis?.areas.join(' ') ?? '',
          type: analysis?.type ?? '',
          ...(feedback?.channel === 'ticket' ? { statut: feedback.meta.status } : {}),
        },
        `Énoncé : ${r.statement}\nCitation : ${r.quote}`,
      );
    })
    .join('\n');
  return `## Besoins connus\n${needText}\n\n## Backlog de l’équipe\n${backlogLines(workspace)}\n\n## Demandes à placer (${batch.length})\n${requestText}`;
}

/** Keeps the valid decisions of a draft; returns the invalid ones as messages. */
export function sanitizeDecision(
  draft: ConsolidationDecision,
  needs: readonly Need[],
  requestIds: readonly string[],
): { decision: ConsolidationDecision; dropped: string[] } {
  const dropped: string[] = [];
  const keys = new Set<string>();
  const newNeeds = draft.newNeeds.filter((n) => {
    if (keys.has(n.key) || needs.some((x) => x.id === n.key)) {
      dropped.push(`nouveau besoin « ${n.label} » ignoré : clé ${n.key} en double`);
      return false;
    }
    keys.add(n.key);
    return true;
  });
  const known = new Map(needs.map((n) => [n.id, n]));
  const expected = new Set(requestIds);
  const seen = new Set<string>();
  const assignments: AssignmentDraft[] = [];
  for (const a of draft.assignments) {
    const ok =
      expected.has(a.requestId) &&
      !seen.has(a.requestId) &&
      (a.decision === 'ignore'
        ? true
        : a.decision === 'new'
          ? a.needRef !== null && keys.has(a.needRef)
          : a.needRef !== null &&
            known.get(a.needRef)?.status !== 'merged' &&
            known.has(a.needRef));
    if (!ok) {
      dropped.push(
        `${a.requestId} : décision « ${a.decision} ${a.needRef ?? ''} » invalide, laissée en attente`,
      );
      continue;
    }
    seen.add(a.requestId);
    assignments.push({ ...a, needRef: a.decision === 'ignore' ? null : a.needRef });
  }
  const used = new Set(assignments.filter((a) => a.decision === 'new').map((a) => a.needRef));
  return { decision: { newNeeds: newNeeds.filter((n) => used.has(n.key)), assignments }, dropped };
}

/** Where a consolidation reads the needs and writes its decisions (the Store, or memory). */
export interface ConsolidationTarget {
  /** The current needs and notes, and what the needs are computed from (read before each batch). */
  read(): Promise<{ needs: readonly Need[]; notes: readonly RequestNote[]; context: NeedContext }>;
  /** Applies a checked decision to the current needs and notes; returns the ids created. */
  apply(
    decision: ConsolidationDecision,
    requestIds: readonly string[],
    at: string,
  ): Promise<string[]>;
}

/** A target in memory (evals, tests). */
export function memoryTarget(initial: {
  needs: readonly Need[];
  notes: readonly RequestNote[];
  context: NeedContext;
}): ConsolidationTarget & { needs: Need[]; notes: RequestNote[] } {
  const target = {
    needs: [...initial.needs],
    notes: [...initial.notes],
    async read() {
      return { needs: target.needs, notes: target.notes, context: initial.context };
    },
    async apply(decision: ConsolidationDecision, requestIds: readonly string[], at: string) {
      const { decision: clean } = sanitizeDecision(decision, target.needs, requestIds);
      const applied = applyConsolidation(target.needs, target.notes, clean, at);
      target.needs = applied.needs;
      target.notes = applied.notes;
      return applied.created;
    },
  };
  return target;
}

/** Options of a consolidation. */
export interface ConsolidateOptions {
  /** Another model than the task's (evals). */
  model?: string;
  /** Another effort. */
  effort?: Effort;
  /** Requests per call. */
  batchSize?: number;
  /** Time of the changes. */
  now?: () => Date;
  /** Cancels the rest. */
  abortSignal?: AbortSignal;
  /** Called after each batch. */
  onBatch?: (info: {
    done: number;
    total: number;
    meta: AiCallMeta;
    created: string[];
    dropped: string[];
  }) => void | Promise<void>;
}

/** The result of a consolidation. */
export interface ConsolidationResult {
  /** Needs created. */
  created: string[];
  /** Requests placed (attached or set aside). */
  placed: number;
  /** Decisions dropped by the checks (their requests wait). */
  dropped: string[];
  /** Model calls. */
  calls: AiCallMeta[];
}

/** Places the pending requests into needs, batch after batch. */
export async function consolidateRequests(
  ai: AiClient,
  workspace: Workspace,
  target: ConsolidationTarget,
  pending: readonly ExtractedRequest[],
  options: ConsolidateOptions = {},
): Promise<ConsolidationResult> {
  const size = options.batchSize ?? CONSOLIDATION_BATCH;
  const now = options.now ?? (() => new Date());
  const created: string[] = [];
  const dropped: string[] = [];
  const calls: AiCallMeta[] = [];
  let placed = 0;
  for (let start = 0; start < pending.length; start += size) {
    if (options.abortSignal?.aborted) break;
    const batch = pending.slice(start, start + size);
    const ids = batch.map((r) => r.id);
    const { needs, context } = await target.read();
    let checked = false;
    const { output, meta } = await ai.runTask({
      task: 'consolidate_needs',
      instructions: consolidationInstructions(workspace),
      prompt: consolidationPrompt(workspace, needs, context, batch),
      schema: consolidationSchema(workspace, ids),
      check: (draft) => {
        if (checked) return [];
        checked = true;
        return consolidationProblems(draft, needs, ids);
      },
      ...(options.model ? { model: options.model } : {}),
      ...(options.effort ? { effort: options.effort } : {}),
      ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
    });
    calls.push(meta);
    const { decision, dropped: lost } = sanitizeDecision(output, needs, ids);
    const made = await target.apply(decision, ids, now().toISOString());
    created.push(...made);
    dropped.push(...lost);
    placed += decision.assignments.length;
    await options.onBatch?.({
      done: Math.min(start + size, pending.length),
      total: pending.length,
      meta,
      created: made,
      dropped: lost,
    });
  }
  return { created, placed, dropped, calls };
}

/** The user turn of the merge pass. */
export function mergePrompt(views: readonly NeedView[], context: NeedContext): string {
  const index = indexNeedContext(context);
  const requests = requestsById(index);
  const lines = views.map((v) => {
    const quotes = needEvidence(v, index, requests)
      .slice(-EXAMPLES_PER_NEED)
      .map((e) => `« ${e.quote.slice(0, 200)} »`)
      .join(' ; ');
    return untrusted(
      {
        id: v.id,
        zone: v.area,
        backlog: v.backlogId ?? 'nouveau',
        occurrences: String(v.stats.feedbackIds.length),
      },
      `${v.label} : ${v.description}${quotes ? `\nExemples : ${quotes}` : ''}`,
    );
  });
  return `## Besoins (${views.length})\n${lines.join('\n')}`;
}

/** Checks a merge draft: known ids, a target that is not its own source, each need once. */
export function mergeProblems(
  merges: ReadonlyArray<{ targetNeedId: string; sourceNeedIds: readonly string[] }>,
  needIds: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];
  const used = new Set<string>();
  for (const m of merges) {
    const all = [m.targetNeedId, ...m.sourceNeedIds];
    if (m.sourceNeedIds.length === 0)
      problems.push(`fusion vers ${m.targetNeedId} sans besoin source`);
    if (m.sourceNeedIds.includes(m.targetNeedId))
      problems.push(`${m.targetNeedId} ne peut pas être fusionné dans lui-même`);
    for (const id of all) {
      if (!needIds.has(id)) problems.push(`besoin inconnu : ${id}`);
      if (used.has(id)) problems.push(`${id} apparaît dans deux fusions`);
      used.add(id);
    }
  }
  return problems;
}

/**
 * Re-reads the active needs and proposes merges (never applies them). Proposals the PO already
 * dismissed for the same needs are not proposed again.
 */
export async function proposeMerges(
  ai: AiClient,
  workspace: Workspace,
  views: readonly NeedView[],
  context: NeedContext,
  existing: readonly MergeProposal[],
  options: { model?: string; effort?: Effort; now?: Date; abortSignal?: AbortSignal } = {},
): Promise<{ proposals: MergeProposal[]; meta: AiCallMeta | null }> {
  const active = views.filter((v) => isActive(v));
  if (active.length < 2) return { proposals: [], meta: null };
  const ids = active.map((v) => v.id);
  const known = new Set(ids);
  let checked = false;
  const { output, meta } = await ai.runTask({
    task: 'consolidate_needs',
    instructions: mergeInstructions(workspace),
    prompt: mergePrompt(active, context),
    schema: mergeSchema(ids),
    check: (draft) => {
      if (checked) return [];
      checked = true;
      return mergeProblems(draft.merges, known);
    },
    ...(options.model ? { model: options.model } : {}),
    ...(options.effort ? { effort: options.effort } : {}),
    ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
  });
  const keyOf = (target: string, sources: readonly string[]) =>
    [target, ...[...sources].sort()].join('+');
  const decided = new Set(
    existing
      .filter((p) => p.status !== 'pending')
      .map((p) => keyOf(p.targetNeedId, p.sourceNeedIds)),
  );
  const pendingKeys = new Set(
    existing
      .filter((p) => p.status === 'pending')
      .map((p) => keyOf(p.targetNeedId, p.sourceNeedIds)),
  );
  const proposals: MergeProposal[] = [];
  const at = (options.now ?? new Date()).toISOString();
  const valid = output.merges.filter((m) => mergeProblems([m], known).length === 0);
  const used = new Set<string>();
  for (const m of valid) {
    const sources = [...new Set(m.sourceNeedIds)].filter((id) => id !== m.targetNeedId);
    const all = [m.targetNeedId, ...sources];
    if (sources.length === 0 || all.some((id) => used.has(id))) continue;
    const key = keyOf(m.targetNeedId, sources);
    if (decided.has(key) || pendingKeys.has(key)) continue;
    for (const id of all) used.add(id);
    proposals.push({
      id: nextProposalId([...existing, ...proposals]),
      targetNeedId: m.targetNeedId,
      sourceNeedIds: sources,
      rationale: m.rationale.trim(),
      status: 'pending',
      createdAt: at,
      decidedAt: null,
    });
  }
  return { proposals, meta };
}
