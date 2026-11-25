/**
 * « Le courrier du jour » : the arrivals of the live demo (`data/demo/live/`), brought in by one
 * long task that chains the three blocks: a photo of the ranking (« Avant le courrier du jour »),
 * the import, analysis and grouping of the arrivals (« Comprendre »), a new proposal of the model
 * for every item that got new evidence (« Arbitrer »), and the brief of the day written again
 * when it exists. What the screen shows of each arrival (channel, who, what the analysis found,
 * where its requests went) and the moves since the photo are computed by the code from the state.
 * The diff is read against the photo taken before: a photo taken after would become the
 * reference of « Ce qui a bougé » and empty it.
 */
import { z } from 'zod';
import {
  ChannelSchema,
  FeedbackTypeSchema,
  IsoDateTimeSchema,
  NeedIdSchema,
  PlanIdSchema,
  SentimentSchema,
  SignalSchema,
  UrgencySchema,
} from './common.ts';
import { LiveStatusSchema } from './comprendre.ts';
import { type Feedback, type FeedbackAnalysis, unmaskText } from './feedback.ts';
import type { Need } from './need.ts';
import { RankChangeSchema } from './prioritization.ts';
import { DecisionHighlightSchema } from './scoring/highlights.ts';
import type { Workspace } from './workspace.ts';

/** What happened to the brief of the day at the end of the run. */
export const BriefOutcomeSchema = z.enum([
  /** Written again (`POST /api/brief/regenerate`). */
  'regenerated',
  /** No brief in this version of the app. */
  'absent',
  /** Its writing failed (the brief keeps its previous version). */
  'failed',
  /** Not asked (the run was cancelled before). */
  'skipped',
]);

/** One run of the courrier, kept in the Store (collection `courrier`). */
export const CourrierRunSchema = z.object({
  /** Run id (`C-001`). */
  id: z.string().regex(/^C-\d{3,}$/),
  /** When it started. */
  startedAt: IsoDateTimeSchema,
  /** When it ended. */
  endedAt: IsoDateTimeSchema,
  /** How it ended. */
  status: z.enum(['succeeded', 'failed', 'cancelled']),
  /** Photo taken just before (`P-…` of « Arbitrer »): the reference of the moves. */
  beforeSnapshotId: z.string().min(1),
  /** Feedbacks that arrived, in their order. */
  feedbackIds: z.array(z.string()),
  /** Needs created by the arrivals. */
  createdNeeds: z.array(NeedIdSchema),
  /** Items the model scored again (new evidence). */
  rescored: z.array(z.string()),
  /** Items it could not score, with the reason in French. */
  rescoreFailures: z.array(z.object({ id: z.string(), title: z.string(), message: z.string() })),
  /** The brief. */
  brief: BriefOutcomeSchema,
  /** Message of the brief when it failed. */
  briefMessage: z.string().nullable(),
  /** Model calls of the run, their cost, how many were replayed. */
  cost: z.object({
    usd: z.number().min(0),
    calls: z.number().int().min(0),
    replayed: z.number().int().min(0),
  }),
  /** Why it failed, in French, or null. */
  error: z.string().nullable(),
  /**
   * When the PO closed its card (`POST /api/courrier/close`), or null: until then, the screen shows
   * the card of the last run again after a reload. « Revenir au matin » forgets the runs.
   */
  closedAt: IsoDateTimeSchema.nullable().default(null),
});
export type CourrierRun = z.infer<typeof CourrierRunSchema>;

/** The courrier runs (Store collection `courrier`). */
export const CourrierStateSchema = z.object({
  /** Format version. */
  version: z.literal(1),
  /** Runs, oldest first (the last 10). */
  runs: z.array(CourrierRunSchema),
});
export type CourrierState = z.infer<typeof CourrierStateSchema>;

/** Nothing ran yet. */
export function initialCourrierState(): CourrierState {
  return { version: 1, runs: [] };
}

/** Where one request of an arrival went. */
export const ArrivalRequestSchema = z.object({
  /** What the analysis extracted (« Réserver le matériel dans le planning »). */
  statement: z.string(),
  /** Exact quote, as shown (original words). */
  quote: z.string(),
  /** Need it was attached to, or null (set aside, or not grouped yet). */
  needId: NeedIdSchema.nullable(),
  /** Label of that need. */
  needLabel: z.string().nullable(),
  /** True when the arrival created that need. */
  createdNeed: z.boolean(),
});

/** One arrival as the screen shows it. */
export const ArrivalViewSchema = z.object({
  /** Rank in the order of the demo, from 1. */
  rank: z.number().int().min(1),
  /** Feedback id once arrived, else null. */
  feedbackId: z.string().nullable(),
  /** Channel. */
  channel: ChannelSchema,
  /** Id in its source (`mail-036.eml`). */
  sourceId: z.string(),
  /** When it was received (dataset date), once arrived. */
  receivedAt: IsoDateTimeSchema.nullable(),
  /** Who sent it: account or prospect name, « sans compte ». */
  who: z.string().nullable(),
  /** Plan of the account or of the deal. */
  plan: PlanIdSchema.nullable(),
  /** Subject of a mail or a ticket (masked like the text), else null. */
  subject: z.string().nullable(),
  /** The analysis, once done. */
  analysis: z
    .object({
      type: FeedbackTypeSchema,
      urgency: UrgencySchema,
      sentiment: SentimentSchema,
      signals: z.array(SignalSchema),
      summary: z.string(),
      /** True when an injection attempt was spotted (and set aside). */
      injection: z.boolean(),
      /** Exact excerpt of the attempt (masked text), or null. */
      injectionQuote: z.string().nullable(),
      requests: z.array(ArrivalRequestSchema),
    })
    .nullable(),
});
export type ArrivalView = z.infer<typeof ArrivalViewSchema>;

/** `GET /api/courrier`: the arrivals, the last run, and the moves since its photo. */
export const CourrierViewSchema = z.object({
  /** Arrivals planned and imported. */
  live: LiveStatusSchema,
  /** Every planned arrival, imported or not. */
  arrivals: z.array(ArrivalViewSchema),
  /** Last run, or null. */
  lastRun: CourrierRunSchema.nullable(),
  /**
   * Moves of the weighted ranking (current weights) since the photo of the last run, best first;
   * null without a run. The full diff is in « Priorisation », tab « Ce qui a bougé ».
   */
  moves: z.array(RankChangeSchema).nullable(),
  /**
   * What changes a decision since the photo of the last run (the cycle, the top of the ranking,
   * an account that threatens to leave, a blocked sale, a new need), computed by code; [] without
   * a run. The card shows them first and folds the rest of the moves.
   */
  highlights: z.array(DecisionHighlightSchema).default([]),
  /** Rank of each item after the run (weighted score, current weights), for the top of the list. */
  top: z.array(
    z.object({
      itemId: z.string(),
      title: z.string(),
      rank: z.number().int().min(1),
      fromRank: z.number().int().min(1).nullable(),
    }),
  ),
});
export type CourrierView = z.infer<typeof CourrierViewSchema>;

/** What the arrivals are described from. */
export interface ArrivalContext {
  /** Planned arrivals, with their feedback id once imported. */
  live: z.infer<typeof LiveStatusSchema>;
  feedbacks: readonly Feedback[];
  analyses: readonly FeedbackAnalysis[];
  needs: readonly Need[];
  workspace: Pick<Workspace, 'accounts' | 'prospects'>;
  /** Needs created by the arrivals (said « nouveau besoin » on screen). */
  createdNeeds: readonly string[];
}

/** Each planned arrival, with what the analysis found and where its requests went. Pure. */
export function describeArrivals(context: ArrivalContext): ArrivalView[] {
  const feedbacks = new Map(context.feedbacks.map((f) => [f.id, f]));
  const analyses = new Map(context.analyses.map((a) => [a.feedbackId, a]));
  const accounts = new Map(context.workspace.accounts.map((a) => [a.id, a]));
  const prospects = new Map(context.workspace.prospects.map((p) => [p.id, p]));
  const needOfRequest = new Map<string, Need>();
  for (const need of context.needs) {
    if (need.status === 'merged') continue;
    for (const requestId of need.requestIds) needOfRequest.set(requestId, need);
  }
  const created = new Set(context.createdNeeds);
  return context.live.items.map((item) => {
    const feedback = item.feedbackId ? feedbacks.get(item.feedbackId) : undefined;
    const analysis = feedback ? analyses.get(feedback.id) : undefined;
    const account = feedback?.accountId ? accounts.get(feedback.accountId) : undefined;
    const prospect = feedback?.prospectId ? prospects.get(feedback.prospectId) : undefined;
    const subject =
      feedback && 'maskedSubject' in feedback.meta
        ? unmaskText(
            feedback.meta.maskedSubject || feedback.meta.subject,
            feedback.masking.entities,
          )
        : null;
    return {
      rank: item.rank,
      feedbackId: feedback?.id ?? null,
      channel: item.channel,
      sourceId: item.sourceId,
      receivedAt: feedback?.receivedAt ?? null,
      who: feedback
        ? (account?.name ?? (prospect ? `${prospect.name} (prospect)` : 'sans compte'))
        : null,
      plan: account?.plan ?? prospect?.plan ?? null,
      subject,
      analysis:
        feedback && analysis
          ? {
              type: analysis.type,
              urgency: analysis.urgency,
              sentiment: analysis.sentiment,
              signals: analysis.signals,
              summary: analysis.summary,
              injection: analysis.signals.includes('injection'),
              injectionQuote: analysis.injectionQuote,
              requests: analysis.requests.map((r) => {
                const need = needOfRequest.get(r.id);
                return {
                  statement: r.statement,
                  quote: unmaskText(r.quote, feedback.masking.entities),
                  needId: need?.id ?? null,
                  needLabel: need?.label ?? null,
                  createdNeed: need ? created.has(need.id) : false,
                };
              }),
            }
          : null,
    };
  });
}
