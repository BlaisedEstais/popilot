/**
 * POpilot, the state « avant » (the morning of 27/11/2026, everything validated at 9 h): the
 * requests (the customers' words verbatim, one per need expressed), their groups, the backlog's
 * tickets (user stories, versions V1/V2…, priority, horizon, justification, RICE, cost in Claude
 * dollars), the roadmap (short, medium, long term) and the product documentation POpilot reads.
 * Built on the V1 ground truth: a group per need, a request per (feedback, need) pair, the quotes
 * of the V1 extraction when they were good (`truth/avant.json` keeps the correspondence).
 */
import { z } from 'zod';
import docsJson from '../data/popilot/docs.json' with { type: 'json' };
import groupsJson from '../data/popilot/groups.json' with { type: 'json' };
import requestsJson from '../data/popilot/requests.json' with { type: 'json' };
import roadmapJson from '../data/popilot/roadmap.json' with { type: 'json' };
import stateJson from '../data/popilot/state.json' with { type: 'json' };
import ticketsJson from '../data/popilot/tickets.json' with { type: 'json' };
import {
  AccountIdSchema,
  AreaIdSchema,
  DocIdSchema,
  EmployeeIdSchema,
  FeedbackTypeSchema,
  GroupIdSchema,
  HorizonSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  MoscowSchema,
  ObjectiveIdSchema,
  PersonSchema,
  PointsSchema,
  PrioritySchema,
  ProspectIdSchema,
  RequestIdSchema,
  SignalSchema,
  TicketIdSchema,
  ToolIdSchema,
  UrgencySchema,
  uniqueIds,
} from './common.ts';

/** Where a request comes from: a record of a tool (a mail attached to a forward keeps the forward in `via`). */
export const SourceRefSchema = z.strictObject({
  tool: ToolIdSchema,
  kind: z.enum(['ticket', 'email', 'comment', 'nps', 'form', 'mention', 'note']),
  id: z.string().min(1),
  via: z.string().min(1).nullable(),
});
export type SourceRef = z.infer<typeof SourceRefSchema>;

/** A request: one need expressed by one person, in their words (`quote` is an exact substring of the source). */
export const RequestSchema = z.strictObject({
  id: RequestIdSchema,
  quote: z.string().min(1),
  /** One line, normalized: what the person wants and why. */
  statement: z.string().min(1),
  groupId: GroupIdSchema,
  source: SourceRefSchema,
  /** When the customer wrote it. */
  expressedAt: IsoDateTimeSchema,
  /** When it reached a tool POpilot reads (later for a mail forwarded by a colleague). */
  receivedAt: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
  author: PersonSchema,
  accountId: AccountIdSchema.nullable(),
  prospectId: ProspectIdSchema.nullable(),
  type: FeedbackTypeSchema,
  urgency: UrgencySchema,
  sentiment: z.number().int().min(-2).max(2),
  signals: z.array(SignalSchema),
  status: z.enum(['linked', 'to_clarify', 'rejected']),
  /** The draft of reply sent for it, once validated (none in the state « avant »). */
  reply: z.string().min(1).nullable(),
});
export type Request = z.infer<typeof RequestSchema>;

export const GroupSchema = z.strictObject({
  id: GroupIdSchema,
  title: z.string().min(1),
  description: z.string().min(1),
  kind: z.enum(['bug', 'feature', 'improvement', 'to_clarify']),
  area: AreaIdSchema,
  /** `watching`: kept without a ticket until it gathers enough (README § Règles des groupes). */
  status: z.enum(['open', 'watching', 'closed']),
  ticketIds: z.array(TicketIdSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  needsClarification: z.boolean(),
  note: z.string().min(1).nullable(),
});
export type Group = z.infer<typeof GroupSchema>;

const GherkinKeywordSchema = z.enum([
  'Étant donné que',
  "Étant donné qu'",
  'Quand',
  'Lorsque',
  'Alors',
  'Et',
  'Mais',
]);

export const StorySchema = z.strictObject({
  personaId: z.string().min(1),
  asA: z.string().min(1),
  iWant: z.string().min(1),
  soThat: z.string().min(1),
  /** Why, with the evidence as `[D-0042]`. */
  context: z.string().min(1),
  evidence: z
    .array(z.strictObject({ requestId: RequestIdSchema, quote: z.string().min(1).nullable() }))
    .min(1),
  acceptanceCriteria: z
    .array(
      z.strictObject({
        title: z.string().min(1),
        kind: z.enum(['nominal', 'edge', 'error']),
        steps: z
          .array(z.strictObject({ keyword: GherkinKeywordSchema, text: z.string().min(1) }))
          .min(3),
        requestIds: z.array(RequestIdSchema),
      }),
    )
    .min(3),
  rules: z.array(z.string().min(1)),
  edgeCases: z.array(z.string().min(1)),
  outOfScope: z.array(z.string().min(1)),
  dependencies: z.array(z.string().min(1)),
  openQuestions: z.array(z.string().min(1)),
  estimation: z.strictObject({
    points: PointsSchema,
    confidence: z.enum(['low', 'medium', 'high']),
    anchors: z
      .array(
        z.strictObject({
          ticketId: TicketIdSchema,
          points: PointsSchema,
          comparison: z.enum(['smaller', 'similar', 'larger']),
          rationale: z.string().min(1),
        }),
      )
      .min(1),
    rationale: z.string().min(1),
  }),
  invest: z
    .array(
      z.strictObject({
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
    )
    .length(6),
  definitionOfReady: z
    .array(z.strictObject({ item: z.string().min(1), ok: z.boolean(), note: z.string() }))
    .min(1),
});
export type Story = z.infer<typeof StorySchema>;

export const VersionSchema = z.strictObject({
  label: z.string().regex(/^V\d$/),
  title: z.string().min(1),
  scope: z.string().min(1).nullable(),
  points: PointsSchema,
  horizon: HorizonSchema,
  moscow: MoscowSchema,
  status: z.enum(['todo', 'in_progress', 'done']),
  /** Estimated cost of building it with Claude Code, in API-equivalent dollars (from its points: DOC-12). */
  costEstimateUSD: z.number().positive(),
});
export type Version = z.infer<typeof VersionSchema>;

export const RiceSchema = z.strictObject({
  /** Distinct customer accounts of the ticket's groups (prospects are not counted: they weigh in the weighted score). */
  reach: z.number().int().min(0),
  impact: z.literal([3, 2, 1, 0.5, 0.25] as const),
  confidence: z.literal([1, 0.8, 0.5] as const),
  effortPoints: z.number().int().positive(),
  /** Points ÷ 13 (26 points per two-week sprint). */
  effortWeeks: z.number().positive(),
  score: z.number().min(0),
});

export const TicketSchema = z.strictObject({
  id: TicketIdSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  /** Free Markdown text: origin, what it is, what comes next. */
  description: z.string(),
  type: z.enum(['feature', 'bug', 'improvement', 'tech_debt']),
  area: AreaIdSchema,
  status: z.enum(['idea', 'ready', 'in_progress', 'done', 'merged', 'dropped']),
  priority: PrioritySchema.nullable(),
  /** MoSCoW and horizon of its first open version. */
  moscow: MoscowSchema.nullable(),
  horizon: HorizonSchema.nullable(),
  justification: z.string().min(1).nullable(),
  groupIds: z.array(GroupIdSchema),
  parentId: TicketIdSchema.nullable(),
  mergedInto: TicketIdSchema.nullable(),
  dependsOn: z.array(TicketIdSchema),
  objectiveIds: z.array(ObjectiveIdSchema),
  storyPoints: z.number().int().positive().nullable(),
  versions: z.array(VersionSchema),
  rice: RiceSchema.nullable(),
  costEstimateUSD: z.number().positive().nullable(),
  /** Measured cost of a delivered ticket (the seven reference stories). */
  costActualUSD: z.number().positive().nullable(),
  isReference: z.boolean(),
  labels: z.array(z.string().min(1)),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  deliveredAt: IsoDateSchema.nullable(),
  /** `backlog`: an item of the V1 backlog; `popilot`: created by POpilot from a group. */
  origin: z.enum(['backlog', 'popilot']),
  story: StorySchema.nullable(),
});
export type Ticket = z.infer<typeof TicketSchema>;

export const RoadmapSchema = z.strictObject({
  updatedAt: IsoDateTimeSchema,
  horizons: z.array(
    z.strictObject({
      id: HorizonSchema,
      label: z.string().min(1),
      period: z.string().min(1),
      capacityPoints: z.number().positive().nullable(),
      rules: z.string().min(1),
    }),
  ),
  entries: z.array(
    z.strictObject({
      horizon: HorizonSchema,
      rank: z.number().int().positive(),
      ticketId: TicketIdSchema,
      version: z.string().regex(/^V\d$/),
      points: PointsSchema,
      moscow: MoscowSchema,
    }),
  ),
});
export type Roadmap = z.infer<typeof RoadmapSchema>;

export const DocPageSchema = z.strictObject({
  id: DocIdSchema,
  title: z.string().min(1),
  area: AreaIdSchema,
  updatedAt: IsoDateSchema,
  ticketIds: z.array(TicketIdSchema),
  /** Markdown. */
  content: z.string().min(1),
});

export const StateSchema = z.strictObject({
  demoToday: IsoDateSchema,
  lastBatchAt: IsoDateTimeSchema,
  lastValidationAt: IsoDateTimeSchema,
  validatedBy: EmployeeIdSchema,
  triggers: z.strictObject({
    perItem: z.boolean(),
    batchSize: z.string().min(1),
    schedule: z.string().min(1),
    weeklyReview: z.string().min(1),
  }),
  pendingUpdates: z.array(z.never()),
  pendingDrafts: z.array(z.never()),
  note: z.string().min(1),
});

export const PopilotSchema = z.strictObject({
  requests: uniqueIds(RequestSchema),
  groups: uniqueIds(GroupSchema),
  tickets: uniqueIds(TicketSchema),
  roadmap: RoadmapSchema,
  docs: uniqueIds(DocPageSchema),
  state: StateSchema,
});
export type Popilot = z.infer<typeof PopilotSchema>;

/** POpilot « avant », validated. */
export const popilot: Popilot = PopilotSchema.parse({
  requests: requestsJson,
  groups: groupsJson,
  tickets: ticketsJson,
  roadmap: roadmapJson,
  docs: docsJson,
  state: stateJson,
});

/** The DSDM limits of the short horizon, from its capacity (README § Roadmap). */
export function shortTermLimits(capacityPoints: number) {
  return { must: capacityPoints * 0.6, mustShould: capacityPoints * 0.8, total: capacityPoints };
}

/** Points of the short horizon, by MoSCoW category. */
export function shortTermLoad(roadmap: Roadmap) {
  const load = { must: 0, should: 0, could: 0, wont: 0 };
  for (const e of roadmap.entries) if (e.horizon === 'short') load[e.moscow] += e.points;
  return load;
}
