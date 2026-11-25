/**
 * The evidence of a need: its requests, each with the exact quote it was extracted from and the
 * feedback it comes from. This is the contract A → C (the verbatims of a story) and what the
 * « Besoins » screen lists. Pure.
 */
import { z } from 'zod';
import {
  AccountIdSchema,
  ChannelSchema,
  FeedbackIdSchema,
  IsoDateTimeSchema,
  ProspectIdSchema,
} from '../common.ts';
import { type ExtractedRequest, feedbackIdOfRequest, unmaskText } from '../feedback.ts';
import type { Need } from '../need.ts';
import type { NeedIndex } from './stats.ts';

/** One piece of evidence of a need. */
export const NeedEvidenceSchema = z.object({
  /** Request (`FB-0042:r1`). */
  requestId: z.string().min(1),
  /** Feedback it comes from. */
  feedbackId: FeedbackIdSchema,
  /** Id of the feedback in its source (`mail-017.eml`, `48213`…). */
  sourceId: z.string().min(1),
  /** Channel. */
  channel: ChannelSchema,
  /** When the feedback was received. */
  receivedAt: IsoDateTimeSchema,
  /** Account, or null. */
  accountId: AccountIdSchema.nullable(),
  /** Prospect, or null. */
  prospectId: ProspectIdSchema.nullable(),
  /** The request, reworded by the model. */
  statement: z.string().min(1),
  /** Exact substring of the masked text (what a model may be sent). */
  quote: z.string().min(1),
  /** The same quote with the masked words put back, for the PO (exact substring of the text). */
  quoteDisplay: z.string().min(1),
});
export type NeedEvidence = z.infer<typeof NeedEvidenceSchema>;

/** The requests of every analysis, by request id. */
export function requestsById(index: NeedIndex): Map<string, ExtractedRequest> {
  const map = new Map<string, ExtractedRequest>();
  for (const analysis of index.analyses.values()) {
    for (const request of analysis.requests) map.set(request.id, request);
  }
  return map;
}

/** The evidence of a need, oldest first. Requests whose feedback or analysis is gone are skipped. */
export function needEvidence(
  need: Pick<Need, 'requestIds'>,
  index: NeedIndex,
  requests: ReadonlyMap<string, ExtractedRequest> = requestsById(index),
): NeedEvidence[] {
  const list: NeedEvidence[] = [];
  for (const requestId of need.requestIds) {
    const request = requests.get(requestId);
    const feedback = index.feedbacks.get(feedbackIdOfRequest(requestId));
    if (!request || !feedback) continue;
    list.push({
      requestId,
      feedbackId: feedback.id,
      sourceId: feedback.sourceId,
      channel: feedback.channel,
      receivedAt: feedback.receivedAt,
      accountId: feedback.accountId,
      prospectId: feedback.prospectId,
      statement: request.statement,
      quote: request.quote,
      quoteDisplay: unmaskText(request.quote, feedback.masking.entities),
    });
  }
  return list.sort(
    (a, b) =>
      Date.parse(a.receivedAt) - Date.parse(b.receivedAt) || a.requestId.localeCompare(b.requestId),
  );
}

/**
 * A few key verbatims of a need for a user story: one per account (or prospect, or feedback when
 * there is neither), the accounts with the largest ARR first, the newest quote of each.
 */
export function keyVerbatims(
  evidence: readonly NeedEvidence[],
  index: NeedIndex,
  max = 5,
): NeedEvidence[] {
  const byGroup = new Map<string, NeedEvidence>();
  for (const item of evidence) {
    const group = item.accountId ?? item.prospectId ?? item.feedbackId;
    const current = byGroup.get(group);
    if (!current || Date.parse(item.receivedAt) > Date.parse(current.receivedAt)) {
      byGroup.set(group, item);
    }
  }
  const weight = (item: NeedEvidence) =>
    (item.accountId ? (index.accounts.get(item.accountId)?.arrEUR ?? 0) : 0) +
    (item.prospectId ? (index.prospects.get(item.prospectId)?.potentialArrEUR ?? 0) : 0);
  return [...byGroup.values()]
    .sort((a, b) => weight(b) - weight(a) || a.requestId.localeCompare(b.requestId))
    .slice(0, max);
}
