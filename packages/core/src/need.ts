/**
 * Bloc « Comprendre » : a need (the same request said by several customers, in their words),
 * what the PO decided about it, and the figures the code computes for it.
 * `NeedSchema` is the decided part (stored); `NeedStatsSchema` is derived from the feedbacks, their
 * analyses and the workspace by deterministic code (`computeNeedStats` in `src/core/needs/`), never
 * by the model. The API returns both (`NeedView`).
 *
 * Contract A → B: B reads the needs from the Store and computes their stats with
 * `computeNeedViews(…)` (same function as the API), so that every screen shows the same figures.
 * Fields added after the skeleton have a default, so that data written before still parses.
 */
import { z } from 'zod';
import {
  AccountIdSchema,
  AreaIdSchema,
  BacklogIdSchema,
  ChannelSchema,
  FeedbackIdSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  NeedIdSchema,
  ProspectIdSchema,
  UrgencySchema,
} from './common.ts';

/** Where a need stands in the PO's eyes. */
export const NeedStatusSchema = z.enum([
  /** Proposed by the consolidation, not reviewed yet. */
  'proposed',
  /** Accepted by the PO. */
  'accepted',
  /** Merged into another need (`mergedInto`). */
  'merged',
  /** Rejected by the PO (not a real need). */
  'rejected',
]);

/** A need, as stored. */
export const NeedSchema = z.object({
  /** Need id (`N-001`). */
  id: NeedIdSchema,
  /** Short name (« Partager un rapport avec ses clients »). */
  label: z.string().min(1),
  /** What the need is, in a few sentences. */
  description: z.string().min(1),
  /** Main product area. */
  area: AreaIdSchema,
  /** Extracted requests that express this need (`FB-0042:r1`). */
  requestIds: z.array(z.string().min(1)),
  /** Backlog item it is attached to, or null when it is a new need. */
  backlogId: BacklogIdSchema.nullable(),
  /** Why it is attached to this backlog item, or why it is new (model or PO), in French. */
  backlogRationale: z.string().default(''),
  /** Status decided by the PO. */
  status: NeedStatusSchema,
  /** Need this one was merged into, when `status` is `merged`. */
  mergedInto: NeedIdSchema.nullable(),
  /** When the need was first created. */
  createdAt: IsoDateTimeSchema,
  /** Last change. */
  updatedAt: IsoDateTimeSchema,
});

/** Trend of a need over time. */
export const TrendSchema = z.enum(['stable', 'emerging', 'declining']);

/** Count of occurrences in one week. */
export const WeeklyCountSchema = z.object({
  /**
   * First day of the 7-day window. The windows are aligned on `demoToday`: the last one ends on
   * it (the « 7 derniers jours » of the trend rule), the one before ends 7 days earlier, and so on.
   */
  weekStart: IsoDateSchema,
  /** Number of feedbacks behind the need received in the window. */
  count: z.number().int().min(0),
});

/** Number of feedbacks of a need that carry each signal. */
export const SignalCountsSchema = z.object({
  /** Departure mentioned or renewal threatened. */
  churn_risk: z.number().int().min(0),
  /** A signature, an extension or a tender blocked by the product. */
  sales_blocker: z.number().int().min(0),
  /** A figure that measures what is at stake. */
  quantified: z.number().int().min(0),
  /** An injection attempt (counted, never given any weight). */
  injection: z.number().int().min(0),
});

/** Number of distinct accounts of a need on each plan. */
export const PlanCountsSchema = z.object({
  free: z.number().int().min(0),
  pro: z.number().int().min(0),
  business: z.number().int().min(0),
  enterprise: z.number().int().min(0),
});

/** Number of feedbacks of a need at each urgency. */
export const UrgencyCountsSchema = z.object({
  low: z.number().int().min(0),
  medium: z.number().int().min(0),
  high: z.number().int().min(0),
  critical: z.number().int().min(0),
});

/** The figures the trend rule used. */
export const TrendFiguresSchema = z.object({
  /** Feedbacks in the last 7 days (demoToday included). */
  last7Days: z.number().int().min(0),
  /** Weekly mean over the 4 weeks before those 7 days. */
  previousWeeklyMean: z.number().min(0),
  /** First day of the last 7 days. */
  windowStart: IsoDateSchema,
  /** Last day (demoToday). */
  windowEnd: IsoDateSchema,
});

const zeroSignals = { churn_risk: 0, sales_blocker: 0, quantified: 0, injection: 0 };
const zeroPlans = { free: 0, pro: 0, business: 0, enterprise: 0 };
const zeroUrgencies = { low: 0, medium: 0, high: 0, critical: 0 };

/** Figures computed for a need from its feedbacks and the workspace (never by the model). */
export const NeedStatsSchema = z.object({
  /** Feedbacks behind the need (distinct, oldest first): the « occurrences ». */
  feedbackIds: z.array(FeedbackIdSchema),
  /** Distinct customer accounts concerned (largest ARR first). */
  accountIds: z.array(AccountIdSchema),
  /** Distinct prospects concerned (largest potential ARR first). */
  prospectIds: z.array(ProspectIdSchema),
  /** Sum of the ARR of the accounts concerned, in euros. */
  arrEUR: z.number().min(0),
  /** Sum of the potential ARR of the prospects concerned, in euros. */
  potentialArrEUR: z.number().min(0),
  /** Seats of the accounts concerned (reach in users). */
  seats: z.number().int().min(0),
  /** First occurrence. */
  firstSeenAt: IsoDateTimeSchema,
  /** Last occurrence. */
  lastSeenAt: IsoDateTimeSchema,
  /** Occurrences per 7-day window aligned on demoToday, oldest first (10 windows). */
  weekly: z.array(WeeklyCountSchema),
  /** Trend, given by the explicit rule (`TREND_RULE`). */
  trend: TrendSchema,
  /** The rule and the figures that gave the trend, in French (shown next to the badge). */
  trendExplanation: z.string().min(1),
  /** The figures the trend rule used. */
  trendFigures: TrendFiguresSchema.default({
    last7Days: 0,
    previousWeeklyMean: 0,
    windowStart: '1970-01-01',
    windowEnd: '1970-01-01',
  }),
  /** Distinct channels the need was expressed through (in the order of `CHANNELS`). */
  channels: z.array(ChannelSchema).default([]),
  /** Distinct accounts on each plan. */
  planCounts: PlanCountsSchema.default(zeroPlans),
  /** Feedbacks carrying each signal (from their analyses). */
  signalCounts: SignalCountsSchema.default(zeroSignals),
  /** Feedbacks at each urgency (from their analyses). */
  urgencyCounts: UrgencyCountsSchema.default(zeroUrgencies),
  /** Highest urgency among the feedbacks, or null. */
  maxUrgency: UrgencySchema.nullable().default(null),
  /** Mean sentiment of the feedbacks (−2 to +2), or null. */
  meanSentiment: z.number().min(-2).max(2).nullable().default(null),
});

/** A need with its computed figures, as the API returns it. */
export const NeedViewSchema = NeedSchema.extend({
  /** Computed figures. */
  stats: NeedStatsSchema,
});

export type NeedStatus = z.infer<typeof NeedStatusSchema>;
export type Need = z.infer<typeof NeedSchema>;
export type Trend = z.infer<typeof TrendSchema>;
export type WeeklyCount = z.infer<typeof WeeklyCountSchema>;
export type SignalCounts = z.infer<typeof SignalCountsSchema>;
export type PlanCounts = z.infer<typeof PlanCountsSchema>;
export type UrgencyCounts = z.infer<typeof UrgencyCountsSchema>;
export type TrendFigures = z.infer<typeof TrendFiguresSchema>;
export type NeedStats = z.infer<typeof NeedStatsSchema>;
export type NeedView = z.infer<typeof NeedViewSchema>;
