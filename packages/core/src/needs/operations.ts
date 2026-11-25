/**
 * What can happen to the needs, as pure functions: a consolidation attaches requests (to an
 * existing need, to a new one, or sets them aside), the PO renames, accepts, rejects, merges,
 * changes the backlog item; a re-analysis detaches the old requests of a feedback.
 * Each returns new arrays (nothing is mutated) and throws a `NeedOperationError` in French when the
 * action does not make sense.
 */
import type { MergeProposal, RequestDecision, RequestNote } from '../comprendre.ts';
import { type FeedbackAnalysis, feedbackIdOfRequest } from '../feedback.ts';
import type { Need, NeedStatus } from '../need.ts';

/** An action on the needs that does not make sense, with a French message for the PO. */
export class NeedOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NeedOperationError';
  }
}

/** Needs the consolidation may still attach requests to (proposed or accepted). */
export function isActive(need: Pick<Need, 'status'>): boolean {
  return need.status === 'proposed' || need.status === 'accepted';
}

/** The next free need id (`N-001`, `N-002`…). */
export function nextNeedId(needs: readonly Pick<Need, 'id'>[], offset = 0): string {
  const max = needs.reduce((m, n) => Math.max(m, Number(n.id.slice(2)) || 0), 0);
  return `N-${String(max + 1 + offset).padStart(3, '0')}`;
}

/** The next free proposal id (`M-001`…). */
export function nextProposalId(proposals: readonly Pick<MergeProposal, 'id'>[]): string {
  const max = proposals.reduce((m, p) => Math.max(m, Number(p.id.slice(2)) || 0), 0);
  return `M-${String(max + 1).padStart(3, '0')}`;
}

/** Requests that already have a place: in a need (any status), or set aside by a note. */
export function placedRequestIds(
  needs: readonly Need[],
  notes: readonly RequestNote[],
): Set<string> {
  const placed = new Set<string>();
  for (const need of needs) for (const id of need.requestIds) placed.add(id);
  for (const note of notes) if (note.needId === null) placed.add(note.requestId);
  return placed;
}

/** Requests of the analyses that still wait for the consolidation, oldest feedback first. */
export function pendingRequestIds(
  analyses: readonly FeedbackAnalysis[],
  needs: readonly Need[],
  notes: readonly RequestNote[],
): string[] {
  const placed = placedRequestIds(needs, notes);
  return analyses.flatMap((a) => a.requests.map((r) => r.id)).filter((id) => !placed.has(id));
}

/** A need the consolidation creates. */
export interface NewNeedDraft {
  /** Temporary key the assignments refer to (`nouveau-1`). */
  key: string;
  /** Name. */
  label: string;
  /** Description. */
  description: string;
  /** Main area. */
  area: string;
  /** Backlog item, or null for a new need. */
  backlogId: string | null;
  /** Why this backlog item, or why it is new. */
  backlogRationale: string;
}

/** Where the consolidation puts one request. */
export interface AssignmentDraft {
  /** Request. */
  requestId: string;
  /** Existing need, new need, or set aside. */
  decision: 'existing' | 'new' | 'ignore';
  /** Existing need id, or the key of a new need; null when set aside. */
  needRef: string | null;
  /** Why, in French. */
  rationale: string;
}

/** What one consolidation decided. */
export interface ConsolidationDecision {
  /** Needs to create. */
  newNeeds: readonly NewNeedDraft[];
  /** One entry per request. */
  assignments: readonly AssignmentDraft[];
}

/**
 * The problems of a consolidation decision against the current needs, in French (empty when it
 * can be applied): unknown request, request placed twice, unknown need, new need never used…
 */
export function consolidationProblems(
  decision: ConsolidationDecision,
  needs: readonly Need[],
  expectedRequestIds: readonly string[],
): string[] {
  const problems: string[] = [];
  const known = new Map(needs.map((n) => [n.id, n]));
  const keys = new Set(decision.newNeeds.map((n) => n.key));
  if (keys.size !== decision.newNeeds.length)
    problems.push('deux nouveaux besoins ont la même clé');
  for (const key of keys) {
    if (known.has(key)) problems.push(`la clé « ${key} » est déjà l’identifiant d’un besoin`);
  }
  const expected = new Set(expectedRequestIds);
  const seen = new Set<string>();
  for (const a of decision.assignments) {
    if (!expected.has(a.requestId)) problems.push(`demande inconnue : ${a.requestId}`);
    if (seen.has(a.requestId)) problems.push(`la demande ${a.requestId} est placée deux fois`);
    seen.add(a.requestId);
    if (a.decision === 'existing') {
      const need = a.needRef === null ? undefined : known.get(a.needRef);
      if (!need) problems.push(`${a.requestId} : besoin existant inconnu « ${a.needRef ?? ''} »`);
      else if (need.status === 'merged')
        problems.push(`${a.requestId} : ${need.id} a été fusionné dans ${need.mergedInto ?? '?'}`);
    } else if (a.decision === 'new') {
      if (a.needRef === null || !keys.has(a.needRef))
        problems.push(`${a.requestId} : nouveau besoin inconnu « ${a.needRef ?? ''} »`);
    } else if (a.needRef !== null) {
      problems.push(`${a.requestId} : une demande écartée ne se rattache à aucun besoin`);
    }
  }
  for (const id of expected) {
    if (!seen.has(id)) problems.push(`la demande ${id} n’est placée nulle part`);
  }
  const used = new Set(
    decision.assignments.filter((a) => a.decision === 'new').map((a) => a.needRef),
  );
  for (const key of keys) {
    if (!used.has(key)) problems.push(`le nouveau besoin « ${key} » n’a aucune demande`);
  }
  return problems;
}

/** Applies a consolidation decision (checked first with `consolidationProblems`). */
export function applyConsolidation(
  needs: readonly Need[],
  notes: readonly RequestNote[],
  decision: ConsolidationDecision,
  now: string,
): { needs: Need[]; notes: RequestNote[]; created: string[] } {
  const next = needs.map((n) => ({ ...n, requestIds: [...n.requestIds] }));
  const byId = new Map(next.map((n) => [n.id, n]));
  const keyToId = new Map<string, string>();
  const created: string[] = [];
  for (const draft of decision.newNeeds) {
    const id = nextNeedId(next);
    keyToId.set(draft.key, id);
    const need: Need = {
      id,
      label: draft.label,
      description: draft.description,
      area: draft.area,
      requestIds: [],
      backlogId: draft.backlogId,
      backlogRationale: draft.backlogRationale,
      status: 'proposed',
      mergedInto: null,
      createdAt: now,
      updatedAt: now,
    };
    next.push(need);
    byId.set(id, need);
    created.push(id);
  }
  const placed = new Set(decision.assignments.map((a) => a.requestId));
  const newNotes = notes.filter((n) => !placed.has(n.requestId));
  for (const a of decision.assignments) {
    const needId =
      a.decision === 'existing'
        ? a.needRef
        : a.decision === 'new'
          ? (keyToId.get(a.needRef ?? '') ?? null)
          : null;
    if (needId !== null) {
      const need = byId.get(needId);
      if (need && !need.requestIds.includes(a.requestId)) {
        need.requestIds.push(a.requestId);
        need.updatedAt = now;
      }
    }
    newNotes.push({
      requestId: a.requestId,
      needId,
      decision: a.decision as RequestDecision,
      rationale: a.rationale,
      at: now,
    });
  }
  return { needs: next, notes: newNotes, created };
}

/** What the PO may change on a need. */
export interface NeedChange {
  label?: string;
  description?: string;
  status?: Extract<NeedStatus, 'proposed' | 'accepted' | 'rejected'>;
  backlogId?: string | null;
}

/** Applies a change by the PO to one need. */
export function changeNeed(
  needs: readonly Need[],
  id: string,
  change: NeedChange,
  now: string,
  backlogIds?: ReadonlySet<string>,
): Need[] {
  const need = needs.find((n) => n.id === id);
  if (!need) throw new NeedOperationError(`Besoin introuvable : ${id}.`);
  if (need.status === 'merged') {
    throw new NeedOperationError(
      `${id} a été fusionné dans ${need.mergedInto ?? 'un autre besoin'} : modifiez celui-ci.`,
    );
  }
  if (change.backlogId && backlogIds && !backlogIds.has(change.backlogId)) {
    throw new NeedOperationError(`Item du backlog inconnu : ${change.backlogId}.`);
  }
  const updated: Need = { ...need, updatedAt: now };
  if (change.label !== undefined) updated.label = change.label;
  if (change.description !== undefined) updated.description = change.description;
  if (change.status !== undefined) updated.status = change.status;
  if (change.backlogId !== undefined) {
    updated.backlogId = change.backlogId;
    updated.backlogRationale =
      change.backlogId === null
        ? 'Nouveau besoin, d’après le PO.'
        : `Rattaché à ${change.backlogId} par le PO.`;
  }
  return needs.map((n) => (n.id === id ? updated : n));
}

/**
 * Merges `sourceId` into `targetId`: the requests move to the target (no double), the source keeps
 * its name and description but becomes `merged`, pointing at the target.
 */
export function mergeNeeds(
  needs: readonly Need[],
  sourceId: string,
  targetId: string,
  now: string,
): Need[] {
  if (sourceId === targetId)
    throw new NeedOperationError('Un besoin ne peut pas être fusionné dans lui-même.');
  const source = needs.find((n) => n.id === sourceId);
  const target = needs.find((n) => n.id === targetId);
  if (!source) throw new NeedOperationError(`Besoin introuvable : ${sourceId}.`);
  if (!target) throw new NeedOperationError(`Besoin introuvable : ${targetId}.`);
  if (source.status === 'merged')
    throw new NeedOperationError(`${sourceId} est déjà fusionné dans ${source.mergedInto ?? '?'}.`);
  if (target.status === 'merged') {
    throw new NeedOperationError(
      `${targetId} est lui-même fusionné dans ${target.mergedInto ?? '?'} : fusionnez dans celui-ci.`,
    );
  }
  const requestIds = [...target.requestIds];
  for (const id of source.requestIds) if (!requestIds.includes(id)) requestIds.push(id);
  return needs.map((n) => {
    if (n.id === targetId) return { ...n, requestIds, updatedAt: now };
    if (n.id === sourceId)
      return { ...n, requestIds: [], status: 'merged', mergedInto: targetId, updatedAt: now };
    return n;
  });
}

/** Notes after a merge: the requests of the source now say why they are in the target. */
export function notesAfterMerge(
  notes: readonly RequestNote[],
  movedRequestIds: readonly string[],
  sourceId: string,
  targetId: string,
  now: string,
): RequestNote[] {
  const moved = new Set(movedRequestIds);
  const kept = notes.filter((n) => !moved.has(n.requestId));
  return [
    ...kept,
    ...movedRequestIds.map((requestId) => ({
      requestId,
      needId: targetId,
      decision: 'po' as const,
      rationale: `Fusion de ${sourceId} dans ${targetId} validée par le PO.`,
      at: now,
    })),
  ];
}

/**
 * Detaches every request of a feedback (before it is analyzed again: its requests may change).
 * Needs left without any request keep their place, with no evidence.
 */
export function detachFeedback(
  needs: readonly Need[],
  notes: readonly RequestNote[],
  feedbackId: string,
  now: string,
): { needs: Need[]; notes: RequestNote[] } {
  const ofFeedback = (requestId: string) => feedbackIdOfRequest(requestId) === feedbackId;
  return {
    needs: needs.map((n) =>
      n.requestIds.some(ofFeedback)
        ? { ...n, requestIds: n.requestIds.filter((id) => !ofFeedback(id)), updatedAt: now }
        : n,
    ),
    notes: notes.filter((n) => !ofFeedback(n.requestId)),
  };
}
