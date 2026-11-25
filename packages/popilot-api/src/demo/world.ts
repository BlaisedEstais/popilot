/**
 * The demo's world: the state « avant » of `@popilot/world-data` (POpilot's requests, groups,
 * tickets and roadmap; the back-office's accounts; the tools' records, for the sources' texts) and
 * the builders of the contract's views over it. The model is mutable: a live test adds arrivals,
 * requests, a group or a ticket, and changes others; the views are computed again at each read.
 */
import { backoffice } from '@popilot/world-data/backoffice';
import { feedback, formResponseText } from '@popilot/world-data/feedback';
import { inbox } from '@popilot/world-data/inbox';
import {
  popilot,
  shortTermLoad,
  type Group as WdGroup,
  type Request as WdRequest,
  type Ticket as WdTicket,
} from '@popilot/world-data/popilot';
import { support, ticketText } from '@popilot/world-data/support';
import {
  type AccountRef,
  accountUrl,
  type ChannelId,
  channelOf,
  type SourceKind,
  type SourceRef,
  type SourceTool,
  sourceUrl,
} from '../common.ts';
import { buildPriorities } from '../priorities.ts';
import type {
  Arrival,
  Change,
  Enrichment,
  Group,
  GroupDetail,
  Priorities,
  Request,
  RequestDetail,
  Story,
  TicketDetail,
  TicketSummary,
  Tickets,
} from '../views.ts';
import { worldMs } from './clock.ts';

export const DEMO_TODAY = popilot.state.demoToday;
export const LAST_VALIDATION_AT = popilot.state.lastValidationAt;
export const PO = { name: 'Camille Martin', firstName: 'Camille', role: 'Product Owner' };

const staffName = new Map(backoffice.staff.map((e) => [e.id, e.name]));
const accounts = new Map(backoffice.accounts.map((a) => [a.id, a]));
const prospects = new Map(backoffice.prospects.map((p) => [p.id, p]));

/** The account or prospect as the back-office tells it. */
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
      am: a.accountManagerId ? (staffName.get(a.accountManagerId) ?? null) : null,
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

/** The sales owner of a prospect, or the AM of an account (the draft routes to them). */
export function ownerOf(accountId: string | null, prospectId: string | null): string | null {
  if (prospectId) {
    const p = prospects.get(prospectId);
    return p ? (staffName.get(p.salesOwnerId) ?? null) : null;
  }
  const a = accountId ? accounts.get(accountId) : undefined;
  return a?.accountManagerId ? (staffName.get(a.accountManagerId) ?? null) : null;
}

/** A record a request can come from, with what the screens show of it. */
export interface SourceRecord {
  tool: SourceTool;
  kind: SourceKind;
  id: string;
  title: string;
  text: string;
  author: { name: string; email: string | null; role: string | null };
  at: string;
  accountId: string | null;
}

const KIND_LABEL: Record<SourceKind, string> = {
  ticket: 'Ticket',
  email: 'Mail',
  comment: 'Commentaire in-app',
  nps: 'Réponse NPS',
  form: 'Formulaire',
  mention: 'Mention publique',
  note: 'Note commerciale',
};

function firstWords(text: string, n = 9): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  return words.length > n ? `${words.slice(0, n).join(' ')}…` : words.join(' ');
}

function buildSources(): Map<string, SourceRecord> {
  const map = new Map<string, SourceRecord>();
  const put = (r: SourceRecord) => map.set(`${r.kind}:${r.id}`, r);
  for (const t of support.tickets)
    put({
      tool: 'support',
      kind: 'ticket',
      id: t.id,
      title: t.subject,
      text: ticketText(t),
      author: {
        name: t.requester.name ?? t.requester.email ?? 'Inconnu',
        email: t.requester.email,
        role: null,
      },
      at: t.createdAt,
      accountId: t.organization?.accountId ?? null,
    });
  for (const m of inbox.messages)
    put({
      tool: 'inbox',
      kind: 'email',
      id: m.id,
      title: m.subject,
      text: m.body,
      author: { name: m.from.name ?? m.from.email, email: m.from.email, role: null },
      at: m.date,
      accountId: null,
    });
  for (const c of feedback.comments)
    put({
      tool: 'feedback',
      kind: 'comment',
      id: c.id,
      title: firstWords(c.text),
      text: c.text,
      author: { name: c.user.name ?? c.user.email ?? 'Inconnu', email: c.user.email, role: null },
      at: c.createdAt,
      accountId: c.accountId,
    });
  for (const n of feedback.npsResponses)
    put({
      tool: 'feedback',
      kind: 'nps',
      id: n.id,
      title: `NPS ${n.score}/10 · ${firstWords(n.comment, 7)}`,
      text: n.comment,
      author: { name: n.userEmail, email: n.userEmail, role: null },
      at: n.submittedAt,
      accountId: n.accountId,
    });
  for (const f of feedback.formResponses)
    put({
      tool: 'feedback',
      kind: 'form',
      id: f.id,
      title: String(f.answers.title ?? firstWords(formResponseText(f))),
      text: formResponseText(f),
      author: { name: f.user.name ?? f.user.email ?? 'Inconnu', email: f.user.email, role: null },
      at: f.submittedAt,
      accountId: f.accountId,
    });
  for (const m of feedback.mentions)
    put({
      tool: 'feedback',
      kind: 'mention',
      id: m.id,
      title: m.title ?? firstWords(m.text),
      text: m.text,
      author: { name: m.author.name, email: null, role: m.author.headline ?? null },
      at: m.publishedAt,
      accountId: null,
    });
  for (const n of backoffice.notes)
    put({
      tool: 'backoffice',
      kind: 'note',
      id: n.id,
      title: firstWords(n.text),
      text: n.text,
      author: { name: n.authorName, email: null, role: n.authorRole },
      at: n.at,
      accountId: n.accountId,
    });
  return map;
}

/** Every record of the tools in the state « avant », by `kind:id`. */
export const SOURCES = buildSources();

export function sourceRef(
  tool: SourceTool,
  kind: SourceKind,
  id: string,
  via: string | null,
): SourceRef {
  const label =
    kind === 'ticket'
      ? `Ticket #${id}`
      : kind === 'email' && via
        ? `Mail transféré (${via})`
        : `${KIND_LABEL[kind]} ${id}`;
  return { tool, kind, id, via, label, url: sourceUrl(tool, kind, id) };
}

/** The mutable model of a demo world. */
export interface Model {
  requests: WdRequest[];
  groups: WdGroup[];
  tickets: WdTicket[];
  roadmap: typeof popilot.roadmap;
  /** Records added by a live test (their text, for the requests' sources). */
  sources: Map<string, SourceRecord>;
  arrivals: Arrival[];
  /** The agent's pending changes on a ticket (« À valider »), and created/updated marks. */
  ticketChanges: Map<string, { action: 'created' | 'updated'; changes: Change[] }>;
  /** Acceptance criteria the agent added (titles), per ticket. */
  newCriteria: Map<string, Set<string>>;
  ticketHistory: Map<string, { at: string; by: 'agent' | 'po' | 'team'; label: string }[]>;
  lastValidationAt: string;
}

const clone = <T>(value: T): T => structuredClone(value);

export function initialModel(): Model {
  return {
    requests: clone(popilot.requests),
    groups: clone(popilot.groups),
    tickets: clone(popilot.tickets),
    roadmap: clone(popilot.roadmap),
    sources: new Map(),
    arrivals: initialArrivals(),
    ticketChanges: new Map(),
    newCriteria: new Map(),
    ticketHistory: new Map(),
    lastValidationAt: LAST_VALIDATION_AT,
  };
}

export function sourceOf(model: Model, kind: SourceKind, id: string): SourceRecord | undefined {
  return model.sources.get(`${kind}:${id}`) ?? SOURCES.get(`${kind}:${id}`);
}

// ─── Views ─────────────────────────────────────────────────────────────────────────────────────

const isAfter = (a: string, b: string) => worldMs(a) > worldMs(b);

export function requestView(model: Model, r: WdRequest): Request {
  const group = model.groups.find((g) => g.id === r.groupId);
  return {
    id: r.id,
    quote: r.quote,
    statement: r.statement,
    groupId: r.groupId,
    groupTitle: group?.title ?? r.groupId,
    source: sourceRef(r.source.tool as SourceTool, r.source.kind, r.source.id, r.source.via),
    channel: channelOf(r.source.kind),
    expressedAt: r.expressedAt,
    receivedAt: r.receivedAt,
    author: {
      name: r.author.name ?? r.author.email ?? 'Inconnu',
      email: r.author.email ?? null,
      role: null,
    },
    account: accountRef(r.accountId, r.prospectId),
    type: r.type,
    urgency: r.urgency,
    sentiment: r.sentiment,
    signals: r.signals,
    status: r.status,
    ticketIds: group?.ticketIds ?? [],
    isNew: isAfter(r.createdAt, model.lastValidationAt),
  };
}

const byNewest = <T extends { receivedAt: string }>(a: T, b: T) =>
  worldMs(b.receivedAt) - worldMs(a.receivedAt);

export function requestViews(model: Model): Request[] {
  return model.requests.map((r) => requestView(model, r)).sort(byNewest);
}

/** What the enrichment finds for a request: the account, its usage, its logs, what exists. */
export function enrichment(model: Model, r: WdRequest): Enrichment {
  const account = accountRef(r.accountId, r.prospectId);
  const facts: { label: string; value: string }[] = [];
  const usage: { label: string; value: string }[] = [];
  const logs: { at: string; text: string }[] = [];
  const a = r.accountId ? accounts.get(r.accountId) : undefined;
  const p = r.prospectId ? prospects.get(r.prospectId) : undefined;
  if (a) {
    facts.push({ label: 'Plan', value: `${planLabel(a.plan)} · ${a.seats} sièges` });
    facts.push({
      label: 'Suivi',
      value: a.accountManagerId ? `AM : ${staffName.get(a.accountManagerId)}` : 'Self-serve',
    });
    facts.push({ label: 'Santé', value: `${a.health.score}/100 · ${a.health.reasons[0] ?? '—'}` });
    facts.push({ label: 'Renouvellement', value: frenchDate(a.renewalDate) });
    const group = model.groups.find((g) => g.id === r.groupId);
    const area = group?.area ?? '';
    for (const [feature, value] of Object.entries(a.featureUsage30d)) {
      if (area.includes(feature) || (feature === 'gantt' && area === 'gantt'))
        usage.push({ label: featureLabel(feature), value: `${value} % des utilisateurs actifs` });
    }
    if (usage.length === 0) {
      const top = Object.entries(a.featureUsage30d)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 2);
      for (const [feature, value] of top)
        usage.push({ label: featureLabel(feature), value: `${value} % des utilisateurs actifs` });
    }
    for (const l of backoffice.logs.filter((x) => x.accountId === a.id).slice(-3))
      logs.push({ at: l.at, text: l.message });
  }
  if (p) {
    facts.push({ label: 'Prospect', value: `${p.seats} sièges · ${p.stage}` });
    facts.push({ label: 'Décision', value: frenchDate(p.decisionDate) });
    facts.push({ label: 'Commercial', value: staffName.get(p.salesOwnerId) ?? '—' });
    if (p.blockers.length) facts.push({ label: 'Bloquants', value: p.blockers.join(' ; ') });
  }
  const group = model.groups.find((g) => g.id === r.groupId);
  const existing = (group?.ticketIds ?? []).map((id) => ({
    label: `${id} · ${model.tickets.find((t) => t.id === id)?.title ?? ''}`,
    url: `popilot.app/tickets/${id}`,
  }));
  for (const d of popilot.docs.filter((x) => group && x.area === group.area).slice(0, 1))
    existing.push({
      label: `Doc produit : ${d.title}`,
      url: `popilot.app/tickets/${group?.ticketIds[0] ?? ''}`,
    });
  return { account, facts, usage, logs, existing };
}

export function requestDetail(model: Model, id: string): RequestDetail | null {
  const r = model.requests.find((x) => x.id === id);
  if (!r) return null;
  const view = requestView(model, r);
  const src = sourceOf(model, r.source.kind, r.source.id);
  return {
    ...view,
    sourceText: src?.text ?? r.quote,
    enrichment: enrichment(model, r),
    siblings: model.requests
      .filter((x) => x.groupId === r.groupId && x.id !== r.id)
      .map((x) => requestView(model, x))
      .sort(byNewest)
      .slice(0, 6),
  };
}

const WEEK_MS = 7 * 86_400_000;
const END_OF_TODAY = worldMs(`${DEMO_TODAY}T23:59:59+01:00`);

export function groupView(model: Model, g: WdGroup): Group {
  const reqs = model.requests.filter((r) => r.groupId === g.id);
  const keys = new Map<string, AccountRef>();
  for (const r of reqs) {
    const ref = accountRef(r.accountId, r.prospectId);
    if (ref) keys.set(ref.id, ref);
  }
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const end = END_OF_TODAY - (7 - i) * WEEK_MS;
    return reqs.filter((r) => {
      const t = worldMs(r.receivedAt);
      return t > end - WEEK_MS && t <= end;
    }).length;
  });
  const last = weekly[7] ?? 0;
  const prev = weekly.slice(5, 7).reduce((s, v) => s + v, 0);
  const trend =
    reqs.length >= 3 && last * 2 >= reqs.length
      ? 'emerging'
      : last > (weekly[6] ?? 0) && last >= 2
        ? 'rising'
        : last === 0 && prev === 0 && reqs.length > 0
          ? 'falling'
          : 'stable';
  const channels = new Map<ChannelId, number>();
  for (const r of reqs) {
    const c = channelOf(r.source.kind);
    channels.set(c, (channels.get(c) ?? 0) + 1);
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
    newRequestCount: reqs.filter((r) => isAfter(r.createdAt, model.lastValidationAt)).length,
    ...splitAccounts([...keys.values()]),
    enterpriseCount: [...keys.values()].filter((a) => a.plan === 'enterprise').length,
    weekly,
    trend,
    channels: [...channels].map(([channel, count]) => ({ channel, count })),
    tickets: g.ticketIds.map((id) => {
      const t = model.tickets.find((x) => x.id === id);
      return {
        id,
        title: t?.title ?? id,
        moscow: t?.moscow ?? null,
        priority: t?.priority ?? null,
      };
    }),
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
    isNew: isAfter(g.createdAt, model.lastValidationAt),
  };
}

function accountsOf(model: Model, reqs: WdRequest[]) {
  const map = new Map<string, { account: AccountRef; requestCount: number; lastAt: string }>();
  for (const r of reqs) {
    const ref = accountRef(r.accountId, r.prospectId);
    if (!ref) continue;
    const entry = map.get(ref.id);
    if (entry) {
      entry.requestCount += 1;
      if (isAfter(r.receivedAt, entry.lastAt)) entry.lastAt = r.receivedAt;
    } else map.set(ref.id, { account: ref, requestCount: 1, lastAt: r.receivedAt });
  }
  void model;
  return [...map.values()].sort((a, b) => b.account.arrEur - a.account.arrEur);
}

/** Customers and their ARR; prospects apart, with their potential ARR (one definition, 🔥 4). */
export function splitAccounts(list: readonly AccountRef[]) {
  const customers = list.filter((a) => !a.prospect);
  const prospects = list.filter((a) => a.prospect);
  return {
    accountCount: customers.length,
    arrEur: customers.reduce((s, a) => s + a.arrEur, 0),
    prospectCount: prospects.length,
    prospectArrEur: prospects.reduce((s, a) => s + a.arrEur, 0),
  };
}

/** The Priorisation screen on the demo's tickets and roadmap (`buildPriorities`). */
export function demoPriorities(model: Model): Priorities {
  return buildPriorities({
    roadmap: model.roadmap,
    tickets: model.tickets,
    reach: (t) => {
      const reqs = model.requests.filter((r) => t.groupIds.includes(r.groupId));
      return {
        requestCount: reqs.length,
        ...splitAccounts(accountsOf(model, reqs).map((a) => a.account)),
      };
    },
    pending: new Map([...model.ticketChanges.entries()].map(([id, c]) => [id, c.action] as const)),
    moves: [],
    lastValidationAt: model.lastValidationAt,
  });
}

export function groupViews(model: Model): Group[] {
  return model.groups
    .map((g) => groupView(model, g))
    .sort(
      (a, b) =>
        Number(b.isNew) - Number(a.isNew) ||
        b.newRequestCount - a.newRequestCount ||
        worldMs(b.updatedAt) - worldMs(a.updatedAt),
    );
}

export function groupDetail(model: Model, id: string): GroupDetail | null {
  const g = model.groups.find((x) => x.id === id);
  if (!g) return null;
  const reqs = model.requests.filter((r) => r.groupId === id);
  return {
    ...groupView(model, g),
    requests: reqs.map((r) => requestView(model, r)).sort(byNewest),
    accounts: accountsOf(model, reqs),
    note: g.note,
  };
}

// ─── Tickets ───────────────────────────────────────────────────────────────────────────────────

function rankOf(model: Model, ticketId: string) {
  return model.roadmap.entries.find((e) => e.ticketId === ticketId) ?? null;
}

export function ticketSummary(model: Model, t: WdTicket): TicketSummary {
  const reqs = model.requests.filter((r) => t.groupIds.includes(r.groupId));
  const accs = accountsOf(model, reqs);
  const entry = rankOf(model, t.id);
  const change = model.ticketChanges.get(t.id);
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
    rank: entry && entry.horizon === t.horizon ? entry.rank : null,
    storyPoints: t.storyPoints,
    costEstimateUsd: t.costEstimateUSD,
    groupIds: t.groupIds,
    requestCount: reqs.length,
    ...splitAccounts(accs.map((a) => a.account)),
    hasStory: t.story !== null,
    origin: t.origin,
    updatedAt: t.updatedAt.length === 10 ? `${t.updatedAt}T09:00:00+01:00` : t.updatedAt,
    change: change?.action ?? null,
  };
}

const HORIZON_ORDER = { short: 0, medium: 1, long: 2 } as const;

export function ticketsView(model: Model): Tickets {
  const items = model.tickets
    .filter((t) => t.status !== 'merged' && t.status !== 'dropped')
    .map((t) => ticketSummary(model, t))
    .sort(
      (a, b) =>
        (a.horizon ? HORIZON_ORDER[a.horizon] : 3) - (b.horizon ? HORIZON_ORDER[b.horizon] : 3) ||
        (a.rank ?? 999) - (b.rank ?? 999) ||
        (b.priority ?? 0) - (a.priority ?? 0) ||
        a.id.localeCompare(b.id),
    );
  const short = model.roadmap.horizons.find((h) => h.id === 'short');
  return {
    items,
    cycle: {
      label: short?.label ?? 'Court terme',
      period: short?.period ?? '',
      capacityPoints: short?.capacityPoints ?? 0,
      load: shortTermLoad(model.roadmap),
    },
  };
}

function storyView(model: Model, t: WdTicket): Story | null {
  if (!t.story) return null;
  const added = model.newCriteria.get(t.id);
  return {
    asA: t.story.asA,
    iWant: t.story.iWant,
    soThat: t.story.soThat,
    context: t.story.context,
    evidence: t.story.evidence,
    acceptanceCriteria: t.story.acceptanceCriteria.map((c) => ({
      ...c,
      isNew: added?.has(c.title) ?? false,
    })),
    rules: t.story.rules,
    edgeCases: t.story.edgeCases,
    outOfScope: t.story.outOfScope,
    dependencies: t.story.dependencies,
    openQuestions: t.story.openQuestions,
    estimation: t.story.estimation,
    invest: t.story.invest,
    definitionOfReady: t.story.definitionOfReady,
  };
}

export function ticketDetail(model: Model, id: string): TicketDetail | null {
  const t = model.tickets.find((x) => x.id === id);
  if (!t) return null;
  const reqs = model.requests.filter((r) => t.groupIds.includes(r.groupId));
  const day = (d: string) => (d.length === 10 ? `${d}T09:00:00+01:00` : d);
  const history = [
    { at: day(t.createdAt), by: t.origin === 'popilot' ? 'agent' : 'team', label: 'Créé' } as const,
    ...(t.updatedAt !== t.createdAt
      ? [{ at: day(t.updatedAt), by: 'agent' as const, label: 'Mis à jour, validé par Camille' }]
      : []),
    ...(model.ticketHistory.get(t.id) ?? []),
  ].sort((a, b) => worldMs(b.at) - worldMs(a.at));
  return {
    ...ticketSummary(model, t),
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
    story: storyView(model, t),
    technical: t.story ? [...t.story.dependencies] : [],
    groups: t.groupIds.map((gid) => ({
      id: gid,
      title: model.groups.find((g) => g.id === gid)?.title ?? gid,
    })),
    accounts: accountsOf(model, reqs),
    evidence: reqs
      .map((r) => requestView(model, r))
      .sort(byNewest)
      .slice(0, 12),
    dependsOn: t.dependsOn,
    costActualUsd: t.costActualUSD,
    labels: t.labels,
    history,
    pendingChanges: model.ticketChanges.get(t.id)?.changes ?? [],
  };
}

// ─── Arrivals of the state « avant » (the last 7 days) ─────────────────────────────────────────

function initialArrivals(): Arrival[] {
  const since = worldMs(`${DEMO_TODAY}T00:00:00+01:00`) - 7 * 86_400_000;
  const bySource = new Map<string, WdRequest[]>();
  for (const r of popilot.requests) {
    if (worldMs(r.receivedAt) < since) continue;
    const key = `${r.source.kind}:${r.source.id}`;
    bySource.set(key, [...(bySource.get(key) ?? []), r]);
  }
  const used = new Set<string>();
  for (const r of popilot.requests) {
    used.add(`email:${r.source.id}`);
    if (r.source.via) used.add(`email:${r.source.via}`);
  }
  const items: Arrival[] = [];
  for (const [key, reqs] of bySource) {
    const first = reqs[0];
    if (!first) continue;
    const src = SOURCES.get(key);
    const viaSrc = first.source.via ? SOURCES.get(`email:${first.source.via}`) : undefined;
    const groups = [...new Set(reqs.map((r) => r.groupId))].map((gid) => ({
      id: gid,
      title: popilot.groups.find((g) => g.id === gid)?.title ?? gid,
      isNew: false,
    }));
    items.push({
      id: `arr-${first.source.kind}-${first.source.id}`,
      seq: 0,
      receivedAt: first.receivedAt,
      channel: channelOf(first.source.kind),
      source: sourceRef(
        first.source.tool as SourceTool,
        first.source.kind,
        first.source.id,
        first.source.via,
      ),
      title: viaSrc?.title ?? src?.title ?? first.statement,
      author: viaSrc?.author ?? {
        name: first.author.name ?? first.author.email ?? 'Inconnu',
        email: first.author.email ?? null,
        role: null,
      },
      account: accountRef(first.accountId, first.prospectId),
      text: [viaSrc?.text, src?.text].filter(Boolean).join('\n\n— Message d’origine —\n\n'),
      outcome: reqs.some((r) => r.status === 'to_clarify') ? 'clarify' : 'requests',
      noiseReason: null,
      alertId: null,
      requestIds: reqs.map((r) => r.id),
      groups,
      injection: reqs.some((r) => r.signals.includes('injection')),
      isNew: false,
      live: false,
      runId: null,
    });
  }
  // The inbox's noise of the week: messages that carry no request (newsletter, invoice…).
  for (const m of inbox.messages) {
    if (worldMs(m.date) < since || used.has(`email:${m.id}`) || m.deliveredVia === 'attached')
      continue;
    items.push({
      id: `arr-email-${m.id}`,
      seq: 0,
      receivedAt: m.date,
      channel: 'mail',
      source: sourceRef('inbox', 'email', m.id, null),
      title: m.subject,
      author: { name: m.from.name ?? m.from.email, email: m.from.email, role: null },
      account: null,
      text: m.body,
      outcome: 'noise',
      noiseReason: noiseReason(m),
      alertId: null,
      requestIds: [],
      groups: [],
      injection: false,
      isNew: false,
      live: false,
      runId: null,
    });
  }
  return items
    .sort((a, b) => worldMs(a.receivedAt) - worldMs(b.receivedAt))
    .map((a, i) => ({ ...a, seq: i + 1 }))
    .reverse();
}

function noiseReason(m: (typeof inbox.messages)[number]): string {
  if (m.listUnsubscribe) return 'Lettre d’information';
  if (/facture/i.test(m.subject)) return 'Facture';
  if (m.labels.some((l) => l === 'equipe@' || l === 'produit-tech@')) return 'Message interne';
  if (m.autoSubmitted) return 'Réponse automatique';
  if (/^merci/i.test(m.subject)) return 'Remerciement';
  return 'Sans demande produit';
}

// ─── Labels ────────────────────────────────────────────────────────────────────────────────────

export function planLabel(plan: string): string {
  return { free: 'Free', pro: 'Pro', business: 'Business', enterprise: 'Enterprise' }[plan] ?? plan;
}

const FEATURE: Record<string, string> = {
  kanban: 'Kanban',
  liste: 'Liste',
  gantt: 'Gantt',
  temps: 'Temps',
  charge: 'Charge',
  rapports: 'Rapports',
  mobile: 'Appli mobile',
  invites: 'Invités',
  slack: 'Slack',
  import: 'Import',
  api: 'API',
  ia: 'Fonctions IA',
};

function featureLabel(feature: string): string {
  return FEATURE[feature] ?? feature;
}

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export function frenchDate(iso: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}
