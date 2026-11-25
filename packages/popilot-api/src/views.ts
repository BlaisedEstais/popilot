/**
 * The views of POpilot's new screens (V2), as `/popilot/api/…` serves them, and the bodies of their
 * actions. Written by the « front » chantier, implemented by the « orchestration » chantier
 * (`apps/popilot/worker`), validated by the front at each answer (`http.ts`).
 *
 * The three blocks of the subject: Comprendre (arrivals, requests, groups, drafts of reply),
 * Arbitrer (the V1 prioritization, `v1.ts`), Formaliser (tickets: user story, criteria, V1/V2 with
 * their Claude cost, horizon, noted justification). « À valider » gathers what the agent changed
 * since the last validation, in groups, for the PO to validate or comment (cahier V2, § 6).
 *
 * Rule of the V1 kept: every figure comes from the data or a computation, never from the model;
 * a `quote` is an exact substring of its source's text.
 */
import { z } from 'zod';
import {
  AccountRefSchema,
  AreaIdSchema,
  AuthorSchema,
  ChannelIdSchema,
  FactSchema,
  FeedbackTypeSchema,
  HorizonSchema,
  LinkSchema,
  MoscowSchema,
  PlanIdSchema,
  PointsSchema,
  PrioritySchema,
  SignalSchema,
  SourceRefSchema,
  SourceToolSchema,
  UrgencySchema,
  WorldDateTimeSchema,
} from './common.ts';

// ─── The agent's steps (dashboard, live feed) ──────────────────────────────────────────────────

/** What a step of the pipeline does (the dashboard names and colors them). */
export const StepKindSchema = z.enum([
  /** Is there one request or more in this element? (model) */
  'read',
  /** The account in the back-office, its usage and settings; the backlog, roadmap and doc. (code) */
  'enrich',
  /** The requests, word for word. (code, from the reading) */
  'request',
  /** The group it joins (or a new one), the typology. (model) */
  'link',
  /** Nothing to do: thanks, invoice, newsletter. */
  'noise',
  /** A hidden instruction in the text, read as text, without effect. */
  'injection',
  /** Batch: groups merged or created. */
  'group',
  /** Batch: tickets created or updated (user story, criteria, V1/V2, Claude cost). */
  'ticket',
  /** Batch: the ranking computed again (with the balance rule). */
  'reprioritize',
  /** Batch: drafts of reply, routed (AM, direct, question). */
  'draft',
  /** Batch: the groups of « À valider » written. */
  'review',
]);
export type StepKind = z.infer<typeof StepKindSchema>;

export const StepStatusSchema = z.enum([
  'pending',
  'running',
  'done',
  'skipped',
  'warning',
  'error',
]);
export type StepStatus = z.infer<typeof StepStatusSchema>;

/**
 * What a replayed call cost when it was recorded (vague 3, 24/11/2026): the model that answered,
 * the dollars, the duration and the tokens of the original call. The replay itself costs 0 $ and
 * takes a few milliseconds; the screens say « rejoué · coût d'origine 0,031 $ · 2,4 s ».
 */
export const OriginalCallSchema = z.object({
  /** « Haiku », « Opus » (as `Step.model`). */
  model: z.string().min(1),
  usd: z.number().min(0),
  ms: z.number().int().min(0),
  tokens: z.object({
    input: z.number().int().min(0),
    output: z.number().int().min(0),
    cacheRead: z.number().int().min(0),
  }),
});
export type OriginalCall = z.infer<typeof OriginalCallSchema>;

/** One step of a run: what went in, what came out, the model, how long, how much, its log. */
export const StepSchema = z.object({
  id: z.string().min(1),
  kind: StepKindSchema,
  /** « Lecture », « Enrichissement », « Rattachement »… */
  label: z.string().min(1),
  status: StepStatusSchema,
  /** « Haiku », « Opus », or « code » for a step without model; null while pending. */
  model: z.string().min(1).nullable(),
  startedAt: WorldDateTimeSchema.nullable(),
  durationMs: z.number().int().min(0).nullable(),
  /** Dollars billed (0 for code or a replayed answer). */
  costUsd: z.number().min(0).nullable(),
  /** True when the model's answer was replayed from a recording (nothing billed). */
  replayed: z.boolean(),
  /** For a replayed answer: the original call (model, dollars, duration, tokens); null otherwise. */
  original: OriginalCallSchema.nullable().default(null),
  /** The result in one line. */
  detail: z.string().nullable(),
  /** What went in, summarized. */
  input: z.string().nullable(),
  /** What came out, summarized. */
  output: z.string().nullable(),
  /** The log lines, shown when the step is opened. */
  log: z.array(z.string()),
});
export type Step = z.infer<typeof StepSchema>;

/** A run: one arrival read and enriched, or one batch (consolidation) of the waiting ones. */
export const RunSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['arrival', 'batch']),
  /** The arrival it reads (its id in « Nouveaux retours »); null for a batch. */
  arrivalId: z.string().nullable(),
  at: WorldDateTimeSchema,
  status: z.enum(['queued', 'running', 'done', 'skipped', 'warning', 'error']),
  channel: ChannelIdSchema.nullable(),
  /** « Ticket #48279 · Néréis Ingénierie », « Consolidation de 6 éléments ». */
  title: z.string().min(1),
  /** « Enterprise · 96 000 € · AM : Sarah Benali ». */
  meta: z.string().nullable(),
  steps: z.array(StepSchema),
  durationMs: z.number().int().min(0),
  costUsd: z.number().min(0),
  /** The run's replayed steps at their original price and duration; null when nothing was replayed. */
  original: z
    .object({ usd: z.number().min(0), ms: z.number().int().min(0) })
    .nullable()
    .default(null),
  /** « 2 demandes », « Aucune demande », « Consigne cachée ignorée ». */
  outcome: z.string().nullable(),
});
export type Run = z.infer<typeof RunSchema>;

// ─── Live test ─────────────────────────────────────────────────────────────────────────────────

/** A scenario the « demandeur » can play (`@popilot/world-data/scenarios`), or the free generation. */
export const ScenarioInfoSchema = z.object({
  /** `S1`, `S2`, `S3`, or `libre` (the model writes the arrivals: not deterministic). */
  id: z.string().min(1),
  name: z.string().min(1),
  size: z.number().int().positive(),
  playDurationSec: z.number().int().positive(),
  description: z.string().min(1),
  deterministic: z.boolean(),
  /** The free generation needs the access code (real calls). */
  requiresAccess: z.boolean(),
  /** False when this deployment cannot play it (the demo dataset plays only some). */
  available: z.boolean(),
  /**
   * Every model answer of the scenario is recorded: it replays at 0 $, without the access code. The
   * menu proposes a scenario that is not recorded only with the access code (vague 3, 💣 2).
   */
  recorded: z.boolean().default(false),
});
export type ScenarioInfo = z.infer<typeof ScenarioInfoSchema>;

export const LiveTestStateSchema = z.enum(['running', 'consolidating', 'done', 'stopped']);

/** A live test: the scenario being played and where it stands. */
export const LiveTestSchema = z.object({
  id: z.string().min(1),
  scenarioId: z.string().min(1),
  scenarioName: z.string().min(1),
  state: LiveTestStateSchema,
  /** Arrivals of the scenario. */
  size: z.number().int().positive(),
  /** Arrived in the tools so far. */
  arrived: z.number().int().min(0),
  /** Read by POpilot so far (each one's run done). */
  processed: z.number().int().min(0),
  startedAt: WorldDateTimeSchema,
  /** Real time since the start (the timer of the cockpit). */
  elapsedMs: z.number().int().min(0),
  playDurationSec: z.number().int().positive(),
  /** Which tools receive its arrivals: « Support, Mail et Retours clients ». */
  tools: z.array(SourceToolSchema),
});
export type LiveTest = z.infer<typeof LiveTestSchema>;

/** `GET /api/live-test`. */
export const LiveTestStatusSchema = z.object({
  test: LiveTestSchema.nullable(),
  /** True once the world was used (a test played, a validation…): a new test asks for a reset first. */
  worldUsed: z.boolean(),
});
export type LiveTestStatus = z.infer<typeof LiveTestStatusSchema>;

/** `POST /api/live-test`. */
export const LiveTestRequestSchema = z.object({ scenarioId: z.string().min(1) }).strict();
export type LiveTestRequest = z.infer<typeof LiveTestRequestSchema>;

// ─── Dashboard ─────────────────────────────────────────────────────────────────────────────────

/** A stage of the cockpit: Arrivés, Lus, Enrichis, Demandes, Groupes, Tickets, À valider. */
export const PipelineStageSchema = z.object({
  id: z.enum(['arrived', 'read', 'enriched', 'requests', 'groups', 'tickets', 'review']),
  label: z.string().min(1),
  value: z.number().int().min(0),
  /** « 1 bruit écarté », « 1 créé · 2 mis à jour ». */
  note: z.string(),
  state: z.enum(['pending', 'running', 'done']),
});
export type PipelineStage = z.infer<typeof PipelineStageSchema>;

/** A key figure with its trend (last 7 values) and its delta. */
export const KpiSchema = z.object({
  value: z.number(),
  trend: z.array(z.number()),
  delta: z.string().nullable(),
  note: z.string().nullable(),
});
export type KpiValue = z.infer<typeof KpiSchema>;

/** A series for a chart: its labels and values. */
export const SeriesSchema = z.object({ labels: z.array(z.string()), values: z.array(z.number()) });
export type SeriesData = z.infer<typeof SeriesSchema>;

/** The triggers, as the PO set them (Réglages). */
export const TriggersSchema = z.object({
  /** Read each element as it arrives. */
  perItem: z.boolean(),
  /** Consolidate when N elements read wait (N = the live test's size by default). */
  batchSize: z.number().int().min(1).max(50),
  /** Consolidate at a time of day, in Paris. */
  schedule: z.object({
    enabled: z.boolean(),
    days: z.array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])),
    time: z.string().regex(/^\d{2}:\d{2}$/),
  }),
  /** The weekly review (the expensive one, meant for the PO's Claude Code). */
  weeklyReview: z.object({
    enabled: z.boolean(),
    day: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
    time: z.string().regex(/^\d{2}:\d{2}$/),
  }),
});
export type Triggers = z.infer<typeof TriggersSchema>;

/** LLMOps: the model calls, controlled. */
export const LlmOpsSchema = z.object({
  calls: z.number().int().min(0),
  replayed: z.number().int().min(0),
  errors: z.number().int().min(0),
  models: z.array(z.object({ model: z.string(), calls: z.number().int().min(0) })),
  latency: z.object({ p50Ms: z.number().min(0), p95Ms: z.number().min(0) }),
  /** Share of input tokens read from the prompt cache. */
  cacheRatio: z.number().min(0).max(1),
  /** Quotes checked as exact substrings of their source. */
  quotes: z.object({ exact: z.number().int().min(0), total: z.number().int().min(0) }),
  /** Hidden instructions found and ignored. */
  injections: z.number().int().min(0),
  /**
   * The replayed calls as they were when recorded: how many, their original price and latency (the
   * replay itself is free and instant). Null when nothing was replayed.
   */
  original: z
    .object({
      calls: z.number().int().min(0),
      usd: z.number().min(0),
      latency: z.object({ p50Ms: z.number().min(0), p95Ms: z.number().min(0) }),
    })
    .nullable()
    .default(null),
  /** `live`: real calls; `replay`: recorded answers (cap reached or no access code); `demo`: the front's demo dataset. */
  mode: z.enum(['live', 'replay', 'hybrid', 'demo']),
});
export type LlmOps = z.infer<typeof LlmOpsSchema>;

/**
 * A signal POpilot raises for another team (vague 3, 🔥 5): a customer who leaves or cancels is not
 * a request for the PO, but the customer success must know (an alert, never a reply to the customer).
 */
export const AlertSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['churn']),
  /** « Résiliation : Clé de Sol Productions ». */
  title: z.string().min(1),
  /** What was said and what POpilot did (« signalé au customer success, aucune demande créée »). */
  detail: z.string().min(1),
  /** The team or person it is for (« Customer success · Inès Lambert »). */
  to: z.string().min(1),
  account: AccountRefSchema.nullable(),
  arrivalId: z.string().min(1),
  at: WorldDateTimeSchema,
});
export type Alert = z.infer<typeof AlertSchema>;

/** `GET /api/dashboard`: everything the real-time dashboard shows, at journal number `seq`. */
export const DashboardSchema = z.object({
  /** The last event of the journal this view includes (`/ws` and `/api/events` go on from it). */
  seq: z.number().int().min(0),
  /** The world's clock. */
  now: WorldDateTimeSchema,
  po: z.object({ name: z.string(), firstName: z.string(), role: z.string() }),
  lastValidationAt: WorldDateTimeSchema,
  liveTest: LiveTestSchema.nullable(),
  pipeline: z.array(PipelineStageSchema),
  /** What the agent does right now (the cockpit's last line), or null. */
  current: z
    .object({ label: z.string(), detail: z.string(), runId: z.string().nullable() })
    .nullable(),
  /** The live feed, newest first. */
  runs: z.array(RunSchema),
  kpis: z.object({
    read: KpiSchema,
    requests: KpiSchema,
    toValidate: KpiSchema,
    costTodayUsd: KpiSchema,
  }),
  charts: z.object({
    /** Elements read per hour, today. */
    throughput: SeriesSchema,
    /** Dollars per step, today. */
    costByStep: SeriesSchema,
    /** Dollars per step at the original price of the replayed answers (what a real run costs). */
    originalCostByStep: SeriesSchema.default({ labels: [], values: [] }),
    /** Arrivals per channel, the last 7 days. */
    arrivalsByChannel: z.array(
      z.object({ channel: ChannelIdSchema, label: z.string(), value: z.number().int().min(0) }),
    ),
  }),
  llmops: LlmOpsSchema,
  triggers: TriggersSchema.extend({
    /** Read elements waiting for the next consolidation. */
    pending: z.number().int().min(0),
    nextScheduledAt: WorldDateTimeSchema.nullable(),
  }),
  costs: z.object({
    dayUsd: z.number().min(0),
    dayCapUsd: z.number().min(0),
    weekUsd: z.number().min(0),
    weekCapUsd: z.number().min(0),
  }),
  review: z.object({
    groups: z.number().int().min(0),
    items: z.number().int().min(0),
    pending: z.number().int().min(0),
    /** Drafts waiting for the PO. */
    drafts: z.number().int().min(0),
    /** Internal mails sent on their own (`autoSend`), shown for information. */
    autoSent: z.number().int().min(0).default(0),
  }),
  /**
   * Steps and runs in error (a model call that failed, a replay without recording, a tool that did
   * not answer), counted from the runs of the feed: never « 0 erreur » with a step in error.
   */
  errors: z
    .object({
      steps: z.number().int().min(0),
      runs: z.number().int().min(0),
      /** The last error, in one line (« Lecture de Ticket #48281 : … »), or null. */
      last: z.string().nullable(),
    })
    .default({ steps: 0, runs: 0, last: null }),
  /** Signals for another team than the PO's (a churn for the customer success), newest first. */
  alerts: z.array(AlertSchema).default([]),
});
export type Dashboard = z.infer<typeof DashboardSchema>;

// ─── Comprendre: arrivals, requests, groups ────────────────────────────────────────────────────

/** An element that arrived in a tool and that POpilot read (« Nouveaux retours »). */
export const ArrivalSchema = z.object({
  id: z.string().min(1),
  /** Order of the inbox of POpilot (by tool and change number). */
  seq: z.number().int().min(0),
  receivedAt: WorldDateTimeSchema,
  channel: ChannelIdSchema,
  source: SourceRefSchema,
  /** Subject, or the first words. */
  title: z.string().min(1),
  author: AuthorSchema,
  account: AccountRefSchema.nullable(),
  /** What the agent read (a forward with its attached original). */
  text: z.string(),
  /**
   * `pending` (not read yet), `reading`, `requests` (one or more), `noise` (nothing to do), `clarify`
   * (a request to clarify), `churn` (a customer leaves or cancels: no request, an alert for the
   * customer success, vague 3), `error`.
   */
  outcome: z.enum(['pending', 'reading', 'requests', 'noise', 'clarify', 'churn', 'error']),
  /** Why nothing was created (« Lettre d’information », « Résiliation : signalée au customer success »). */
  noiseReason: z.string().nullable(),
  /** The alert it raised (a churn), or null. */
  alertId: z.string().nullable().default(null),
  requestIds: z.array(z.string()),
  groups: z.array(z.object({ id: z.string(), title: z.string(), isNew: z.boolean() })),
  /** A hidden instruction was found in it (and ignored). */
  injection: z.boolean(),
  /** Arrived since the last validation. */
  isNew: z.boolean(),
  /** Played by a live test. */
  live: z.boolean(),
  /** Its run on the dashboard. */
  runId: z.string().nullable(),
});
export type Arrival = z.infer<typeof ArrivalSchema>;

/** `GET /api/arrivals`: newest first. */
export const ArrivalsSchema = z.object({
  lastValidationAt: WorldDateTimeSchema,
  items: z.array(ArrivalSchema),
});
export type Arrivals = z.infer<typeof ArrivalsSchema>;

/** A request: one need expressed by one person, in their words. */
export const RequestSchema = z.object({
  id: z.string().min(1),
  /** Exact substring of the source's text. */
  quote: z.string().min(1),
  /** One line, normalized: what the person wants and why. */
  statement: z.string().min(1),
  groupId: z.string().min(1),
  groupTitle: z.string().min(1),
  source: SourceRefSchema,
  channel: ChannelIdSchema,
  expressedAt: WorldDateTimeSchema,
  receivedAt: WorldDateTimeSchema,
  author: AuthorSchema,
  account: AccountRefSchema.nullable(),
  type: FeedbackTypeSchema,
  urgency: UrgencySchema,
  sentiment: z.number().int().min(-2).max(2),
  signals: z.array(SignalSchema),
  status: z.enum(['linked', 'to_clarify', 'rejected']),
  ticketIds: z.array(z.string()),
  /** Created since the last validation. */
  isNew: z.boolean(),
});
export type Request = z.infer<typeof RequestSchema>;

/** `GET /api/requests`: newest first. */
export const RequestsSchema = z.object({ items: z.array(RequestSchema) });
export type Requests = z.infer<typeof RequestsSchema>;

/** What the enrichment found for a request (back-office, usage, logs, existing backlog). */
export const EnrichmentSchema = z.object({
  account: AccountRefSchema.nullable(),
  facts: z.array(FactSchema),
  /** Usage of the features involved, last 30 days (« Gantt : 88 % des utilisateurs »). */
  usage: z.array(FactSchema),
  /** Lines of the back-office's logs related to it. */
  logs: z.array(z.object({ at: WorldDateTimeSchema, text: z.string() })),
  /** What exists already: tickets, roadmap, product doc. */
  existing: z.array(LinkSchema),
});
export type Enrichment = z.infer<typeof EnrichmentSchema>;

/** `GET /api/requests/:id`. */
export const RequestDetailSchema = RequestSchema.extend({
  /** The source's text, where `quote` is found. */
  sourceText: z.string(),
  enrichment: EnrichmentSchema,
  /** Other requests of its group, newest first (a few). */
  siblings: z.array(RequestSchema),
});
export type RequestDetail = z.infer<typeof RequestDetailSchema>;

/** A group of requests: one need, said in different words by several people. */
export const GroupSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  kind: z.enum(['bug', 'feature', 'improvement', 'to_clarify']),
  area: AreaIdSchema,
  status: z.enum(['open', 'watching', 'closed']),
  needsClarification: z.boolean(),
  requestCount: z.number().int().min(0),
  newRequestCount: z.number().int().min(0),
  /**
   * One definition everywhere (vague 3, 🔥 4): « comptes » are customers (an account with a
   * contract), their ARR is « l'ARR concerné »; prospects are counted apart, with their potential ARR.
   */
  accountCount: z.number().int().min(0),
  /** ARR of the distinct customer accounts (prospects excluded: `prospectArrEur`). */
  arrEur: z.number().min(0),
  prospectCount: z.number().int().min(0).default(0),
  /** Potential ARR of the distinct prospects. */
  prospectArrEur: z.number().min(0).default(0),
  enterpriseCount: z.number().int().min(0),
  /** Requests per week, the last 8 weeks (oldest first). */
  weekly: z.array(z.number().int().min(0)),
  /** `emerging`: most of it in the last 7 days. */
  trend: z.enum(['emerging', 'rising', 'stable', 'falling']),
  channels: z.array(z.object({ channel: ChannelIdSchema, count: z.number().int().min(1) })),
  tickets: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      moscow: MoscowSchema.nullable(),
      priority: PrioritySchema.nullable(),
    }),
  ),
  createdAt: WorldDateTimeSchema,
  updatedAt: WorldDateTimeSchema,
  /** Created since the last validation. */
  isNew: z.boolean(),
});
export type Group = z.infer<typeof GroupSchema>;

/** `GET /api/groups`. */
export const GroupsSchema = z.object({ items: z.array(GroupSchema) });
export type Groups = z.infer<typeof GroupsSchema>;

/** `GET /api/groups/:id`. */
export const GroupDetailSchema = GroupSchema.extend({
  requests: z.array(RequestSchema),
  accounts: z.array(
    z.object({
      account: AccountRefSchema,
      requestCount: z.number().int().min(1),
      lastAt: WorldDateTimeSchema,
    }),
  ),
  /** The agent's note (a group « en observation », to clarify…). */
  note: z.string().nullable(),
});
export type GroupDetail = z.infer<typeof GroupDetailSchema>;

// ─── Formaliser: tickets ───────────────────────────────────────────────────────────────────────

export const VersionSchema = z.object({
  /** `V1`, `V2`… */
  label: z.string().regex(/^V\d$/),
  title: z.string().min(1),
  scope: z.string().nullable(),
  points: PointsSchema,
  horizon: HorizonSchema,
  moscow: MoscowSchema,
  status: z.enum(['todo', 'in_progress', 'done']),
  /** Cost of building it with Claude Code, in API-equivalent dollars (from delivered tickets). */
  costEstimateUsd: z.number().min(0),
});
export type Version = z.infer<typeof VersionSchema>;

export const RiceSchema = z.object({
  reach: z.number().int().min(0),
  impact: z.number().min(0),
  confidence: z.number().min(0).max(1),
  effortPoints: z.number().int().positive(),
  effortWeeks: z.number().positive(),
  score: z.number().min(0),
});
export type Rice = z.infer<typeof RiceSchema>;

/** The user story of a ticket (the V1's « Formaliser », kept as `@popilot/world-data` writes it). */
export const StorySchema = z.object({
  asA: z.string().min(1),
  iWant: z.string().min(1),
  soThat: z.string().min(1),
  /** Why, with the evidence as `[D-0042]`. */
  context: z.string().min(1),
  evidence: z.array(z.object({ requestId: z.string(), quote: z.string().nullable() })),
  acceptanceCriteria: z.array(
    z.object({
      title: z.string().min(1),
      kind: z.enum(['nominal', 'edge', 'error']),
      steps: z.array(z.object({ keyword: z.string().min(1), text: z.string().min(1) })),
      requestIds: z.array(z.string()),
      /** Added by the agent since the last validation. */
      isNew: z.boolean().default(false),
    }),
  ),
  rules: z.array(z.string()),
  edgeCases: z.array(z.string()),
  outOfScope: z.array(z.string()),
  dependencies: z.array(z.string()),
  openQuestions: z.array(z.string()),
  estimation: z.object({
    points: PointsSchema,
    confidence: z.enum(['low', 'medium', 'high']),
    anchors: z.array(
      z.object({
        ticketId: z.string(),
        points: PointsSchema,
        comparison: z.enum(['smaller', 'similar', 'larger']),
        rationale: z.string(),
      }),
    ),
    rationale: z.string(),
  }),
  invest: z.array(
    z.object({
      criterion: z.enum([
        'independent',
        'negotiable',
        'valuable',
        'estimable',
        'small',
        'testable',
      ]),
      ok: z.boolean(),
      comment: z.string(),
    }),
  ),
  definitionOfReady: z.array(z.object({ item: z.string(), ok: z.boolean(), note: z.string() })),
});
export type Story = z.infer<typeof StorySchema>;

/** A ticket in the list. */
export const TicketSummarySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  type: z.enum(['feature', 'bug', 'improvement', 'tech_debt']),
  area: AreaIdSchema,
  status: z.enum(['idea', 'ready', 'in_progress', 'done', 'merged', 'dropped']),
  /** 4 💣 Bloquant, 3 🔥 Urgent, 2 ✢ Important, 1 — Pour plus tard. */
  priority: PrioritySchema.nullable(),
  moscow: MoscowSchema.nullable(),
  horizon: HorizonSchema.nullable(),
  /** Rank in its horizon of the roadmap, or null when not planned. */
  rank: z.number().int().positive().nullable(),
  storyPoints: z.number().int().positive().nullable(),
  costEstimateUsd: z.number().min(0).nullable(),
  groupIds: z.array(z.string()),
  requestCount: z.number().int().min(0),
  /** Customers and their ARR; prospects apart (same definition as `Group`). */
  accountCount: z.number().int().min(0),
  arrEur: z.number().min(0),
  prospectCount: z.number().int().min(0).default(0),
  prospectArrEur: z.number().min(0).default(0),
  hasStory: z.boolean(),
  origin: z.enum(['backlog', 'popilot']),
  updatedAt: WorldDateTimeSchema,
  /** Changed by the agent since the last validation: `created`, `updated`, or null. */
  change: z.enum(['created', 'updated']).nullable(),
});
export type TicketSummary = z.infer<typeof TicketSummarySchema>;

/** `GET /api/tickets`: by horizon, then rank. */
export const TicketsSchema = z.object({
  items: z.array(TicketSummarySchema),
  /** Capacity of the short horizon (the cycle), in points, and its load by MoSCoW. */
  cycle: z.object({
    label: z.string(),
    period: z.string(),
    capacityPoints: z.number().min(0),
    load: z.object({
      must: z.number().min(0),
      should: z.number().min(0),
      could: z.number().min(0),
      wont: z.number().min(0),
    }),
  }),
});
export type Tickets = z.infer<typeof TicketsSchema>;

/** An entry of a ticket's history. */
export const TicketEventSchema = z.object({
  at: WorldDateTimeSchema,
  by: z.enum(['agent', 'po', 'team']),
  label: z.string().min(1),
});

/** `GET /api/tickets/:id`. */
export const TicketDetailSchema = TicketSummarySchema.extend({
  /** Markdown: origin, what it is, what comes next. */
  description: z.string(),
  /** Why it ranks where it does, noted (sources as `[D-0042]`). */
  justification: z.string().nullable(),
  versions: z.array(VersionSchema),
  rice: RiceSchema.nullable(),
  story: StorySchema.nullable(),
  /** Technical details (rules for the team), when written. */
  technical: z.array(z.string()),
  groups: z.array(z.object({ id: z.string(), title: z.string() })),
  accounts: z.array(
    z.object({
      account: AccountRefSchema,
      requestCount: z.number().int().min(1),
      lastAt: WorldDateTimeSchema,
    }),
  ),
  /** Requests of its groups, newest first. */
  evidence: z.array(RequestSchema),
  dependsOn: z.array(z.string()),
  costActualUsd: z.number().min(0).nullable(),
  labels: z.array(z.string()),
  history: z.array(TicketEventSchema),
  /** The pending change of the agent, explained (empty when nothing waits). */
  pendingChanges: z.array(z.lazy(() => ChangeSchema)),
});
export type TicketDetail = z.infer<typeof TicketDetailSchema>;

// ─── À valider ─────────────────────────────────────────────────────────────────────────────────

/** One field the agent changed: before, after, and why (`DiffView` of `@popilot/ui`). */
export const ChangeSchema = z.object({
  field: z.string().min(1),
  kind: z.enum(['changed', 'added', 'removed']),
  before: z.string().nullable(),
  after: z.string().nullable(),
  why: z.string().min(1),
});
export type Change = z.infer<typeof ChangeSchema>;

/** How a draft is routed (cahier V2, § 4; `world-data/docs/regles-brouillons.md`). */
export const DraftModeSchema = z.enum([
  /** A colleague wrote or forwarded (sales, AM, support), or a prospect: the reply goes to the colleague. */
  'colleague',
  /** A customer followed by an AM: the draft goes to the AM, with a reply to adapt, never to the customer. */
  'am',
  /** A sensitive self-serve customer (churn, public complaint): to the head of support. */
  'support',
  /** A self-serve customer, not sensitive, email known: a direct reply, « C’est noté… ». */
  'customer',
  /** A vague request: one open question with the hypotheses of need. */
  'question',
  /** A public mention: a short public reply, to validate by marketing. */
  'public',
]);
export type DraftMode = z.infer<typeof DraftModeSchema>;

/** A draft of reply, to validate before anything leaves (nothing leaves the demo for real). */
export const DraftSchema = z.object({
  mode: DraftModeSchema,
  /** The rule that chose the route, in one sentence. */
  rule: z.string().min(1),
  to: z.object({
    name: z.string().min(1),
    role: z.string().nullable(),
    email: z.string().nullable(),
  }),
  account: AccountRefSchema.nullable(),
  /** Where it will be posted once validated: a reply on the ticket, a draft in the mail thread… */
  via: z.object({
    tool: SourceToolSchema,
    /** « Réponse publique sur le ticket #48280 », « Brouillon dans le fil de Julien ». */
    label: z.string().min(1),
    url: z.string().min(1),
  }),
  subject: z.string().min(1),
  body: z.string().min(1),
  /** For a question: the needs it may hide, to propose to the customer. */
  hypotheses: z.array(z.string()),
  requestIds: z.array(z.string()),
  /** `draft` (waiting), `validated` (the PO said yes), `delivered` (posted in its tool as a draft or a reply), `rejected` (the PO said no: nothing is posted). */
  delivery: z.object({
    state: z.enum(['draft', 'validated', 'delivered', 'rejected']),
    at: WorldDateTimeSchema.nullable(),
    label: z.string().nullable(),
  }),
  /** True when the PO edited it. */
  edited: z.boolean(),
  /**
   * Sent on its own at the consolidation (`autoSend`, Blaise le 25/11): an internal mail to a
   * colleague, posted without waiting for the PO. Its element is shown for information in its group
   * of « À valider » (validated, flag « Envoyé d’office à … »), with nothing to decide.
   */
  auto: z.boolean().default(false),
});
export type Draft = z.infer<typeof DraftSchema>;

/** The modes whose draft goes to a colleague of Jalon (an AM, a salesperson, the head of support). */
export const INTERNAL_DRAFT_MODES: readonly DraftMode[] = ['colleague', 'am', 'support'];

/**
 * Envoi d'office (Blaise, 25/11/2026 ; cahier V2 § 4, « canal interne non sensible : réponse
 * directe »): a draft for a colleague (an AM, a salesperson, the head of support), delivered by an
 * internal mail, and in which the code's check finds nothing wrong, is sent at the consolidation,
 * without waiting in « À valider ». Every reply to a customer, a prospect or a public mention, and an
 * internal draft the code still finds wrong, waits for the PO. Code after the writing: no request to
 * the model changes (the replay stays the same).
 */
export function autoSend(d: {
  mode: DraftMode;
  via: { tool: string };
  problems?: readonly string[];
}): boolean {
  return (
    INTERNAL_DRAFT_MODES.includes(d.mode) &&
    d.via.tool === 'inbox' &&
    (d.problems?.length ?? 0) === 0
  );
}

/** The flag of a draft sent on its own (`flagKind` `info`: nothing to decide). */
export function autoSentFlag(to: { name: string; role: string | null }): string {
  return `Envoyé d’office à ${to.name}${to.role ? `, ${to.role}` : ''}`;
}

const ReviewItemBase = {
  id: z.string().min(1),
  groupId: z.string().min(1),
  validated: z.boolean(),
  validatedAt: WorldDateTimeSchema.nullable(),
  /**
   * The PO refused it (vague 3, m19): a ticket change is undone (the ticket goes back to its state
   * before, a created ticket is withdrawn), a draft is not posted, a request is marked `rejected`.
   * The counters no longer include it. Validated and rejected exclude each other.
   */
  rejected: z.boolean().default(false),
  rejectedAt: WorldDateTimeSchema.nullable().default(null),
  /** Why the agent asks to look at it (« À regarder : la priorité »), or null. */
  flag: z.string().nullable(),
  /** Links to the requests, groups and tickets it touches. */
  links: z.array(LinkSchema),
};

/**
 * What an element's flag asks of the PO (seconde revue jury du 25/11, N2), one rule for the badge
 * of a card, the « dont N à regarder » of its button and the order of « À valider »:
 * - `look`: the agent asks the PO to look (a priority that changes, a version moved for the
 *   capacity, a draft the code still finds wrong): flags starting with « À regarder » or « Déplacé »;
 * - `security`: a hidden instruction, read as text and neutralized (« Consigne cachée… : ignorée,
 *   sans effet »): an alert, never a product stake, so it neither flags nor raises a group;
 * - `info`: worth knowing, nothing to decide (« Demande floue… », « Question ouverte au client »,
 *   « Envoyé d’office à Sarah Benali, AM »).
 */
export type FlagKind = 'look' | 'security' | 'info';

export function flagKind(flag: string | null | undefined): FlagKind | null {
  if (!flag) return null;
  if (flag.startsWith('Consigne cachée')) return 'security';
  if (flag.startsWith('À regarder') || flag.startsWith('Déplacé')) return 'look';
  return 'info';
}

/** An element of a review group. */
export const ReviewItemSchema = z.discriminatedUnion('kind', [
  /** A new request, and the group it joined (existing or new). */
  z.object({
    ...ReviewItemBase,
    kind: z.literal('request'),
    request: RequestSchema,
    joined: z.object({
      groupId: z.string(),
      groupTitle: z.string(),
      isNewGroup: z.boolean(),
      /** Requests the group had before. */
      before: z.number().int().min(0),
    }),
    sourceText: z.string(),
    enrichment: EnrichmentSchema,
  }),
  /** A ticket created or updated: content, priority, rank, explained. */
  z.object({
    ...ReviewItemBase,
    kind: z.literal('ticket'),
    ticketId: z.string().min(1),
    title: z.string().min(1),
    action: z.enum(['created', 'updated']),
    changes: z.array(ChangeSchema),
    /** The one reason of this change, said once for the ticket (each `change.why` repeats it). */
    reason: z.string().nullable().default(null),
    moscow: z.object({ before: MoscowSchema.nullable(), after: MoscowSchema.nullable() }),
    priority: z.object({ before: PrioritySchema.nullable(), after: PrioritySchema.nullable() }),
    horizon: z.object({ before: HorizonSchema.nullable(), after: HorizonSchema.nullable() }),
  }),
  /** A draft of reply. */
  z.object({
    ...ReviewItemBase,
    kind: z.literal('draft'),
    draft: DraftSchema,
  }),
]);
export type ReviewItem = z.infer<typeof ReviewItemSchema>;

/** A comment on a group or one of its elements: it becomes a follow-up, without blocking. */
export const ReviewCommentSchema = z.object({
  id: z.string().min(1),
  author: z.string().min(1),
  role: z.string().nullable(),
  agent: z.boolean(),
  at: WorldDateTimeSchema,
  body: z.string().min(1),
  /** The element it is about, or null for the whole group. */
  itemId: z.string().nullable(),
  /** The follow-up it became (« Suite notée : JAL-166, liée au groupe »). */
  followUp: z.object({ label: z.string(), ticketId: z.string().nullable() }).nullable(),
});
export type ReviewComment = z.infer<typeof ReviewCommentSchema>;

/** The color of a category, for its stripe and its badge. */
export const ReviewToneSchema = z.enum([
  'rose',
  'violet',
  'teal',
  'amber',
  'sky',
  'orange',
  'slate',
]);
export type ReviewTone = z.infer<typeof ReviewToneSchema>;

/**
 * The stake of a review group (vague 3, 🔥 9): the PO buried under feedback looks first at what the
 * agent flags, then at the ARR concerned, then at the nearest deadline.
 */
export const ReviewStakeSchema = z.object({
  /** 1 for the first group of the list. */
  rank: z.number().int().positive(),
  /**
   * An element asks the PO to look (`flagKind` `look`: a priority that changes, a version moved for
   * the capacity, a draft to rework). A neutralized hidden instruction does not (N2, 25/11).
   */
  lookAt: z.boolean(),
  /** ARR of the customers concerned, and the prospects' potential apart. */
  arrEur: z.number().min(0),
  prospectArrEur: z.number().min(0),
  /** The nearest deadline (a renewal, a trial, a review asked), or null. */
  dueAt: WorldDateTimeSchema.nullable(),
  /** « Renouvellement de Néréis Ingénierie le 15/01/2027 ». */
  dueLabel: z.string().nullable(),
  /**
   * Why it ranks there, in one line, the « à regarder » with its reason (« À regarder : la priorité
   * de JAL-135 change · 453 k€ d'ARR · renouvellement le 15/01 »).
   */
  reason: z.string().min(1),
});
export type ReviewStake = z.infer<typeof ReviewStakeSchema>;

/** A coherent group of updates since the last validation (« Nouveaux bugs », « Droits d’administration »). */
export const ReviewGroupSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  /** « Nouveaux bugs », « Droits d’administration », « Petites demandes ». */
  category: z.string().min(1),
  tone: ReviewToneSchema,
  /** A group of requests created by this batch. */
  isNew: z.boolean(),
  /** One line, for the card. */
  summary: z.string().min(1),
  /**
   * The agent's explanation, in Markdown: what is new, in its context, before / after; links as
   * `[JAL-157](popilot.app/tickets/JAL-157)`.
   */
  explanation: z.string().min(1),
  /** The last validation it is counted from. */
  since: WorldDateTimeSchema,
  updatedAt: WorldDateTimeSchema,
  /** True once every element is decided (validated or rejected), at least one validated. */
  validated: z.boolean(),
  validatedAt: WorldDateTimeSchema.nullable(),
  /** True once every element was rejected. */
  rejected: z.boolean().default(false),
  /** Why it is where it is in the list (the list is ordered by stake, not by time). */
  stake: ReviewStakeSchema.nullable().default(null),
  items: z.array(ReviewItemSchema),
  comments: z.array(ReviewCommentSchema),
  stats: z.object({
    requests: z.number().int().min(0),
    ticketsCreated: z.number().int().min(0),
    ticketsUpdated: z.number().int().min(0),
    /** Drafts to validate (the internal mails sent on their own apart, `autoSent`). */
    drafts: z.number().int().min(0),
    autoSent: z.number().int().min(0).default(0),
    /** Customers concerned (names); prospects apart. */
    accounts: z.array(z.string()),
    /** ARR of the customers concerned. */
    arrEur: z.number().min(0),
    prospects: z.array(z.string()).default([]),
    prospectArrEur: z.number().min(0).default(0),
    /** Elements neither validated nor rejected. */
    pending: z.number().int().min(0).default(0),
    rejected: z.number().int().min(0).default(0),
  }),
});
export type ReviewGroup = z.infer<typeof ReviewGroupSchema>;

/** `GET /api/review`: the groups, by stake (`stake.rank`). */
export const ReviewSchema = z.object({
  lastValidationAt: WorldDateTimeSchema,
  lastValidationBy: z.string(),
  groups: z.array(ReviewGroupSchema),
});
export type Review = z.infer<typeof ReviewSchema>;

/** `POST /api/review/groups/:id/validate` and `POST /api/review/items/:id/validate`. */
export const ValidateRequestSchema = z.object({ validated: z.boolean() }).strict();
export type ValidateRequest = z.infer<typeof ValidateRequestSchema>;

/**
 * `POST /api/review/items/:id/reject` and `POST /api/review/groups/:id/reject`: refuse (or take the
 * refusal back, `rejected: false`). The comment, when given, is kept on the group (« Refusé : … »).
 */
export const RejectRequestSchema = z
  .object({
    rejected: z.boolean(),
    comment: z.string().trim().min(1).max(4000).nullable().default(null),
  })
  .strict();
export type RejectRequest = z.input<typeof RejectRequestSchema>;

/** `POST /api/review/groups/:id/comments`. */
export const CommentRequestSchema = z
  .object({ body: z.string().trim().min(1).max(4000), itemId: z.string().nullable() })
  .strict();
export type CommentRequest = z.infer<typeof CommentRequestSchema>;

/** `PATCH /api/review/items/:id`: the PO edits a draft before validating it. */
export const DraftEditSchema = z
  .object({ subject: z.string().trim().min(1).max(300), body: z.string().trim().min(1).max(8000) })
  .strict();
export type DraftEdit = z.infer<typeof DraftEditSchema>;

// ─── Réglages ──────────────────────────────────────────────────────────────────────────────────

/**
 * The world's MCP token, as the gateway tells it (`GET /_world/mcp-token`, portage): one per world,
 * never shown again after its creation; null when there is none.
 */
export const McpTokenInfoSchema = z.object({
  createdAt: z.string(),
  lastUsedAt: z.string().nullable(),
});
export type McpTokenInfo = z.infer<typeof McpTokenInfoSchema>;

/** `GET /_world/mcp-token` and `DELETE /_world/mcp-token`. */
export const McpTokenStateSchema = z.object({ token: McpTokenInfoSchema.nullable() });

/**
 * `POST /_world/mcp-token`: a new token, shown once (the previous one stops working), the MCP's
 * address and the command that plugs Claude Code in.
 */
export const McpTokenCreatedSchema = z.object({
  token: z.string().min(20),
  createdAt: z.string(),
  url: z.string().min(1),
  command: z.string().min(1),
});
export type McpTokenCreated = z.infer<typeof McpTokenCreatedSchema>;

/** `GET /api/settings`. */
export const SettingsSchema = z.object({
  triggers: TriggersSchema,
  mcp: z.object({
    /** `https://popilot.pages.dev/popilot/mcp`. */
    url: z.string().min(1),
    /** The tools the MCP serves, for the tutorial (the token itself is the gateway's). */
    tools: z.array(z.object({ name: z.string(), description: z.string(), writes: z.boolean() })),
  }),
  access: z.object({
    /** Real calls and the free generation are open in this browser. */
    granted: z.boolean(),
    expiresAt: z.string().nullable(),
  }),
  caps: z.object({
    dayUsd: z.number().min(0),
    weekUsd: z.number().min(0),
    warnRatio: z.number().min(0).max(1),
  }),
  /** The PO, for the profile. */
  po: z.object({ name: z.string(), email: z.string(), role: z.string() }),
});
export type Settings = z.infer<typeof SettingsSchema>;

/** `PUT /api/settings`. */
export const SettingsUpdateSchema = z.object({ triggers: TriggersSchema }).strict();
export type SettingsUpdate = z.infer<typeof SettingsUpdateSchema>;

/** `POST /api/access`. */
export const AccessRequestSchema = z.object({ code: z.string().trim().min(1).max(200) }).strict();
export type AccessRequest = z.infer<typeof AccessRequestSchema>;

/** `GET`, `POST`, `DELETE /api/access` (portage): the access in this browser. */
export const AccessStatusSchema = z.object({
  granted: z.boolean(),
  expiresAt: z.string().nullable().default(null),
  /** False when no code is configured on this deployment. */
  available: z.boolean().optional(),
  /** The mode of the model calls for this browser (`hybrid` with the code, else `replay`). */
  mode: z.string().optional(),
});
export type AccessStatus = z.infer<typeof AccessStatusSchema>;

// ─── Coûts ─────────────────────────────────────────────────────────────────────────────────────

/** One period of the cost guard (`GET /api/costs`, `apps/popilot/worker/src/cost-ledger.ts`). */
export const PeriodStatusSchema = z.object({
  key: z.string(),
  spentUsd: z.number().min(0),
  capUsd: z.number().min(0),
  warnUsd: z.number().min(0),
});

/** `GET /api/costs`: the demo's single cost guard, every world together. */
export const GuardStatusSchema = z.object({
  day: PeriodStatusSchema,
  week: PeriodStatusSchema,
  mode: z.enum(['live', 'replay']),
  reason: z.enum(['day_cap', 'week_cap']).nullable(),
  unsentAlerts: z.number().int().min(0),
});
export type GuardStatus = z.infer<typeof GuardStatusSchema>;

/** The world reset (`POST /_world/reset` of the gateway). */
export const WorldInfoSchema = z.object({
  world: z.string(),
  generation: z.number().int().min(0),
});
export type WorldInfo = z.infer<typeof WorldInfoSchema>;

// ─── Arbitrer: the prioritization on the V2 tickets (vague 3, 💣 1) ─────────────────────────────

/** A version of a ticket on the roadmap (or a ticket outside it), as the Priorisation screen ranks it. */
export const PriorityRowSchema = z.object({
  ticketId: z.string().min(1),
  title: z.string().min(1),
  type: z.enum(['feature', 'bug', 'improvement', 'tech_debt']),
  area: AreaIdSchema,
  status: z.enum(['idea', 'ready', 'in_progress', 'done', 'merged', 'dropped']),
  /** `V1`, `V2`… on the roadmap; null for a ticket outside it. */
  version: z.string().nullable(),
  versionTitle: z.string().nullable(),
  points: z.number().min(0).nullable(),
  horizon: HorizonSchema.nullable(),
  moscow: MoscowSchema.nullable(),
  priority: PrioritySchema.nullable(),
  /** 1, 2, 3… in its horizon, without gaps (renumbered after each arbitration); null outside. */
  rank: z.number().int().positive().nullable(),
  requestCount: z.number().int().min(0),
  /** Customers and their ARR; prospects apart (same definition as `Group`). */
  accountCount: z.number().int().min(0),
  arrEur: z.number().min(0),
  prospectCount: z.number().int().min(0),
  prospectArrEur: z.number().min(0),
  /** RICE of the V2 ticket (`@popilot/world-data`), when scored. */
  rice: RiceSchema.nullable(),
  /** The justification of its place (sources as `[D-0042]`), or null. */
  justification: z.string().nullable(),
  /** Changed by the agent and waiting in « À valider ». */
  change: z.enum(['created', 'updated', 'moved']).nullable(),
  hasStory: z.boolean(),
});
export type PriorityRow = z.infer<typeof PriorityRowSchema>;

/** A move of « Ce qui a bougé »: a version that changed horizon, MoSCoW, priority or rank. */
export const PriorityMoveSchema = z.object({
  id: z.string().min(1),
  at: WorldDateTimeSchema,
  /** `agent` (a consolidation, or a proposal of the PO's Claude Code), `po` (a refusal undone it). */
  by: z.enum(['agent', 'po']),
  ticketId: z.string().min(1),
  title: z.string().min(1),
  version: z.string().nullable(),
  before: z.object({
    horizon: HorizonSchema.nullable(),
    moscow: MoscowSchema.nullable(),
    priority: PrioritySchema.nullable(),
    rank: z.number().int().positive().nullable(),
  }),
  after: z.object({
    horizon: HorizonSchema.nullable(),
    moscow: MoscowSchema.nullable(),
    priority: PrioritySchema.nullable(),
    rank: z.number().int().positive().nullable(),
  }),
  /** Why, in one sentence (the arbitration's reason, or the capacity). */
  reason: z.string().min(1),
  /** Waiting for the PO in « À valider » (counted already: refusing it undoes it). */
  pending: z.boolean(),
  /** Refused by the PO: undone. */
  rejected: z.boolean(),
  reviewGroupId: z.string().nullable(),
});
export type PriorityMove = z.infer<typeof PriorityMoveSchema>;

/**
 * `GET /api/priorities`: the arbitration on the V2 tickets and roadmap, the single source of the
 * figures (capacity, MoSCoW, horizons, ranks, what moved). The V1's prioritization
 * (`GET /api/prioritization`: RICE and weighted score computed by the V1's core on its own
 * evidence) stays available as a lighting, never as the decision.
 */
export const PrioritiesSchema = z.object({
  cycle: z.object({
    label: z.string(),
    period: z.string(),
    capacityPoints: z.number().min(0),
    /** DSDM: Must ≤ 60 % of the capacity, Must + Should ≤ 80 %. */
    mustCapPoints: z.number().min(0),
    mustShouldCapPoints: z.number().min(0),
    load: z.object({
      must: z.number().min(0),
      should: z.number().min(0),
      could: z.number().min(0),
      wont: z.number().min(0),
    }),
    /** Both DSDM limits are kept. */
    fits: z.boolean(),
  }),
  horizons: z.array(
    z.object({
      id: HorizonSchema,
      label: z.string(),
      period: z.string(),
      capacityPoints: z.number().min(0).nullable(),
      /** Points planned in this horizon. */
      points: z.number().min(0),
      rows: z.array(PriorityRowSchema),
    }),
  ),
  /** Open tickets outside the roadmap. */
  unplanned: z.array(PriorityRowSchema),
  /** « Ce qui a bougé », newest first, since the state « avant » of the demo. */
  moves: z.array(PriorityMoveSchema),
  lastValidationAt: WorldDateTimeSchema,
  /** How to read the V1's scores next to this (one sentence for the screen). */
  lighting: z.string().min(1),
});
export type Priorities = z.infer<typeof PrioritiesSchema>;

// ─── Copilote: what replays at 0 $ (vague 3, 💣 2) ──────────────────────────────────────────────

/**
 * `GET /api/copilot/questions`: the copilot's questions whose answer is recorded in this world's
 * state « avant » (they replay at 0 $ without the access code). Another question needs the access
 * code (real calls under the caps): `freeAsk` says it, for the screen.
 */
export const CopilotQuestionsSchema = z.object({
  questions: z.array(
    z.object({
      question: z.string().min(1),
      /** The screen it suits (`/tickets`, `/priorisation`), or null for any. */
      page: z.string().nullable(),
    }),
  ),
  freeAsk: z.object({
    /** True when this browser has the access code (any question goes to the model). */
    open: z.boolean(),
    /** « Saisissez le code d'accès (Réglages › Code d'accès) pour poser votre propre question. » */
    message: z.string().min(1),
  }),
});
export type CopilotQuestions = z.infer<typeof CopilotQuestionsSchema>;

export { PlanIdSchema };
