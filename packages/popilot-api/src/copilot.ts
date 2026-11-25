/**
 * The copilot of the V2 (chantier « copilote V2 », 25/11/2026): the contract its Worker and its
 * screen share. The copilot reads POpilot's world as the screens show it (the requests word for
 * word, the groups, the tickets with their horizons, versions and Claude cost, the arrivals of
 * « Nouveaux retours », the Back-office's accounts, « À valider »), with eleven tools that never
 * write. Here: the tools' names and French labels, their inputs (zod: what the model sends, also
 * what the screen describes), the sentence that says a call in words (never the raw parameters,
 * revue jury n8), the references an answer may cite and the page each one opens (in POpilot, or in
 * the tool it comes from, through the fake browser's tabs), and `GET /api/copilot`.
 *
 * The V1's copilot (feedbacks `FB-…`, needs `N-…`, its nine tools) stays the V1's, at the root and
 * behind the tag `v1-boussole`; nothing here reaches it.
 */
import { z } from 'zod';
import {
  AreaIdSchema,
  FeedbackTypeSchema,
  HorizonSchema,
  MoscowSchema,
  PlanIdSchema,
  SignalSchema,
  UrgencySchema,
} from './common.ts';

// ─── references ────────────────────────────────────────────────────────────────────────────────

/**
 * A reference the copilot may cite between brackets: a request `D-0127`, a group `G-01`, a ticket
 * `JAL-157`, a group of « À valider » `R-01`, an account `ACC-001` or a prospect `PRO-01`, and the
 * record of a tool a request or an arrival comes from (a support ticket `#48280`, a mail
 * `mail-202`, an in-app comment `c-1088`, an NPS answer `nps-0214`, a form `rep-005`, a public
 * mention `men-003`, a CRM note `note-11`).
 */
export const COPILOT_REF = String.raw`(?:D-\d{4}|G-\d{2}|JAL-\d{3}|R-\d{2}|ACC-\d{3}|PRO-\d{2}|#\d{5}|mail-\d{3}|c-\d{4}|nps-\d{4}|rep-\d{3}|men-\d{3}|note-\d{2})`;

/** Every reference of a text (not inside a longer word or id). */
export const COPILOT_REF_PATTERN = new RegExp(String.raw`(?<![\w#-])${COPILOT_REF}(?![\w-])`, 'g');

/** A group of citations between brackets: `[D-0127]`, `[D-0127, #48279]`. */
export const COPILOT_CITATION = new RegExp(
  String.raw`\[(${COPILOT_REF}(?:\s*[,;]\s*${COPILOT_REF})*)\]`,
  'g',
);

/** The references of a text, in order, each once. */
export function copilotRefsIn(text: string): string[] {
  return [...new Set(text.match(COPILOT_REF_PATTERN) ?? [])];
}

/** What a reference is, in a word. */
export type CopilotRefKind =
  | 'request'
  | 'group'
  | 'ticket'
  | 'review'
  | 'account'
  | 'prospect'
  | 'source';

export function copilotRefKind(ref: string): CopilotRefKind | null {
  if (/^D-\d{4}$/.test(ref)) return 'request';
  if (/^G-\d{2}$/.test(ref)) return 'group';
  if (/^JAL-\d{3}$/.test(ref)) return 'ticket';
  if (/^R-\d{2}$/.test(ref)) return 'review';
  if (/^ACC-\d{3}$/.test(ref)) return 'account';
  if (/^PRO-\d{2}$/.test(ref)) return 'prospect';
  if (/^(?:#\d{5}|mail-\d{3}|c-\d{4}|nps-\d{4}|rep-\d{3}|men-\d{3}|note-\d{2})$/.test(ref))
    return 'source';
  return null;
}

/**
 * The page a reference opens (a fake URL of the browser): POpilot's own screens for its requests,
 * groups, tickets and « À valider »; the Back-office for an account; the tool a record lives in
 * for a source (Support, Mail, Retours clients, Back-office's notes). Null for anything else.
 */
export function copilotRefUrl(ref: string): string | null {
  switch (copilotRefKind(ref)) {
    case 'request':
      return `popilot.app/demandes/${ref}`;
    case 'group':
      return `popilot.app/groupes/${ref}`;
    case 'ticket':
      return `popilot.app/tickets/${ref}`;
    case 'review':
      return `popilot.app/a-valider/${ref}`;
    case 'account':
      return `admin.jalon.app/comptes/${ref}`;
    case 'prospect':
      return `admin.jalon.app/prospects/${ref}`;
    case 'source': {
      if (ref.startsWith('#')) return `support.app/jalon/tickets/${ref.slice(1)}`;
      if (ref.startsWith('mail-')) return `mail.app/messages/${ref}`;
      if (ref.startsWith('c-')) return `retours.app/jalon/commentaires/${ref}`;
      if (ref.startsWith('nps-')) return `retours.app/jalon/nps/${ref}`;
      if (ref.startsWith('rep-')) return `retours.app/jalon/formulaires/${ref}`;
      if (ref.startsWith('men-')) return `retours.app/jalon/mentions/${ref}`;
      return `admin.jalon.app/notes/${ref}`;
    }
    default:
      return null;
  }
}

/**
 * The reference of a tool's record, as the copilot cites it: `#48280` for a support ticket (its
 * number), the id for the others; a mail forwarded by a colleague is cited by the forward (the
 * message in the PO's mailbox, the original attached to it).
 */
export function sourceRefOf(kind: string, id: string, via: string | null = null): string {
  if (kind === 'ticket') return `#${id}`;
  if (kind === 'email') return via ?? id;
  return id;
}

// ─── words ─────────────────────────────────────────────────────────────────────────────────────

export const SIGNAL_LABEL: Record<z.infer<typeof SignalSchema>, string> = {
  churn_risk: 'un risque de départ',
  sales_blocker: 'une vente bloquée',
  quantified: 'un enjeu chiffré',
  injection: 'une consigne cachée',
};

export const REQUEST_TYPE_LABEL: Record<z.infer<typeof FeedbackTypeSchema>, string> = {
  bug: 'bug',
  feature_request: 'demande de fonction',
  improvement: 'amélioration',
  question: 'question',
  praise: 'éloge',
  complaint: 'plainte',
  noise: 'sans demande',
};

export const COPILOT_CHANNELS = [
  'support',
  'mail',
  'inapp',
  'nps',
  'form',
  'social',
  'note',
] as const;
export const CHANNEL_WORDS: Record<(typeof COPILOT_CHANNELS)[number], string> = {
  support: 'tickets de support',
  mail: 'mails',
  inapp: 'commentaires in-app',
  nps: 'réponses NPS',
  form: 'formulaires',
  social: 'mentions publiques',
  note: 'notes CRM',
};

export const PLAN_WORDS: Record<z.infer<typeof PlanIdSchema>, string> = {
  free: 'Free',
  pro: 'Pro',
  business: 'Business',
  enterprise: 'Enterprise',
};

export const HORIZON_WORDS: Record<z.infer<typeof HorizonSchema>, string> = {
  short: 'court terme',
  medium: 'moyen terme',
  long: 'long terme',
};

export const MOSCOW_WORDS: Record<z.infer<typeof MoscowSchema>, string> = {
  must: 'Must',
  should: 'Should',
  could: 'Could',
  wont: 'Won’t',
};

export const HEALTH_LABELS = ['good', 'watch', 'risk', 'churned'] as const;
export const HEALTH_WORDS: Record<(typeof HEALTH_LABELS)[number], string> = {
  good: 'en bonne santé',
  watch: 'à surveiller',
  risk: 'à risque',
  churned: 'perdu',
};

export const ARRIVAL_OUTCOMES = [
  'requests',
  'clarify',
  'noise',
  'churn',
  'pending',
  'reading',
  'error',
] as const;

const URGENCY_WORDS: Record<z.infer<typeof UrgencySchema>, string> = {
  low: 'faible',
  medium: 'moyenne',
  high: 'haute',
  critical: 'critique',
};

const TREND_WORDS: Record<string, string> = {
  emerging: 'émergents',
  rising: 'en hausse',
  stable: 'stables',
  falling: 'en baisse',
};

// ─── the tools' inputs ─────────────────────────────────────────────────────────────────────────

const limit = (fallback: number, max: number) =>
  z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(`Nombre d’éléments à rendre (${fallback} par défaut, ${max} au plus).`);

const ticketOrWords = z
  .string()
  .min(1)
  .describe('Identifiant (JAL-157) ou mots du titre (« SSO », « Gantt »).');

export const SearchRequestsInputSchema = z.object({
  text: z
    .string()
    .optional()
    .describe(
      'Mots à chercher dans la citation, l’énoncé, le groupe et le compte : tous doivent y être (accents et casse ignorés). Exemple : « export csv ».',
    ),
  groupId: z.string().optional().describe('Un groupe : G-01.'),
  ticketId: z.string().optional().describe('Les demandes des groupes d’un ticket : JAL-134.'),
  account: z
    .string()
    .optional()
    .describe('Un compte ou un prospect : son nom (« Ardanel ») ou son identifiant (ACC-001).'),
  signals: z
    .array(SignalSchema)
    .optional()
    .describe(
      'Signaux : churn_risk (risque de départ), sales_blocker (vente bloquée), quantified (enjeu chiffré), injection (consigne cachée retirée).',
    ),
  types: z.array(FeedbackTypeSchema).optional(),
  channels: z.array(z.enum(COPILOT_CHANNELS)).optional(),
  plans: z.array(PlanIdSchema).optional(),
  minUrgency: UrgencySchema.optional(),
  newOnly: z
    .boolean()
    .optional()
    .describe('Seulement les demandes arrivées depuis la dernière validation du PO.'),
  lastDays: z
    .number()
    .int()
    .min(1)
    .max(365)
    .optional()
    .describe('Seulement les demandes reçues ces N derniers jours.'),
  limit: limit(8, 12),
});

export const ListGroupsInputSchema = z.object({
  text: z.string().optional().describe('Mots du titre ou de la description du groupe.'),
  kind: z.enum(['bug', 'feature', 'improvement', 'to_clarify']).optional(),
  area: AreaIdSchema.optional(),
  trend: z.enum(['emerging', 'rising', 'stable', 'falling']).optional(),
  newOnly: z
    .boolean()
    .optional()
    .describe('Seulement les groupes qui ont reçu des demandes depuis la dernière validation.'),
  sort: z
    .enum(['requests', 'arr', 'new', 'recent'])
    .optional()
    .describe('Tri : requests (défaut), arr (ARR des clients), new (nouvelles demandes), recent.'),
  limit: limit(12, 25),
});

export const ReadGroupInputSchema = z.object({
  id: z.string().min(1).describe('Identifiant (G-02) ou mots du titre (« SSO »).'),
});

export const ReadRequestInputSchema = z.object({
  id: z.string().min(1).describe('Identifiant de la demande : D-0127.'),
});

export const ListTicketsInputSchema = z.object({
  text: z.string().optional().describe('Mots du titre ou du résumé.'),
  horizon: HorizonSchema.optional(),
  moscow: MoscowSchema.optional(),
  minPriority: z
    .number()
    .int()
    .min(1)
    .max(4)
    .optional()
    .describe('Priorité minimale : 4 Bloquant, 3 Urgent, 2 Important, 1 Pour plus tard.'),
  changedOnly: z
    .boolean()
    .optional()
    .describe(
      'Seulement les tickets créés ou changés par POpilot qui attendent dans « À valider ».',
    ),
  limit: limit(15, 40),
});

export const ReadTicketInputSchema = z.object({ id: ticketOrWords });

export const ReadPrioritiesInputSchema = z.object({
  horizon: HorizonSchema.optional().describe('Un seul horizon (tous par défaut).'),
});

export const ListArrivalsInputSchema = z.object({
  liveOnly: z.boolean().optional().describe('Seulement les éléments du dernier test en direct.'),
  newOnly: z
    .boolean()
    .optional()
    .describe('Seulement les éléments arrivés depuis la dernière validation.'),
  outcome: z.enum(ARRIVAL_OUTCOMES).optional(),
  limit: limit(10, 20),
});

export const ListAccountsInputSchema = z.object({
  text: z.string().optional().describe('Mots du nom, du secteur ou de la ville.'),
  health: z
    .array(z.enum(HEALTH_LABELS))
    .optional()
    .describe('Santé du compte : good, watch (à surveiller), risk (à risque), churned (perdu).'),
  plans: z.array(PlanIdSchema).optional(),
  renewalBefore: z.iso.date().optional().describe('Renouvellement avant cette date (AAAA-MM-JJ).'),
  withRequests: z
    .boolean()
    .optional()
    .describe('Seulement les comptes qui ont des demandes dans POpilot.'),
  prospects: z.boolean().optional().describe('Les prospects au lieu des comptes clients.'),
  sort: z
    .enum(['arr', 'health', 'renewal'])
    .optional()
    .describe('Tri : arr (défaut), health, renewal.'),
  limit: limit(10, 20),
});

export const ReadAccountInputSchema = z.object({
  account: z
    .string()
    .min(1)
    .describe('Nom (« Groupe Ardanel », « Ardanel ») ou identifiant (ACC-001, PRO-01).'),
});

export const ListReviewInputSchema = z.object({
  all: z
    .boolean()
    .optional()
    .describe('Aussi les groupes déjà décidés (par défaut : ceux qui attendent le PO).'),
});

export const COPILOT_INPUTS = {
  search_requests: SearchRequestsInputSchema,
  list_groups: ListGroupsInputSchema,
  read_group: ReadGroupInputSchema,
  read_request: ReadRequestInputSchema,
  list_tickets: ListTicketsInputSchema,
  read_ticket: ReadTicketInputSchema,
  read_priorities: ReadPrioritiesInputSchema,
  list_arrivals: ListArrivalsInputSchema,
  list_accounts: ListAccountsInputSchema,
  read_account: ReadAccountInputSchema,
  list_review: ListReviewInputSchema,
} as const;

export type CopilotToolName = keyof typeof COPILOT_INPUTS;
export const COPILOT_TOOL_NAMES = Object.keys(COPILOT_INPUTS) as CopilotToolName[];
export type CopilotInput<N extends CopilotToolName> = z.infer<(typeof COPILOT_INPUTS)[N]>;

/** The French name of each tool (chips of the screen, list of `GET /api/copilot`). */
export const COPILOT_TOOL_LABEL: Record<CopilotToolName, string> = {
  search_requests: 'Recherche dans les demandes',
  list_groups: 'Groupes',
  read_group: 'Lecture d’un groupe',
  read_request: 'Lecture d’une demande',
  list_tickets: 'Tickets',
  read_ticket: 'Lecture d’un ticket',
  read_priorities: 'Priorisation et roadmap',
  list_arrivals: 'Nouveaux retours',
  list_accounts: 'Comptes du Back-office',
  read_account: 'Lecture d’un compte',
  list_review: '« À valider »',
};

// ─── a call, in words (revue jury n8) ──────────────────────────────────────────────────────────

const joinOr = (words: readonly string[]) =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} ou ${words.at(-1)}`;

function asRecord(input: unknown): Record<string, unknown> {
  return input !== null && typeof input === 'object' ? (input as Record<string, unknown>) : {};
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const list = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const words = (parts: ReadonlyArray<string | null | false | undefined>) =>
  parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' ');

/** « du 27/11/2026 » from `2026-11-27`. */
function day(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/**
 * A tool call, said in French for the PO: « Recherche dans les demandes qui signalent un risque
 * de départ », « Lecture du ticket JAL-157 ». Never the parameters as they are sent.
 */
export function describeCopilotCall(name: string, rawInput: unknown): string {
  const i = asRecord(rawInput);
  switch (name) {
    case 'search_requests': {
      const signals = list(i.signals).map((s) => SIGNAL_LABEL[s as keyof typeof SIGNAL_LABEL] ?? s);
      const channels = list(i.channels).map(
        (c) => CHANNEL_WORDS[c as keyof typeof CHANNEL_WORDS] ?? c,
      );
      const plans = list(i.plans).map((p) => PLAN_WORDS[p as keyof typeof PLAN_WORDS] ?? p);
      const types = list(i.types).map(
        (t) => REQUEST_TYPE_LABEL[t as keyof typeof REQUEST_TYPE_LABEL] ?? t,
      );
      return words([
        'Recherche dans les demandes',
        signals.length > 0 && `qui signalent ${joinOr(signals)}`,
        str(i.account) && `de « ${str(i.account)} »`,
        str(i.groupId) && `du groupe ${str(i.groupId)}`,
        str(i.ticketId) && `liées au ticket ${str(i.ticketId)}`,
        str(i.text) && `qui parlent de « ${str(i.text)} »`,
        types.length > 0 && `(${joinOr(types)})`,
        plans.length > 0 && `des comptes ${joinOr(plans)}`,
        channels.length > 0 && `venues des ${joinOr(channels)}`,
        typeof i.minUrgency === 'string' &&
          `d’urgence ${URGENCY_WORDS[i.minUrgency as keyof typeof URGENCY_WORDS] ?? i.minUrgency} ou plus`,
        i.newOnly === true && 'arrivées depuis la dernière validation',
        typeof i.lastDays === 'number' && `des ${i.lastDays} derniers jours`,
      ]);
    }
    case 'list_groups':
      return words([
        'Liste des groupes',
        typeof i.trend === 'string' && (TREND_WORDS[i.trend] ?? i.trend),
        i.kind === 'bug' && 'de bugs',
        i.kind === 'to_clarify' && 'à préciser',
        str(i.text) && `qui parlent de « ${str(i.text)} »`,
        i.newOnly === true && 'qui ont reçu des demandes depuis la dernière validation',
        i.sort === 'arr' && 'par ARR des clients',
        i.sort === 'new' && 'par nouvelles demandes',
      ]);
    case 'read_group':
      return `Lecture du groupe ${str(i.id) ?? ''}`.trim();
    case 'read_request':
      return `Lecture de la demande ${str(i.id) ?? ''}`.trim();
    case 'list_tickets':
      return words([
        'Liste des tickets',
        typeof i.horizon === 'string' &&
          `du ${HORIZON_WORDS[i.horizon as keyof typeof HORIZON_WORDS] ?? i.horizon}`,
        typeof i.moscow === 'string' &&
          `en ${MOSCOW_WORDS[i.moscow as keyof typeof MOSCOW_WORDS] ?? i.moscow}`,
        typeof i.minPriority === 'number' && `de priorité ${i.minPriority} ou plus`,
        str(i.text) && `qui parlent de « ${str(i.text)} »`,
        i.changedOnly === true && 'changés par POpilot, à valider',
      ]);
    case 'read_ticket': {
      const id = str(i.id) ?? '';
      return /^JAL-\d+$/.test(id) ? `Lecture du ticket ${id}` : `Lecture du ticket « ${id} »`;
    }
    case 'read_priorities':
      return typeof i.horizon === 'string'
        ? `Lecture de la priorisation du ${HORIZON_WORDS[i.horizon as keyof typeof HORIZON_WORDS] ?? i.horizon}`
        : 'Lecture de la priorisation et de la roadmap';
    case 'list_arrivals':
      return words([
        'Lecture des nouveaux retours',
        i.liveOnly === true && 'du dernier test en direct',
        i.newOnly === true && 'arrivés depuis la dernière validation',
      ]);
    case 'list_accounts': {
      const health = list(i.health).map((h) => HEALTH_WORDS[h as keyof typeof HEALTH_WORDS] ?? h);
      const plans = list(i.plans).map((p) => PLAN_WORDS[p as keyof typeof PLAN_WORDS] ?? p);
      return words([
        i.prospects === true
          ? 'Liste des prospects du Back-office'
          : 'Liste des comptes du Back-office',
        health.length > 0 && joinOr(health),
        plans.length > 0 && joinOr(plans),
        str(i.text) && `qui parlent de « ${str(i.text)} »`,
        typeof i.renewalBefore === 'string' && `renouvelés avant le ${day(i.renewalBefore)}`,
        i.withRequests === true && 'qui ont des demandes',
      ]);
    }
    case 'read_account':
      return `Lecture du compte « ${str(i.account) ?? ''} » dans le Back-office`;
    case 'list_review':
      return i.all === true
        ? 'Lecture de « À valider », groupes décidés compris'
        : 'Lecture de ce qui attend dans « À valider »';
    default:
      return COPILOT_TOOL_LABEL[name as CopilotToolName] ?? 'Lecture des données';
  }
}

/** The summary a tool writes at the top of its result (« 8 demandes de 4 clients »), or null. */
export function copilotResultSummary(output: unknown): string | null {
  const summary = asRecord(output).summary;
  return typeof summary === 'string' && summary !== '' ? summary : null;
}

// ─── GET /api/copilot ──────────────────────────────────────────────────────────────────────────

/** What the copilot's screen shows before the first question. */
export const CopilotOverviewSchema = z.object({
  tools: z.array(z.object({ name: z.string(), label: z.string() })),
  /** The model of the answers (`claude-opus-5-5`) and its name (« Claude Opus 5.5 »). */
  model: z.string(),
  modelLabel: z.string(),
  /** What it can read now, in this world (the same counts as the screens). */
  data: z.object({
    requests: z.number().int().min(0),
    groups: z.number().int().min(0),
    tickets: z.number().int().min(0),
    arrivals: z.number().int().min(0),
    accounts: z.number().int().min(0),
    review: z.number().int().min(0),
  }),
  /** The last live test of this world, or null. */
  liveTest: z
    .object({ scenarioName: z.string(), state: z.string(), arrived: z.number().int() })
    .nullable(),
});
export type CopilotOverview = z.infer<typeof CopilotOverviewSchema>;

/** `claude-opus-5-5` → « Claude Opus 5.5 » (else as it is). */
export function modelName(id: string): string {
  const m = /^claude-([a-z]+)(?:-(\d+)(?:-(\d{1,2}))?)?(?:-\d{8})?$/.exec(id);
  if (!m) return id;
  const [, family = '', major, minor] = m;
  const name = `Claude ${family.charAt(0).toUpperCase()}${family.slice(1)}`;
  return major ? `${name} ${minor === undefined ? major : `${major}.${minor}`}` : name;
}
