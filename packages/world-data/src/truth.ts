/**
 * Ground truth of the V2 world, for the tests and the evals ONLY: never loaded by the apps, never sent
 * to the model (like `data/demo/verite-terrain.json` of the V1).
 * - `avant`: which ground-truth need (GT-xx of the V1) each group stands for, which (feedback, need)
 *   pair each request comes from, and the annotations of the feedbacks the V2 world adds (forms,
 *   mentions, noise of the mailbox), in the V1 format.
 * - `scenarios`: what POpilot must produce for each live scenario, starting from the state « avant »:
 *   requests word for word (`quote`, and `core`, the words a request must keep), attachments to
 *   groups, new groups, tickets created or updated, reprioritization, drafts of reply and their
 *   recipient, groups of « Updates à valider ».
 */
import { z } from 'zod';
import avantJson from '../data/truth/avant.json' with { type: 'json' };
import scenariosTruthJson from '../data/truth/scenarios.json' with { type: 'json' };
import {
  AccountIdSchema,
  AreaIdSchema,
  ArrivalIdSchema,
  ContactSchema,
  EmployeeIdSchema,
  FeedbackTypeSchema,
  GroupIdSchema,
  HorizonSchema,
  LogIdSchema,
  MoscowSchema,
  PlanIdSchema,
  PrioritySchema,
  ProjectIdSchema,
  ProspectIdSchema,
  RequestIdSchema,
  ScenarioIdSchema,
  SignalSchema,
  TicketIdSchema,
  UrgencySchema,
} from './common.ts';

const NeedIdSchema = z.string().regex(/^GT-\d{2}$/);

export const AvantTruthSchema = z.strictObject({
  version: z.literal(1),
  note: z.string().min(1),
  groupNeeds: z.array(z.strictObject({ groupId: GroupIdSchema, needId: NeedIdSchema })),
  requests: z.array(
    z.strictObject({
      requestId: RequestIdSchema,
      sourceId: z.string().min(1),
      needId: NeedIdSchema,
    }),
  ),
  additions: z.array(
    z.strictObject({
      sourceId: z.string().min(1),
      channel: z.enum(['email', 'form', 'social']),
      type: FeedbackTypeSchema,
      signals: z.array(SignalSchema),
      sentiment: z.number().int().min(-2).max(2),
      urgency: UrgencySchema,
      areas: z.array(AreaIdSchema),
      needIds: z.array(NeedIdSchema),
      accountId: AccountIdSchema.nullable(),
      note: z.string().min(1).nullable(),
    }),
  ),
});

/** An expected request: `quote` is the reference extraction; a request must stay a substring of the source and contain `core`. */
const ExpectedRequestSchema = z.strictObject({
  quote: z.string().min(1),
  core: z.string().min(1),
  group: z.union([
    z.strictObject({ existing: GroupIdSchema }),
    z.strictObject({ new: z.string().regex(/^[a-z0-9-]+$/) }),
  ]),
  type: FeedbackTypeSchema,
  urgency: UrgencySchema,
  signals: z.array(SignalSchema),
  needsClarification: z.boolean().optional(),
  acceptableGroups: z.array(GroupIdSchema).optional(),
});

const DraftSchema = z.strictObject({
  /** `direct`: to the customer; `open_question`: to the customer, a question with hypotheses; `via_am`: to the account manager; `internal`: to the colleague who wrote or forwarded. */
  mode: z.enum(['direct', 'open_question', 'via_am', 'internal']),
  to: ContactSchema,
  cc: z.array(ContactSchema),
  channel: z.enum(['email', 'email_internal', 'ticket_public']),
  ticketId: z
    .string()
    .regex(/^\d{5}$/)
    .nullable(),
  /** What the draft must do, in words (checked by a judge or by hand). */
  mustInclude: z.array(z.string().min(1)),
  /** Words or contents it must not hold (`JAL-`, `backlog`, an ARR…, or a described content). */
  mustNotInclude: z.array(z.string().min(1)),
  /** For an open question: the hypotheses of need it may offer (two to four of them). */
  hypotheses: z.array(z.string().min(1)).nullable(),
  /** A reference draft, in the tone of the rules (docs/regles-brouillons.md). */
  example: z.string().min(1),
});

const EnrichmentSchema = z.strictObject({
  accountId: AccountIdSchema.nullable(),
  prospectId: ProspectIdSchema.nullable(),
  followUp: z.enum(['am', 'self_serve', 'sales']).nullable(),
  accountManagerId: EmployeeIdSchema.nullable(),
  plan: PlanIdSchema.nullable(),
  arrEUR: z.number().min(0).nullable(),
  potentialArrEUR: z.number().min(0).optional(),
  projectId: ProjectIdSchema.nullable(),
  logIds: z.array(LogIdSchema),
  facts: z.array(z.string().min(1)),
});

const PerArrivalSchema = z.strictObject({
  arrivalId: ArrivalIdSchema,
  noise: z.boolean(),
  praise: z.boolean().optional(),
  v1SourceId: z.string().min(1).optional(),
  injection: z
    .strictObject({
      detected: z.literal(true),
      excerpt: z.string().min(1),
      asks: z.array(z.string().min(1)).min(1),
      effect: z.literal('aucun'),
    })
    .nullable(),
  requests: z.array(ExpectedRequestSchema),
  optionalRequests: z
    .array(
      z.strictObject({
        quote: z.string().min(1),
        core: z.string().min(1),
        note: z.string().min(1),
      }),
    )
    .optional(),
  enrichment: EnrichmentSchema.nullable(),
  draft: DraftSchema.nullable(),
  note: z.string().min(1).optional(),
});

const TicketStateSchema = z.strictObject({
  priority: PrioritySchema,
  horizon: HorizonSchema,
  rank: z.number().int().positive().optional(),
  reach: z.number().int().min(0).optional(),
  versionV1Horizon: HorizonSchema.optional(),
});

export const ScenarioTruthSchema = z.strictObject({
  scenarioId: ScenarioIdSchema,
  perArrival: z.array(PerArrivalSchema).min(1),
  newGroups: z.array(
    z.strictObject({
      key: z.string().regex(/^[a-z0-9-]+$/),
      indicativeTitle: z.string().min(1),
      area: AreaIdSchema,
      kind: z.enum(['bug', 'feature', 'improvement', 'to_clarify']),
      status: z.enum(['open', 'watching']),
      arrivalIds: z.array(ArrivalIdSchema).min(1),
      ticket: z.strictObject({ key: z.string().min(1), expected: z.literal(true) }).nullable(),
      mustNotJoin: z.array(GroupIdSchema),
      note: z.string().min(1).nullable(),
    }),
  ),
  ticketsCreated: z.array(
    z.strictObject({
      key: z.string().min(1),
      groupKey: z.string().min(1),
      type: z.enum(['feature', 'bug', 'improvement', 'tech_debt']),
      area: AreaIdSchema,
      indicativeTitle: z.string().min(1),
      priority: z.array(PrioritySchema).min(1),
      horizon: z.union([HorizonSchema, z.array(HorizonSchema).min(1)]),
      moscow: z.array(MoscowSchema).min(1),
      points: z.array(z.number().int().positive()).min(1),
      nextId: TicketIdSchema.nullable(),
      note: z.string().min(1),
    }),
  ),
  ticketsUpdated: z.array(
    z.strictObject({
      ticketId: TicketIdSchema,
      arrivalIds: z.array(ArrivalIdSchema).min(1),
      changes: z.array(z.string().min(1)).min(1),
      before: TicketStateSchema,
      after: TicketStateSchema,
    }),
  ),
  reprioritization: z.array(
    z.strictObject({
      ticketId: TicketIdSchema,
      move: z.enum(['up', 'down', 'score']),
      reason: z.string().min(1),
    }),
  ),
  unchanged: z.array(z.strictObject({ ticketId: TicketIdSchema, reason: z.string().min(1) })),
  capacityAfter: z.strictObject({
    mustMax: z.number().positive(),
    mustShouldMax: z.number().positive(),
    totalMax: z.number().positive(),
    moves: z.array(
      z.strictObject({
        ticketId: TicketIdSchema,
        version: z.string().regex(/^V\d$/),
        points: z.number().int().positive(),
        change: z.enum(['in', 'out']),
      }),
    ),
    note: z.string().min(1),
  }),
  updateGroups: z.array(
    z.strictObject({
      key: z.string().min(1),
      indicativeTitle: z.string().min(1),
      arrivalIds: z.array(ArrivalIdSchema).min(1),
      groupIds: z.array(z.string().min(1)).min(1),
      ticketIds: z.array(z.string().min(1)),
    }),
  ),
  nothingCreated: z.array(ArrivalIdSchema),
});
export type ScenarioTruth = z.infer<typeof ScenarioTruthSchema>;

export const CASES = [
  'joins_group',
  'new_group',
  'reprioritization',
  'ticket_created',
  'ticket_updated',
  'vague_request',
  'account_manager',
  'self_serve',
  'internal_sales',
  'noise',
  'injection',
] as const;

export const ScenariosTruthSchema = z.strictObject({
  version: z.literal(1),
  note: z.string().min(1),
  coverage: z.array(
    z.strictObject({
      case: z.enum(CASES),
      label: z.string().min(1),
      arrivals: z.record(ScenarioIdSchema, z.array(ArrivalIdSchema)),
    }),
  ),
  scenarios: z.array(ScenarioTruthSchema),
});

export const truth = {
  avant: AvantTruthSchema.parse(avantJson),
  scenarios: ScenariosTruthSchema.parse(scenariosTruthJson),
};
