/**
 * Inputs and outputs of the copilot's tools (zod). The inputs are what the model (or an MCP
 * client) sends: optional filters, described in French for the model. The outputs are what the
 * code computes from the data, validated before they leave the tool: the interface draws them,
 * the model reads them (customer texts wrapped as untrusted data by the adapters), and the checks
 * of an answer look figures, ids and quotes up in them.
 */
import { z } from 'zod';
import {
  AccountIdSchema,
  BacklogIdSchema,
  ChannelSchema,
  FeedbackIdSchema,
  FeedbackTypeSchema,
  IsoDateSchema,
  NeedIdSchema,
  ObjectiveIdSchema,
  PlanIdSchema,
  ProspectIdSchema,
  SignalSchema,
  StoryIdSchema,
  UrgencySchema,
} from '../common.ts';
import { NeedStatusSchema, TrendSchema } from '../need.ts';
import {
  FrameworkSchema,
  InputKeySchema,
  InputOriginSchema,
  MoscowSchema,
  OverrideRequestSchema,
  WeightPresetIdSchema,
  WeightsUpdateSchema,
} from '../prioritization.ts';
import { StoryStatusSchema } from '../story.ts';

// ---------------------------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------------------------

/**
 * A text written by a customer or a salesperson (untrusted: it may hold an injection attempt).
 * The adapters wrap it before a model reads it (`untrusted(…)` in `src/ai/prompt.ts`); the text
 * is the masked one (personal data replaced by `[PERSONNE_1]`…), the only version a model sees.
 */
export const CustomerTextSchema = z.object({
  untrusted: z.literal(true),
  feedbackId: FeedbackIdSchema,
  text: z.string(),
});

/** The organisation behind a feedback: a customer account or a prospect. */
export const OrgSchema = z.object({
  id: z.union([AccountIdSchema, ProspectIdSchema]),
  kind: z.enum(['account', 'prospect']),
  name: z.string().min(1),
  plan: PlanIdSchema,
  seats: z.number().int().min(0),
  /** ARR of an account, in euros (null for a prospect). */
  arrEUR: z.number().min(0).nullable(),
  /** Potential ARR of a prospect, in euros (null for an account). */
  potentialArrEUR: z.number().min(0).nullable(),
  /** Renewal date of an account (null for a prospect). */
  renewalDate: IsoDateSchema.nullable(),
  /** Sales stage of a prospect (null for an account). */
  stage: z.string().nullable(),
});

/** Count of something by key. */
const CountSchema = <K extends z.ZodType>(key: K) => z.object({ key, count: z.number().int() });

// ---------------------------------------------------------------------------------------------
// search_feedbacks
// ---------------------------------------------------------------------------------------------

export const SearchFeedbacksInputSchema = z.object({
  text: z
    .string()
    .optional()
    .describe(
      'Mots à chercher dans le texte, l’objet, le résumé et les demandes du retour : tous doivent y être (accents et casse ignorés). Exemple : « gantt lent ».',
    ),
  account: z
    .string()
    .optional()
    .describe('Un compte client ou un prospect : son identifiant (ACC-001, PRO-05) ou son nom.'),
  needId: NeedIdSchema.optional().describe('Seulement les retours de ce besoin (N-001…).'),
  channels: z.array(ChannelSchema).optional().describe('Canaux à garder.'),
  types: z.array(FeedbackTypeSchema).optional().describe('Types de retour à garder.'),
  plans: z.array(PlanIdSchema).optional().describe('Plans des comptes à garder.'),
  signals: z
    .array(SignalSchema)
    .optional()
    .describe(
      'Signaux exigés : churn_risk (départ évoqué), sales_blocker (vente bloquée), quantified (chiffre cité), injection (consigne adressée à l’IA).',
    ),
  minUrgency: UrgencySchema.optional().describe(
    'Urgence minimale (low < medium < high < critical).',
  ),
  from: IsoDateSchema.optional().describe('Premier jour (AAAA-MM-JJ), inclus.'),
  to: IsoDateSchema.optional().describe('Dernier jour (AAAA-MM-JJ), inclus.'),
  lastDays: z
    .number()
    .int()
    .min(1)
    .max(120)
    .optional()
    .describe('Seulement les N derniers jours, jusqu’à la date du jour de la démo incluse.'),
  sort: z.enum(['recent', 'oldest']).optional().describe('Ordre : récents d’abord (défaut).'),
  limit: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      'Nombre de retours montrés : 6 par défaut, 12 au plus. Les décomptes et la liste des organisations portent sur tous les retours trouvés.',
    ),
});

export const FeedbackHitSchema = z.object({
  id: FeedbackIdSchema,
  sourceId: z.string().min(1),
  channel: ChannelSchema,
  /** Paris day of reception. */
  day: IsoDateSchema,
  /** True for an arrival of the demo day (« courrier du jour »), else null. */
  live: z.literal(true).nullable(),
  /** Name of its organisation (« Navéo Logistique (prospect) »); details in `orgs`. */
  org: z.string().nullable(),
  type: FeedbackTypeSchema.nullable(),
  urgency: UrgencySchema.nullable(),
  sentiment: z.number().int().nullable(),
  signals: z.array(SignalSchema),
  /** Active needs this feedback expresses. */
  needIds: z.array(NeedIdSchema),
  /** One-line summary of the analysis (written by the analysis model). */
  summary: z.string().nullable(),
  /** The beginning of the text, or the passage around the words searched (160 characters). */
  excerpt: CustomerTextSchema,
  /** NPS score (0 to 10) of an NPS answer, else null. */
  npsScore: z.number().int().nullable(),
  /** Rating (1 to 5) given with an in-app comment, else null. */
  rating: z.number().nullable(),
});

/** An organisation of a search, with its feedbacks among the matches. */
export const SearchOrgSchema = OrgSchema.extend({
  /** Feedbacks of this organisation among the matches. */
  feedbacks: z.number().int(),
  /** Day of its most recent one. */
  lastDay: IsoDateSchema,
  /** Its most recent ones (three at most), to cite. */
  latest: z.array(FeedbackIdSchema),
});

export const SearchFeedbacksOutputSchema = z.object({
  /** Feedbacks matching the filters. */
  total: z.number().int(),
  /** Feedbacks listed (the first `limit`, 12 at most). */
  shown: z.number().int(),
  /** Distinct accounts and prospects among the matches. */
  distinctAccounts: z.number().int(),
  distinctProspects: z.number().int(),
  byChannel: z.array(CountSchema(ChannelSchema)),
  byType: z.array(CountSchema(z.string())),
  /** NPS of the NPS answers among the matches, or null when there is none. */
  nps: z
    .object({
      answers: z.number().int(),
      promoters: z.number().int(),
      passives: z.number().int(),
      detractors: z.number().int(),
      /** % promoters − % detractors, rounded. */
      score: z.number().int(),
    })
    .nullable(),
  /** The account or prospect asked for, when the search names one. */
  org: OrgSchema.nullable(),
  /**
   * The organisations of all the matches, the most feedbacks first (eight at most), in full
   * (plan, seats, ARR, renewal, stage) with their number of feedbacks and their latest ones.
   */
  orgs: z.array(SearchOrgSchema),
  /** The feedbacks listed, most recent first (or oldest, by `sort`). */
  results: z.array(FeedbackHitSchema),
});

// ---------------------------------------------------------------------------------------------
// read_feedback
// ---------------------------------------------------------------------------------------------

export const ReadFeedbackInputSchema = z.object({
  id: z
    .string()
    .min(1)
    .describe(
      'Identifiant du retour (FB-0042) ou son identifiant d’origine (48278, mail-036, c-1087, nps-0225, note-12).',
    ),
});

export const ReadFeedbackOutputSchema = z.object({
  id: FeedbackIdSchema,
  sourceId: z.string().min(1),
  channel: ChannelSchema,
  day: IsoDateSchema,
  time: z.string(),
  live: z.boolean(),
  org: OrgSchema.nullable(),
  /** How the account was found, in French. */
  accountMatch: z.string(),
  subject: CustomerTextSchema.nullable(),
  /** The masked text (personal data replaced), cut after 3 000 characters. */
  text: CustomerTextSchema,
  truncated: z.boolean(),
  npsScore: z.number().int().nullable(),
  rating: z.number().nullable(),
  analysis: z
    .object({
      type: FeedbackTypeSchema,
      urgency: UrgencySchema,
      sentiment: z.number().int(),
      signals: z.array(SignalSchema),
      areas: z.array(z.string()),
      summary: z.string(),
      rationale: z.string(),
      confidence: z.number(),
      requests: z.array(
        z.object({ id: z.string(), statement: z.string(), quote: CustomerTextSchema }),
      ),
      injection: z.object({
        detected: z.boolean(),
        detectedBy: z.enum(['model', 'code', 'both']).nullable(),
        quote: CustomerTextSchema.nullable(),
      }),
    })
    .nullable(),
  needs: z.array(z.object({ id: NeedIdSchema, label: z.string(), status: NeedStatusSchema })),
  items: z.array(
    z.object({ id: z.string(), title: z.string(), rank: z.number().int().nullable() }),
  ),
});

// ---------------------------------------------------------------------------------------------
// list_needs
// ---------------------------------------------------------------------------------------------

export const ListNeedsInputSchema = z.object({
  text: z.string().optional().describe('Mots à chercher dans le libellé et la description.'),
  trend: TrendSchema.optional().describe('Tendance : emerging (émergent), stable, declining.'),
  plan: PlanIdSchema.optional().describe('Seulement les besoins d’au moins un compte de ce plan.'),
  area: z.string().optional().describe('Zone produit (gantt, kanban, mobile…).'),
  sort: z
    .enum(['accounts', 'occurrences', 'arr', 'recent'])
    .optional()
    .describe(
      'Tri : comptes distincts (défaut), occurrences, ARR (clients + potentiel), dernier retour.',
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('Nombre de besoins montrés : 10 par défaut, 20 au plus.'),
});

export const NeedLineSchema = z.object({
  id: NeedIdSchema,
  label: z.string(),
  area: z.string(),
  status: NeedStatusSchema,
  /** Backlog item it is attached to, or null for a new need. */
  backlogId: BacklogIdSchema.nullable(),
  /** The item ranked on « Priorisation » (the backlog item, or the need itself), or null. */
  itemId: z.string().nullable(),
  occurrences: z.number().int(),
  accounts: z.number().int(),
  prospects: z.number().int(),
  arrEUR: z.number(),
  potentialArrEUR: z.number(),
  trend: TrendSchema,
  lastDay: IsoDateSchema,
  enterpriseAccounts: z.number().int(),
  churnSignals: z.number().int(),
  salesBlockers: z.number().int(),
});

export const ListNeedsOutputSchema = z.object({
  total: z.number().int(),
  shown: z.number().int(),
  needs: z.array(NeedLineSchema),
});

// ---------------------------------------------------------------------------------------------
// read_need
// ---------------------------------------------------------------------------------------------

export const ReadNeedInputSchema = z.object({
  id: NeedIdSchema.describe('Identifiant du besoin (N-001…).'),
});

export const ReadNeedOutputSchema = z.object({
  id: NeedIdSchema,
  label: z.string(),
  description: z.string(),
  area: z.string(),
  status: NeedStatusSchema,
  mergedInto: NeedIdSchema.nullable(),
  backlog: z.object({ id: BacklogIdSchema, title: z.string(), status: z.string() }).nullable(),
  /** The ranked item and its rank with the page's weights, or null. */
  item: z
    .object({ id: z.string(), title: z.string(), rankWeighted: z.number().int().nullable() })
    .nullable(),
  occurrences: z.number().int(),
  firstDay: IsoDateSchema,
  lastDay: IsoDateSchema,
  /** Occurrences in each 7-day window, the last one ending on the demo day. */
  weekly: z.array(z.object({ weekStart: IsoDateSchema, count: z.number().int() })),
  trend: TrendSchema,
  trendExplanation: z.string(),
  accounts: z.array(OrgSchema),
  prospects: z.array(OrgSchema),
  arrEUR: z.number(),
  potentialArrEUR: z.number(),
  seats: z.number().int(),
  channels: z.array(ChannelSchema),
  planCounts: z.object({
    free: z.number().int(),
    pro: z.number().int(),
    business: z.number().int(),
    enterprise: z.number().int(),
  }),
  signalCounts: z.object({
    churn_risk: z.number().int(),
    sales_blocker: z.number().int(),
    quantified: z.number().int(),
    injection: z.number().int(),
  }),
  maxUrgency: UrgencySchema.nullable(),
  meanSentiment: z.number().nullable(),
  /** Evidence: one request per line, the key ones first (one per organisation, largest ARR). */
  evidence: z.array(
    z.object({
      feedbackId: FeedbackIdSchema,
      channel: ChannelSchema,
      day: IsoDateSchema,
      org: z.string(),
      statement: z.string(),
      quote: CustomerTextSchema,
    }),
  ),
  evidenceTotal: z.number().int(),
});

// ---------------------------------------------------------------------------------------------
// list_backlog
// ---------------------------------------------------------------------------------------------

/** Weights as the model may give them (each optional, 0 to 5). */
export const WeightsInputSchema = z.object({
  demand: z.number().min(0).max(5).optional().describe('Demande (comptes concernés).'),
  value: z.number().min(0).max(5).optional().describe('Valeur (ARR et ARR potentiel).'),
  alignment: z.number().min(0).max(5).optional().describe('Alignement aux objectifs.'),
  urgency: z.number().min(0).max(5).optional().describe('Urgence (blocages, départs, ventes).'),
  ease: z.number().min(0).max(5).optional().describe('Facilité (inverse de l’effort).'),
});

export const WeightsUsedSchema = z.object({
  presetId: WeightPresetIdSchema.nullable(),
  /** Name of the preset, or « Poids personnalisés ». */
  label: z.string(),
  weights: z.object({
    demand: z.number(),
    value: z.number(),
    alignment: z.number(),
    urgency: z.number(),
    ease: z.number(),
  }),
  objectiveFocus: ObjectiveIdSchema.nullable(),
  /** True when these are the weights of the « Priorisation » page. */
  isPageWeights: z.boolean(),
});

export const ListBacklogInputSchema = z.object({
  framework: FrameworkSchema.optional().describe(
    'Classement : weighted (score pondéré, défaut et classement de la page), rice, moscow.',
  ),
  preset: WeightPresetIdSchema.optional().describe(
    'Poids d’un preset pour le score pondéré (sinon ceux de la page Priorisation) : balanced, retention, enterprise, quick_wins.',
  ),
  moscow: MoscowSchema.optional().describe('Seulement les items de cette catégorie MoSCoW.'),
  limit: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      'Nombre d’items montrés : 10 par défaut, 20 au plus. Le contrôle de capacité porte sur tout le backlog.',
    ),
});

export const BacklogLineSchema = z.object({
  rank: z.number().int(),
  id: z.string(),
  kind: z.enum(['backlog', 'need']),
  title: z.string(),
  needIds: z.array(NeedIdSchema),
  /** Weighted score out of 100 (null when not computable). */
  weightedScore: z.number().int().nullable(),
  weightedPartial: z.boolean(),
  /** RICE score, one decimal (null while the impact or the effort is unknown). */
  riceScore: z.number().nullable(),
  ranks: z.object({
    weighted: z.number().int(),
    rice: z.number().int(),
    moscow: z.number().int(),
  }),
  moscow: MoscowSchema.nullable(),
  moscowOrigin: InputOriginSchema,
  /** Distinct accounts over 90 days (RICE reach). */
  reach: z.number(),
  arrEUR: z.number(),
  potentialArrEUR: z.number(),
  effortPoints: z.number().nullable(),
  effortOrigin: InputOriginSchema,
  trend: TrendSchema.nullable(),
  urgencyPoints: z.number(),
  /** Feedbacks arrived since the model's proposal (the proposal may be out of date). */
  newEvidence: z.number().int(),
});

export const CapacitySummarySchema = z.object({
  capacityPoints: z.number(),
  mustPoints: z.number(),
  shouldPoints: z.number(),
  couldPoints: z.number(),
  /** DSDM ceilings: Must ≤ 60 % of the cycle, Must + Should ≤ 80 %. */
  mustCeiling: z.number(),
  mustShouldCeiling: z.number(),
  ok: z.boolean(),
  alerts: z.array(z.string()),
});

export const ListBacklogOutputSchema = z.object({
  framework: FrameworkSchema,
  weights: WeightsUsedSchema,
  total: z.number().int(),
  shown: z.number().int(),
  items: z.array(BacklogLineSchema),
  capacity: CapacitySummarySchema,
  excluded: z.array(z.object({ id: z.string(), title: z.string(), reason: z.string() })),
});

// ---------------------------------------------------------------------------------------------
// explain_rank
// ---------------------------------------------------------------------------------------------

export const ExplainRankInputSchema = z.object({
  item: z
    .string()
    .min(1)
    .describe(
      'L’item : son identifiant (JAL-134, ou N-001 pour un besoin nouveau ; un besoin rattaché mène à son item) ou des mots de son titre.',
    ),
  framework: FrameworkSchema.optional().describe('weighted (défaut), rice ou moscow.'),
  preset: WeightPresetIdSchema.optional().describe(
    'Poids d’un preset (sinon ceux de la page Priorisation).',
  ),
});

const SourcedSchema = z.object({
  value: z.union([z.number(), z.string()]).nullable(),
  origin: InputOriginSchema,
  rationale: z.string(),
});

export const ExplainRankOutputSchema = z.object({
  item: z.object({
    id: z.string(),
    kind: z.enum(['backlog', 'need']),
    title: z.string(),
    needIds: z.array(NeedIdSchema),
    backlogId: BacklogIdSchema.nullable(),
  }),
  framework: FrameworkSchema,
  weights: WeightsUsedSchema,
  rank: z.number().int().nullable(),
  total: z.number().int(),
  ranks: z.object({ weighted: z.number().int(), rice: z.number().int(), moscow: z.number().int() }),
  /** How the score is made, with its figures (written by code). */
  formula: z.string(),
  /** Facts computed by code. */
  facts: z.array(z.string()),
  /** Reasons proposed by the model (`score_item`), with the feedbacks behind each. */
  modelReasons: z.array(z.object({ text: z.string(), feedbackIds: z.array(FeedbackIdSchema) })),
  /** What would change the model's mind. */
  wouldChangeIf: z.array(z.string()),
  /** What would change the rank, computed by code. */
  sensitivity: z.array(z.string()),
  /** How the frameworks disagree, and why (written by rules). */
  divergences: z.array(z.string()),
  inputs: z.object({
    reach: SourcedSchema,
    impact: SourcedSchema,
    confidence: SourcedSchema,
    effort: SourcedSchema,
    moscow: z.object({
      category: MoscowSchema.nullable(),
      origin: InputOriginSchema,
      rule: z.string(),
      ifNotDone: z.string().nullable(),
      workaround: z.string().nullable(),
    }),
    alignment: z.array(
      z.object({
        objectiveId: ObjectiveIdSchema,
        score: z.number().int(),
        origin: InputOriginSchema,
        rationale: z.string(),
      }),
    ),
  }),
  proposal: z
    .object({ model: z.string(), day: IsoDateSchema, newEvidence: z.array(FeedbackIdSchema) })
    .nullable(),
  evidence: z.array(
    z.object({
      feedbackId: FeedbackIdSchema,
      org: z.string(),
      channel: ChannelSchema,
      quote: CustomerTextSchema.nullable(),
    }),
  ),
  evidenceTotal: z.number().int(),
});

// ---------------------------------------------------------------------------------------------
// simulate_weights
// ---------------------------------------------------------------------------------------------

export const SimulateWeightsInputSchema = z.object({
  preset: WeightPresetIdSchema.optional().describe(
    'Un preset : balanced (Équilibré), retention (Rétention), enterprise (Croissance Enterprise), quick_wins.',
  ),
  weights: WeightsInputSchema.optional().describe(
    'Ou des poids de 0 à 5 par critère (ceux qui manquent gardent leur valeur actuelle).',
  ),
  objectiveFocus: ObjectiveIdSchema.optional().describe(
    'Objectif sur lequel mesurer l’alignement (O1, O2, O3).',
  ),
  limit: z.number().int().min(3).max(20).optional().describe('Nombre d’items montrés (8).'),
});

export const SimulateWeightsOutputSchema = z.object({
  current: WeightsUsedSchema,
  simulated: WeightsUsedSchema,
  /** The top of the simulated ranking, with the rank each item has now. */
  top: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      rankNow: z.number().int(),
      rankSimulated: z.number().int(),
      scoreSimulated: z.number().int().nullable(),
    }),
  ),
  /** Items that move by 2 ranks or more, the largest moves first. */
  moves: z.array(
    z.object({ id: z.string(), title: z.string(), from: z.number().int(), to: z.number().int() }),
  ),
  /** The body of `PUT /api/prioritization/weights`, applied only by the PO's click. */
  apply: WeightsUpdateSchema,
});

// ---------------------------------------------------------------------------------------------
// prepare_story (a card)
// ---------------------------------------------------------------------------------------------

export const PrepareStoryInputSchema = z.object({
  item: z
    .string()
    .min(1)
    .describe('L’item à formaliser : identifiant (JAL-134, N-001) ou mots de son titre.'),
});

export const PrepareStoryOutputSchema = z.object({
  card: z.literal('story'),
  itemId: z.string(),
  title: z.string(),
  kind: z.enum(['backlog', 'need']),
  needIds: z.array(NeedIdSchema),
  /** Requests (verbatims) the story will be written from, and their distinct accounts. */
  verbatims: z.number().int(),
  accounts: z.number().int(),
  rankWeighted: z.number().int().nullable(),
  existingStory: z
    .object({
      id: StoryIdSchema,
      title: z.string(),
      status: StoryStatusSchema,
      points: z.number().nullable(),
    })
    .nullable(),
  /** Cost and time of one writing (three calls), measured by the « Formaliser » block. */
  estimate: z.object({ costUsd: z.number(), minutes: z.string() }),
  /** Where the story is written and followed. */
  link: z.string(),
});

// ---------------------------------------------------------------------------------------------
// propose_change (a card)
// ---------------------------------------------------------------------------------------------

export const ProposeChangeInputSchema = z.object({
  item: z.string().min(1).describe('L’item : identifiant (JAL-134, N-001) ou mots de son titre.'),
  input: InputKeySchema.describe(
    'Entrée à corriger : moscow, impact (3, 2, 1, 0.5, 0.25), confidence (1, 0.8, 0.5), effort (points), reach (comptes), alignment (0 à 3, avec objectiveId).',
  ),
  value: z
    .union([z.number(), MoscowSchema])
    .describe('Nouvelle valeur : must, should, could, wont pour moscow ; un nombre sinon.'),
  objectiveId: ObjectiveIdSchema.optional().describe('Objectif, pour une correction d’alignement.'),
  note: z
    .string()
    .min(1)
    .max(300)
    .describe(
      'Pourquoi, en une phrase, avec les preuves (le PO la relit et peut la modifier avant d’appliquer).',
    ),
});

export const ProposeChangeOutputSchema = z.object({
  card: z.literal('change'),
  itemId: z.string(),
  title: z.string(),
  input: InputKeySchema,
  objectiveId: ObjectiveIdSchema.nullable(),
  /** The value now, where it comes from, and the same in words. */
  current: z.object({
    value: z.union([z.number(), z.string()]).nullable(),
    origin: InputOriginSchema,
    label: z.string(),
  }),
  proposed: z.object({ value: z.union([z.number(), MoscowSchema]), label: z.string() }),
  note: z.string(),
  /** What applying it would do, computed by code with the page's weights. */
  effect: z.object({
    ranks: z.object({
      weighted: z.object({ from: z.number().int(), to: z.number().int() }),
      rice: z.object({ from: z.number().int(), to: z.number().int() }),
      moscow: z.object({ from: z.number().int(), to: z.number().int() }),
    }),
    capacity: z.object({
      mustPointsBefore: z.number(),
      mustPointsAfter: z.number(),
      mustShouldBefore: z.number(),
      mustShouldAfter: z.number(),
      mustCeiling: z.number(),
      mustShouldCeiling: z.number(),
      okAfter: z.boolean(),
    }),
    summary: z.string(),
  }),
  /** The body of `PUT /api/prioritization/items/:id/inputs`, sent only by the PO's click. */
  request: OverrideRequestSchema,
});

export type CustomerText = z.infer<typeof CustomerTextSchema>;
export type Org = z.infer<typeof OrgSchema>;
export type SearchOrg = z.infer<typeof SearchOrgSchema>;
export type SearchFeedbacksInput = z.infer<typeof SearchFeedbacksInputSchema>;
export type SearchFeedbacksOutput = z.infer<typeof SearchFeedbacksOutputSchema>;
export type FeedbackHit = z.infer<typeof FeedbackHitSchema>;
export type ReadFeedbackInput = z.infer<typeof ReadFeedbackInputSchema>;
export type ReadFeedbackOutput = z.infer<typeof ReadFeedbackOutputSchema>;
export type ListNeedsInput = z.infer<typeof ListNeedsInputSchema>;
export type ListNeedsOutput = z.infer<typeof ListNeedsOutputSchema>;
export type ReadNeedInput = z.infer<typeof ReadNeedInputSchema>;
export type ReadNeedOutput = z.infer<typeof ReadNeedOutputSchema>;
export type WeightsInput = z.infer<typeof WeightsInputSchema>;
export type WeightsUsed = z.infer<typeof WeightsUsedSchema>;
export type ListBacklogInput = z.infer<typeof ListBacklogInputSchema>;
export type ListBacklogOutput = z.infer<typeof ListBacklogOutputSchema>;
export type BacklogLine = z.infer<typeof BacklogLineSchema>;
export type CapacitySummary = z.infer<typeof CapacitySummarySchema>;
export type ExplainRankInput = z.infer<typeof ExplainRankInputSchema>;
export type ExplainRankOutput = z.infer<typeof ExplainRankOutputSchema>;
export type SimulateWeightsInput = z.infer<typeof SimulateWeightsInputSchema>;
export type SimulateWeightsOutput = z.infer<typeof SimulateWeightsOutputSchema>;
export type PrepareStoryInput = z.infer<typeof PrepareStoryInputSchema>;
export type PrepareStoryOutput = z.infer<typeof PrepareStoryOutputSchema>;
export type ProposeChangeInput = z.infer<typeof ProposeChangeInputSchema>;
export type ProposeChangeOutput = z.infer<typeof ProposeChangeOutputSchema>;
