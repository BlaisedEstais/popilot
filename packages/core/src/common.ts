/**
 * Shared building blocks of the domain schemas: identifiers, dates, channels and the
 * small value types every block uses (evidence links, provenance of a number, story points).
 * Pure: runs in the browser and on the server (no Node import, no I/O).
 */
import { z } from 'zod';

/** Calendar date, `AAAA-MM-JJ` (e.g. `workspace.demoToday`). */
export const IsoDateSchema = z.iso.date();
/** ISO 8601 date-time with seconds and a time zone (`2026-11-18T09:42:00+01:00` or `…Z`). */
export const IsoDateTimeSchema = z.iso.datetime({ offset: true });

/** Kebab-case identifier of a product area (`gantt`, `mobile-app`). */
export const AreaIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case attendu');
/** Customer account id (`ACC-001`). */
export const AccountIdSchema = z.string().regex(/^ACC-\d{3,}$/, 'format ACC-001 attendu');
/** Prospect id (`PRO-01`). */
export const ProspectIdSchema = z.string().regex(/^PRO-\d{2,}$/, 'format PRO-01 attendu');
/** Backlog item id (`JAL-101`). */
export const BacklogIdSchema = z.string().regex(/^JAL-\d+$/, 'format JAL-101 attendu');
/** Quarter objective id (`O1`). */
export const ObjectiveIdSchema = z.string().regex(/^O\d+$/, 'format O1 attendu');
/** Ground-truth need id (`GT-01`), used only by the evals. */
export const GroundTruthNeedIdSchema = z.string().regex(/^GT-\d{2,}$/, 'format GT-01 attendu');
/** Normalized feedback id, stable across imports (`FB-0001`). */
export const FeedbackIdSchema = z.string().regex(/^FB-\d{4,}$/, 'format FB-0001 attendu');
/** Need id produced by the consolidation (`N-001`). */
export const NeedIdSchema = z.string().regex(/^N-\d{3,}$/, 'format N-001 attendu');
/** User story id (`US-001`). */
export const StoryIdSchema = z.string().regex(/^US-\d{3,}$/, 'format US-001 attendu');

/** The five feedback channels of the demo, in the order of the contract. */
export const CHANNELS = ['email', 'ticket', 'comment', 'nps', 'sales_note'] as const;
/** Channel a feedback came through. */
export const ChannelSchema = z.enum(CHANNELS);
export type Channel = z.infer<typeof ChannelSchema>;

/** Commercial plans of the demo company. */
export const PLAN_IDS = ['free', 'pro', 'business', 'enterprise'] as const;
/** Plan id. */
export const PlanIdSchema = z.enum(PLAN_IDS);
export type PlanId = z.infer<typeof PlanIdSchema>;

/** Languages handled by the demo (French first, one English message on purpose). */
export const LanguageSchema = z.enum(['fr', 'en']);
export type Language = z.infer<typeof LanguageSchema>;

/** Main nature of a feedback (shared by the analysis and the ground truth). */
export const FEEDBACK_TYPES = [
  'bug',
  'feature_request',
  'improvement',
  'question',
  'praise',
  'complaint',
  'noise',
] as const;
export const FeedbackTypeSchema = z.enum(FEEDBACK_TYPES);
export type FeedbackType = z.infer<typeof FeedbackTypeSchema>;

/** Business signals a feedback can carry. */
export const SIGNALS = ['churn_risk', 'sales_blocker', 'quantified', 'injection'] as const;
export const SignalSchema = z.enum(SIGNALS);
export type Signal = z.infer<typeof SignalSchema>;

/** Urgency scale, from the PO's point of view. */
export const URGENCIES = ['low', 'medium', 'high', 'critical'] as const;
export const UrgencySchema = z.enum(URGENCIES);
export type Urgency = z.infer<typeof UrgencySchema>;

/** Sentiment, an integer from −2 (very negative) to +2 (very positive). */
export const SentimentSchema = z.number().int().min(-2).max(2);

/** Story points on the Fibonacci scale used by the team. */
export const STORY_POINTS = [1, 2, 3, 5, 8, 13] as const;
export const StoryPointsSchema = z.literal(STORY_POINTS);
export type StoryPoints = z.infer<typeof StoryPointsSchema>;

/** Where a number shown to the PO comes from: a calculation, a model proposal or the PO himself. */
export const ValueOriginSchema = z.enum(['computed', 'model', 'po']);
export type ValueOrigin = z.infer<typeof ValueOriginSchema>;

/** Link from a claim to the feedback that supports it; `quote` is an exact substring of that feedback. */
export const EvidenceRefSchema = z.object({
  /** Feedback that supports the claim. */
  feedbackId: FeedbackIdSchema,
  /** Exact substring of the feedback text, or null when the whole feedback is the evidence. */
  quote: z.string().min(1).nullable(),
});
export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

/**
 * Finds the first duplicated value in a list, for the `superRefine` checks of unique ids.
 * Returns undefined when every value is unique.
 */
export function firstDuplicate<T>(values: readonly T[]): T | undefined {
  const seen = new Set<T>();
  for (const value of values) {
    if (seen.has(value)) return value;
    seen.add(value);
  }
  return undefined;
}
