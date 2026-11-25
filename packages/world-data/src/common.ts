/**
 * Shared building blocks of the world's schemas: identifiers of every tool, dates, people and the
 * small enums several tools use. Pure: runs in Workers, in Node and in the browser.
 *
 * Identifiers cross tools on purpose (an account id of the back-office is the `accountId` of a
 * support ticket, an in-app comment or a request of POpilot): `coherence.ts` checks every such link.
 */
import { z } from 'zod';

/** Calendar date, `AAAA-MM-JJ`. */
export const IsoDateSchema = z.iso.date();
/** Date and time with the Paris offset of that day (`2026-11-27T10:05:00+01:00`). */
export const IsoDateTimeSchema = z.iso.datetime({ offset: true });

/** Kebab-case product area of Jalon (`gantt`, `admin-securite`): the taxonomy of the V1 workspace. */
export const AreaIdSchema = z.enum([
  'kanban',
  'gantt',
  'projets-taches',
  'temps',
  'charge',
  'rapports',
  'integrations',
  'mobile',
  'notifications',
  'admin-securite',
  'facturation',
  'api',
  'plateforme',
]);
export type AreaId = z.infer<typeof AreaIdSchema>;

/** Commercial plans of Jalon. */
export const PlanIdSchema = z.enum(['free', 'pro', 'business', 'enterprise']);
export type PlanId = z.infer<typeof PlanIdSchema>;

/** Objectives of the quarter (V1 workspace). */
export const ObjectiveIdSchema = z.enum(['O1', 'O2', 'O3']);

// --- Identifiers, tool by tool ------------------------------------------------------------------
/** Back-office: customer account (`ACC-001`), the same ids as the V1 workspace. */
export const AccountIdSchema = z.string().regex(/^ACC-\d{3}$/);
/** Back-office: prospect (`PRO-01`). */
export const ProspectIdSchema = z.string().regex(/^PRO-\d{2}$/);
/** Back-office: Jalon employee (`EMP-03`). */
export const EmployeeIdSchema = z.string().regex(/^EMP-\d{2}$/);
/** Back-office: CRM note (`note-07`), the same ids as the V1 sales notes. */
export const NoteIdSchema = z.string().regex(/^note-\d{2}$/);
/** Back-office: recent log line (`LOG-0012`). */
export const LogIdSchema = z.string().regex(/^LOG-\d{4}$/);
/** Back-office: one change of a setting (`CFG-007`). */
export const SettingsChangeIdSchema = z.string().regex(/^CFG-\d{3}$/);
/** Jalon (and back-office): project id, numeric as in the app's URLs (`/projets/4402/gantt`). */
export const ProjectIdSchema = z.string().regex(/^\d{3,4}$/);
/** Jalon: organisation (`ORG-0001` is the demo organisation, `ORG-1001` the one of `ACC-001`). */
export const OrganizationIdSchema = z.string().regex(/^ORG-\d{4}$/);
/** Jalon: member of the demo organisation (`USR-004`). */
export const JalonUserIdSchema = z.string().regex(/^USR-\d{3}$/);
/** Jalon: task of the demo organisation (`9101-006`: project, then rank). */
export const JalonTaskIdSchema = z.string().regex(/^\d{4}-\d{3}$/);
/** Support: ticket number (`48253`), the same numbers as the V1 tickets. */
export const SupportTicketIdSchema = z.string().regex(/^\d{5}$/);
/** Support: agent (`AGT-02`). */
export const AgentIdSchema = z.string().regex(/^AGT-\d{2}$/);
/** Support: group of agents (`GRP-N1`). */
export const SupportGroupIdSchema = z.string().regex(/^GRP-[A-Z0-9]+$/);
/** Support: macro (`MAC-01`). */
export const MacroIdSchema = z.string().regex(/^MAC-\d{2}$/);
/** Inbox: message (`mail-017`: the V1 mail `mail-017.eml`; `mail-1xx` and up: the V2 world). */
export const MailIdSchema = z.string().regex(/^mail-\d{3}$/);
/** Feedback: in-app comment (`c-1042`), the same ids as the V1 comments. */
export const CommentIdSchema = z.string().regex(/^c-\d{4}$/);
/** Feedback: NPS answer (`nps-0207`). */
export const NpsIdSchema = z.string().regex(/^nps-\d{4}$/);
/** Feedback: NPS campaign (`NPS-2026-11`). */
export const NpsCampaignIdSchema = z.string().regex(/^NPS-\d{4}-\d{2}$/);
/** Feedback: form (`FRM-IDEE`). */
export const FormIdSchema = z.string().regex(/^FRM-[A-Z0-9-]+$/);
/** Feedback: form answer (`rep-003`). */
export const FormResponseIdSchema = z.string().regex(/^rep-\d{3}$/);
/** Feedback: mention on a social network or a review site (`men-004`). */
export const MentionIdSchema = z.string().regex(/^men-\d{3}$/);
/** POpilot: request, the customer's words verbatim (`D-0042`). */
export const RequestIdSchema = z.string().regex(/^D-\d{4}$/);
/** POpilot: group of requests (`G-04`). */
export const GroupIdSchema = z.string().regex(/^G-\d{2}$/);
/** POpilot: ticket of the backlog (`JAL-157`), the same ids as the V1 backlog for its items. */
export const TicketIdSchema = z.string().regex(/^JAL-\d{3}$/);
/** POpilot: page of the product documentation (`DOC-04`). */
export const DocIdSchema = z.string().regex(/^DOC-\d{2}$/);
/** Live mode: scenario (`S2`) and arrival (`S2-07`). */
export const ScenarioIdSchema = z.string().regex(/^S\d$/);
export const ArrivalIdSchema = z.string().regex(/^S\d-\d{2}$/);

/** The tools of the world, with the app ids of `@popilot/platform/apps` (POpilot reads the others). */
export const ToolIdSchema = z.enum([
  'jalon',
  'support',
  'inbox',
  'feedback',
  'backoffice',
  'analytics',
]);
export type ToolId = z.infer<typeof ToolIdSchema>;

/** A person as a tool knows them: a name (unknown for some NPS answers) and an e-mail (unknown on a social network). */
export const PersonSchema = z.strictObject({
  name: z.string().min(1).nullable(),
  email: z.email().nullable(),
});
export type Person = z.infer<typeof PersonSchema>;

/** A person with a known e-mail. */
export const ContactSchema = z.strictObject({
  name: z.string().min(1).nullable(),
  email: z.email(),
});
export type Contact = z.infer<typeof ContactSchema>;

/** Nature of a feedback, as the V1 ground truth types it. */
export const FeedbackTypeSchema = z.enum([
  'bug',
  'feature_request',
  'improvement',
  'question',
  'praise',
  'complaint',
  'noise',
]);
/** Business signals of a feedback (V1). */
export const SignalSchema = z.enum(['churn_risk', 'sales_blocker', 'quantified', 'injection']);
/** Urgency, from the PO's point of view (V1). */
export const UrgencySchema = z.enum(['low', 'medium', 'high', 'critical']);
/** Story points on the Fibonacci scale, plus the two buckets of very large items (V1 prioritization). */
export const POINTS = [1, 2, 3, 5, 8, 13, 20, 40] as const;
export const PointsSchema = z.literal(POINTS);
/** MoSCoW category. */
export const MoscowSchema = z.enum(['must', 'should', 'could', 'wont']);
/** Horizon of the roadmap: the winter cycle, the first quarter of 2027, later. */
export const HorizonSchema = z.enum(['short', 'medium', 'long']);
/** Priority of a ticket, on the scale of Blaise's backlogs: 4 💣 Bloquant, 3 🔥 Urgent, 2 ✢ Important, 1 — Pour plus tard. */
export const PrioritySchema = z.literal([1, 2, 3, 4] as const);
export const PRIORITY_LABELS = {
  4: '4 💣 Bloquant',
  3: '3 🔥 Urgent',
  2: '2 ✢ Important',
  1: '1 — Pour plus tard',
} as const;

/** Points of a story → estimated Claude Code cost of building it, in API-equivalent dollars (doc DOC-12). */
export const COST_BY_POINTS: Readonly<Record<number, number>> = {
  1: 2,
  2: 4.5,
  3: 7,
  5: 13.5,
  8: 30,
  13: 55,
  20: 90,
  40: 190,
};

/** First duplicated value of a list, or undefined. */
export function firstDuplicate<T>(values: readonly T[]): T | undefined {
  const seen = new Set<T>();
  for (const value of values) {
    if (seen.has(value)) return value;
    seen.add(value);
  }
  return undefined;
}

/** Schema of a list whose items have unique `id`s. */
export function uniqueIds<T extends z.ZodType<{ id: string }>>(item: T) {
  return z.array(item).superRefine((items, ctx) => {
    const dup = firstDuplicate(items.map((i) => i.id));
    if (dup) ctx.addIssue({ code: 'custom', message: `identifiant en double : ${dup}` });
  });
}
