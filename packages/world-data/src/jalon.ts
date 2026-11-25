/**
 * Jalon (jalon.app), the project management SaaS of the startup: the demo organisation Camille uses,
 * with the product as it exists on 27/11/2026. What does not exist yet says so (`not_available`):
 * SSO, audit log, finish-to-finish links, recurring tasks, project templates, absences in the
 * workload view, PDF exports, offline mobile, webhooks, Teams. It must stay consistent with the
 * backlog of POpilot and the product documentation (`popilot/docs.json`).
 */
import { z } from 'zod';
import aiFeaturesJson from '../data/jalon/ai-features.json' with { type: 'json' };
import dashboardsJson from '../data/jalon/dashboards.json' with { type: 'json' };
import feedbackWidgetJson from '../data/jalon/feedback-widget.json' with { type: 'json' };
import membersJson from '../data/jalon/members.json' with { type: 'json' };
import organizationJson from '../data/jalon/organization.json' with { type: 'json' };
import projectsJson from '../data/jalon/projects.json' with { type: 'json' };
import settingsJson from '../data/jalon/settings.json' with { type: 'json' };
import statusBannerJson from '../data/jalon/status-banner.json' with { type: 'json' };
import tasksJson from '../data/jalon/tasks.json' with { type: 'json' };
import timeEntriesJson from '../data/jalon/time-entries.json' with { type: 'json' };
import whatsNewJson from '../data/jalon/whats-new.json' with { type: 'json' };
import workloadJson from '../data/jalon/workload.json' with { type: 'json' };
import {
  EmployeeIdSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  JalonTaskIdSchema,
  JalonUserIdSchema,
  OrganizationIdSchema,
  PlanIdSchema,
  ProjectIdSchema,
  uniqueIds,
} from './common.ts';

const NotAvailable = z.literal('not_available');

export const OrganizationSchema = z.strictObject({
  id: OrganizationIdSchema,
  name: z.string().min(1),
  kind: z.literal('demo'),
  description: z.string().min(1),
  plan: PlanIdSchema,
  seats: z.number().int().positive(),
  createdAt: IsoDateTimeSchema,
  ownerId: JalonUserIdSchema,
  timezone: z.string().min(1),
  locale: z.string().min(1),
  workingCalendar: z.strictObject({
    days: z.array(z.string().min(1)).min(1),
    hoursPerDay: z.number().positive(),
    publicHolidays: NotAvailable,
  }),
  versions: z.strictObject({
    kanban: z.string().min(1),
    gantt: z.string().min(1),
    mobileMinimum: z.string().min(1),
  }),
});

export const RoleIdSchema = z.enum(['owner', 'admin', 'member', 'guest']);

export const MemberSchema = z.strictObject({
  id: JalonUserIdSchema,
  name: z.string().min(1),
  email: z.email(),
  role: RoleIdSchema,
  title: z.string().min(1),
  team: z.string().min(1).nullable(),
  /** For the Jalon employees of the demo organisation (Camille, Julien). */
  employeeId: EmployeeIdSchema.nullable(),
  lastLoginAt: IsoDateTimeSchema,
  /** Free text of the profile: where people write what Jalon cannot hold (part time, leave). */
  about: z.string().min(1).nullable(),
});

export const ProjectSchema = z.strictObject({
  id: ProjectIdSchema,
  name: z.string().min(1),
  client: z.string().min(1).nullable(),
  status: z.enum(['active', 'archived']),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema,
  ownerId: JalonUserIdSchema,
  memberIds: z.array(JalonUserIdSchema).min(1),
  guestIds: z.array(JalonUserIdSchema),
  /** Tasks of the whole project; only a sample is in `tasks.json`. */
  taskCount: z.number().int().positive(),
  progressPct: z.number().int().min(0).max(100),
  mainView: z.enum(['gantt', 'kanban', 'liste']),
  description: z.string().min(1),
  kanban: z.strictObject({
    columns: z.array(z.string().min(1)).min(1),
    swimlanes: z.array(z.string().min(1)),
    wipLimits: NotAvailable,
  }),
  savedFilters: z.array(z.string().min(1)),
});

export const TaskSchema = z.strictObject({
  id: JalonTaskIdSchema,
  projectId: ProjectIdSchema,
  title: z.string().min(1),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema,
  assigneeId: JalonUserIdSchema.nullable(),
  status: z.enum(['todo', 'in_progress', 'blocked', 'done']),
  kanbanColumn: z.string().min(1),
  swimlane: z.string().min(1).nullable(),
  milestone: z.boolean(),
  /** Finish-to-start only, without lag: the only kind Jalon has (no start-to-start, no lag). */
  dependencies: z.array(
    z.strictObject({ taskId: JalonTaskIdSchema, type: z.literal('finish_to_start') }),
  ),
  estimateHours: z.number().min(0),
  labels: z.array(z.string().min(1)),
  commentCount: z.number().int().min(0),
  /** Always null: recurring tasks do not exist yet (JAL-138). */
  recurring: z.null(),
});

export const TimeEntrySchema = z.strictObject({
  id: z.string().regex(/^TPS-\d{4}$/),
  userId: JalonUserIdSchema,
  taskId: JalonTaskIdSchema,
  projectId: ProjectIdSchema,
  date: IsoDateSchema,
  hours: z.number().positive().max(12),
  note: z.string().min(1).nullable(),
});

/** One row of the workload view: everyone is counted at 35 h, whatever their leave or part time. */
export const WorkloadRowSchema = z.strictObject({
  userId: JalonUserIdSchema,
  week: IsoDateSchema,
  capacityHours: z.literal(35),
  plannedHours: z.number().min(0),
});

export const DashboardSchema = z.strictObject({
  id: z.string().regex(/^DSH-\d{2}$/),
  name: z.string().min(1),
  ownerId: JalonUserIdSchema,
  widgets: z
    .array(
      z.strictObject({
        type: z.string().min(1),
        title: z.string().min(1),
        projectIds: z.array(ProjectIdSchema),
      }),
    )
    .min(1),
  /** CSV only: no PDF export (JAL-164, V2). */
  exportFormats: z.array(z.literal('csv')),
  shareableLink: z.literal(false),
});

const Availability = z.enum(['available', 'not_available']);

export const JalonSettingsSchema = z.strictObject({
  organizationId: OrganizationIdSchema,
  roles: z.array(
    z.strictObject({ id: RoleIdSchema, label: z.string().min(1), description: z.string().min(1) }),
  ),
  permissions: z.array(
    z.strictObject({
      key: z.string().min(1),
      label: z.string().min(1),
      owner: z.boolean(),
      admin: z.boolean(),
      member: z.boolean(),
      guest: z.boolean(),
    }),
  ),
  customRoles: NotAvailable,
  security: z.strictObject({
    sso: z.strictObject({ status: NotAvailable, helpText: z.string().min(1) }),
    twoFactor: z.enum(['optional', 'required']),
    passwordMinLength: z.number().int().positive(),
    sessionDays: z.number().int().positive(),
    auditLog: z.strictObject({ status: NotAvailable, helpText: z.string().min(1) }),
    memberExport: z.strictObject({
      status: z.literal('available'),
      formats: z.array(z.literal('csv')),
      columns: z.array(z.string().min(1)),
    }),
    trash: NotAvailable,
  }),
  invitations: z.strictObject({
    linkValidityDays: z.number().int().positive(),
    resendAvailable: z.boolean(),
  }),
  guests: z.strictObject({
    allowed: z.boolean(),
    seeWholeProject: z.boolean(),
    hideTimeTracking: NotAvailable,
    hideInternalComments: NotAvailable,
    hideMemberList: NotAvailable,
    readOnlyLink: NotAvailable,
  }),
  notifications: z.strictObject({
    channels: z.array(z.string().min(1)),
    perEventType: z.array(z.string().min(1)),
    perProject: NotAvailable,
    dailyDigest: NotAvailable,
  }),
  integrations: z.array(
    z.strictObject({
      id: z.string().min(1),
      name: z.string().min(1),
      status: z.enum(['connected', 'available']),
      since: IsoDateSchema,
      detail: z.string().min(1),
    }),
  ),
  api: z.strictObject({
    tokens: z.array(
      z.strictObject({
        id: z.string().min(1),
        name: z.string().min(1),
        createdAt: IsoDateSchema,
        expiresAt: IsoDateSchema,
        createdBy: JalonUserIdSchema,
      }),
    ),
    tokenValidityMonths: z.number().int().positive(),
    rateLimitPerMinute: z.number().int().positive(),
    webhooks: NotAvailable,
  }),
  files: z.strictObject({
    maxFileSizeMB: z.number().positive(),
    totalStorageGB: z.number().positive(),
  }),
  gantt: z.strictObject({
    engine: z.literal('v2'),
    version: z.string().min(1),
    dependencyTypes: z.array(z.literal('finish_to_start')),
    lags: NotAvailable,
    criticalPath: NotAvailable,
    pdfExport: NotAvailable,
    print: z.literal('browser'),
  }),
  tasks: z.strictObject({
    recurring: NotAvailable,
    projectTemplates: NotAvailable,
    moveBetweenProjects: z.boolean(),
    duplicateProject: z.boolean(),
    archiveProject: z.boolean(),
  }),
  search: z.strictObject({
    scope: z.array(z.string().min(1)),
    comments: NotAvailable,
    attachments: NotAvailable,
  }),
  workload: z.strictObject({
    capacity: z.string().min(1),
    absences: NotAvailable,
    partTime: NotAvailable,
  }),
  timeTracking: z.strictObject({
    export: z.literal('csv'),
    groupByClient: NotAvailable,
    rates: NotAvailable,
  }),
  mobile: z.strictObject({
    minimumVersion: z.string().min(1),
    offline: NotAvailable,
    photoCompression: z.boolean(),
  }),
  ai: z.strictObject({ enabled: z.boolean(), featureIds: z.array(z.string().regex(/^IA-\d{2}$/)) }),
  billing: z.strictObject({
    plan: PlanIdSchema,
    seats: z.number().int().positive(),
    billed: z.boolean(),
    note: z.string().min(1),
  }),
});

export const AiFeatureSchema = z.strictObject({
  id: z.string().regex(/^IA-\d{2}$/),
  name: z.string().min(1),
  status: z.enum(['beta', 'available']),
  since: IsoDateSchema,
  plans: z.array(PlanIdSchema).min(1),
  description: z.string().min(1),
});

export const FeedbackWidgetSchema = z.strictObject({
  placement: z.string().min(1),
  fields: z.array(
    z.strictObject({
      key: z.string().min(1),
      label: z.string().min(1),
      type: z.string().min(1),
      required: z.boolean(),
    }),
  ),
  capturedContext: z.array(z.string().min(1)),
  destination: z.string().min(1),
});

export const StatusBannerSchema = z.strictObject({
  active: z.boolean(),
  since: IsoDateTimeSchema,
  level: z.enum(['info', 'warning']),
  text: z.string().min(1),
});

export const WhatsNewSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  date: IsoDateSchema,
  notes: z.string().min(1),
});

export const JalonSchema = z.strictObject({
  organization: OrganizationSchema,
  members: uniqueIds(MemberSchema),
  projects: uniqueIds(ProjectSchema),
  tasks: uniqueIds(TaskSchema),
  timeEntries: uniqueIds(TimeEntrySchema),
  workload: z.array(WorkloadRowSchema),
  dashboards: uniqueIds(DashboardSchema),
  settings: JalonSettingsSchema,
  aiFeatures: uniqueIds(AiFeatureSchema),
  feedbackWidget: FeedbackWidgetSchema,
  statusBanner: StatusBannerSchema,
  whatsNew: z.array(WhatsNewSchema),
});
export type Jalon = z.infer<typeof JalonSchema>;

/** Jalon's demo organisation « avant », validated. */
export const jalon: Jalon = JalonSchema.parse({
  organization: organizationJson,
  members: membersJson,
  projects: projectsJson,
  tasks: tasksJson,
  timeEntries: timeEntriesJson,
  workload: workloadJson,
  dashboards: dashboardsJson,
  settings: settingsJson,
  aiFeatures: aiFeaturesJson,
  feedbackWidget: feedbackWidgetJson,
  statusBanner: statusBannerJson,
  whatsNew: whatsNewJson,
});

export { Availability as JalonAvailabilitySchema };
