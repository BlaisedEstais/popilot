/**
 * Brief du jour : the facts computed by code (`BriefFact`), the brief written from them
 * (`Brief`, by the model or by a template), and what the API returns to the page (`BriefView`).
 *
 * A fact has an id (`emergent:N-001`), its figures written in French sentences by code
 * (`lines`), its evidence (feedbacks, needs, items, stories) and the screens where to look or
 * decide (`links`). The model writes only from the lines of the facts it is given; every figure,
 * id and link of its answer is checked against them by code (`checkBriefDraft`). When the model
 * fails, the brief is written by a template from the same facts (`templateBrief`): the home page
 * never breaks, and never shows a figure that does not come from the data.
 */
import { z } from 'zod';
import { AiCallMetaSchema } from '../api.ts';
import { ChannelSchema, FeedbackIdSchema, IsoDateSchema, IsoDateTimeSchema } from '../common.ts';
import { JobViewSchema } from '../job.ts';
import { RankChangeSchema } from '../prioritization.ts';
import { MustArbitrageSchema } from '../scoring/arbitrage.ts';
import { DecisionHighlightSchema } from '../scoring/highlights.ts';

/** Kinds of facts, in the words of the code. */
export const BRIEF_FACT_KINDS = [
  /** New feedbacks in the window (since the reference photo, or the last 7 days). */
  'retours',
  /** Moves of the ranking since the reference photo (diff of « Arbitrer »). */
  'mouvements',
  /** An emerging need (rule of « Comprendre »). */
  'emergent',
  /** A customer account at risk of leaving (`churn_risk`). */
  'risque',
  /** Sales blocked by an item (`sales_blocker`): prospects, extensions, lost deals. */
  'ventes',
  /** The top of the ranking. */
  'priorites',
  /** The MoSCoW capacity check of the cycle (DSDM). */
  'capacite',
  /** User stories written by Boussole, waiting for the PO. */
  'stories',
  /** Model proposals older than new evidence (to score again). */
  'propositions',
  /** Merges of needs proposed by the model, waiting for the PO. */
  'fusions',
  /** Feedbacks not analyzed yet. */
  'analyse',
  /** Injection attempts spotted and neutralized. */
  'injections',
  /** Cost of the model calls of the day (shown on screen, never sent to the model). */
  'cout',
] as const;
export const BriefFactKindSchema = z.enum(BRIEF_FACT_KINDS);
export type BriefFactKind = z.infer<typeof BriefFactKindSchema>;

/** A screen where to look or decide (`/besoins?besoin=N-001`). */
export const BriefLinkSchema = z.object({
  /** Stable id given to the model (`besoin:N-001`, `vue:capacite`). */
  id: z.string().min(1),
  /** Label of the button (« Voir le besoin »). */
  label: z.string().min(1),
  /** Path in the app. */
  href: z.string().startsWith('/'),
});
export type BriefLink = z.infer<typeof BriefLinkSchema>;

/** What a fact rests on. */
export const BriefEvidenceSchema = z.object({
  /** Feedbacks (`FB-0042`). */
  feedbackIds: z.array(FeedbackIdSchema),
  /** Needs (`N-001`). */
  needIds: z.array(z.string().min(1)),
  /** Items of the ranking (`JAL-134`, or `N-004` for a new need). */
  itemIds: z.array(z.string().min(1)),
  /** User stories (`US-003`). */
  storyIds: z.array(z.string().min(1)),
});
export type BriefEvidence = z.infer<typeof BriefEvidenceSchema>;

/** How the template writes a fact, when the model does not (code only). */
export const FactTemplateSchema = z.object({
  /** Title of the point. */
  title: z.string().min(1),
  /** One or two sentences, figures from the fact. */
  text: z.string().min(1),
  /** The decision the fact calls for, if any. */
  decision: z
    .object({
      question: z.string().min(1),
      stakes: z.string().min(1),
      /** One of the fact's links. */
      linkId: z.string().min(1),
    })
    .nullable(),
});
export type FactTemplate = z.infer<typeof FactTemplateSchema>;

/** One fact computed by code. */
export const BriefFactSchema = z.object({
  /** Stable id (`retours`, `emergent:N-001`, `risque:ACC-007`, `ventes:JAL-134`…). */
  id: z.string().min(1),
  kind: BriefFactKindSchema,
  /** Short name (« Besoin émergent : Gantt v2… »). */
  title: z.string().min(1),
  /** The fact in French sentences, with its figures (what the model reads). */
  lines: z.array(z.string().min(1)).min(1),
  /** What it rests on. */
  evidence: BriefEvidenceSchema,
  /** Where to look or decide. */
  links: z.array(BriefLinkSchema),
  /** Weight of the fact in the brief (larger first), by written rules. */
  salience: z.number(),
  /** The brief must cite it (an emerging need, the top account at risk, the top blocked sales…). */
  required: z.boolean(),
  /** New since the reference (photo, or the last 7 days). */
  isNew: z.boolean(),
  /** False for a volatile fact (the cost of the day): shown, never sent to the model. */
  forModel: z.boolean(),
  /** Template wording. */
  template: FactTemplateSchema,
});
export type BriefFact = z.infer<typeof BriefFactSchema>;

/** The reference of « what changed »: a photo of the ranking, or the last 7 days. */
export const BriefWindowSchema = z.object({
  /** `photo`: since the reference photo; `days`: the last 7 days before `demoToday`. */
  kind: z.enum(['photo', 'days']),
  /** In words (« depuis la photo « Avant le courrier du jour » », « du 21 nov. au 27 nov. »). */
  label: z.string().min(1),
  /** First and last day of the window (demo days). */
  from: IsoDateSchema,
  to: IsoDateSchema,
  /** Feedbacks of the window, newest first. */
  feedbackIds: z.array(FeedbackIdSchema),
});
export type BriefWindow = z.infer<typeof BriefWindowSchema>;

/** The photo the moves are computed from. */
export const BriefBaselineSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  takenAt: IsoDateTimeSchema,
});
export type BriefBaseline = z.infer<typeof BriefBaselineSchema>;

/** A feedback cited as evidence, as the page shows it (the quote is an exact substring). */
export const BriefEvidenceCardSchema = z.object({
  feedbackId: FeedbackIdSchema,
  sourceId: z.string().min(1),
  channel: ChannelSchema,
  receivedAt: IsoDateTimeSchema,
  /** « Groupe Ardanel », « Mutuelle Varenne (prospect) », « Sans compte ». */
  orgLabel: z.string().min(1),
  /** First request of the feedback, in the customer's words (exact substring), or null. */
  quote: z.string().nullable(),
});
export type BriefEvidenceCard = z.infer<typeof BriefEvidenceCardSchema>;

/** A figure of the summary line (« 21 retours en 7 jours »). */
export const BriefSummaryChipSchema = z.object({
  label: z.string().min(1),
  href: z.string().startsWith('/').nullable(),
  tone: z.enum(['neutral', 'alert', 'warning']),
});
export type BriefSummaryChip = z.infer<typeof BriefSummaryChipSchema>;

/** One point of the brief. */
export const BriefPointSchema = z.object({
  title: z.string().min(1),
  text: z.string().min(1),
  /** Facts it rests on. */
  factIds: z.array(z.string().min(1)).min(1),
  /** Evidence chosen among the facts' (`FB-…`, `N-…`, `JAL-…`, `US-…`). */
  evidenceIds: z.array(z.string().min(1)),
  /** Where to look. */
  link: BriefLinkSchema,
});
export type BriefPoint = z.infer<typeof BriefPointSchema>;

/** One decision to take today. */
export const BriefDecisionSchema = z.object({
  /** The choice (« Classer le correctif du Gantt v2 en Must ? »). */
  question: z.string().min(1),
  /** What is at stake, with the figures of the facts. */
  stakes: z.string().min(1),
  factIds: z.array(z.string().min(1)).min(1),
  /** Where to decide. */
  link: BriefLinkSchema,
});
export type BriefDecision = z.infer<typeof BriefDecisionSchema>;

/** What the code checked in the brief. */
export const BriefVerificationSchema = z.object({
  /** Figures found in the text, every one present in the facts. */
  figures: z.number().int().min(0),
  /** Ids cited (facts, evidence), every one known. */
  ids: z.number().int().min(0),
  /** Links, every one taken from the cited facts. */
  links: z.number().int().min(0),
  /** Problems the code sent back to the model before it was accepted (empty: right first time). */
  repairs: z.array(z.string()),
});
export type BriefVerification = z.infer<typeof BriefVerificationSchema>;

/** What triggered a brief. */
export const BriefTriggerSchema = z.enum(['auto', 'manual', 'courrier', 'eval']);
export type BriefTrigger = z.infer<typeof BriefTriggerSchema>;

/** A brief, written by the model or by the template. */
export const BriefSchema = z.object({
  /** Id (`B-001`). */
  id: z.string().min(1),
  /** Key of the facts it was written from (a stale brief has another key than the current facts). */
  factsKey: z.string().min(1),
  /** The model wrote it (checked by code), or the template did. */
  source: z.enum(['ai', 'template']),
  /** When it was written (server clock). */
  createdAt: IsoDateTimeSchema,
  trigger: BriefTriggerSchema,
  /** Day of the demo it speaks of. */
  demoToday: IsoDateSchema,
  /** 3 to 5 points. */
  points: z.array(BriefPointSchema),
  /** 1 to 3 decisions. */
  decisions: z.array(BriefDecisionSchema),
  /** The model call (cost, duration, model, replayed), or null for the template. */
  ai: AiCallMetaSchema.nullable(),
  /** Why the template was used instead of the model, in French, or null. */
  failure: z.string().nullable(),
  verification: BriefVerificationSchema,
  /** The facts it was written from. */
  facts: z.array(BriefFactSchema),
});
export type Brief = z.infer<typeof BriefSchema>;

/**
 * The briefs kept by the app (collection `briefs` of the Store, part of the demo state): oldest
 * first, 20 at most; the one shown is the newest written for the current facts (`factsKey`).
 */
export const BriefListSchema = z.array(BriefSchema);
export type BriefList = z.infer<typeof BriefListSchema>;

/** The cost of the model calls of the day (server clock, Paris day). */
export const BriefCostSchema = z.object({
  usd: z.number().min(0),
  calls: z.number().int().min(0),
  replayed: z.number().int().min(0),
});
export type BriefCost = z.infer<typeof BriefCostSchema>;

/** `GET /api/brief`: everything the home page shows. */
export const BriefViewSchema = z.object({
  /**
   * `fresh`: a brief was written from the current facts; `stale`: the facts changed since the
   * last brief; `missing`: no brief yet; `empty`: nothing analyzed. When `stale` or `missing`, the
   * brief shown is the template of the current facts (its figures are those of now).
   */
  status: z.enum(['fresh', 'stale', 'missing', 'empty']),
  demoToday: IsoDateSchema,
  /** The brief shown, or null when nothing is analyzed yet. */
  brief: BriefSchema.nullable(),
  /** The current facts. */
  facts: z.array(BriefFactSchema),
  /** Moves since the reference photo (diff of « Arbitrer »), the main ones first. */
  moves: z.array(RankChangeSchema),
  /** Photo the moves come from, or null when no photo was taken. */
  baseline: BriefBaselineSchema.nullable(),
  /** The window of « what changed ». */
  window: BriefWindowSchema,
  /** Preset of the weights the ranking uses (« Équilibré »), or null for custom weights. */
  weightsLabel: z.string().nullable(),
  /** The feedbacks cited by the facts, for the evidence chips. */
  evidence: z.array(BriefEvidenceCardSchema),
  /** Names of the needs, items and stories cited (chips). */
  names: z.record(z.string(), z.string()),
  /** The summary line. */
  summary: z.array(BriefSummaryChipSchema),
  /** Cost of the model calls of the day. */
  costToday: BriefCostSchema,
  /** The generation running, if any. */
  job: JobViewSchema.nullable(),
  /** The last brief written, when it was written from other facts (« stale »), or null. */
  previous: z
    .object({
      id: z.string().min(1),
      createdAt: IsoDateTimeSchema,
      source: z.enum(['ai', 'template']),
    })
    .nullable(),
  /** What changed since that brief, in words. */
  changedSinceBrief: z.array(z.string()),
  /** Set when a development dataset is loaded (never the demo state). */
  devFixture: z.object({ label: z.string().min(1), loadedAt: IsoDateTimeSchema }).nullable(),
  /** What changes a decision since the reference photo, computed by code (shown first). */
  highlights: z.array(DecisionHighlightSchema).default([]),
  /** The arbitration of the Must when they pass their ceiling, or null. */
  arbitrage: MustArbitrageSchema.nullable().default(null),
});
export type BriefView = z.infer<typeof BriefViewSchema>;

/** `POST /api/brief/regenerate`. */
export const BriefRegenerateRequestSchema = z.object({
  /** Writes again even when a brief exists for the current facts (the « Régénérer » button). */
  force: z.boolean().default(false),
  trigger: BriefTriggerSchema.default('manual'),
});
export type BriefRegenerateRequest = z.infer<typeof BriefRegenerateRequestSchema>;

/** What a generation job returns. */
export const BriefJobResultSchema = z.object({
  briefId: z.string().min(1),
  source: z.enum(['ai', 'template']),
  /** False when a brief already existed for these facts (nothing called). */
  generated: z.boolean(),
  costUsd: z.number().min(0),
  durationMs: z.number().int().min(0),
  failure: z.string().nullable(),
});
export type BriefJobResult = z.infer<typeof BriefJobResultSchema>;
