/**
 * Bloc « Comprendre » : what the block keeps besides the feedbacks, analyses and needs (why each
 * request was attached, the merges the model proposes), and the shapes of its API
 * (`/api/comprendre/*`), shared by the server and the browser.
 */
import { z } from 'zod';
import { BacklogIdSchema, ChannelSchema, IsoDateTimeSchema, NeedIdSchema } from './common.ts';
import { FeedbackAnalysisSchema, FeedbackSchema } from './feedback.ts';
import { NeedViewSchema } from './need.ts';
import { NeedEvidenceSchema } from './needs/evidence.ts';

/** How a request ended up where it is. */
export const RequestDecisionSchema = z.enum([
  /** Attached by the model to a need that existed. */
  'existing',
  /** Attached by the model to a need it created. */
  'new',
  /** Set aside by the model: not a product need (billing question, isolated incident…). */
  'ignore',
  /** Moved by the PO (a merge, a change by hand). */
  'po',
]);

/** Why one request is attached to its need (or set aside). */
export const RequestNoteSchema = z.object({
  /** Request (`FB-0042:r1`). */
  requestId: z.string().min(1),
  /** Need it is attached to, or null when it was set aside. */
  needId: NeedIdSchema.nullable(),
  /** How. */
  decision: RequestDecisionSchema,
  /** Why, in French (the model's justification, or the PO's action). */
  rationale: z.string().min(1),
  /** When. */
  at: IsoDateTimeSchema,
});

/** A merge the re-consolidation pass proposes, for the PO to accept or dismiss. */
export const MergeProposalSchema = z.object({
  /** Proposal id (`M-001`). */
  id: z.string().regex(/^M-\d{3,}$/, 'format M-001 attendu'),
  /** Need that stays. */
  targetNeedId: NeedIdSchema,
  /** Needs that would be merged into it. */
  sourceNeedIds: z.array(NeedIdSchema).min(1),
  /** Why, in French. */
  rationale: z.string().min(1),
  /** Where it stands. */
  status: z.enum(['pending', 'accepted', 'dismissed']),
  /** When it was proposed. */
  createdAt: IsoDateTimeSchema,
  /** When the PO decided, or null. */
  decidedAt: IsoDateTimeSchema.nullable(),
});

/** The state of the block, besides the feedbacks, analyses and needs (Store collection `comprendre`). */
export const ComprendreStateSchema = z.object({
  /** Format version. */
  version: z.literal(1),
  /** Why each request is attached to its need, or set aside. */
  requestNotes: z.array(RequestNoteSchema),
  /** Merges proposed by the re-consolidation pass. */
  mergeProposals: z.array(MergeProposalSchema),
  /** Last consolidation, or null. */
  lastConsolidatedAt: IsoDateTimeSchema.nullable(),
});

/** The state before anything was consolidated. */
export function initialComprendreState(): ComprendreState {
  return { version: 1, requestNotes: [], mergeProposals: [], lastConsolidatedAt: null };
}

export type RequestDecision = z.infer<typeof RequestDecisionSchema>;
export type RequestNote = z.infer<typeof RequestNoteSchema>;
export type MergeProposal = z.infer<typeof MergeProposalSchema>;
export type ComprendreState = z.infer<typeof ComprendreStateSchema>;

// ---------- API ----------

/** One line of the inbox: the feedback, its analysis (or null), the needs it feeds. */
export const FeedbackRowSchema = z.object({
  /** The feedback. */
  feedback: FeedbackSchema,
  /** Its analysis, or null when it was not analyzed yet. */
  analysis: FeedbackAnalysisSchema.nullable(),
  /** Needs its requests are attached to. */
  needIds: z.array(NeedIdSchema),
});
export type FeedbackRow = z.infer<typeof FeedbackRowSchema>;

/** `GET /api/comprendre/feedbacks`. */
export const FeedbacksResponseSchema = z.object({
  /** Every feedback, newest first. */
  items: z.array(FeedbackRowSchema),
  /** Counts for the header of the page. */
  summary: z.object({
    /** Feedbacks imported. */
    total: z.number().int().min(0),
    /** Feedbacks analyzed. */
    analyzed: z.number().int().min(0),
    /** Feedbacks of the live part of the demo. */
    live: z.number().int().min(0),
    /** Requests not yet attached to a need (nor set aside). */
    pendingRequests: z.number().int().min(0),
    /** Source items of the dataset not imported yet. */
    notImported: z.number().int().min(0),
  }),
});
export type FeedbacksResponse = z.infer<typeof FeedbacksResponseSchema>;

/** A need as the « Besoins » screen shows it: figures and evidence. */
export const NeedDetailSchema = NeedViewSchema.extend({
  /** Its requests with their quotes, oldest first. */
  evidence: z.array(
    NeedEvidenceSchema.extend({
      /** Why the request is attached to this need, or null. */
      rationale: z.string().nullable(),
    }),
  ),
});
export type NeedDetail = z.infer<typeof NeedDetailSchema>;

/** `GET /api/comprendre/needs`. */
export const NeedsResponseSchema = z.object({
  /** Every need (merged ones included), the most frequent first. */
  needs: z.array(NeedDetailSchema),
  /** Merges proposed by the model, pending ones first. */
  proposals: z.array(MergeProposalSchema),
  /** Requests not yet attached to a need (nor set aside). */
  pendingRequests: z.number().int().min(0),
  /** Requests set aside by the consolidation (not a product need), with the reason. */
  setAside: z.array(
    z.object({
      requestId: z.string(),
      feedbackId: z.string(),
      statement: z.string(),
      rationale: z.string(),
    }),
  ),
  /** Last consolidation, or null. */
  lastConsolidatedAt: IsoDateTimeSchema.nullable(),
});
export type NeedsResponse = z.infer<typeof NeedsResponseSchema>;

/** `PATCH /api/comprendre/needs/:id`: what the PO changes (every field optional). */
export const NeedPatchSchema = z
  .object({
    /** New name. */
    label: z.string().trim().min(1).max(200),
    /** New description. */
    description: z.string().trim().min(1).max(2000),
    /** Accept, reject, or back to « proposed ». */
    status: z.enum(['proposed', 'accepted', 'rejected']),
    /** Backlog item, or null for « nouveau besoin ». */
    backlogId: BacklogIdSchema.nullable(),
  })
  .partial()
  .strict();
export type NeedPatch = z.infer<typeof NeedPatchSchema>;

/** `POST /api/comprendre/needs/:id/merge`. */
export const NeedMergeSchema = z.object({ intoId: NeedIdSchema }).strict();

/** `POST /api/comprendre/proposals/:id`. */
export const ProposalDecisionSchema = z.object({ action: z.enum(['accept', 'dismiss']) }).strict();

/** `POST /api/comprendre/feedbacks/paste`: a message pasted by the PO. */
export const PasteFeedbackSchema = z
  .object({
    /** The message: a raw mail (headers then body) or plain text. */
    text: z.string().trim().min(3).max(20_000),
    /** Channel it came through (an NPS answer is not pasted). */
    channel: z.enum(['email', 'ticket', 'comment', 'sales_note']).default('email'),
    /** Account, when the PO knows it (else found from the mail, or none). */
    accountId: z.string().nullable().default(null),
  })
  .strict();
export type PasteFeedback = z.infer<typeof PasteFeedbackSchema>;

/** `GET /api/comprendre/live`: the arrivals kept for the live part of the demo. */
export const LiveStatusSchema = z.object({
  /** Arrivals planned (`live/ordre.json`). */
  total: z.number().int().min(0),
  /** Already imported. */
  imported: z.number().int().min(0),
  /** The arrivals, in order. */
  items: z.array(
    z.object({
      /** Rank, from 1. */
      rank: z.number().int().min(1),
      /** Channel. */
      channel: ChannelSchema,
      /** Id in its source. */
      sourceId: z.string(),
      /** Feedback id once imported, else null. */
      feedbackId: z.string().nullable(),
    }),
  ),
});
export type LiveStatus = z.infer<typeof LiveStatusSchema>;

/** `POST /api/comprendre/feedbacks/import`: what an import did. */
export const ImportResultSchema = z.object({
  /** New feedbacks. */
  imported: z.number().int().min(0),
  /** Feedbacks already there (same source item). */
  alreadyThere: z.number().int().min(0),
  /** Feedbacks now in the inbox. */
  total: z.number().int().min(0),
  /** What could not be read, in French. */
  issues: z.array(z.string()),
});
export type ImportResult = z.infer<typeof ImportResultSchema>;

/** How the end of a job of the block is announced to the PO (a toast): its level and its text. */
export interface JobEndNotice {
  level: 'success' | 'warning' | 'error';
  text: string;
}

/**
 * The notice of a finished job of the block, or null (still running, or cancelled). A failed job
 * says « échec » and why; a job that ended but could not analyze some feedbacks (its result lists
 * them in `failed`) says so, instead of a plain « terminé ».
 */
export function jobEndNotice(job: {
  status: string;
  label: string;
  result: unknown;
  error: { message: string } | null;
}): JobEndNotice | null {
  if (job.status === 'failed')
    return { level: 'error', text: `${job.label} : échec. ${job.error?.message ?? ''}`.trim() };
  if (job.status !== 'succeeded') return null;
  const failed = (job.result as { failed?: unknown } | null)?.failed;
  const n = Array.isArray(failed) ? failed.length : 0;
  if (n > 0)
    return {
      level: 'warning',
      text: `${job.label} : terminé, mais ${n} ${n > 1 ? 'analyses ont' : 'analyse a'} échoué (voir le journal de la tâche).`,
    };
  return { level: 'success', text: `${job.label} : terminé.` };
}
