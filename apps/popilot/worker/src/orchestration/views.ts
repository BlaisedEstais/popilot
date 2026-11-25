/**
 * The views of POpilot's new screens, as the contract of the front describes them (`@popilot/popilot-api`, `views.ts`): computed at each read from the V2 state
 * (the state « avant » in memory, the overlay and the records in SQL). Every figure comes from the
 * data or a computation, never from the model; a `quote` is an exact substring of its source.
 */
import type { LedgerEntry } from '@popilot/core/ledger.ts';
import type {
  Arrival,
  Arrivals,
  Dashboard,
  Draft,
  Enrichment,
  Group,
  GroupDetail,
  Groups,
  LiveTest,
  PipelineStage,
  Priorities,
  PriorityMove,
  Request,
  RequestDetail,
  Requests,
  Review,
  ReviewGroup,
  ReviewItem,
  Run,
  ScenarioInfo,
  Story,
  TicketDetail,
  TicketSummary,
  Tickets,
} from '@popilot/popilot-api';
import {
  type AccountRef,
  accountUrl,
  buildPriorities,
  type ChannelId,
  channelOf,
  type Horizon,
  type Moscow,
  type Priority,
  type SourceKind,
  type SourceRef,
  type SourceTool,
  sourceUrl,
} from '@popilot/popilot-api';
import { backoffice } from '@popilot/world-data/backoffice';
import { feedback } from '@popilot/world-data/feedback';
import { inbox } from '@popilot/world-data/inbox';
import type {
  Group as WdGroup,
  Request as WdRequest,
  Ticket as WdTicket,
} from '@popilot/world-data/popilot';
import { scenarios } from '@popilot/world-data/scenarios';
import { support } from '@popilot/world-data/support';
import type { Orchestrator } from './engine.ts';
import {
  DEMO_TODAY,
  euros,
  frenchDatesDeep,
  PLAN_LABELS,
  parisIso,
  plural,
  staffName,
} from './product.ts';
import type {
  ArrivalRecord,
  BatchRecord,
  DraftRecord,
  HistoryRecord,
  ReviewRecord,
} from './records.ts';
import { RECORDED_SCENARIOS } from './requester.ts';
import { byStake, reviewCounts, stakeOf } from './review.ts';
import {
  fromComment,
  fromForm,
  fromMail,
  fromMention,
  fromNps,
  fromTicket,
  type SourceItem,
} from './sources.ts';
import type { LiveTestState } from './store.ts';

const PO = {
  name: 'Camille Martin',
  firstName: 'Camille',
  role: 'Product Owner',
  email: 'camille.martin@jalon.example',
};
const ms = (iso: string) => Date.parse(iso);
const isAfter = (a: string, b: string) => ms(a) > ms(b);

// ─── sources (the state « avant », for the texts of old requests) ──────────────────────────────

let sourcesCache: Map<string, SourceItem> | null = null;
/** Every record of the state « avant », as POpilot reads it (`kind:id`). */
function baseSources(): Map<string, SourceItem> {
  if (sourcesCache) return sourcesCache;
  const map = new Map<string, SourceItem>();
  const put = (s: SourceItem) => map.set(`${s.kind}:${s.id}`, s);
  for (const t of support.tickets) put(fromTicket(t));
  const byId = new Map(inbox.messages.map((m) => [m.id, m]));
  for (const m of inbox.messages) {
    const attached = m.attachments
      .filter((a) => a.kind === 'message')
      .map((a) => byId.get((a as { messageRef: string }).messageRef))
      .filter((x): x is (typeof inbox.messages)[number] => !!x);
    put(fromMail(m, attached));
  }
  for (const c of feedback.comments) put(fromComment(c));
  for (const n of feedback.npsResponses) put(fromNps(n));
  for (const f of feedback.formResponses) put(fromForm(f));
  for (const m of feedback.mentions) put(fromMention(m));
  sourcesCache = map;
  return map;
}

const KIND_LABEL: Record<SourceKind, string> = {
  ticket: 'Ticket',
  email: 'Mail',
  comment: 'Commentaire in-app',
  nps: 'Réponse NPS',
  form: 'Formulaire',
  mention: 'Mention publique',
  note: 'Note CRM',
};

export function sourceRef(
  tool: SourceTool,
  kind: SourceKind,
  id: string,
  via: string | null,
): SourceRef {
  return {
    tool,
    kind,
    id,
    via,
    // No internal id on screen (m4): « Ticket #48279 » is the support's number, the others are not.
    label: kind === 'ticket' ? `Ticket #${id}` : KIND_LABEL[kind],
    url: sourceUrl(tool, kind, via ?? id),
  };
}

// ─── accounts ──────────────────────────────────────────────────────────────────────────────────

const accounts = new Map(backoffice.accounts.map((a) => [a.id, a]));
const prospects = new Map(backoffice.prospects.map((p) => [p.id, p]));

export function accountRef(accountId: string | null, prospectId: string | null): AccountRef | null {
  if (accountId) {
    const a = accounts.get(accountId);
    if (!a) return null;
    return {
      id: a.id,
      name: a.name,
      plan: a.plan,
      prospect: false,
      arrEur: a.arrEUR,
      am: a.followUp === 'am' ? staffName(a.accountManagerId) : null,
      health: a.health.score,
      renewalDate: a.renewalDate,
      url: accountUrl(a.id),
    };
  }
  if (prospectId) {
    const p = prospects.get(prospectId);
    if (!p) return null;
    return {
      id: p.id,
      name: p.name,
      plan: p.plan,
      prospect: true,
      arrEur: p.potentialArrEUR,
      am: null,
      health: null,
      renewalDate: null,
      url: accountUrl(p.id),
    };
  }
  return null;
}

// ─── the context of a read ─────────────────────────────────────────────────────────────────────

/** What a view reads once (the state, merged). */
export class ViewContext {
  readonly o: Orchestrator;
  readonly requests: WdRequest[];
  readonly groups: Map<string, WdGroup>;
  readonly tickets: Map<string, WdTicket>;
  readonly arrivals: ArrivalRecord[];
  readonly lastValidationAt: string;
  private readonly bySource = new Map<string, ArrivalRecord>();
  private ranks: Map<string, number> | null = null;

  constructor(o: Orchestrator) {
    this.o = o;
    this.requests = o.store.requests();
    this.groups = new Map(o.store.groups().map((g) => [g.id, g]));
    this.tickets = new Map(o.store.tickets().map((t) => [t.id, t]));
    this.arrivals = o.store.list<ArrivalRecord>('v2.arrivals');
    this.lastValidationAt = o.store.state().lastValidationAt;
    for (const a of this.arrivals) {
      this.bySource.set(`${a.source.kind}:${a.source.id}`, a);
      for (const orig of a.source.originals) this.bySource.set(`email:${orig}`, a);
    }
  }

  /**
   * A ticket's rank in its horizon, 1, 2, 3… without gaps (🔥 11): its first open version's place
   * in the roadmap, renumbered among the tickets of that horizon (a ticket with two versions in the
   * same horizon takes one rank).
   */
  rankOf(ticketId: string): number | null {
    if (!this.ranks) {
      const roadmap = this.o.store.roadmap();
      const places: Array<{ id: string; horizon: string; rank: number }> = [];
      for (const t of this.tickets.values()) {
        if (t.status === 'dropped' || t.status === 'merged') continue;
        const first = t.versions.find((v) => v.status !== 'done');
        const e = first
          ? roadmap.entries.find((x) => x.ticketId === t.id && x.version === first.label)
          : undefined;
        if (e) places.push({ id: t.id, horizon: e.horizon, rank: e.rank });
      }
      this.ranks = new Map();
      for (const h of ['short', 'medium', 'long'])
        places
          .filter((p) => p.horizon === h)
          .sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id))
          .forEach((p, i) => {
            this.ranks?.set(p.id, i + 1);
          });
    }
    return this.ranks.get(ticketId) ?? null;
  }

  /** The source of a request (an arrival of the demo, or a record of the state « avant »). */
  source(r: WdRequest): { item: SourceItem | null; text: string; arrival: ArrivalRecord | null } {
    const arrival = this.bySource.get(`${r.source.kind}:${r.source.id}`) ?? null;
    if (arrival) {
      const part = arrival.source.parts.find((p) => p.text.includes(r.quote));
      return {
        item: arrival.source,
        text: part?.text ?? arrival.source.parts.map((p) => p.text).join('\n\n'),
        arrival,
      };
    }
    const item = baseSources().get(`${r.source.kind}:${r.source.id}`) ?? null;
    const part = item?.parts.find((p) => p.text.includes(r.quote));
    return {
      item,
      text: part?.text ?? item?.parts.map((p) => p.text).join('\n\n') ?? r.quote,
      arrival: null,
    };
  }
}

// ─── requests ──────────────────────────────────────────────────────────────────────────────────

export function requestView(c: ViewContext, r: WdRequest): Request {
  const g = c.groups.get(r.groupId);
  const author = r.author.name ?? r.author.email ?? 'Inconnu';
  return {
    id: r.id,
    quote: r.quote,
    statement: r.statement,
    groupId: r.groupId,
    groupTitle: g?.title ?? r.groupId,
    source: sourceRef(
      r.source.tool as SourceTool,
      r.source.kind as SourceKind,
      r.source.id,
      r.source.via,
    ),
    channel: channelOf(r.source.kind as SourceKind),
    expressedAt: r.expressedAt,
    receivedAt: r.receivedAt,
    author: { name: author, email: r.author.email, role: null },
    account: accountRef(r.accountId, r.prospectId),
    type: r.type,
    urgency: r.urgency,
    sentiment: r.sentiment,
    signals: r.signals,
    status: r.status,
    ticketIds: g?.ticketIds ?? [],
    isNew: isAfter(r.createdAt, c.lastValidationAt),
  };
}

const newestFirst = <T extends { receivedAt: string; id: string }>(a: T, b: T) =>
  ms(b.receivedAt) - ms(a.receivedAt) || b.id.localeCompare(a.id);

export function requestsView(o: Orchestrator): Requests {
  const c = new ViewContext(o);
  return { items: [...c.requests].sort(newestFirst).map((r) => requestView(c, r)) };
}

function enrichmentView(c: ViewContext, r: WdRequest, arrival: ArrivalRecord | null): Enrichment {
  const account = accountRef(r.accountId, r.prospectId);
  const e = arrival?.enrichment ?? null;
  const facts = account
    ? [
        { label: 'Plan', value: PLAN_LABELS[account.plan] ?? account.plan },
        { label: account.prospect ? 'ARR potentiel' : 'ARR', value: euros(account.arrEur) },
        {
          label: 'Suivi',
          value: account.am
            ? `AM : ${account.am}`
            : account.prospect
              ? `Commercial : ${staffName(prospects.get(account.id)?.salesOwnerId) ?? '—'}`
              : 'Self-serve',
        },
        ...(account.renewalDate ? [{ label: 'Renouvellement', value: account.renewalDate }] : []),
        ...(account.health !== null ? [{ label: 'Santé', value: `${account.health}/100` }] : []),
      ]
    : [{ label: 'Compte', value: 'aucun compte retrouvé dans le back-office' }];
  const a = r.accountId ? accounts.get(r.accountId) : undefined;
  const g = c.groups.get(r.groupId);
  const usage =
    e?.usage.map((u) => ({ label: u.label, value: u.value })) ??
    (a && g && typeof (a.featureUsage30d as Record<string, number>)[g.area] === 'number'
      ? [
          {
            label: g.area,
            value: `${(a.featureUsage30d as Record<string, number>)[g.area]} % des utilisateurs actifs sur 30 jours`,
          },
        ]
      : []);
  const logs =
    e?.logs.map((l) => ({ at: l.at, text: l.message })) ??
    backoffice.logs
      .filter((l) => l.accountId === r.accountId && r.accountId !== null)
      .slice(-3)
      .map((l) => ({ at: l.at, text: l.message }));
  const existing = [
    ...(g?.ticketIds ?? []).map((id) => ({
      label: `${id} ${c.tickets.get(id)?.title ?? ''}`.trim(),
      url: `popilot.app/tickets/${id}`,
    })),
    ...(g ? [{ label: `Groupe ${g.id} ${g.title}`, url: `popilot.app/groupes/${g.id}` }] : []),
    ...(e?.docs ?? []).map((d) => ({
      label: `Doc ${d.id} ${d.title}`,
      url: `popilot.app/docs/${d.id}`,
    })),
  ];
  return { account, facts, usage, logs, existing };
}

function requestDetailRaw(o: Orchestrator, id: string): RequestDetail | null {
  const c = new ViewContext(o);
  const r = c.requests.find((x) => x.id === id);
  if (!r) return null;
  const { text, arrival } = c.source(r);
  const siblings = c.requests
    .filter((x) => x.groupId === r.groupId && x.id !== r.id)
    .sort(newestFirst)
    .slice(0, 6)
    .map((x) => requestView(c, x));
  return {
    ...requestView(c, r),
    sourceText: text,
    enrichment: enrichmentView(c, r, arrival),
    siblings,
  };
}

// ─── groups ────────────────────────────────────────────────────────────────────────────────────

const WEEK = 7 * 86_400_000;
const END_OF_TODAY = ms(`${DEMO_TODAY}T23:59:59+01:00`);

export function groupView(c: ViewContext, g: WdGroup): Group {
  // A request the PO refused no longer counts (m19).
  const reqs = c.requests.filter((r) => r.groupId === g.id && r.status !== 'rejected');
  const accountIds = new Set(reqs.map((r) => r.accountId).filter((x): x is string => !!x));
  const prospectIds = new Set(reqs.map((r) => r.prospectId).filter((x): x is string => !!x));
  let arr = 0;
  let enterprise = 0;
  for (const id of accountIds) {
    const a = accounts.get(id);
    if (a) {
      arr += a.arrEUR;
      if (a.plan === 'enterprise') enterprise++;
    }
  }
  let prospectArr = 0;
  for (const id of prospectIds) prospectArr += prospects.get(id)?.potentialArrEUR ?? 0;
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const end = END_OF_TODAY - (7 - i) * WEEK;
    return reqs.filter((r) => ms(r.receivedAt) > end - WEEK && ms(r.receivedAt) <= end).length;
  });
  const last = weekly[7] ?? 0;
  const prev = (weekly[5] ?? 0) + (weekly[6] ?? 0);
  const recent = last + (weekly[6] ?? 0);
  // « Émergent » asks for more than one voice (m12): two requests from two accounts at least, most
  // of them in the last seven days (the V1's rule was as demanding).
  const voices = accountIds.size + prospectIds.size;
  const trend: Group['trend'] =
    reqs.length >= 2 && voices >= 2 && last * 2 > reqs.length
      ? 'emerging'
      : recent > prev + 1
        ? 'rising'
        : recent < prev - 1
          ? 'falling'
          : 'stable';
  const channels = new Map<ChannelId, number>();
  for (const r of reqs) {
    const ch = channelOf(r.source.kind as SourceKind);
    channels.set(ch, (channels.get(ch) ?? 0) + 1);
  }
  return {
    id: g.id,
    title: g.title,
    description: g.description,
    kind: g.kind,
    area: g.area,
    status: g.status,
    needsClarification: g.needsClarification,
    requestCount: reqs.length,
    newRequestCount: reqs.filter((r) => isAfter(r.createdAt, c.lastValidationAt)).length,
    accountCount: accountIds.size,
    arrEur: arr,
    prospectCount: prospectIds.size,
    prospectArrEur: prospectArr,
    enterpriseCount: enterprise,
    weekly,
    trend,
    channels: [...channels.entries()].map(([channel, count]) => ({ channel, count })),
    tickets: g.ticketIds.map((id) => {
      const t = c.tickets.get(id);
      return {
        id,
        title: t?.title ?? id,
        moscow: t?.moscow ?? null,
        priority: t?.priority ?? null,
      };
    }),
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
    isNew: isAfter(g.createdAt, c.lastValidationAt),
  };
}

export function groupsView(o: Orchestrator): Groups {
  const c = new ViewContext(o);
  return {
    items: [...c.groups.values()]
      .map((g) => groupView(c, g))
      .sort(
        (a, b) =>
          Number(b.isNew) - Number(a.isNew) ||
          b.newRequestCount - a.newRequestCount ||
          b.requestCount - a.requestCount,
      ),
  };
}

/** Customers and their ARR; prospects apart, with their potential ARR (one definition, 🔥 4). */
export function splitAccounts(list: readonly AccountRef[]) {
  const customers = list.filter((a) => !a.prospect);
  const prospectList = list.filter((a) => a.prospect);
  return {
    accountCount: customers.length,
    arrEur: customers.reduce((n, a) => n + a.arrEur, 0),
    prospectCount: prospectList.length,
    prospectArrEur: prospectList.reduce((n, a) => n + a.arrEur, 0),
  };
}

function accountsOfRequests(reqs: readonly WdRequest[]) {
  const by = new Map<string, { account: AccountRef; requestCount: number; lastAt: string }>();
  for (const r of reqs) {
    const ref = accountRef(r.accountId, r.prospectId);
    if (!ref) continue;
    const cur = by.get(ref.id);
    if (cur) {
      cur.requestCount++;
      if (isAfter(r.receivedAt, cur.lastAt)) cur.lastAt = r.receivedAt;
    } else by.set(ref.id, { account: ref, requestCount: 1, lastAt: r.receivedAt });
  }
  return [...by.values()].sort((a, b) => b.account.arrEur - a.account.arrEur);
}

function groupDetailRaw(o: Orchestrator, id: string): GroupDetail | null {
  const c = new ViewContext(o);
  const g = c.groups.get(id);
  if (!g) return null;
  const reqs = c.requests.filter((r) => r.groupId === id).sort(newestFirst);
  return {
    ...groupView(c, g),
    requests: reqs.map((r) => requestView(c, r)),
    accounts: accountsOfRequests(reqs),
    note: g.note,
  };
}

// ─── tickets ───────────────────────────────────────────────────────────────────────────────────

function pendingTicketIds(o: Orchestrator): Map<string, 'created' | 'updated'> {
  const out = new Map<string, 'created' | 'updated'>();
  for (const g of o.store.list<ReviewRecord>('v2.review'))
    for (const i of g.items)
      if (i.kind === 'ticket' && !i.validated && !i.rejected) out.set(i.ticketId, i.action);
  return out;
}

export function ticketSummary(
  c: ViewContext,
  t: WdTicket,
  pending: Map<string, 'created' | 'updated'>,
): TicketSummary {
  const reqs = c.requests.filter((r) => t.groupIds.includes(r.groupId) && r.status !== 'rejected');
  const accountsSet = accountsOfRequests(reqs);
  return {
    id: t.id,
    title: t.title,
    summary: t.summary,
    type: t.type,
    area: t.area,
    status: t.status,
    priority: t.priority,
    moscow: t.moscow,
    horizon: t.horizon,
    rank: c.rankOf(t.id),
    storyPoints: t.storyPoints,
    costEstimateUsd: t.costEstimateUSD,
    groupIds: t.groupIds,
    requestCount: reqs.length,
    ...splitAccounts(accountsSet.map((a) => a.account)),
    hasStory: t.story !== null,
    origin: t.origin,
    updatedAt: `${t.updatedAt}T09:00:00+01:00`,
    change: pending.get(t.id) ?? null,
  };
}

const HORIZON_ORDER = { short: 0, medium: 1, long: 2 } as const;

export function ticketsView(o: Orchestrator): Tickets {
  const c = new ViewContext(o);
  const pending = pendingTicketIds(o);
  const items = [...c.tickets.values()]
    // A ticket POpilot created and the PO refused is withdrawn (m19).
    .filter((t) => t.status !== 'dropped' && t.status !== 'merged')
    .map((t) => ticketSummary(c, t, pending))
    .sort(
      (a, b) =>
        (a.horizon === null ? 3 : HORIZON_ORDER[a.horizon]) -
          (b.horizon === null ? 3 : HORIZON_ORDER[b.horizon]) ||
        (a.rank ?? 999) - (b.rank ?? 999) ||
        a.id.localeCompare(b.id),
    );
  const roadmap = o.store.roadmap();
  const short = roadmap.horizons.find((h) => h.id === 'short');
  const load = { must: 0, should: 0, could: 0, wont: 0 };
  for (const e of roadmap.entries) if (e.horizon === 'short') load[e.moscow] += e.points;
  return {
    items,
    cycle: {
      label: short?.label ?? 'Court terme',
      period: short?.period ?? '',
      capacityPoints: short?.capacityPoints ?? 64,
      load,
    },
  };
}

function storyView(t: WdTicket, newIds: Set<string>): Story | null {
  const s = t.story;
  if (!s) return null;
  return {
    asA: s.asA,
    iWant: s.iWant,
    soThat: s.soThat,
    context: s.context,
    evidence: s.evidence,
    acceptanceCriteria: s.acceptanceCriteria.map((a) => ({
      ...a,
      isNew: a.requestIds.some((r) => newIds.has(r)),
    })),
    rules: s.rules,
    edgeCases: s.edgeCases,
    outOfScope: s.outOfScope,
    dependencies: s.dependencies,
    openQuestions: s.openQuestions,
    estimation: s.estimation as Story['estimation'],
    invest: s.invest,
    definitionOfReady: s.definitionOfReady,
  };
}

/** The technical details written in a ticket's description (`## Détails techniques`). */
function technicalOf(description: string): string[] {
  const at = description.indexOf('## Détails techniques');
  if (at < 0) return [];
  return description
    .slice(at)
    .split('\n')
    .slice(1)
    .filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2));
}

function ticketDetailRaw(o: Orchestrator, id: string): TicketDetail | null {
  const c = new ViewContext(o);
  const t = c.tickets.get(id);
  if (!t) return null;
  const pending = pendingTicketIds(o);
  const reqs = c.requests.filter((r) => t.groupIds.includes(r.groupId)).sort(newestFirst);
  const newIds = new Set(
    reqs.filter((r) => isAfter(r.createdAt, c.lastValidationAt)).map((r) => r.id),
  );
  const history: HistoryRecord[] = o.store
    .list<HistoryRecord>('v2.history')
    .filter((h) => h.ticketId === id);
  const changes = o.store
    .list<ReviewRecord>('v2.review')
    .flatMap((g) => g.items)
    .filter((i) => i.kind === 'ticket' && i.ticketId === id && !i.validated && !i.rejected)
    .flatMap((i) => (i.kind === 'ticket' ? i.changes : []));
  return {
    ...ticketSummary(c, t, pending),
    description: t.description,
    justification: t.justification,
    versions: t.versions.map((v) => ({
      label: v.label,
      title: v.title,
      scope: v.scope,
      points: v.points,
      horizon: v.horizon,
      moscow: v.moscow,
      status: v.status,
      costEstimateUsd: v.costEstimateUSD,
    })),
    rice: t.rice,
    story: storyView(t, newIds),
    technical: technicalOf(t.description),
    groups: t.groupIds.map((g) => ({ id: g, title: c.groups.get(g)?.title ?? g })),
    accounts: accountsOfRequests(reqs),
    evidence: reqs.slice(0, 30).map((r) => requestView(c, r)),
    dependsOn: t.dependsOn,
    costActualUsd: t.costActualUSD,
    labels: t.labels,
    history: [
      // A ticket created by this demo's batch has its own entry (with the batch's time): no other (m5).
      ...(t.origin === 'popilot' && history.some((h) => h.label.startsWith('Créé par POpilot'))
        ? []
        : [
            {
              at: `${t.createdAt}T09:00:00+01:00`,
              by: t.origin === 'popilot' ? ('agent' as const) : ('team' as const),
              label: t.origin === 'popilot' ? 'Créé par POpilot' : 'Créé dans le backlog',
            },
          ]),
      ...history.map((h) => ({ at: h.at, by: h.by, label: h.label })),
    ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    pendingChanges: changes,
  };
}

// ─── arrivals (« Nouveaux retours ») ───────────────────────────────────────────────────────────

export function arrivalView(c: ViewContext, a: ArrivalRecord): Arrival {
  const e = a.enrichment;
  return {
    id: a.id,
    seq: a.seq,
    receivedAt: a.source.at,
    channel: channelOf(a.source.kind),
    source: sourceRef(a.source.tool, a.source.kind, a.source.id, null),
    title: a.source.title,
    author: {
      name: a.source.author.name,
      email: a.source.author.email,
      role: a.source.author.role,
    },
    account: e
      ? accountRef(e.account?.id ?? null, e.account ? null : (e.prospect?.id ?? null))
      : accountRef(a.source.accountId, a.source.prospectId),
    text: a.source.parts
      .map((p) =>
        p.role === 'original' ? `--- Message original (${p.from}) ---\n${p.text}` : p.text,
      )
      .join('\n\n'),
    outcome: a.outcome,
    noiseReason: a.outcome === 'noise' ? (a.reading?.noiseReason ?? 'Aucune demande') : null,
    alertId: a.alert?.id ?? null,
    requestIds: a.requestIds,
    groups: a.groupIds.map((id) => ({
      id,
      title: c.groups.get(id)?.title ?? id,
      isNew: a.newGroupIds.includes(id),
    })),
    injection: a.reading?.injection !== null && a.reading?.injection !== undefined,
    isNew: isAfter(a.source.at, c.lastValidationAt) || a.batchId === null,
    live: a.live,
    runId: a.runId,
  };
}

function arrivalsViewRaw(o: Orchestrator): Arrivals {
  const c = new ViewContext(o);
  return {
    lastValidationAt: c.lastValidationAt,
    items: [...c.arrivals].sort((a, b) => b.seq - a.seq).map((a) => arrivalView(c, a)),
  };
}

// ─── « À valider » ─────────────────────────────────────────────────────────────────────────────

export function draftView(d: DraftRecord): Draft {
  const account = null;
  return {
    mode: d.mode,
    rule: d.rule,
    to: { name: d.to.name, role: d.to.role, email: d.to.email },
    account,
    via: d.via,
    subject: d.subject,
    body: d.customerReply
      ? `${d.body}\n\n---\nProposition de réponse au client, à adapter :\n${d.customerReply}`
      : d.body,
    hypotheses: d.hypotheses,
    requestIds: d.requestIds,
    delivery: { state: d.state, at: d.deliveredAt, label: d.deliveredLabel },
    edited: d.edited,
    auto: d.auto ?? false,
  };
}

function itemView(
  c: ViewContext,
  g: ReviewRecord,
  i: ReviewRecord['items'][number],
): ReviewItem | null {
  const base = {
    id: i.id,
    groupId: g.id,
    validated: i.validated,
    validatedAt: i.validatedAt,
    rejected: i.rejected ?? false,
    rejectedAt: i.rejectedAt ?? null,
    flag: i.flag,
  };
  if (i.kind === 'request') {
    const r = c.requests.find((x) => x.id === i.requestId);
    if (!r) return null;
    const { text, arrival } = c.source(r);
    const grp = c.groups.get(i.groupId);
    return {
      ...base,
      kind: 'request',
      links: [
        { label: `Demande ${r.id}`, url: `popilot.app/demandes/${r.id}` },
        { label: `Groupe ${i.groupId}`, url: `popilot.app/groupes/${i.groupId}` },
        {
          label: sourceRef(
            r.source.tool as SourceTool,
            r.source.kind as SourceKind,
            r.source.id,
            r.source.via,
          ).label,
          url: sourceUrl(
            r.source.tool as SourceTool,
            r.source.kind as SourceKind,
            r.source.via ?? r.source.id,
          ),
        },
      ],
      request: requestView(c, r),
      joined: {
        groupId: i.groupId,
        groupTitle: grp?.title ?? i.groupId,
        isNewGroup: i.isNewGroup,
        before: i.before,
      },
      sourceText: text,
      enrichment: enrichmentView(c, r, arrival),
    };
  }
  if (i.kind === 'ticket') {
    const t = c.tickets.get(i.ticketId) ?? i.proposal;
    return {
      ...base,
      kind: 'ticket',
      links: [{ label: `Ticket ${i.ticketId}`, url: `popilot.app/tickets/${i.ticketId}` }],
      ticketId: i.ticketId,
      title: t?.title ?? i.ticketId,
      action: i.action,
      changes: i.changes,
      reason: i.reason ?? i.changes[0]?.why ?? null,
      moscow: { before: i.before.moscow as Moscow | null, after: i.after.moscow as Moscow | null },
      priority: {
        before: i.before.priority as 1 | 2 | 3 | 4 | null,
        after: i.after.priority as 1 | 2 | 3 | 4 | null,
      },
      horizon: {
        before: i.before.horizon as 'short' | 'medium' | 'long' | null,
        after: i.after.horizon as 'short' | 'medium' | 'long' | null,
      },
    };
  }
  const a = c.arrivals.find((x) => x.id === i.draft.arrivalId);
  const draft = draftView(i.draft);
  return {
    ...base,
    kind: 'draft',
    links: [
      ...i.draft.requestIds.map((r) => ({
        label: `Demande ${r}`,
        url: `popilot.app/demandes/${r}`,
      })),
      { label: i.draft.via.label, url: i.draft.via.url },
    ],
    draft: {
      ...draft,
      account: a?.enrichment
        ? accountRef(
            a.enrichment.account?.id ?? null,
            a.enrichment.account ? null : (a.enrichment.prospect?.id ?? null),
          )
        : null,
    },
  };
}

function reviewGroupViewRaw(
  o: Orchestrator,
  g: ReviewRecord,
  c: ViewContext,
  rank: number,
): ReviewGroup {
  const items = g.items.map((i) => itemView(c, g, i)).filter((x): x is ReviewItem => x !== null);
  const arrivals = g.arrivalIds
    .map((id) => c.arrivals.find((a) => a.id === id))
    .filter((a): a is ArrivalRecord => !!a);
  return {
    id: g.id,
    title: g.title,
    category: g.category,
    tone: g.tone,
    isNew: g.isNew,
    summary: g.summary,
    explanation: g.explanation,
    since: g.since,
    updatedAt: g.updatedAt,
    validated: g.validated,
    validatedAt: g.validatedAt,
    rejected: g.items.length > 0 && g.items.every((i) => i.rejected),
    stake: (() => {
      const stake = stakeNow(o, g);
      return stake ? { ...stake, rank } : null;
    })(),
    items,
    comments: g.comments,
    stats: {
      requests: g.items.filter((i) => i.kind === 'request').length,
      ticketsCreated: g.items.filter((i) => i.kind === 'ticket' && i.action === 'created').length,
      ticketsUpdated: g.items.filter((i) => i.kind === 'ticket' && i.action === 'updated').length,
      drafts: g.items.filter((i) => i.kind === 'draft' && !i.draft.auto).length,
      autoSent: g.items.filter((i) => i.kind === 'draft' && i.draft.auto).length,
      ...reviewAccounts(arrivals),
      pending: g.items.filter((i) => !i.validated && !i.rejected).length,
      rejected: g.items.filter((i) => i.rejected).length,
    },
  };
}

/** The customers and prospects behind a review group's arrivals (distinct, each counted once). */
export function reviewAccounts(arrivals: readonly ArrivalRecord[]) {
  const customers = new Map<string, number>();
  const prospectsOf = new Map<string, number>();
  for (const a of arrivals) {
    const e = a.enrichment;
    if (e?.account) customers.set(e.account.name, e.account.arrEUR);
    else if (e?.prospect) prospectsOf.set(e.prospect.name, e.prospect.potentialArrEUR);
  }
  return {
    accounts: [...customers.keys()],
    arrEur: [...customers.values()].reduce((n, x) => n + x, 0),
    prospects: [...prospectsOf.keys()],
    prospectArrEur: [...prospectsOf.values()].reduce((n, x) => n + x, 0),
  };
}

/**
 * « À valider » in the order of the stake (🔥 9): the groups still open first, by stake (to look
 * at, ARR concerned, deadline), then the decided ones; the newest batch first among equals.
 */
function orderedReview(o: Orchestrator): ReviewRecord[] {
  const list = [...o.store.list<ReviewRecord>('v2.review')].reverse();
  const open = (g: ReviewRecord) => g.items.some((i) => !i.validated && !i.rejected);
  const ranked = list.filter(open).map((g) => ({ id: g.id, g, stake: stakeNow(o, g) }));
  return [...ranked.sort(byStake).map((x) => x.g), ...list.filter((g) => !open(g))];
}

/**
 * A group's stake under today's rule (seconde revue, N2: a neutralized instruction is no stake),
 * recomputed from its elements and arrivals at its consolidation's time, so that a group stored
 * before the rule changed is ranked like the others. Null for the proposals of the MCP.
 */
function stakeNow(o: Orchestrator, g: ReviewRecord): ReturnType<typeof stakeOf> | null {
  if (!g.stake) return null;
  const at = (g.batchId ? o.store.get<BatchRecord>('v2.batches', g.batchId)?.at : null) ?? g.since;
  const arrivals = g.arrivalIds
    .map((id) => o.arrival(id))
    .filter((a): a is ArrivalRecord => !!a && a.requestIds.length > 0);
  return stakeOf(g.items, arrivals, at);
}

function reviewRank(o: Orchestrator, id: string): number {
  return Math.max(1, orderedReview(o).findIndex((g) => g.id === id) + 1);
}

export function reviewView(o: Orchestrator): Review {
  const c = new ViewContext(o);
  const s = o.store.state();
  return {
    lastValidationAt: s.lastValidationAt,
    lastValidationBy: s.lastValidationBy,
    groups: orderedReview(o).map((g, i) => reviewGroupView(o, g, c, i + 1)),
  };
}

// ─── Arbitrer: the prioritization on the V2 tickets (💣 1) ──────────────────────────────────────

/** « Ce qui a bougé »: the moves of every consolidation, newest first, with the PO's decision. */
function movesView(o: Orchestrator, c: ViewContext): PriorityMove[] {
  const items = new Map<string, { item: ReviewRecord['items'][number]; groupId: string }>();
  for (const g of o.store.list<ReviewRecord>('v2.review'))
    for (const i of g.items)
      if (i.kind === 'ticket') items.set(`${g.batchId}:${i.ticketId}`, { item: i, groupId: g.id });
  const out: PriorityMove[] = [];
  for (const b of [...o.store.list<BatchRecord>('v2.batches')].reverse())
    for (const [n, m] of b.moves.entries()) {
      const found = items.get(`${b.id}:${m.ticketId}`);
      out.push({
        id: `${b.id}-m-${n + 1}`,
        at: b.at,
        by: 'agent',
        ticketId: m.ticketId,
        title: c.tickets.get(m.ticketId)?.title ?? m.ticketId,
        version: m.version,
        before: {
          horizon: m.before.horizon as Horizon,
          moscow: m.before.moscow as Moscow,
          priority: m.before.priority as Priority | null,
          rank: m.before.rank ?? null,
        },
        after: {
          horizon: m.after.horizon as Horizon,
          moscow: m.after.moscow as Moscow,
          priority: m.after.priority as Priority | null,
          rank: m.after.rank ?? null,
        },
        reason: m.reason,
        pending: found ? !found.item.validated && !found.item.rejected : false,
        rejected: found?.item.rejected ?? false,
        reviewGroupId: found?.groupId ?? null,
      });
    }
  return out;
}

export function prioritiesView(o: Orchestrator): Priorities {
  const c = new ViewContext(o);
  const pending = new Map<string, 'created' | 'updated' | 'moved'>();
  for (const g of o.store.list<ReviewRecord>('v2.review'))
    for (const i of g.items)
      if (i.kind === 'ticket' && !i.validated && !i.rejected)
        pending.set(
          i.ticketId,
          i.action === 'created'
            ? 'created'
            : i.flag === 'Déplacé pour tenir la capacité du cycle'
              ? 'moved'
              : 'updated',
        );
  return buildPriorities({
    roadmap: o.store.roadmap(),
    tickets: [...c.tickets.values()].filter((t) => t.status !== 'dropped'),
    reach: (t) => {
      const reqs = c.requests.filter(
        (r) => t.groupIds.includes(r.groupId) && r.status !== 'rejected',
      );
      return {
        requestCount: reqs.length,
        ...splitAccounts(accountsOfRequests(reqs).map((a) => a.account)),
      };
    },
    pending,
    moves: movesView(o, c),
    lastValidationAt: c.lastValidationAt,
  });
}

// ─── live test, pipeline, dashboard ────────────────────────────────────────────────────────────

export function liveTestView(o: Orchestrator, t: LiveTestState): LiveTest {
  const running = t.state === 'running' || t.state === 'consolidating';
  return {
    id: t.id,
    scenarioId: t.scenarioId,
    scenarioName: t.scenarioName,
    state: t.state,
    size: t.size,
    arrived: t.arrived,
    processed: t.processed,
    startedAt: t.startedAt,
    elapsedMs: Math.max(
      0,
      Math.round((running ? o.host.now() : (t.endedReal ?? o.host.now())) - t.startedReal),
    ),
    playDurationSec: t.playDurationSec,
    tools: t.tools.filter((x): x is LiveTest['tools'][number] =>
      ['support', 'inbox', 'feedback', 'backoffice', 'jalon'].includes(x),
    ),
  };
}

/** The cockpit's stages, since the live test started (or since the last validation). */
export function pipelineEvent(o: Orchestrator): { pipeline: PipelineStage[] } {
  const s = o.store.state();
  const all = o.store.list<ArrivalRecord>('v2.arrivals');
  const arrivals = s.liveTest
    ? all.filter((a) => a.live)
    : all.filter((a) => isAfter(a.source.at, s.lastValidationAt));
  const read = arrivals.filter(
    (a) => (a.phase === 'done' || a.phase === 'enrich' || a.phase === 'link') && a.reading !== null,
  );
  const noise = arrivals.filter((a) => a.outcome === 'noise').length;
  const enriched = arrivals.filter((a) => a.enrichment !== null);
  const refused = new Set(
    o.store
      .requests()
      .filter((r) => r.status === 'rejected')
      .map((r) => r.id),
  );
  const requests = arrivals.reduce(
    (n, a) => n + a.requestIds.filter((id) => !refused.has(id)).length,
    0,
  );
  const groups = new Set(arrivals.flatMap((a) => a.groupIds));
  const newGroups = arrivals.reduce((n, a) => n + a.newGroupIds.length, 0);
  const batchIds = new Set(arrivals.map((a) => a.batchId).filter((x): x is string => !!x));
  const batches = o.store.list<BatchRecord>('v2.batches').filter((b) => batchIds.has(b.id));
  const created = batches.reduce(
    (n, b) => n + b.ticketChanges.filter((t) => t.action === 'created').length,
    0,
  );
  const updated = batches.reduce(
    (n, b) => n + b.ticketChanges.filter((t) => t.action !== 'created').length,
    0,
  );
  const counts = reviewCounts(o);
  const working = arrivals.some((a) => a.phase !== 'done');
  const batching = batches.some((b) => b.phase !== 'done');
  const st = (value: number, active: boolean): PipelineStage['state'] =>
    active ? 'running' : value > 0 ? 'done' : 'pending';
  return {
    pipeline: [
      {
        id: 'arrived',
        label: 'Arrivés',
        value: arrivals.length,
        note: s.liveTest ? `${s.liveTest.arrived} / ${s.liveTest.size} du test` : '',
        state: st(arrivals.length, s.liveTest?.state === 'running'),
      },
      {
        id: 'read',
        label: 'Lus',
        value: read.length,
        note: noise > 0 ? `${noise} sans demande` : '',
        state: st(read.length, working),
      },
      {
        id: 'enriched',
        label: 'Enrichis',
        value: enriched.length,
        note: '',
        state: st(enriched.length, working),
      },
      {
        id: 'requests',
        label: 'Demandes',
        value: requests,
        note: '',
        state: st(requests, working),
      },
      {
        id: 'groups',
        label: 'Groupes',
        value: groups.size,
        note: newGroups > 0 ? `${newGroups} nouveau${newGroups > 1 ? 'x' : ''}` : '',
        state: st(groups.size, batching),
      },
      {
        id: 'tickets',
        label: 'Tickets',
        value: created + updated,
        note:
          // Only what happened (seconde revue, m1: « 0 créé · 5 mis à jour »).
          [
            created > 0 ? `${created} créé${created > 1 ? 's' : ''}` : null,
            updated > 0 ? `${updated} mis à jour` : null,
          ]
            .filter((x): x is string => x !== null)
            .join(' · '),
        state: st(created + updated, batching),
      },
      {
        id: 'review',
        label: 'À valider',
        value: counts.pending,
        note: [
          counts.drafts > 0 ? plural(counts.drafts, 'brouillon') : null,
          counts.autoSent > 0
            ? `${plural(counts.autoSent, 'mail interne envoyé', 'mails internes envoyés')} d’office`
            : null,
        ]
          .filter((x): x is string => x !== null)
          .join(' · '),
        state: st(counts.pending, false),
      },
    ],
  };
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
}

/** What the dashboard is given by `AgentWorld` besides the orchestration. */
export interface DashboardExtras {
  readonly seq: number;
  readonly costs: { dayUsd: number; dayCapUsd: number; weekUsd: number; weekCapUsd: number };
  readonly ledger: readonly LedgerEntry[];
  readonly mode: 'live' | 'replay' | 'hybrid';
  readonly current: Dashboard['current'];
}

export function dashboardView(o: Orchestrator, x: DashboardExtras): Dashboard {
  const s = o.store.state();
  const c = new ViewContext(o);
  const runs = [...o.store.list<Run>('v2.runs')].reverse();
  const arrivals = c.arrivals;
  const counts = reviewCounts(o);
  // A request the PO refused no longer counts (seconde revue, n6).
  const newRequests = c.requests.filter(
    (r) => isAfter(r.createdAt, s.lastValidationAt) && r.status !== 'rejected',
  ).length;
  // Read means a reading: an arrival « pas encore lu » (no recording, no access code) is not (n6).
  const unread = arrivals.filter((a) => a.phase === 'done' && a.reading === null).length;
  const byHour = new Map<number, number>();
  for (const a of arrivals) {
    const h = new Date(ms(a.source.at) + 3_600_000).getUTCHours();
    byHour.set(h, (byHour.get(h) ?? 0) + 1);
  }
  const hours = Array.from({ length: 11 }, (_, i) => i + 8);
  const costByKind = new Map<string, number>();
  const originalByKind = new Map<string, number>();
  for (const r of runs)
    for (const st of r.steps) {
      costByKind.set(st.label, (costByKind.get(st.label) ?? 0) + (st.costUsd ?? 0));
      if (st.model && st.model !== 'code')
        originalByKind.set(
          st.label,
          (originalByKind.get(st.label) ?? 0) + (st.original?.usd ?? st.costUsd ?? 0),
        );
    }
  // Steps in error, from the runs of the feed (🔥 3): never « 0 erreur » with a step in error.
  const errorSteps = runs.flatMap((r) =>
    r.steps.filter((st) => st.status === 'error').map((st) => ({ run: r, step: st })),
  );
  const lastError = errorSteps[0];
  const originals = x.ledger.filter((e) => e.outcome === 'ok' && e.replayed && e.original);
  const weekAgo = ms(`${DEMO_TODAY}T23:59:59+01:00`) - 7 * 86_400_000;
  const channels = new Map<ChannelId, number>();
  for (const r of c.requests)
    if (ms(r.receivedAt) > weekAgo) {
      const ch = channelOf(r.source.kind as SourceKind);
      channels.set(ch, (channels.get(ch) ?? 0) + 1);
    }
  const LABELS: Record<ChannelId, string> = {
    support: 'Support',
    mail: 'Mail',
    inapp: 'In-app',
    nps: 'NPS',
    note: 'Notes CRM',
    social: 'Réseaux',
    form: 'Formulaires',
  };
  const ok = x.ledger.filter((e) => e.outcome === 'ok');
  const models = new Map<string, number>();
  for (const e of ok) models.set(e.model, (models.get(e.model) ?? 0) + 1);
  const input = ok.reduce((n, e) => n + e.tokens.input + e.tokens.cacheRead, 0);
  const cached = ok.reduce((n, e) => n + e.tokens.cacheRead, 0);
  const quotesTotal = arrivals.reduce(
    (n, a) => n + (a.reading ? a.reading.requests.length + a.reading.rejectedQuotes.length : 0),
    0,
  );
  const quotesExact = arrivals.reduce((n, a) => n + (a.reading?.requests.length ?? 0), 0);
  const trend = (v: number) => [0, 0, 0, 0, 0, 0, v];
  return {
    seq: x.seq,
    now: o.worldNow(),
    po: { name: PO.name, firstName: PO.firstName, role: PO.role },
    lastValidationAt: s.lastValidationAt,
    liveTest: s.liveTest ? liveTestView(o, s.liveTest) : null,
    pipeline: pipelineEvent(o).pipeline,
    current: x.current,
    runs: runs.slice(0, 40),
    kpis: {
      read: {
        value: arrivals.filter((a) => a.phase === 'done' && a.reading !== null).length,
        trend: trend(arrivals.length),
        delta: null,
        note: [
          `${arrivals.filter((a) => a.outcome === 'noise').length} sans demande`,
          unread > 0 ? `${unread} pas encore lu${unread > 1 ? 's' : ''}` : null,
        ]
          .filter((x): x is string => x !== null)
          .join(' · '),
      },
      requests: {
        value: newRequests,
        trend: trend(newRequests),
        delta: null,
        note: 'depuis la dernière validation',
      },
      toValidate: {
        value: counts.pending,
        trend: trend(counts.pending),
        delta: null,
        note: [
          plural(counts.drafts, 'brouillon'),
          counts.autoSent > 0 ? `${plural(counts.autoSent, 'envoyé', 'envoyés')} d’office` : null,
        ]
          .filter((x): x is string => x !== null)
          .join(' · '),
      },
      costTodayUsd: {
        value: x.costs.dayUsd,
        trend: trend(x.costs.dayUsd),
        delta: null,
        note: x.mode === 'replay' ? 'réponses rejouées : 0 $' : null,
      },
    },
    charts: {
      throughput: {
        labels: hours.map((h) => `${h} h`),
        values: hours.map((h) => byHour.get(h) ?? 0),
      },
      costByStep: {
        labels: [...costByKind.keys()],
        values: [...costByKind.values()].map((v) => Math.round(v * 1e5) / 1e5),
      },
      originalCostByStep: {
        labels: [...originalByKind.keys()],
        values: [...originalByKind.values()].map((v) => Math.round(v * 1e5) / 1e5),
      },
      arrivalsByChannel: [...channels.entries()].map(([channel, value]) => ({
        channel,
        label: LABELS[channel],
        value,
      })),
    },
    llmops: {
      calls: ok.length,
      replayed: ok.filter((e) => e.replayed).length,
      errors: x.ledger.filter((e) => e.outcome !== 'ok').length,
      models: [...models.entries()].map(([model, calls]) => ({ model, calls })),
      latency: {
        p50Ms: percentile(
          ok.map((e) => e.durationMs),
          50,
        ),
        p95Ms: percentile(
          ok.map((e) => e.durationMs),
          95,
        ),
      },
      cacheRatio: input > 0 ? Math.round((cached / input) * 100) / 100 : 0,
      quotes: { exact: quotesExact, total: quotesTotal },
      injections: arrivals.filter((a) => a.reading?.injection).length,
      original:
        originals.length > 0
          ? {
              calls: originals.length,
              usd:
                Math.round(originals.reduce((n, e) => n + (e.original?.costUsd ?? 0), 0) * 1e6) /
                1e6,
              latency: {
                p50Ms: percentile(
                  originals.map((e) => e.original?.durationMs ?? 0),
                  50,
                ),
                p95Ms: percentile(
                  originals.map((e) => e.original?.durationMs ?? 0),
                  95,
                ),
              },
            }
          : null,
      mode: x.mode,
    },
    triggers: { ...s.triggers, pending: o.waiting().length, nextScheduledAt: nextScheduled(o) },
    costs: x.costs,
    review: counts,
    errors: {
      steps: errorSteps.length,
      runs: runs.filter((r) => r.status === 'error' || r.steps.some((st) => st.status === 'error'))
        .length,
      last: lastError
        ? `${lastError.run.title} · ${lastError.step.label} : ${lastError.step.detail ?? 'erreur'}`
        : null,
    },
    alerts: alertsView(c),
  };
}

/** The alerts for another team (🔥 5): a customer who leaves, signalled to the customer success. */
function alertsView(c: ViewContext): Dashboard['alerts'] {
  return [...c.arrivals]
    .filter((a) => a.alert)
    .sort((a, b) => b.seq - a.seq)
    .map((a) => {
      const e = a.enrichment;
      return {
        id: a.alert?.id ?? `alert-${a.id}`,
        kind: 'churn' as const,
        title: a.alert?.title ?? 'Départ annoncé',
        detail: a.alert?.detail ?? '',
        to: a.alert?.to ?? 'Customer success',
        account: e
          ? accountRef(e.account?.id ?? null, e.account ? null : (e.prospect?.id ?? null))
          : accountRef(a.source.accountId, a.source.prospectId),
        arrivalId: a.id,
        at: a.source.at,
      };
    });
}

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/** The next scheduled consolidation in the world's calendar, or null. */
export function nextScheduled(o: Orchestrator): string | null {
  const { triggers } = o.store.state();
  if (!triggers.schedule.enabled || triggers.schedule.days.length === 0) return null;
  const [hh, mm] = triggers.schedule.time.split(':').map(Number);
  const now = o.worldMs();
  for (let d = 0; d < 8; d++) {
    const day = new Date(now + 3_600_000 + d * 86_400_000);
    const key = DAY_KEYS[day.getUTCDay()];
    if (!key || !triggers.schedule.days.includes(key)) continue;
    const at =
      Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh ?? 8, mm ?? 30) -
      3_600_000;
    if (at > now) return parisIso(at);
  }
  return null;
}

// ─── scenarios ─────────────────────────────────────────────────────────────────────────────────

export function scenariosView(): ScenarioInfo[] {
  return [
    ...scenarios.map((s) => ({
      id: s.id,
      name: s.name,
      size: s.size,
      playDurationSec: s.playDurationSec,
      description: s.description,
      deterministic: true,
      requiresAccess: !RECORDED_SCENARIOS.includes(s.id),
      available: true,
      recorded: RECORDED_SCENARIOS.includes(s.id),
    })),
    {
      id: 'libre',
      name: 'Génération libre',
      size: 5,
      playDurationSec: 60,
      description:
        'Le modèle écrit lui-même cinq arrivées variées à partir des vrais comptes : non déterministe, appels réels (code d’accès), dans les plafonds de la démo.',
      deterministic: false,
      requiresAccess: true,
      available: true,
      recorded: false,
    },
  ];
}

/** A ticket, its texts with French dates (seconde revue, n7). */
export function ticketDetail(o: Orchestrator, id: string): TicketDetail | null {
  const t = ticketDetailRaw(o, id);
  return t === null ? null : frenchDatesDeep(t);
}

/** A request, its texts with French dates (n7). */
export function requestDetail(o: Orchestrator, id: string): RequestDetail | null {
  const r = requestDetailRaw(o, id);
  return r === null ? null : frenchDatesDeep(r);
}

/** A group, its texts with French dates (n7). */
export function groupDetail(o: Orchestrator, id: string): GroupDetail | null {
  const g = groupDetailRaw(o, id);
  return g === null ? null : frenchDatesDeep(g);
}

/** The arrivals, their texts with French dates (n7). */
export function arrivalsView(o: Orchestrator): Arrivals {
  return frenchDatesDeep(arrivalsViewRaw(o));
}

/** A group of « À valider », its texts with French dates (n7): explanation, changes, drafts. */
export function reviewGroupView(
  o: Orchestrator,
  g: ReviewRecord,
  c = new ViewContext(o),
  rank = reviewRank(o, g.id),
): ReviewGroup {
  return frenchDatesDeep(reviewGroupViewRaw(o, g, c, rank));
}
