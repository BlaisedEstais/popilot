/**
 * The company context of the demo (`data/demo/workspace.json`), exactly as the data contract
 * shared with the « données » workstream defines it. Objects are strict: a field the contract
 * does not know is an error, so that a drift between the data and the code shows up at once.
 */
import { z } from 'zod';
import {
  AccountIdSchema,
  AreaIdSchema,
  BacklogIdSchema,
  firstDuplicate,
  IsoDateSchema,
  ObjectiveIdSchema,
  PlanIdSchema,
  ProspectIdSchema,
  StoryPointsSchema,
} from './common.ts';

/** A commercial plan and its list price. */
export const PlanSchema = z.strictObject({
  /** Plan id (`free`, `pro`, `business`, `enterprise`). */
  id: PlanIdSchema,
  /** Name shown in the interface. */
  label: z.string().min(1),
  /** List price per seat and per month, in euros. */
  pricePerSeatMonthEUR: z.number().min(0),
});

/** A product area, the taxonomy used to tag feedbacks, needs and backlog items. */
export const AreaSchema = z.strictObject({
  /** Kebab-case id (`gantt`). */
  id: AreaIdSchema,
  /** Name shown in the interface. */
  label: z.string().min(1),
  /** What this area covers, given to the model as context. */
  description: z.string().min(1),
});

/** A product release (the « Gantt v2 » is one of them). */
export const ReleaseSchema = z.strictObject({
  /** Release id. */
  id: z.string().min(1),
  /** Release name. */
  name: z.string().min(1),
  /** Release date. */
  date: IsoDateSchema,
  /** Release notes. */
  notes: z.string(),
  /** Areas touched by the release. */
  areas: z.array(AreaIdSchema),
});

/** A quarter objective, used by the weighted score and the MoSCoW rules. */
export const ObjectiveSchema = z.strictObject({
  /** Objective id (`O1`). */
  id: ObjectiveIdSchema,
  /** What the objective is. */
  label: z.string().min(1),
  /** Metric that measures it. */
  metric: z.string().min(1),
  /** Target value of the metric. */
  target: z.string().min(1),
  /** Time horizon (for instance « T1 2027 »). */
  horizon: z.string().min(1),
});

/** The product team and its capacity. */
export const TeamSchema = z.strictObject({
  /** Average velocity, in story points per sprint. */
  velocityPointsPerSprint: z.number().positive(),
  /** Sprint length, in weeks. */
  sprintWeeks: z.number().positive(),
  /** The current delivery cycle, used by the MoSCoW capacity check. */
  cycle: z.strictObject({
    /** Cycle name. */
    label: z.string().min(1),
    /** Number of sprints in the cycle. */
    sprints: z.number().int().positive(),
    /** Capacity of the cycle, in story points. */
    capacityPoints: z.number().positive(),
  }),
});

/** A persona, used by the user stories (« En tant que… »). */
export const PersonaSchema = z.strictObject({
  /** Persona id. */
  id: z.string().min(1),
  /** Persona name. */
  label: z.string().min(1),
  /** Who they are and what they need. */
  description: z.string().min(1),
});

/** A customer account. */
export const AccountSchema = z.strictObject({
  /** Account id (`ACC-001`). */
  id: AccountIdSchema,
  /** Company name. */
  name: z.string().min(1),
  /** Mail domain, used to attach a mail to its account (`.example`). */
  domain: z.string().min(1),
  /** Current plan. */
  plan: PlanIdSchema,
  /** Number of paid seats. */
  seats: z.number().int().min(0),
  /** Annual recurring revenue, in euros. */
  arrEUR: z.number().min(0),
  /** Industry. */
  industry: z.string().min(1),
  /** First day as a customer. */
  customerSince: IsoDateSchema,
  /** Next renewal date. */
  renewalDate: IsoDateSchema,
  /** What the customer success manager knows about the account. */
  csmNote: z.string().optional(),
});

/** A prospect in the sales pipeline. */
export const ProspectSchema = z.strictObject({
  /** Prospect id (`PRO-01`). */
  id: ProspectIdSchema,
  /** Company name. */
  name: z.string().min(1),
  /** Plan being discussed. */
  plan: PlanIdSchema,
  /** Seats being discussed. */
  seats: z.number().int().min(0),
  /** ARR if the deal is signed, in euros. */
  potentialArrEUR: z.number().min(0),
  /** Sales stage, in words. */
  stage: z.string().min(1),
});

/** Kinds of backlog items. */
export const BacklogTypeSchema = z.enum(['feature', 'bug', 'tech_debt', 'improvement']);
/** Status of a backlog item. */
export const BacklogStatusSchema = z.enum(['idea', 'ready', 'in_progress', 'done']);

/** An item of the existing backlog. */
export const BacklogItemSchema = z.strictObject({
  /** Item id (`JAL-101`). */
  id: BacklogIdSchema,
  /** Short title. */
  title: z.string().min(1),
  /** What the item is about. */
  description: z.string(),
  /** Product area. */
  area: AreaIdSchema,
  /** Kind of item. */
  type: BacklogTypeSchema,
  /** Where it stands. */
  status: BacklogStatusSchema,
  /** Estimate in story points, null when not estimated yet. */
  storyPoints: StoryPointsSchema.nullable(),
  /** Creation date. */
  createdAt: IsoDateSchema,
  /** Free labels. */
  labels: z.array(z.string()),
  /** Delivered and estimated story, used as an anchor of the relative estimation. */
  isReference: z.boolean(),
});

/** The whole company context of the demo. */
export const WorkspaceSchema = z
  .strictObject({
    /** Format version of the file. */
    version: z.literal(1),
    /** The « today » of the demo; every relative date is computed from it. */
    demoToday: IsoDateSchema,
    /** The demo company. */
    company: z.strictObject({
      /** Company name (« Jalon »). */
      name: z.string().min(1),
      /** One-line pitch. */
      tagline: z.string().min(1),
      /** What the company and its product do. */
      description: z.string().min(1),
      /** Number of customer accounts. */
      customerCount: z.number().int().min(0),
      /** Total annual recurring revenue, in euros. */
      arrEUR: z.number().min(0),
    }),
    /** Commercial plans. */
    plans: z.array(PlanSchema).min(1),
    /** The product and its areas. */
    product: z.strictObject({
      /** What the product does. */
      description: z.string().min(1),
      /** Taxonomy of product areas. */
      areas: z.array(AreaSchema).min(1),
    }),
    /** Past releases. */
    releases: z.array(ReleaseSchema),
    /** Objectives of the quarter. */
    objectives: z.array(ObjectiveSchema),
    /** The product team. */
    team: TeamSchema,
    /** Personas for the stories. */
    personas: z.array(PersonaSchema),
    /** Customer accounts. */
    accounts: z.array(AccountSchema),
    /** Prospects. */
    prospects: z.array(ProspectSchema),
    /** The existing backlog. */
    backlog: z.array(BacklogItemSchema),
  })
  .superRefine((ws, ctx) => {
    const unique = (path: string, ids: string[]) => {
      const dup = firstDuplicate(ids);
      if (dup !== undefined)
        ctx.addIssue({ code: 'custom', path: [path], message: `id en double : ${dup}` });
    };
    unique(
      'plans',
      ws.plans.map((p) => p.id),
    );
    unique(
      'product',
      ws.product.areas.map((a) => a.id),
    );
    unique(
      'releases',
      ws.releases.map((r) => r.id),
    );
    unique(
      'objectives',
      ws.objectives.map((o) => o.id),
    );
    unique(
      'personas',
      ws.personas.map((p) => p.id),
    );
    unique(
      'accounts',
      ws.accounts.map((a) => a.id),
    );
    unique(
      'prospects',
      ws.prospects.map((p) => p.id),
    );
    unique(
      'backlog',
      ws.backlog.map((b) => b.id),
    );

    const areas = new Set(ws.product.areas.map((a) => a.id));
    const plans = new Set(ws.plans.map((p) => p.id));
    ws.releases.forEach((r, i) => {
      for (const area of r.areas) {
        if (!areas.has(area))
          ctx.addIssue({
            code: 'custom',
            path: ['releases', i, 'areas'],
            message: `zone inconnue : ${area}`,
          });
      }
    });
    ws.backlog.forEach((b, i) => {
      if (!areas.has(b.area))
        ctx.addIssue({
          code: 'custom',
          path: ['backlog', i, 'area'],
          message: `zone inconnue : ${b.area}`,
        });
      if (b.isReference && (b.storyPoints === null || b.status !== 'done')) {
        ctx.addIssue({
          code: 'custom',
          path: ['backlog', i, 'isReference'],
          message: `${b.id} : une story de référence est livrée (done) et estimée`,
        });
      }
    });
    ws.accounts.forEach((a, i) => {
      if (!plans.has(a.plan))
        ctx.addIssue({
          code: 'custom',
          path: ['accounts', i, 'plan'],
          message: `plan inconnu : ${a.plan}`,
        });
    });
    ws.prospects.forEach((p, i) => {
      if (!plans.has(p.plan))
        ctx.addIssue({
          code: 'custom',
          path: ['prospects', i, 'plan'],
          message: `plan inconnu : ${p.plan}`,
        });
    });
  });

export type Workspace = z.infer<typeof WorkspaceSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type Area = z.infer<typeof AreaSchema>;
export type Release = z.infer<typeof ReleaseSchema>;
export type Objective = z.infer<typeof ObjectiveSchema>;
export type Team = z.infer<typeof TeamSchema>;
export type Persona = z.infer<typeof PersonaSchema>;
export type Account = z.infer<typeof AccountSchema>;
export type Prospect = z.infer<typeof ProspectSchema>;
export type BacklogItem = z.infer<typeof BacklogItemSchema>;
