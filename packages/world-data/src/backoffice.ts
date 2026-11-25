/**
 * Back-office (internal tool of Jalon): staff, every customer account with its plan, seats, ARR,
 * account manager or self-serve, renewal, health and usage by feature; prospects; CRM notes; the
 * current settings of each account and their history; recent logs tied to the requests; the
 * customer projects the feedbacks name. It is where POpilot enriches each request.
 * Never changed by the demo: the Worker keeps it in memory (docs/v2/architecture.md § 5).
 */
import { z } from 'zod';
import accountsJson from '../data/backoffice/accounts.json' with { type: 'json' };
import logsJson from '../data/backoffice/logs.json' with { type: 'json' };
import notesJson from '../data/backoffice/notes.json' with { type: 'json' };
import projectsJson from '../data/backoffice/projects.json' with { type: 'json' };
import prospectsJson from '../data/backoffice/prospects.json' with { type: 'json' };
import settingsJson from '../data/backoffice/settings.json' with { type: 'json' };
import settingsHistoryJson from '../data/backoffice/settings-history.json' with { type: 'json' };
import staffJson from '../data/backoffice/staff.json' with { type: 'json' };
import {
  AccountIdSchema,
  type AreaIdSchema,
  EmployeeIdSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  LogIdSchema,
  NoteIdSchema,
  OrganizationIdSchema,
  PlanIdSchema,
  ProjectIdSchema,
  ProspectIdSchema,
  SettingsChangeIdSchema,
  uniqueIds,
} from './common.ts';

/** A Jalon employee. */
export const EmployeeSchema = z.strictObject({
  id: EmployeeIdSchema,
  name: z.string().min(1),
  email: z.email(),
  title: z.string().min(1),
  team: z.enum([
    'direction',
    'produit',
    'customer_success',
    'ventes',
    'support',
    'finance',
    'tech',
    'marketing',
    'operations',
  ]),
});
export type Employee = z.infer<typeof EmployeeSchema>;

/** Usage of the last 30 days: share (%) of the account's active users who used each feature. */
export const FeatureUsageSchema = z.strictObject({
  kanban: z.number().min(0).max(100),
  liste: z.number().min(0).max(100),
  gantt: z.number().min(0).max(100),
  temps: z.number().min(0).max(100),
  charge: z.number().min(0).max(100),
  rapports: z.number().min(0).max(100),
  mobile: z.number().min(0).max(100),
  /** Share of the active members who work on projects with guests. */
  invites: z.number().min(0).max(100),
  slack: z.number().min(0).max(100),
  import: z.number().min(0).max(100),
  api: z.number().min(0).max(100),
  ia: z.number().min(0).max(100),
});

/** A contact of a customer, with their role and what they are for the account. */
export const AccountContactSchema = z.strictObject({
  name: z.string().min(1),
  email: z.email(),
  role: z.string().min(1),
  flags: z.array(z.enum(['decideur', 'sponsor', 'admin', 'facturation'])),
});

/** A customer account (the V1 workspace account, enriched). */
export const AccountSchema = z.strictObject({
  id: AccountIdSchema,
  name: z.string().min(1),
  domain: z.string().min(1),
  status: z.enum(['active', 'deleted']),
  plan: PlanIdSchema,
  seats: z.number().int().min(0),
  activeUsers30d: z.number().int().min(0),
  arrEUR: z.number().min(0),
  industry: z.string().min(1),
  city: z.string().min(1),
  customerSince: IsoDateSchema,
  renewalDate: IsoDateSchema,
  /** `am`: a named account manager answers the customer; `self_serve`: POpilot may draft a direct reply. */
  followUp: z.enum(['am', 'self_serve']),
  accountManagerId: EmployeeIdSchema.nullable(),
  salesOwnerId: EmployeeIdSchema.nullable(),
  jalonOrganizationId: OrganizationIdSchema,
  billing: z.strictObject({
    paymentSchedule: z.enum(['monthly', 'annual_upfront', 'none']),
    method: z.enum(['card', 'sepa', 'transfer', 'none']),
    /** Negotiated discount on the list price, in %. */
    discountPct: z.number().min(0).max(100),
    chorusPro: z.boolean(),
  }),
  health: z.strictObject({
    score: z.number().int().min(0).max(100),
    label: z.enum(['good', 'watch', 'risk', 'churned']),
    reasons: z.array(z.string().min(1)).min(1),
  }),
  featureUsage30d: FeatureUsageSchema,
  contacts: z.array(AccountContactSchema).min(1),
  tags: z.array(z.string().min(1)),
  csmNote: z.string().min(1).optional(),
  deletedAt: IsoDateSchema.optional(),
});
export type Account = z.infer<typeof AccountSchema>;

/** A prospect of the sales pipeline (the V1 workspace prospect, enriched). */
export const ProspectSchema = z.strictObject({
  id: ProspectIdSchema,
  name: z.string().min(1),
  plan: PlanIdSchema,
  seats: z.number().int().min(0),
  potentialArrEUR: z.number().min(0),
  stage: z.string().min(1),
  domain: z.string().min(1),
  salesOwnerId: EmployeeIdSchema,
  city: z.string().min(1),
  competitor: z.string().min(1).nullable(),
  decisionDate: IsoDateSchema,
  nextStep: z.string().min(1),
  blockers: z.array(z.string().min(1)),
  contacts: z.array(AccountContactSchema),
});
export type Prospect = z.infer<typeof ProspectSchema>;

/** A CRM note of a salesperson or a CSM (the V1 sales notes). */
export const NoteSchema = z.strictObject({
  id: NoteIdSchema,
  at: IsoDateTimeSchema,
  authorId: EmployeeIdSchema,
  authorName: z.string().min(1),
  authorRole: z.enum(['sales', 'csm']),
  accountId: AccountIdSchema.nullable(),
  prospectId: ProspectIdSchema.nullable(),
  text: z.string().min(1),
});
export type Note = z.infer<typeof NoteSchema>;

/** A customer project named by the feedbacks (page addresses, tickets, logs). */
export const CustomerProjectSchema = z.strictObject({
  id: ProjectIdSchema,
  accountId: AccountIdSchema,
  name: z.string().min(1),
  taskCount: z.number().int().positive(),
  mainViews: z.array(z.enum(['gantt', 'kanban', 'liste', 'temps'])).min(1),
});

const Availability = z.enum(['not_available', 'available']);

/** The current settings of an account, as the back-office shows them. */
export const AccountSettingsSchema = z.strictObject({
  accountId: AccountIdSchema,
  security: z.strictObject({
    sso: z.literal('not_available'),
    twoFactor: z.enum(['optional', 'required']),
    passwordMinLength: z.number().int().positive(),
    sessionDays: z.number().int().positive(),
    auditLog: z.literal('not_available'),
  }),
  ai: z.strictObject({ enabled: z.boolean(), available: z.boolean() }),
  gantt: z.strictObject({
    engine: z.enum(['v2', 'not_included']),
    legacyEngineAvailable: z.literal(false),
  }),
  guests: z.strictObject({
    enabled: z.boolean(),
    countsAsSeat: z.boolean(),
    count: z.number().int().min(0),
    seeTimeTracking: z.boolean(),
    seeMemberList: z.boolean(),
  }),
  notifications: z.strictObject({
    email: z.literal('per_event'),
    perProjectSettings: Availability,
    dailyDigest: Availability,
    slackConnected: z.boolean(),
    teams: Availability,
  }),
  integrations: z.strictObject({
    slack: z.boolean(),
    googleDrive: z.boolean(),
    msProjectImport: z.boolean(),
    webhooks: Availability,
  }),
  api: z.strictObject({
    activeTokens: z.number().int().min(0),
    rateLimitPerMinute: z.number().int().positive(),
    tokenValidityMonths: z.number().int().positive(),
  }),
  locales: z.array(z.string().regex(/^[a-z]{2}-[A-Z]{2}$/)).min(1),
  fileSizeLimitMB: z.number().positive(),
});

/** One change of a setting, for an account or for every account (`accountId` null). */
export const SettingsChangeSchema = z.strictObject({
  id: SettingsChangeIdSchema,
  at: IsoDateTimeSchema,
  accountId: AccountIdSchema.nullable(),
  key: z.string().min(1),
  before: z.string(),
  after: z.string(),
  /** An employee id, a customer's e-mail, or `system`. */
  changedBy: z.string().min(1),
  reason: z.string().min(1),
  /** The feedback it relates to: a ticket number, a mail id, a comment id… */
  related: z.string().min(1).nullable(),
});

/** A line of the recent logs (incidents, Gantt, mobile, API, e-mails, billing, data, releases). */
export const LogSchema = z.strictObject({
  id: LogIdSchema,
  at: IsoDateTimeSchema,
  accountId: AccountIdSchema.nullable(),
  category: z.enum([
    'incident',
    'gantt',
    'mobile',
    'api',
    'data',
    'admin',
    'email',
    'billing',
    'export',
    'release',
  ]),
  level: z.enum(['info', 'warning', 'error']),
  message: z.string().min(1),
  projectId: ProjectIdSchema.nullable(),
  count: z.number().int().positive().nullable(),
  related: z.string().min(1).nullable(),
});

export const BackofficeSchema = z.strictObject({
  staff: uniqueIds(EmployeeSchema),
  accounts: uniqueIds(AccountSchema),
  prospects: uniqueIds(ProspectSchema),
  notes: uniqueIds(NoteSchema),
  projects: uniqueIds(CustomerProjectSchema),
  settings: z.array(AccountSettingsSchema),
  settingsHistory: uniqueIds(SettingsChangeSchema),
  logs: uniqueIds(LogSchema),
});
export type Backoffice = z.infer<typeof BackofficeSchema>;

/** The back-office « avant », validated. */
export const backoffice: Backoffice = BackofficeSchema.parse({
  staff: staffJson,
  accounts: accountsJson,
  prospects: prospectsJson,
  notes: notesJson,
  projects: projectsJson,
  settings: settingsJson,
  settingsHistory: settingsHistoryJson,
  logs: logsJson,
});

/**
 * The whole customer base of Jalon (1 060 accounts, 5,2 M€ of ARR), of which the back-office of the
 * demo details only the accounts it follows: the 53 of `accounts.json` (52 active, 1 deleted). The screens say « 53 comptes suivis sur 1 060 »
 * (jury review of 24/11/2026, 🔥 4); POpilot's account picker says the same.
 */
export const JALON_BASE = { accounts: 1060, arrEUR: 5_200_000 } as const;

/** Area of a customer project's main view, for the screens. */
export const PROJECT_VIEW_AREAS = {
  gantt: 'gantt',
  kanban: 'kanban',
  liste: 'projets-taches',
  temps: 'temps',
} as const satisfies Record<string, z.infer<typeof AreaIdSchema>>;
