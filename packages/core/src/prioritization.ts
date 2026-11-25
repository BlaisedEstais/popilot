/**
 * Bloc « Arbitrer » : the inputs of each framework (RICE, MoSCoW, weighted score), where every
 * value comes from (computed, proposed by the model, set by the PO, estimated by the team or by a
 * story), the explanation of a rank, and the snapshots and diffs of the ranking.
 *
 * What is stored (`PrioritizationStateSchema`) is small: per item, the model's last proposal and
 * the PO's corrections; the weights; the snapshots. Everything else (facts, RICE, scores, ranks)
 * is recomputed from the needs, the feedbacks and the workspace by the pure functions of
 * `src/core/scoring/`, on the server and in the browser alike. Scores are never computed by the
 * model.
 */
import { z } from 'zod';
import {
  AccountIdSchema,
  AreaIdSchema,
  BacklogIdSchema,
  ChannelSchema,
  EvidenceRefSchema,
  FeedbackIdSchema,
  FeedbackTypeSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  NeedIdSchema,
  ObjectiveIdSchema,
  PlanIdSchema,
  ProspectIdSchema,
  SignalSchema,
  UrgencySchema,
} from './common.ts';
import { NeedStatusSchema, TrendSchema, WeeklyCountSchema } from './need.ts';
import { BacklogStatusSchema, BacklogTypeSchema } from './workspace.ts';

// ---------------------------------------------------------------------------------------------
// Scales
// ---------------------------------------------------------------------------------------------

/** RICE impact scale (Intercom): 3 massive, 2 high, 1 medium, 0.5 low, 0.25 minimal. */
export const RICE_IMPACTS = [3, 2, 1, 0.5, 0.25] as const;
export const RiceImpactSchema = z.literal(RICE_IMPACTS);
/** The impact scale in words, as the model answers it (mapped to numbers by code). */
export const IMPACT_LEVELS = ['massif', 'fort', 'moyen', 'faible', 'minime'] as const;
export const ImpactLevelSchema = z.enum(IMPACT_LEVELS);
/** Number of each impact level. */
export const IMPACT_VALUE: Record<ImpactLevel, RiceImpact> = {
  massif: 3,
  fort: 2,
  moyen: 1,
  faible: 0.5,
  minime: 0.25,
};
/** RICE confidence: 100 %, 80 % or 50 %. */
export const RICE_CONFIDENCES = [1, 0.8, 0.5] as const;
export const RiceConfidenceSchema = z.literal(RICE_CONFIDENCES);

/**
 * Effort scale proposed by the model, in story points: the team's Fibonacci scale (1 to 13),
 * extended to 20 and 40 for an epic, as Mike Cohn does. The PO may type any other value.
 */
export const EFFORT_POINTS = [1, 2, 3, 5, 8, 13, 20, 40] as const;
export const EffortPointsSchema = z.literal(EFFORT_POINTS);
/** Effort a PO may type, in points. */
export const EffortValueSchema = z.number().positive().max(200);

/** MoSCoW categories (DSDM). */
export const MOSCOW = ['must', 'should', 'could', 'wont'] as const;
export const MoscowSchema = z.enum(MOSCOW);

/**
 * DSDM rules of the capacity check (Agile Business Consortium, read on 18/11/2026):
 * the Must items take at most 60 % of the effort of the cycle, and about 20 % of it is kept in
 * Could as a contingency. Must + Should ≤ 80 % follows from these two; « 60/20/20 » is only a
 * common reading, DSDM leaves the Should/Could split to the team.
 */
export const MOSCOW_LIMITS = { must: 0.6, couldReserve: 0.2, mustShould: 0.8 } as const;

// ---------------------------------------------------------------------------------------------
// Provenance
// ---------------------------------------------------------------------------------------------

/**
 * Where an input of the frameworks comes from: a calculation, the model, the PO, the team's
 * estimate in the backlog, the estimate of a user story (bloc « Formaliser »), or nothing yet.
 */
export const InputOriginSchema = z.enum(['computed', 'model', 'po', 'backlog', 'story', 'pending']);

/**
 * A value with its provenance: what it is, where it comes from, why, on which evidence, and what
 * was proposed before the PO changed it.
 */
export function sourced<T extends z.ZodType>(value: T) {
  return z.object({
    /** The value used by the scores (null while nothing proposes one). */
    value,
    /** Computed by code, proposed by the model, set by the PO, estimated by the team or a story. */
    origin: InputOriginSchema,
    /** Why this value, in French (the rule applied, the model's justification or the PO's note). */
    rationale: z.string().min(1),
    /** Feedbacks that support the value. */
    evidence: z.array(EvidenceRefSchema),
    /** Value proposed by the code or the model before the PO changed it; null if unchanged. */
    proposed: value.nullable(),
    /** What the value refers to (`JAL-134`, `US-003`, the model name), or null. */
    ref: z.string().nullable().default(null),
    /** When the PO changed it, or null. */
    changedAt: IsoDateTimeSchema.nullable().default(null),
  });
}

// ---------------------------------------------------------------------------------------------
// The model's proposal (`score_item`)
// ---------------------------------------------------------------------------------------------

/** One reason of a proposal, with the feedbacks that ground it. */
export const ProposalReasonDraftSchema = z.object({
  text: z
    .string()
    .min(1)
    .describe(
      'Une raison en une phrase, avec le chiffre qui la fonde, recopié tel qu’il est donné dans les faits.',
    ),
  feedbackIds: z
    .array(FeedbackIdSchema)
    .describe('Identifiants FB-… des retours qui fondent cette raison (parmi ceux fournis).'),
});

/** How the model compares the item with one reference story (anchor of the estimate). */
export const EffortAnchorSchema = z.object({
  backlogId: BacklogIdSchema.describe('Identifiant d’une story de référence fournie (JAL-…).'),
  points: z.number().describe('Les points de cette story de référence, tels qu’ils sont fournis.'),
  comparison: z
    .enum(['smaller', 'similar', 'larger'])
    .describe('L’item comparé à cette référence : plus petit, comparable ou plus gros.'),
});

/** What the model fills for one item (the structured output of `score_item`). */
// The `.describe()` texts are sent to the model with the schema (the JSDoc is not).
export const ScoreItemDraftSchema = z.object({
  impact: z.object({
    level: ImpactLevelSchema.describe(
      'Impact par compte touché, sur l’échelle d’Intercom : massif (3), fort (2), moyen (1), faible (0,5), minime (0,25).',
    ),
    rationale: z
      .string()
      .min(1)
      .describe('Pourquoi ce niveau, en une ou deux phrases (gravité, effet sur le travail).'),
    feedbackIds: z
      .array(FeedbackIdSchema)
      .describe('Retours qui montrent cet impact (identifiants FB-… fournis).'),
  }),
  moscow: z.object({
    category: MoscowSchema.describe('Catégorie MoSCoW pour le cycle en cours.'),
    ifNotDone: z
      .string()
      .min(1)
      .describe('Test de DSDM : que se passe-t-il si on ne le fait pas pendant ce cycle ?'),
    workaround: z
      .string()
      .nullable()
      .describe(
        'Contournement connu, même manuel ou pénible (null s’il n’en existe aucun). Un Must n’a pas de contournement.',
      ),
    rule: z
      .string()
      .min(1)
      .describe(
        'La règle appliquée, en quelques mots (« Must : régression bloquante chez 2 comptes Enterprise »).',
      ),
  }),
  alignment: z
    .array(
      z.object({
        objectiveId: ObjectiveIdSchema.describe('Identifiant de l’objectif (O1, O2…).'),
        score: z
          .number()
          .int()
          .min(0)
          .max(3)
          .describe(
            '0 aucun lien, 1 lien indirect, 2 contribue nettement, 3 décisif pour l’objectif.',
          ),
        rationale: z.string().min(1).describe('Pourquoi, en une phrase.'),
      }),
    )
    .describe('Une entrée par objectif du trimestre, dans l’ordre donné.'),
  effort: z
    .object({
      points: EffortPointsSchema.describe(
        'Estimation en points : 1, 2, 3, 5, 8, 13, ou 20 et 40 pour une épopée à découper.',
      ),
      anchors: z
        .array(EffortAnchorSchema)
        .describe('Au moins deux stories de référence comparées (triangulation).'),
      rationale: z.string().min(1).describe('Ce qui fait la taille, en une ou deux phrases.'),
    })
    .nullable()
    .describe(
      'Estimation de l’effort, seulement si les faits disent qu’aucune estimation n’existe ; sinon null.',
    ),
  reasons: z
    .array(ProposalReasonDraftSchema)
    .max(3)
    .describe('Trois raisons au plus qui justifient la priorité, chacune avec ses retours.'),
  wouldChangeIf: z
    .array(z.string().min(1))
    .max(3)
    .describe('Ce qui te ferait changer d’avis (un fait nouveau, une estimation, un objectif…).'),
});

/** What is kept of the model's proposal for an item, with the call that produced it. */
export const ScoreProposalSchema = z.object({
  /** Impact proposed. */
  impact: z.object({
    value: RiceImpactSchema,
    rationale: z.string().min(1),
    feedbackIds: z.array(FeedbackIdSchema),
  }),
  /** MoSCoW category proposed, with the DSDM test. */
  moscow: z.object({
    category: MoscowSchema,
    ifNotDone: z.string().min(1),
    workaround: z.string().nullable(),
    rule: z.string().min(1),
  }),
  /** Alignment with each objective. */
  alignment: z.array(
    z.object({
      objectiveId: ObjectiveIdSchema,
      score: z.number().int().min(0).max(3),
      rationale: z.string().min(1),
    }),
  ),
  /** Effort estimate, when no other estimate existed at scoring time. */
  effort: z
    .object({
      points: EffortPointsSchema,
      anchors: z.array(
        z.object({
          backlogId: BacklogIdSchema,
          points: z.number(),
          comparison: z.enum(['smaller', 'similar', 'larger']),
        }),
      ),
      rationale: z.string().min(1),
    })
    .nullable(),
  /** Reasons of the priority. */
  reasons: z.array(z.object({ text: z.string().min(1), feedbackIds: z.array(FeedbackIdSchema) })),
  /** What would change the model's mind. */
  wouldChangeIf: z.array(z.string().min(1)),
  /** Model that answered. */
  model: z.string().min(1),
  /** When. */
  at: IsoDateTimeSchema,
  /** True when the answer was replayed from a recording. */
  replayed: z.boolean(),
  /** Cost of the call, in dollars. */
  costUsd: z.number().min(0),
  /** Feedbacks the model saw (to tell when the proposal is out of date). */
  evidenceIds: z.array(FeedbackIdSchema),
});

// ---------------------------------------------------------------------------------------------
// The PO's corrections
// ---------------------------------------------------------------------------------------------

/** Inputs the PO may change. */
export const INPUT_KEYS = [
  'reach',
  'impact',
  'confidence',
  'effort',
  'moscow',
  'alignment',
] as const;
export const InputKeySchema = z.enum(INPUT_KEYS);

/** One correction of the PO, with its note. */
export const PoOverrideSchema = z.object({
  /** Input changed. */
  input: InputKeySchema,
  /** Objective, for an alignment; null otherwise. */
  objectiveId: ObjectiveIdSchema.nullable(),
  /** New value (a number, or a MoSCoW category). */
  value: z.union([z.number(), MoscowSchema]),
  /** Why, in the PO's words. */
  note: z.string().min(1),
  /** When. */
  at: IsoDateTimeSchema,
});

/** What is stored for one item: the model's last proposal and the PO's corrections. */
export const ItemRecordSchema = z.object({
  /** Item (`JAL-134`, or `N-004` for a new need). */
  itemId: z.string().min(1),
  /** Last proposal of the model, or null. */
  proposal: ScoreProposalSchema.nullable(),
  /** Corrections of the PO. */
  overrides: z.array(PoOverrideSchema),
});

// ---------------------------------------------------------------------------------------------
// Facts computed for an item (from the needs, the feedbacks, the analyses, the workspace)
// ---------------------------------------------------------------------------------------------

/** One feedback behind an item, as the frameworks see it. */
export const EvidenceFactSchema = z.object({
  feedbackId: FeedbackIdSchema,
  /** Id in its source (`mail-031.eml`, `48253`…), to go back to it (and for the evals). */
  sourceId: z.string().min(1),
  channel: ChannelSchema,
  receivedAt: IsoDateTimeSchema,
  /** Organisation it comes from (account, prospect), or null (a lost deal note, for instance). */
  accountId: AccountIdSchema.nullable(),
  prospectId: ProspectIdSchema.nullable(),
  /** Name shown (« Groupe Ardanel », « Mutuelle Varenne (prospect) », « sans compte »). */
  orgLabel: z.string().min(1),
  /** Plan of the account or of the deal, or null. */
  plan: PlanIdSchema.nullable(),
  /** From the analysis (bloc « Comprendre »), null while not analyzed. */
  type: FeedbackTypeSchema.nullable(),
  urgency: UrgencySchema.nullable(),
  signals: z.array(SignalSchema),
  /** Exact quotes of the requests of this item's needs. */
  quotes: z.array(z.string().min(1)),
  /** Needs of the item this feedback expresses. */
  needIds: z.array(NeedIdSchema),
  /** True when it is within the reach window (90 days before `demoToday`). */
  inWindow: z.boolean(),
});

/** An account behind an item. */
export const AccountFactSchema = z.object({
  id: AccountIdSchema,
  name: z.string().min(1),
  plan: PlanIdSchema,
  seats: z.number().int().min(0),
  arrEUR: z.number().min(0),
  renewalDate: IsoDateSchema,
});

/** A prospect behind an item. */
export const ProspectFactSchema = z.object({
  id: ProspectIdSchema,
  name: z.string().min(1),
  plan: PlanIdSchema,
  potentialArrEUR: z.number().min(0),
  stage: z.string().min(1),
});

/** The urgency signals of an item, counted by organisation (not by message). */
export const UrgencyFactsSchema = z.object({
  /** Points: 3 per organisation blocked now, 2 per churn threat, 1 per blocked sale, 1 per organisation in high urgency, +3 when emerging. */
  points: z.number().min(0),
  /** Organisations with a feedback in critical urgency (work blocked now). */
  critical: z.array(z.string()),
  /** Organisations in high urgency (and not critical). */
  high: z.array(z.string()),
  /** Organisations that threaten to leave. */
  churn: z.array(z.string()),
  /** Organisations whose signature or extension is blocked. */
  sales: z.array(z.string()),
  /** True when one of the needs is emerging. */
  emerging: z.boolean(),
  /** Feedbacks flagged as an injection attempt: they count for the reach, never for the urgency. */
  injectionsIgnored: z.array(FeedbackIdSchema),
});

/** Everything the code computes about an item. */
export const ItemFactsSchema = z.object({
  evidence: z.array(EvidenceFactSchema),
  /** Accounts with a feedback in the window. */
  accounts: z.array(AccountFactSchema),
  /** Prospects with a feedback in the window. */
  prospects: z.array(ProspectFactSchema),
  /** Feedbacks without account nor prospect (each one an organisation). */
  anonymous: z.number().int().min(0),
  /** Channels of the feedbacks in the window. */
  channels: z.array(ChannelSchema),
  /** Feedbacks in the window. */
  occurrences: z.number().int().min(0),
  firstSeenAt: IsoDateTimeSchema.nullable(),
  lastSeenAt: IsoDateTimeSchema.nullable(),
  /** Days between the last occurrence and `demoToday`, or null. */
  daysSinceLast: z.number().int().nullable(),
  /** ARR of the accounts, in euros. */
  arrEUR: z.number().min(0),
  /** Potential ARR of the prospects, in euros. */
  potentialArrEUR: z.number().min(0),
  /** Seats of the accounts (reach in users). */
  seats: z.number().int().min(0),
  urgency: UrgencyFactsSchema,
  /** Trend of the needs (bloc « Comprendre »), null without needs. */
  trend: TrendSchema.nullable(),
  trendExplanation: z.string().nullable(),
  /** Occurrences per week (sum of the needs' series). */
  weekly: z.array(WeeklyCountSchema),
});

// ---------------------------------------------------------------------------------------------
// The resolved item, as the API returns it
// ---------------------------------------------------------------------------------------------

/** The four RICE inputs of an item. Score = reach × impact × confidence / effort, in code. */
export const RiceInputsSchema = z.object({
  /** Reach: distinct accounts concerned over the last 90 days, computed from the evidence. */
  reach: sourced(z.number().int().min(0)),
  /** Same reach in users (seats of these accounts), shown next to the accounts. */
  reachUsers: z.number().int().min(0),
  /** Impact on the Intercom scale, proposed by the model with its justification. */
  impact: sourced(RiceImpactSchema.nullable()),
  /** Confidence, given by a written rule (organisations, channels, recency, estimate reliability). */
  confidence: sourced(RiceConfidenceSchema),
  /** Effort in story points (PO, then story, then backlog, then model), null while unknown. */
  effort: sourced(EffortValueSchema.nullable()).extend({
    /** Same effort in team-weeks (points ÷ velocity per week), null while unknown. */
    weeks: z.number().min(0).nullable().default(null),
    /** Anchors of the model's estimate, when the model estimated it. */
    anchors: z
      .array(
        z.object({
          backlogId: BacklogIdSchema,
          points: z.number(),
          comparison: z.enum(['smaller', 'similar', 'larger']),
        }),
      )
      .default([]),
  }),
});

/** One criterion of the confidence rule, met or not. */
export const ConfidenceCriterionSchema = z.object({
  criterion: z.enum(['organisations', 'channels', 'recency', 'estimate']),
  ok: z.boolean(),
  /** The figure and the threshold, in French (« 9 organisations (au moins 3) »). */
  detail: z.string().min(1),
});

/** The MoSCoW category of an item and the written rule behind it. */
export const MoscowAssessmentSchema = z.object({
  /** Category used, null while nothing proposes one. */
  category: MoscowSchema.nullable(),
  /** Proposed by the model, set by the PO, or pending. */
  origin: InputOriginSchema,
  /** Written rule that applies (« Must : bloque des signatures, objectif O2 »). */
  rule: z.string().min(1),
  /** DSDM test: what happens if it is not done this cycle. */
  ifNotDone: z.string().nullable().default(null),
  /** Known workaround, if any. */
  workaround: z.string().nullable().default(null),
  /** Why, in French (the model's rule, or the PO's note). */
  rationale: z.string().min(1),
  /** Feedbacks that support the category. */
  evidence: z.array(EvidenceRefSchema),
  /** Category proposed before the PO changed it; null if unchanged. */
  proposed: MoscowSchema.nullable(),
  changedAt: IsoDateTimeSchema.nullable().default(null),
});

/** How much an item serves one objective of the quarter (0 to 3). */
export const ObjectiveAlignmentSchema = z.object({
  objectiveId: ObjectiveIdSchema,
  /** Score from 0 (no link) to 3 (decisive for the objective). */
  score: z.number().int().min(0).max(3),
  /** Justification, in French. */
  rationale: z.string().min(1),
  /** Proposed by the model, or set by the PO. */
  origin: InputOriginSchema,
  /** Score proposed before the PO changed it; null if unchanged. */
  proposed: z.number().int().min(0).max(3).nullable(),
  changedAt: IsoDateTimeSchema.nullable().default(null),
});

/** The numbers the frameworks rank on; also what a snapshot freezes. */
export const ScoringRowSchema = z.object({
  itemId: z.string().min(1),
  title: z.string().min(1),
  reach: z.number().min(0),
  reachUsers: z.number().int().min(0),
  impact: RiceImpactSchema.nullable(),
  confidence: RiceConfidenceSchema,
  effortPoints: z.number().positive().nullable(),
  moscow: MoscowSchema.nullable(),
  alignment: z.array(z.object({ objectiveId: ObjectiveIdSchema, score: z.number().min(0) })),
  arrEUR: z.number().min(0),
  potentialArrEUR: z.number().min(0),
  urgency: z.object({
    points: z.number().min(0),
    critical: z.number().int().min(0),
    high: z.number().int().min(0),
    churn: z.number().int().min(0),
    sales: z.number().int().min(0),
    emerging: z.boolean(),
  }),
  trend: TrendSchema.nullable(),
  evidenceIds: z.array(FeedbackIdSchema),
});

/** Something to prioritize: an existing backlog item or a new need, resolved for the API. */
export const PriorityItemSchema = z.object({
  /** The backlog id when attached (`JAL-101`), else the need id (`N-004`). */
  id: z.string().min(1),
  /** Kind of item. */
  kind: z.enum(['backlog', 'need']),
  /** Title shown in the ranking. */
  title: z.string().min(1),
  /** Product area. */
  area: AreaIdSchema,
  /** Backlog item, or null for a new need. */
  backlogId: BacklogIdSchema.nullable(),
  /** The backlog item as the workspace describes it, or null. */
  backlog: z
    .object({
      type: BacklogTypeSchema,
      status: BacklogStatusSchema,
      storyPoints: z.number().nullable(),
      description: z.string(),
      labels: z.array(z.string()),
    })
    .nullable(),
  /** Needs behind the item. */
  needIds: z.array(NeedIdSchema),
  needs: z.array(
    z.object({
      id: NeedIdSchema,
      label: z.string().min(1),
      description: z.string().min(1),
      status: NeedStatusSchema,
    }),
  ),
  /** What the code computed. */
  facts: ItemFactsSchema,
  /** RICE inputs. */
  rice: RiceInputsSchema,
  /** The confidence rule, criterion by criterion. */
  confidenceRule: z.array(ConfidenceCriterionSchema),
  /** MoSCoW category. */
  moscow: MoscowAssessmentSchema,
  /** Alignment with each objective of the quarter ([] while not proposed). */
  alignment: z.array(ObjectiveAlignmentSchema),
  /** The model's reasons, with the feedbacks behind them. */
  reasons: z.array(z.object({ text: z.string().min(1), evidence: z.array(EvidenceRefSchema) })),
  /** What would change the model's mind. */
  wouldChangeIf: z.array(z.string()),
  /** The model's proposal: who, when, and whether new evidence arrived since. */
  proposal: z
    .object({
      model: z.string().min(1),
      at: IsoDateTimeSchema,
      replayed: z.boolean(),
      costUsd: z.number().min(0),
      /** Feedbacks that arrived after the proposal. */
      newEvidenceIds: z.array(FeedbackIdSchema),
    })
    .nullable(),
  /** The numbers the frameworks rank on. */
  row: ScoringRowSchema,
});

// ---------------------------------------------------------------------------------------------
// Weighted score
// ---------------------------------------------------------------------------------------------

/** Criteria of the weighted score. */
export const CRITERIA = ['demand', 'value', 'alignment', 'urgency', 'ease'] as const;
export const CriterionSchema = z.enum(CRITERIA);
/** Value of each criterion, normalized from 0 to 1 by code. */
export const CriteriaValuesSchema = z.record(CriterionSchema, z.number().min(0).max(1));
/** Weight of each criterion (sliders, 0 to 5); the score function normalizes them. */
export const WeightsSchema = z.record(CriterionSchema, z.number().min(0));
/** Weight presets offered to the PO. */
export const WeightPresetIdSchema = z.enum(['balanced', 'retention', 'enterprise', 'quick_wins']);

/** A preset of weights (« Équilibré », « Rétention », « Croissance Enterprise », « Quick wins »). */
export const WeightPresetSchema = z.object({
  /** Preset id. */
  id: WeightPresetIdSchema,
  /** Name shown on the button. */
  label: z.string().min(1),
  /** When to use it, in French. */
  description: z.string().min(1),
  /** Weights it sets. */
  weights: WeightsSchema,
  /** Objective the alignment is measured on, or null for « the best of all objectives ». */
  objectiveFocus: ObjectiveIdSchema.nullable(),
});

// ---------------------------------------------------------------------------------------------
// Explanations, snapshots, diffs
// ---------------------------------------------------------------------------------------------

/** Frameworks the ranking can be read with. */
export const FrameworkSchema = z.enum(['rice', 'moscow', 'weighted']);

/** One reason of a rank, with its figure and its evidence. */
export const RankReasonSchema = z.object({
  /** The reason in French, with the figure that backs it (« 4 comptes Enterprise, 312 k€ d'ARR »). */
  text: z.string().min(1),
  /** Feedbacks behind the reason. */
  evidence: z.array(EvidenceRefSchema),
});

/** How two frameworks disagree on an item, and why (written by rules, not by the model). */
export const DivergenceSchema = z.object({
  itemId: z.string().min(1),
  /** The two readings compared. */
  pair: z.enum(['rice_weighted', 'rice_moscow', 'weighted_moscow']),
  /** Gap in ranks (0 for a category gap). */
  gap: z.number().int().min(0),
  /** One sentence in French, with the figures. */
  text: z.string().min(1),
});

/** Why an item has its rank, what would change it, and how the frameworks disagree. */
export const RankExplanationSchema = z.object({
  /** Item explained. */
  itemId: z.string().min(1),
  /** Framework of the rank. */
  framework: FrameworkSchema,
  /** Rank, 1 being the top (null when the framework cannot rank it yet). */
  rank: z.number().int().min(1).nullable(),
  /** How the score is made, with the figures (« 9 comptes × 3 × 80 % ÷ 0,6 sem. = 35,1 »). */
  formula: z.string().min(1),
  /** Facts computed by code, with their figures. */
  facts: z.array(z.string().min(1)),
  /** Three reasons at most from the model, with their evidence. */
  reasons: z.array(RankReasonSchema).max(3),
  /** What would change the model's mind. */
  wouldChangeIf: z.array(z.string().min(1)),
  /** What would change the rank, computed (« passerait 2e avec un effort de 5 points au plus »). */
  sensitivity: z.array(z.string().min(1)),
  /** How the other frameworks place the item, and why they differ. */
  divergences: z.array(DivergenceSchema),
});

/** A picture of the ranking, taken before and after each import, so that changes show as a diff. */
export const RankingSnapshotSchema = z.object({
  /** Snapshot id. */
  id: z.string().min(1),
  /** When it was taken. */
  takenAt: IsoDateTimeSchema,
  /** What triggered it. */
  trigger: z.enum(['import', 'live', 'manual', 'scoring', 'weights']),
  /** Short description, in French (« Avant le courrier du jour »). */
  label: z.string().min(1),
  /** Weights in use. */
  weights: WeightsSchema,
  /** Objective focus in use. */
  objectiveFocus: ObjectiveIdSchema.nullable(),
  /** Frozen inputs of every item (the ranks are recomputed from them). */
  rows: z.array(ScoringRowSchema),
});

/** One cause of a move, by input. */
export const ChangeCauseSchema = z.object({
  kind: z.enum([
    'evidence',
    'reach',
    'value',
    'urgency',
    'trend',
    'impact',
    'confidence',
    'effort',
    'moscow',
    'alignment',
    'passed',
    'scale',
    'new',
    'removed',
  ]),
  /** In French, with the figures (« ARR potentiel 332 736 € → 577 536 € »). */
  text: z.string().min(1),
});

/** How one item moved between two rankings, and why. */
export const RankChangeSchema = z.object({
  /** Item. */
  itemId: z.string().min(1),
  title: z.string().min(1),
  /** Kind of move. */
  change: z.enum(['up', 'down', 'new', 'removed', 'same']),
  /** Rank before, or null if new. */
  fromRank: z.number().int().min(1).nullable(),
  /** Rank after, or null if removed. */
  toRank: z.number().int().min(1).nullable(),
  /** Its own inputs that changed, and the items that passed it. */
  causes: z.array(ChangeCauseSchema),
  /** One sentence, in French. */
  cause: z.string(),
  /** Feedbacks that arrived for this item. */
  evidence: z.array(EvidenceRefSchema),
});

/** The diff between two rankings. */
export const RankingDiffSchema = z.object({
  /** Snapshot before. */
  fromSnapshotId: z.string().min(1),
  /** Snapshot after, or `current` for the ranking of now. */
  toSnapshotId: z.string().min(1),
  /** Framework compared. */
  framework: FrameworkSchema,
  /**
   * Moves: new items, then the items whose own inputs changed (best ranked first), then the ones
   * passed by another, then the swaps due to the scale, then the items gone. An item that kept
   * its rank and its inputs is left out.
   */
  changes: z.array(RankChangeSchema),
});

/** Everything the « Arbitrer » block keeps between two visits. */
export const PrioritizationStateSchema = z.object({
  /** Per item: the model's last proposal and the PO's corrections. */
  items: z.array(ItemRecordSchema),
  /** Current weights of the weighted score. */
  weights: WeightsSchema,
  /** Objective the alignment is measured on, or null for the best of all objectives. */
  objectiveFocus: ObjectiveIdSchema.nullable().default(null),
  /** Preset the weights come from, or null when the PO moved a slider. */
  presetId: WeightPresetIdSchema.nullable(),
  /** Snapshots, oldest first. */
  snapshots: z.array(RankingSnapshotSchema),
  /** Set when a development dataset was loaded (never shown as the demo state). */
  devFixture: z
    .object({ label: z.string().min(1), loadedAt: IsoDateTimeSchema })
    .nullable()
    .default(null),
});

// ---------------------------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------------------------

/** An item left out of the ranking, and why (in progress, for instance). */
export const ExcludedItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  reason: z.string().min(1),
  needIds: z.array(NeedIdSchema),
});

/** `GET /api/prioritization`: everything the page needs to rank in the browser. */
export const PrioritizationViewSchema = z.object({
  items: z.array(PriorityItemSchema),
  excluded: z.array(ExcludedItemSchema),
  weights: WeightsSchema,
  objectiveFocus: ObjectiveIdSchema.nullable(),
  presetId: WeightPresetIdSchema.nullable(),
  presets: z.array(WeightPresetSchema),
  objectives: z.array(z.object({ id: ObjectiveIdSchema, label: z.string(), target: z.string() })),
  team: z.object({
    velocityPointsPerSprint: z.number().positive(),
    sprintWeeks: z.number().positive(),
    capacityPoints: z.number().positive(),
    sprints: z.number().int().positive(),
    cycleLabel: z.string(),
  }),
  /** Snapshots, oldest first (without their rows). */
  snapshots: z.array(
    z.object({
      id: z.string().min(1),
      takenAt: IsoDateTimeSchema,
      trigger: RankingSnapshotSchema.shape.trigger,
      label: z.string().min(1),
    }),
  ),
  /** The last snapshot, in full, for « ce qui a bougé ». */
  baseline: RankingSnapshotSchema.nullable(),
  demoToday: IsoDateSchema,
  /** Set when a development dataset is loaded. */
  devFixture: PrioritizationStateSchema.shape.devFixture,
  /** Reference stories, for the effort anchors. */
  references: z.array(z.object({ id: BacklogIdSchema, title: z.string(), points: z.number() })),
});

/** `PUT /api/prioritization/weights`. */
export const WeightsUpdateSchema = z.object({
  weights: WeightsSchema,
  objectiveFocus: ObjectiveIdSchema.nullable(),
  presetId: WeightPresetIdSchema.nullable(),
});

/** `PUT /api/prioritization/items/:id/inputs`: a correction of the PO. */
export const OverrideRequestSchema = z.object({
  input: InputKeySchema,
  objectiveId: ObjectiveIdSchema.nullable().default(null),
  value: z.union([z.number(), MoscowSchema]),
  note: z
    .string()
    .trim()
    .min(1, 'Une note est obligatoire : elle dit pourquoi vous changez la valeur.'),
});

/** `POST /api/prioritization/snapshots`. */
export const SnapshotRequestSchema = z.object({
  trigger: RankingSnapshotSchema.shape.trigger.default('manual'),
  label: z.string().trim().min(1).max(120),
});

export type RiceImpact = z.infer<typeof RiceImpactSchema>;
export type ImpactLevel = z.infer<typeof ImpactLevelSchema>;
export type RiceConfidence = z.infer<typeof RiceConfidenceSchema>;
export type InputOrigin = z.infer<typeof InputOriginSchema>;
export type ScoreItemDraft = z.infer<typeof ScoreItemDraftSchema>;
export type ScoreProposal = z.infer<typeof ScoreProposalSchema>;
export type InputKey = z.infer<typeof InputKeySchema>;
export type PoOverride = z.infer<typeof PoOverrideSchema>;
export type ItemRecord = z.infer<typeof ItemRecordSchema>;
export type EvidenceFact = z.infer<typeof EvidenceFactSchema>;
export type AccountFact = z.infer<typeof AccountFactSchema>;
export type ProspectFact = z.infer<typeof ProspectFactSchema>;
export type UrgencyFacts = z.infer<typeof UrgencyFactsSchema>;
export type ItemFacts = z.infer<typeof ItemFactsSchema>;
export type RiceInputs = z.infer<typeof RiceInputsSchema>;
export type ConfidenceCriterion = z.infer<typeof ConfidenceCriterionSchema>;
export type Moscow = z.infer<typeof MoscowSchema>;
export type MoscowAssessment = z.infer<typeof MoscowAssessmentSchema>;
export type ObjectiveAlignment = z.infer<typeof ObjectiveAlignmentSchema>;
export type ScoringRow = z.infer<typeof ScoringRowSchema>;
export type PriorityItem = z.infer<typeof PriorityItemSchema>;
export type Criterion = z.infer<typeof CriterionSchema>;
export type CriteriaValues = z.infer<typeof CriteriaValuesSchema>;
export type Weights = z.infer<typeof WeightsSchema>;
export type WeightPresetId = z.infer<typeof WeightPresetIdSchema>;
export type WeightPreset = z.infer<typeof WeightPresetSchema>;
export type Framework = z.infer<typeof FrameworkSchema>;
export type RankReason = z.infer<typeof RankReasonSchema>;
export type Divergence = z.infer<typeof DivergenceSchema>;
export type RankExplanation = z.infer<typeof RankExplanationSchema>;
export type RankingSnapshot = z.infer<typeof RankingSnapshotSchema>;
export type ChangeCause = z.infer<typeof ChangeCauseSchema>;
export type RankChange = z.infer<typeof RankChangeSchema>;
export type RankingDiff = z.infer<typeof RankingDiffSchema>;
export type PrioritizationState = z.infer<typeof PrioritizationStateSchema>;
export type ExcludedItem = z.infer<typeof ExcludedItemSchema>;
export type PrioritizationView = z.infer<typeof PrioritizationViewSchema>;
export type WeightsUpdate = z.infer<typeof WeightsUpdateSchema>;
export type OverrideRequest = z.infer<typeof OverrideRequestSchema>;
