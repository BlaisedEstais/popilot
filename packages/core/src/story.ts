/**
 * Bloc « Formaliser » : a user story ready for the team. Its acceptance criteria are French
 * Gherkin scenarios (official Cucumber keywords), its INVEST check is letter by letter (two
 * letters checked by code, four judged by the model and said so), its estimate compares it with
 * the team's reference stories, and it keeps the trace of how it was written (the verbatims it
 * rests on, the review and what the revision did with it). Pure schemas; the deterministic
 * checks live next to this file, in `src/core/stories/`.
 */
import { z } from 'zod';
import {
  AccountIdSchema,
  AreaIdSchema,
  BacklogIdSchema,
  ChannelSchema,
  FeedbackIdSchema,
  IsoDateTimeSchema,
  NeedIdSchema,
  PlanIdSchema,
  ProspectIdSchema,
  StoryIdSchema,
  StoryPointsSchema,
} from './common.ts';

// ---------------------------------------------------------------------------------------------
// Gherkin
// ---------------------------------------------------------------------------------------------

/**
 * Official French keywords of Gherkin, from Cucumber's `gherkin-languages.json` (« fr », read on
 * 18/11/2026), without their trailing space. The generic `*` step keyword is left out.
 */
export const GHERKIN_FR = {
  feature: ['Fonctionnalité'],
  background: ['Contexte'],
  rule: ['Règle'],
  scenario: ['Scénario', 'Exemple'],
  scenarioOutline: ['Plan du scénario', 'Plan du Scénario'],
  examples: ['Exemples'],
  given: [
    'Soit',
    'Sachant que',
    "Sachant qu'",
    'Sachant',
    'Etant donné que',
    "Etant donné qu'",
    'Etant donné',
    'Etant donnée',
    'Etant donnés',
    'Etant données',
    'Étant donné que',
    "Étant donné qu'",
    'Étant donné',
    'Étant donnée',
    'Étant donnés',
    'Étant données',
  ],
  when: ['Quand', 'Lorsque', "Lorsqu'"],
  // biome-ignore lint/suspicious/noThenProperty: Cucumber's own name of the « Alors » family (never awaited).
  then: ['Alors', 'Donc'],
  and: ['Et que', "Et qu'", 'Et'],
  but: ['Mais que', "Mais qu'", 'Mais'],
} as const;

/** Families of steps: a step's keyword says which one it belongs to. */
export const GHERKIN_STEP_ROLES = ['given', 'when', 'then', 'and', 'but'] as const;
export const GherkinStepRoleSchema = z.enum(GHERKIN_STEP_ROLES);
export type GherkinStepRole = z.infer<typeof GherkinStepRoleSchema>;

/** Every official French step keyword (the PO may type any of them). */
export const GHERKIN_KEYWORDS = [
  ...GHERKIN_FR.given,
  ...GHERKIN_FR.when,
  ...GHERKIN_FR.then,
  ...GHERKIN_FR.and,
  ...GHERKIN_FR.but,
] as const;
export const GherkinKeywordSchema = z.enum(GHERKIN_KEYWORDS);
export type GherkinKeyword = z.infer<typeof GherkinKeywordSchema>;

/** One step of a scenario (« Étant donné que le planning contient 2 870 tâches »). */
export const GherkinStepSchema = z.object({
  /** Official French keyword, as written (« Étant donné que », « Quand », « Alors », « Et »…). */
  keyword: GherkinKeywordSchema,
  /** The step, without its keyword. */
  text: z.string().min(1),
});

/** What a scenario covers: the main path, an edge case, or an error or degraded case. */
export const SCENARIO_KINDS = ['nominal', 'edge', 'error'] as const;
export const ScenarioKindSchema = z.enum(SCENARIO_KINDS);
export type ScenarioKind = z.infer<typeof ScenarioKindSchema>;

/** One acceptance criterion, as a Gherkin scenario. */
export const GherkinScenarioSchema = z.object({
  /** Scenario title (after « Scénario: »). */
  title: z.string().min(1),
  /** Main path, edge case or error case (exported as a tag: `@nominal`, `@cas-limite`, `@erreur`). */
  kind: ScenarioKindSchema,
  /** Steps, in order. */
  steps: z.array(GherkinStepSchema).min(1),
  /** Feedbacks that motivated this scenario (exported as a `# Preuves :` comment). */
  sourceFeedbackIds: z.array(FeedbackIdSchema),
});

// ---------------------------------------------------------------------------------------------
// INVEST, estimate, split, readiness
// ---------------------------------------------------------------------------------------------

/** The six INVEST letters (Bill Wake, 2003). */
export const INVEST_CRITERIA = [
  'independent',
  'negotiable',
  'valuable',
  'estimable',
  'small',
  'testable',
] as const;
export const InvestCriterionSchema = z.enum(INVEST_CRITERIA);
export type InvestCriterion = z.infer<typeof InvestCriterionSchema>;

/** Letters only a judgment can settle (given by the review, and shown as such). */
export const JUDGED_INVEST_CRITERIA = [
  'independent',
  'negotiable',
  'valuable',
  'estimable',
] as const;
export const JudgedInvestCriterionSchema = z.enum(JUDGED_INVEST_CRITERIA);

/** Who settled an INVEST letter or a readiness item. */
export const CheckSourceSchema = z.enum([
  /** A deterministic rule of `src/core/stories/` (points, Gherkin structure…). */
  'code',
  /** The model's review (`critique_story`, or the revision after it). */
  'model',
]);
export type CheckSource = z.infer<typeof CheckSourceSchema>;

/** The check of one INVEST letter. */
export const InvestCheckSchema = z.object({
  /** Letter checked. */
  criterion: InvestCriterionSchema,
  /** True when the story meets it. */
  ok: z.boolean(),
  /** Why, in French, and what to change if not. */
  comment: z.string().min(1),
  /** Rule of the code, or judgment of the model. */
  source: CheckSourceSchema,
});

/** How the story compares with one reference story of the backlog. */
export const EstimationAnchorSchema = z.object({
  /** Reference story (`isReference: true` in the workspace backlog). */
  backlogId: BacklogIdSchema,
  /** Its points, copied from the backlog by the code (never from the model). */
  points: StoryPointsSchema,
  /** This story compared with it. */
  comparison: z.enum(['smaller', 'similar', 'larger']),
  /** Why, in French. */
  rationale: z.string().min(1),
});

/** Estimate in story points, by comparison with at least two reference stories (triangulation). */
export const EstimationSchema = z.object({
  /** Points on the Fibonacci scale. */
  points: StoryPointsSchema,
  /** Reference stories compared. */
  anchors: z.array(EstimationAnchorSchema),
  /** What makes the story complex (« rendu de 3 000 tâches », « migration de données »). */
  complexityFactors: z.array(z.string().min(1)),
  /** How sure the estimate is. */
  confidence: z.enum(['low', 'medium', 'high']),
  /** The estimate in one or two sentences. */
  rationale: z.string(),
  /** Proposed by the model, or changed by the PO. */
  origin: z.enum(['model', 'po']),
  /** Points the model proposed before the PO changed them; null if unchanged. */
  proposedPoints: StoryPointsSchema.nullable(),
});

/** SPIDR patterns of story splitting (Mike Cohn). */
export const SPLIT_PATTERNS = ['spike', 'paths', 'interfaces', 'data', 'rules'] as const;
export const SplitPatternSchema = z.enum(SPLIT_PATTERNS);
export type SplitPattern = z.infer<typeof SplitPatternSchema>;

/** A smaller story proposed by the split: a vertical slice that can ship alone. */
export const SplitStorySchema = z.object({
  /** Title. */
  title: z.string().min(1),
  /** « En tant que… » (without the words). */
  asA: z.string().min(1),
  /** « je veux… ». */
  iWant: z.string().min(1),
  /** « afin de… ». */
  soThat: z.string().min(1),
  /** What this slice delivers, in one sentence. */
  scope: z.string().min(1),
  /** Estimate of this slice. */
  points: StoryPointsSchema,
});

/** A split proposal, when the story is 13 points or more, or not « Small ». */
export const SplitProposalSchema = z.object({
  /** Why split, in French. */
  reason: z.string().min(1),
  /** SPIDR pattern used. */
  pattern: SplitPatternSchema,
  /** The smaller stories, in the order to build them. */
  stories: z.array(SplitStorySchema).min(2),
  /** Stories created from this proposal by the PO (« Créer les stories découpées »). */
  createdStoryIds: z.array(StoryIdSchema),
});

/** One item of the Definition of Ready (a help for the refinement, never a gate). */
export const ReadinessItemSchema = z.object({
  /** The item, in French (« Critères d'acceptation testables »). */
  item: z.string().min(1),
  /** True when the story meets it. */
  ok: z.boolean(),
  /** Why, or what is missing. */
  note: z.string(),
});

// ---------------------------------------------------------------------------------------------
// Evidence and trace of the writing
// ---------------------------------------------------------------------------------------------

/** A verbatim the story rests on: an exact quote of a feedback, with who said it. */
export const StoryEvidenceSchema = z.object({
  /** Feedback quoted. */
  feedbackId: FeedbackIdSchema,
  /** Exact substring of the feedback (the quote of an extracted request, checked by code). */
  quote: z.string().min(1),
  /** Channel of the feedback. */
  channel: ChannelSchema,
  /** When it was received. */
  receivedAt: IsoDateTimeSchema,
  /** Customer account, or null. */
  accountId: AccountIdSchema.nullable(),
  /** Prospect, or null. */
  prospectId: ProspectIdSchema.nullable(),
  /** Name of the account or prospect (« Groupe Ardanel »), or « sans compte ». */
  who: z.string().min(1),
  /** Plan of the account or prospect, or null. */
  plan: PlanIdSchema.nullable(),
});

/** One model call of the writing chain, with its cost. */
export const StoryStepSchema = z.object({
  /** Step of the chain. */
  step: z.enum(['write', 'critique', 'revise', 'regenerate']),
  /** Section rewritten (regenerate only), else null. */
  section: z.string().nullable(),
  /** When the step ended. */
  at: IsoDateTimeSchema,
  /** Model that answered. */
  model: z.string().min(1),
  /** Ledger call id. */
  callId: z.string().min(1),
  /** Cost, in dollars. */
  costUsd: z.number().min(0),
  /** Duration, in milliseconds. */
  durationMs: z.number().int().min(0),
  /** True when replayed from a recording. */
  replayed: z.boolean(),
  /** True when the OpenAI backup answered. */
  fallback: z.boolean(),
});

/** Sections of a story, for the review, the regeneration and the PO edits. */
export const STORY_SECTIONS = [
  'story',
  'context',
  'criteria',
  'rules',
  'scope',
  'questions',
  'estimation',
  'split',
] as const;
export const StorySectionSchema = z.enum(STORY_SECTIONS);
export type StorySection = z.infer<typeof StorySectionSchema>;

/** What the review (`critique_story`) looks at, beyond the INVEST letters. */
export const REVIEW_CRITERIA = [
  ...INVEST_CRITERIA,
  'evidence',
  'clarity',
  'scope',
  'consistency',
] as const;
export const ReviewCriterionSchema = z.enum(REVIEW_CRITERIA);

/** One remark of the review, and what the revision did with it. */
export const ReviewFindingSchema = z.object({
  /** Remark id (`R1`…). */
  id: z.string().regex(/^R\d+$/),
  /** Section concerned. */
  section: StorySectionSchema,
  /** What is at stake. */
  criterion: ReviewCriterionSchema,
  /** How serious. */
  severity: z.enum(['blocking', 'major', 'minor']),
  /** The problem, in French. */
  problem: z.string().min(1),
  /** What to change. */
  suggestion: z.string().min(1),
  /** What the revision did: fixed, declined (with its reason), or nothing yet (no revision). */
  resolution: z.enum(['fixed', 'declined', 'open']),
  /** The revision's note (why fixed this way, or why declined); empty when open. */
  resolutionNote: z.string(),
});

/** The review of the draft: its verdict and remarks. */
export const StoryReviewSchema = z.object({
  /** Version of the story that came out of the review (a later edit makes it older). */
  version: z.number().int().min(1),
  /** Verdict of the reviewer on the draft. */
  verdict: z.enum(['ready', 'needs_revision']),
  /** The review in one sentence. */
  summary: z.string(),
  /** Remarks. */
  findings: z.array(ReviewFindingSchema),
  /** True when a revision followed (it is skipped when nothing major was found). */
  revised: z.boolean(),
  /** Automatic checks passed on the draft, before the revision (`passed` of `total`). */
  draftChecks: z.object({ passed: z.number().int().min(0), total: z.number().int().min(0) }),
});

/** How the story was written: by whom, from what, at what cost. */
export const StoryGenerationSchema = z.object({
  /** Model calls, in order. */
  steps: z.array(StoryStepSchema),
  /** The review, or null for a story that did not go through the chain (a sketch). */
  review: StoryReviewSchema.nullable(),
  /**
   * Numbers found in what the model was given about the need (verbatims, item, figures),
   * normalized (`2870`, `2,5`): a number of a criterion absent from this list is a proposal of the
   * model, shown « à valider ».
   */
  knownNumbers: z.array(z.string()),
  /** True once the PO changed the story by hand. */
  editedByPo: z.boolean(),
});

// ---------------------------------------------------------------------------------------------
// The story
// ---------------------------------------------------------------------------------------------

/** Where a story stands. */
export const StoryStatusSchema = z.enum([
  /** Created from a split proposal: the story sentence and estimate only, to be written. */
  'sketch',
  /** Written by Boussole (draft, review, revision), to be read by the PO. */
  'draft',
  /** Edited by the PO, not validated yet (the « Arbitrer » block counts its estimate as read). */
  'reviewed',
  /** Accepted by the PO. */
  'accepted',
]);
export type StoryStatus = z.infer<typeof StoryStatusSchema>;

/** A user story, as stored. */
export const UserStorySchema = z.object({
  /** Story id (`US-001`). */
  id: StoryIdSchema,
  /** Prioritized item it comes from: a backlog id (`JAL-134`), or a need id (`N-004`) for a new need. */
  itemId: z.string().min(1),
  /** Backlog item it details, or null. */
  backlogId: BacklogIdSchema.nullable(),
  /** Needs behind the story. */
  needIds: z.array(NeedIdSchema),
  /** Product area of the item, or null. */
  area: AreaIdSchema.nullable(),
  /** Story it was split from, or null. */
  parentId: StoryIdSchema.nullable(),
  /** Short title (Jira « Summary »). */
  title: z.string().min(1),
  /** Persona of the workspace (`personas[].id`). */
  personaId: z.string().min(1),
  /** « En tant que… » (without the words). */
  asA: z.string().min(1),
  /** « je veux… ». */
  iWant: z.string().min(1),
  /** « afin de… ». */
  soThat: z.string().min(1),
  /** The triggering situation, job-story style (« Quand… », without the word); may be empty. */
  situation: z.string(),
  /** The why, for the team, with `[FB-0042]` references to the evidence. */
  context: z.string(),
  /** Verbatims behind the story. */
  evidence: z.array(StoryEvidenceSchema),
  /** Acceptance criteria, as Gherkin scenarios (empty for a sketch). */
  acceptanceCriteria: z.array(GherkinScenarioSchema),
  /** Business rules. */
  rules: z.array(z.string().min(1)),
  /** Edge cases to handle. */
  edgeCases: z.array(z.string().min(1)),
  /** What the story does not cover. */
  outOfScope: z.array(z.string().min(1)),
  /** Other work it depends on (backlog ids when they exist). */
  dependencies: z.array(z.string().min(1)),
  /** Questions for the team (Three Amigos), and thresholds to confirm. */
  openQuestions: z.array(z.string().min(1)),
  /** Estimate. */
  estimation: EstimationSchema,
  /** Split proposal, or null when the story is small enough. */
  split: SplitProposalSchema.nullable(),
  /** INVEST check, one entry per letter (computed again at each save). */
  invest: z.array(InvestCheckSchema),
  /** Definition of Ready (computed again at each save). */
  definitionOfReady: z.array(ReadinessItemSchema),
  /** Status. */
  status: StoryStatusSchema,
  /** Version, incremented at each change (regenerated section, PO edit). */
  version: z.number().int().min(1),
  /** How it was written. */
  generation: StoryGenerationSchema,
  /** Creation date. */
  createdAt: IsoDateTimeSchema,
  /** Last change. */
  updatedAt: IsoDateTimeSchema,
});

export type GherkinStep = z.infer<typeof GherkinStepSchema>;
export type GherkinScenario = z.infer<typeof GherkinScenarioSchema>;
export type InvestCheck = z.infer<typeof InvestCheckSchema>;
export type JudgedInvestCriterion = z.infer<typeof JudgedInvestCriterionSchema>;
export type EstimationAnchor = z.infer<typeof EstimationAnchorSchema>;
export type Estimation = z.infer<typeof EstimationSchema>;
export type SplitStory = z.infer<typeof SplitStorySchema>;
export type SplitProposal = z.infer<typeof SplitProposalSchema>;
export type ReadinessItem = z.infer<typeof ReadinessItemSchema>;
export type StoryEvidence = z.infer<typeof StoryEvidenceSchema>;
export type StoryStep = z.infer<typeof StoryStepSchema>;
export type ReviewFinding = z.infer<typeof ReviewFindingSchema>;
export type StoryReview = z.infer<typeof StoryReviewSchema>;
export type StoryGeneration = z.infer<typeof StoryGenerationSchema>;
export type UserStory = z.infer<typeof UserStorySchema>;
