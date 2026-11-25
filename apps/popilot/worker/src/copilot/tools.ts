/**
 * The tools of the V2 copilot: eleven readings of POpilot's world (requests, groups, tickets,
 * priorities and roadmap, arrivals, the Back-office's accounts, « À valider »), on one snapshot per
 * answer (`snapshot.ts`), through the same views as the screens. None writes. Their inputs and the
 * sentence that says a call are the contract's (`@popilot/popilot-api`, `copilot.ts`); here, what
 * the model reads of each tool and what each returns.
 *
 * What a tool returns is written for the model and for the code's checks: a `summary` first (the
 * screen shows it too), figures computed by the code (counts, ARR of the customers and potential
 * ARR of the prospects apart, points, Claude cost), the references the answer may cite, and the
 * customers' words wrapped as untrusted data (`<feedback id="D-0127">…</feedback>`). Bounded: the
 * model reads every result again at each next step.
 */
import { modelText } from '@popilot/api/tools/index.ts';
import { fold, hasAllWords, searchWords, wordsOf } from '@popilot/core/tools/context.ts';
import { ToolInputError } from '@popilot/core/tools/errors.ts';
import {
  type AccountRef,
  COPILOT_INPUTS,
  COPILOT_TOOL_NAMES,
  type CopilotInput,
  type CopilotToolName,
  HEALTH_WORDS,
  HORIZON_WORDS,
  MOSCOW_WORDS,
  PLAN_WORDS,
  REQUEST_TYPE_LABEL,
  type Request,
  SIGNAL_LABEL,
  sourceRefOf,
} from '@popilot/popilot-api';
import { backoffice } from '@popilot/world-data/backoffice';
import { tool as aiTool, type ToolSet } from 'ai';
import {
  DEMO_TODAY,
  dayMonth,
  dollars,
  euros,
  kEuros,
  PRIORITY_LABELS,
  plural,
  shortDate,
  staffName,
} from '../orchestration/product.ts';
import {
  arrivalView,
  groupDetail,
  groupView,
  requestDetail,
  ticketDetail,
  ticketsView,
} from '../orchestration/views.ts';
import { type CopilotSnapshot, ORGS, type Org } from './snapshot.ts';

// ─── words and small pieces ────────────────────────────────────────────────────────────────────

const URGENCY_RANK = { low: 0, medium: 1, high: 2, critical: 3 } as const;
const URGENCY_WORDS = { low: 'faible', medium: 'moyenne', high: 'haute', critical: 'critique' };
const TREND_WORDS: Record<string, string> = {
  emerging: 'émergent',
  rising: 'en hausse',
  stable: 'stable',
  falling: 'en baisse',
};
const KIND_WORDS: Record<string, string> = {
  bug: 'bug',
  feature: 'fonction',
  improvement: 'amélioration',
  to_clarify: 'à préciser',
  tech_debt: 'dette technique',
};
const STATUS_WORDS: Record<string, string> = {
  idea: 'idée',
  ready: 'prêt',
  in_progress: 'en cours',
  done: 'livré',
  merged: 'fusionné',
  dropped: 'abandonné',
};
const OUTCOME_WORDS: Record<string, string> = {
  requests: 'demandes créées',
  clarify: 'demande à préciser',
  noise: 'sans demande',
  churn: 'résiliation signalée au customer success',
  pending: 'pas encore lu',
  reading: 'en cours de lecture',
  error: 'erreur de lecture',
};
const DRAFT_MODE_WORDS: Record<string, string> = {
  colleague: 'au collègue qui a transmis',
  am: 'à l’AM, avec une réponse à adapter',
  support: 'à la responsable du support',
  customer: 'au client',
  question: 'au client, une question ouverte',
  public: 'réponse publique, à valider par le marketing',
};

const horizonWord = (h: string | null) =>
  h ? (HORIZON_WORDS[h as keyof typeof HORIZON_WORDS] ?? h) : null;
const moscowWord = (m: string | null) =>
  m ? (MOSCOW_WORDS[m as keyof typeof MOSCOW_WORDS] ?? m) : null;
const priorityWord = (p: number | null) => (p === null ? null : (PRIORITY_LABELS[p] ?? String(p)));
const signalWords = (signals: readonly string[]) =>
  signals.map((s) => SIGNAL_LABEL[s as keyof typeof SIGNAL_LABEL]?.replace(/^une? /, '') ?? s);

/** A customer's text, for the model as untrusted data (`<feedback id="…">`). */
function customerText(id: string, text: string, max = 600) {
  return { untrusted: true as const, feedbackId: id, text: cut(text, max) };
}

/** A text cut at a word boundary (still an exact prefix of the original: a quote taken in it holds). */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const at = text.lastIndexOf(' ', max);
  return text.slice(0, at > max * 0.6 ? at : max);
}

/** « Néréis Ingénierie (Enterprise, 153 600 € d’ARR, AM Sarah Benali) ». */
function orgLine(a: AccountRef | null, fallback: string): string {
  if (!a) return `${fallback} (aucun compte retrouvé)`;
  if (a.prospect)
    return `${a.name} (prospect ${PLAN_WORDS[a.plan]}, ${euros(a.arrEur)} potentiels)`;
  const am = a.am ? `, AM ${a.am}` : ', self-serve';
  return `${a.name} (${PLAN_WORDS[a.plan]}, ${euros(a.arrEur)} d’ARR${am})`;
}

/** The customers and the prospects behind requests, each counted once (one definition, 🔥 4). */
function reach(requests: readonly Request[]) {
  const customers = new Map<string, AccountRef>();
  const prospects = new Map<string, AccountRef>();
  for (const r of requests) {
    if (!r.account) continue;
    (r.account.prospect ? prospects : customers).set(r.account.id, r.account);
  }
  const arrEur = [...customers.values()].reduce((n, a) => n + a.arrEur, 0);
  const potentialArrEur = [...prospects.values()].reduce((n, a) => n + a.arrEur, 0);
  return {
    customers: customers.size,
    arrEur,
    prospects: prospects.size,
    potentialArrEur,
    phrase: accountsWords(customers.size, arrEur, prospects.size, potentialArrEur),
    list: [...customers.values(), ...prospects.values()],
  };
}

/** « 2 clients (174 k€ d’ARR) + 3 prospects (333 k€ potentiels) ». */
function accountsWords(customers: number, arr: number, prospects: number, potential: number) {
  const parts: string[] = [];
  if (customers > 0) parts.push(`${plural(customers, 'client')} (${kEuros(arr)} d’ARR)`);
  if (prospects > 0)
    parts.push(`${plural(prospects, 'prospect')} (${kEuros(potential)} potentiels)`);
  return parts.length > 0 ? parts.join(' + ') : 'aucun compte retrouvé';
}

/** A request, as the model reads it in a list. */
function requestLine(r: Request, quoteMax = 240) {
  return {
    id: r.id,
    quote: customerText(r.id, r.quote, quoteMax),
    statement: r.statement,
    group: `${r.groupId} ${r.groupTitle}`,
    from: orgLine(r.account, r.author.name),
    accountId: r.account?.id ?? null,
    source: sourceRefOf(r.source.kind, r.source.id, r.source.via),
    channel: r.source.label,
    receivedAt: dayMonth(r.receivedAt),
    type: REQUEST_TYPE_LABEL[r.type],
    urgency: URGENCY_WORDS[r.urgency],
    signals: r.signals.length > 0 ? signalWords(r.signals) : null,
    isNew: r.isNew || null,
    status: r.status === 'linked' ? null : r.status === 'to_clarify' ? 'à préciser' : 'refusée',
  };
}

/** An organisation found by its name or its id; an error that lists the candidates otherwise. */
function findOrg(query: string): Org {
  const q = query.trim();
  const byId = ORGS.find((o) => o.id.toLowerCase() === q.toLowerCase());
  if (byId) return byId;
  const folded = fold(q);
  const exact = ORGS.filter((o) => fold(o.name) === folded);
  if (exact.length === 1 && exact[0]) return exact[0];
  const words = searchWords(q);
  const found = ORGS.filter((o) => words.length > 0 && hasAllWords(wordsOf(o.name), words));
  if (found.length === 1 && found[0]) return found[0];
  if (found.length > 1)
    throw new ToolInputError(
      `« ${q} » désigne plusieurs organisations : ${found
        .slice(0, 6)
        .map((o) => `${o.name} (${o.id})`)
        .join(', ')}. Précisez.`,
    );
  throw new ToolInputError(
    `Aucun compte ni prospect du Back-office ne s’appelle « ${q} ». list_accounts donne les noms et les identifiants (ACC-001, PRO-01).`,
  );
}

/** A group by its id or words of its title. */
function findGroup(s: CopilotSnapshot, query: string): string {
  const q = query.trim().toUpperCase();
  if (s.c.groups.has(q)) return q;
  const words = searchWords(query);
  const found = [...s.c.groups.values()].filter(
    (g) => words.length > 0 && hasAllWords(wordsOf(`${g.title} ${g.description}`), words),
  );
  if (found.length === 1 && found[0]) return found[0].id;
  if (found.length > 1)
    throw new ToolInputError(
      `« ${query} » correspond à plusieurs groupes : ${found
        .slice(0, 6)
        .map((g) => `${g.id} ${g.title}`)
        .join(' ; ')}. Donnez l’identifiant.`,
    );
  throw new ToolInputError(
    `Groupe inconnu : « ${query} ». Les identifiants G-… sont donnés par list_groups et search_requests.`,
  );
}

/** A ticket by its id or words of its title. */
function findTicket(s: CopilotSnapshot, query: string): string {
  const q = query.trim().toUpperCase();
  if (s.c.tickets.has(q)) return q;
  const words = searchWords(query);
  const found = [...s.c.tickets.values()].filter(
    (t) =>
      t.status !== 'dropped' &&
      t.status !== 'merged' &&
      words.length > 0 &&
      hasAllWords(wordsOf(`${t.title} ${t.summary}`), words),
  );
  if (found.length === 1 && found[0]) return found[0].id;
  if (found.length > 1)
    throw new ToolInputError(
      `« ${query} » correspond à plusieurs tickets : ${found
        .slice(0, 6)
        .map((t) => `${t.id} ${t.title}`)
        .join(' ; ')}. Donnez l’identifiant.`,
    );
  throw new ToolInputError(
    `Ticket inconnu : « ${query} ». Les identifiants JAL-… sont donnés par list_tickets et read_priorities.`,
  );
}

const clamp = (n: number | undefined, fallback: number, max: number) =>
  Math.min(max, Math.max(1, n ?? fallback));

const END_OF_TODAY = Date.parse(`${DEMO_TODAY}T23:59:59+01:00`);

// ─── the tools ─────────────────────────────────────────────────────────────────────────────────

function searchRequests(s: CopilotSnapshot, i: CopilotInput<'search_requests'>) {
  let list = s.requests().filter((r) => r.status !== 'rejected');
  if (i.groupId) {
    const id = findGroup(s, i.groupId);
    list = list.filter((r) => r.groupId === id);
  }
  if (i.ticketId) {
    const t = s.c.tickets.get(findTicket(s, i.ticketId));
    list = list.filter((r) => t?.groupIds.includes(r.groupId));
  }
  let org: Org | null = null;
  if (i.account) {
    org = findOrg(i.account);
    list = list.filter((r) => r.account?.id === org?.id);
  }
  if (i.text) {
    const words = searchWords(i.text);
    list = list.filter((r) =>
      hasAllWords(
        wordsOf(`${r.quote} ${r.statement} ${r.groupTitle} ${r.account?.name ?? ''}`),
        words,
      ),
    );
  }
  if (i.signals?.length) list = list.filter((r) => r.signals.some((x) => i.signals?.includes(x)));
  if (i.types?.length) list = list.filter((r) => i.types?.includes(r.type));
  if (i.channels?.length) list = list.filter((r) => i.channels?.includes(r.channel));
  if (i.plans?.length) list = list.filter((r) => r.account && i.plans?.includes(r.account.plan));
  if (i.minUrgency) {
    const min = URGENCY_RANK[i.minUrgency];
    list = list.filter((r) => URGENCY_RANK[r.urgency] >= min);
  }
  if (i.newOnly) list = list.filter((r) => r.isNew);
  if (i.lastDays) {
    const from = END_OF_TODAY - i.lastDays * 86_400_000;
    list = list.filter((r) => Date.parse(r.receivedAt) > from);
  }
  const r = reach(list);
  const byGroup = new Map<string, { id: string; title: string; requests: number }>();
  for (const x of list) {
    const g = byGroup.get(x.groupId) ?? { id: x.groupId, title: x.groupTitle, requests: 0 };
    g.requests++;
    byGroup.set(x.groupId, g);
  }
  const byAccount = new Map<string, { account: AccountRef; ids: string[] }>();
  for (const x of list) {
    if (!x.account) continue;
    const a = byAccount.get(x.account.id) ?? { account: x.account, ids: [] };
    a.ids.push(x.id);
    byAccount.set(x.account.id, a);
  }
  const accounts = [...byAccount.values()]
    .sort(
      (a, b) =>
        Number(a.account.prospect) - Number(b.account.prospect) ||
        b.account.arrEur - a.account.arrEur,
    )
    .slice(0, 8)
    .map((a) => ({
      id: a.account.id,
      name: a.account.name,
      what: orgLine(a.account, a.account.name),
      health: a.account.health,
      renewal: a.account.renewalDate ? dayMonthYear(a.account.renewalDate) : null,
      requests: a.ids.length,
      requestIds: a.ids.slice(0, 4),
    }));
  const groups = [...byGroup.values()].sort((a, b) => b.requests - a.requests).slice(0, 8);
  const n = clamp(i.limit, 8, 12);
  return {
    summary: `${plural(list.length, 'demande')} · ${r.phrase} · ${plural(groups.length, 'groupe')}`,
    total: list.length,
    customers: { count: r.customers, arrEur: r.arrEur },
    prospects: { count: r.prospects, potentialArrEur: r.potentialArrEur },
    groups,
    accounts,
    shown: Math.min(n, list.length),
    requests: list.slice(0, n).map((x) => requestLine(x)),
  };
}

function dayMonthYear(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

function listGroups(s: CopilotSnapshot, i: CopilotInput<'list_groups'>) {
  let list = [...s.c.groups.values()].map((g) => groupView(s.c, g));
  if (i.text) {
    const words = searchWords(i.text);
    list = list.filter((g) => hasAllWords(wordsOf(`${g.title} ${g.description}`), words));
  }
  if (i.kind) list = list.filter((g) => g.kind === i.kind);
  if (i.area) list = list.filter((g) => g.area === i.area);
  if (i.trend) list = list.filter((g) => g.trend === i.trend);
  if (i.newOnly) list = list.filter((g) => g.newRequestCount > 0);
  const sort = i.sort ?? 'requests';
  list.sort((a, b) =>
    sort === 'arr'
      ? b.arrEur - a.arrEur
      : sort === 'new'
        ? b.newRequestCount - a.newRequestCount || b.requestCount - a.requestCount
        : sort === 'recent'
          ? Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
          : b.requestCount - a.requestCount || b.arrEur - a.arrEur,
  );
  const n = clamp(i.limit, 12, 25);
  return {
    summary: `${plural(list.length, 'groupe')}${i.newOnly ? ' avec des demandes nouvelles' : ''}`,
    total: list.length,
    groups: list.slice(0, n).map((g) => ({
      id: g.id,
      title: g.title,
      kind: KIND_WORDS[g.kind] ?? g.kind,
      status: g.status === 'watching' ? 'en observation, sans ticket' : null,
      requests: g.requestCount,
      newRequests: g.newRequestCount || null,
      accounts: accountsWords(g.accountCount, g.arrEur, g.prospectCount, g.prospectArrEur),
      customers: { count: g.accountCount, arrEur: g.arrEur },
      prospects: { count: g.prospectCount, potentialArrEur: g.prospectArrEur },
      enterprise: g.enterpriseCount || null,
      trend: TREND_WORDS[g.trend] ?? g.trend,
      tickets: g.tickets.map((t) => `${t.id} ${t.title}`),
      needsClarification: g.needsClarification || null,
      isNew: g.isNew || null,
    })),
  };
}

function readGroup(s: CopilotSnapshot, i: CopilotInput<'read_group'>) {
  const id = findGroup(s, i.id);
  const g = groupDetail(s.o, id);
  if (!g) throw new ToolInputError(`Groupe inconnu : ${id}.`);
  const live = g.requests.filter((r) => r.status !== 'rejected');
  return {
    summary: `${g.id} · ${plural(g.requestCount, 'demande')} · ${accountsWords(g.accountCount, g.arrEur, g.prospectCount, g.prospectArrEur)}`,
    id: g.id,
    title: g.title,
    description: g.description,
    kind: KIND_WORDS[g.kind] ?? g.kind,
    status:
      g.status === 'watching'
        ? 'en observation, sans ticket'
        : g.status === 'closed'
          ? 'fermé'
          : null,
    trend: TREND_WORDS[g.trend] ?? g.trend,
    requests: g.requestCount,
    newRequests: g.newRequestCount,
    customers: { count: g.accountCount, arrEur: g.arrEur },
    prospects: { count: g.prospectCount, potentialArrEur: g.prospectArrEur },
    enterprise: g.enterpriseCount,
    note: g.note,
    tickets: g.tickets.map((t) => {
      const full = s.c.tickets.get(t.id);
      return {
        id: t.id,
        title: t.title,
        priority: priorityWord(t.priority),
        moscow: moscowWord(t.moscow),
        horizon: horizonWord(full?.horizon ?? null),
        rank: s.c.rankOf(t.id),
        status: full ? STATUS_WORDS[full.status] : null,
      };
    }),
    accounts: g.accounts.slice(0, 10).map((a) => ({
      id: a.account.id,
      what: orgLine(a.account, a.account.name),
      health: a.account.health,
      renewal: a.account.renewalDate ? dayMonthYear(a.account.renewalDate) : null,
      requests: a.requestCount,
    })),
    shownRequests: Math.min(8, live.length),
    latestRequests: live.slice(0, 8).map((r) => requestLine(r, 200)),
  };
}

function readRequest(s: CopilotSnapshot, i: CopilotInput<'read_request'>) {
  const id = i.id.trim().toUpperCase();
  const r = requestDetail(s.o, id);
  if (!r)
    throw new ToolInputError(
      `Demande inconnue : « ${i.id} ». Les identifiants D-… sont donnés par search_requests et read_group.`,
    );
  return {
    summary: `${r.id} · ${r.source.label} · ${r.account?.name ?? r.author.name}`,
    ...requestLine(r, 1_000),
    author: r.author.name,
    expressedAt: dayMonth(r.expressedAt),
    sourceText: customerText(
      sourceRefOf(r.source.kind, r.source.id, r.source.via),
      r.sourceText,
      1_800,
    ),
    tickets: r.ticketIds,
    facts: r.enrichment.facts.map((f) => `${f.label} : ${f.value}`),
    usage: r.enrichment.usage.map((f) => `${f.label} : ${f.value}`),
    logs: r.enrichment.logs.slice(0, 3).map((l) => `${dayMonth(l.at)} : ${l.text}`),
    existing: r.enrichment.existing.map((e) => e.label),
    siblings: r.siblings.map((x) => `${x.id} (${x.account?.name ?? x.author.name})`),
  };
}

function listTickets(s: CopilotSnapshot, i: CopilotInput<'list_tickets'>) {
  const view = ticketsView(s.o);
  let list = view.items;
  if (i.text) {
    const words = searchWords(i.text);
    list = list.filter((t) => hasAllWords(wordsOf(`${t.title} ${t.summary}`), words));
  }
  if (i.horizon) list = list.filter((t) => t.horizon === i.horizon);
  if (i.moscow) list = list.filter((t) => t.moscow === i.moscow);
  if (i.minPriority) list = list.filter((t) => (t.priority ?? 0) >= (i.minPriority ?? 0));
  if (i.changedOnly) list = list.filter((t) => t.change !== null);
  const n = clamp(i.limit, 15, 40);
  const load = view.cycle.load;
  return {
    summary: `${plural(list.length, 'ticket')}${i.changedOnly ? ' changés par POpilot, à valider' : ''}`,
    cycle: {
      label: view.cycle.label,
      period: view.cycle.period,
      capacityPoints: view.cycle.capacityPoints,
      loadPoints: { must: load.must, should: load.should, could: load.could },
    },
    total: list.length,
    tickets: list.slice(0, n).map((t) => ({
      id: t.id,
      title: t.title,
      type: KIND_WORDS[t.type] ?? t.type,
      status: STATUS_WORDS[t.status] ?? t.status,
      priority: priorityWord(t.priority),
      moscow: moscowWord(t.moscow),
      horizon: horizonWord(t.horizon),
      rank: t.rank,
      points: t.storyPoints,
      costUsd: t.costEstimateUsd,
      requests: t.requestCount,
      accounts: accountsWords(t.accountCount, t.arrEur, t.prospectCount, t.prospectArrEur),
      waiting:
        t.change === 'created'
          ? 'créé, à valider'
          : t.change === 'updated'
            ? 'changé, à valider'
            : null,
      story: t.hasStory ? null : 'sans user story',
    })),
  };
}

function readTicket(s: CopilotSnapshot, i: CopilotInput<'read_ticket'>) {
  const id = findTicket(s, i.id);
  const t = ticketDetail(s.o, id);
  if (!t) throw new ToolInputError(`Ticket inconnu : ${id}.`);
  return {
    summary: `${t.id} · ${priorityWord(t.priority) ?? 'sans priorité'} · ${horizonWord(t.horizon) ?? 'hors roadmap'}${t.rank ? `, rang ${t.rank}` : ''} · ${plural(t.requestCount, 'demande')}`,
    id: t.id,
    title: t.title,
    about: t.summary,
    type: KIND_WORDS[t.type] ?? t.type,
    status: STATUS_WORDS[t.status] ?? t.status,
    origin: t.origin === 'popilot' ? 'créé par POpilot' : 'backlog',
    priority: priorityWord(t.priority),
    moscow: moscowWord(t.moscow),
    horizon: horizonWord(t.horizon),
    rankInHorizon: t.rank,
    points: t.storyPoints,
    claudeCostUsd: t.costEstimateUsd,
    claudeCostActualUsd: t.costActualUsd,
    justification: t.justification,
    story: t.story
      ? {
          asA: t.story.asA,
          iWant: t.story.iWant,
          soThat: t.story.soThat,
          criteria: t.story.acceptanceCriteria.map((c) => c.title),
          openQuestions: t.story.openQuestions.length || null,
        }
      : null,
    versions: t.versions.map((v) => ({
      version: v.label,
      title: v.title,
      points: v.points,
      horizon: horizonWord(v.horizon),
      moscow: moscowWord(v.moscow),
      status: STATUS_WORDS[v.status] ?? v.status,
      claudeCostUsd: v.costEstimateUsd,
    })),
    rice: t.rice
      ? {
          reachAccounts: t.rice.reach,
          impact: t.rice.impact,
          confidence: t.rice.confidence,
          effortWeeks: t.rice.effortWeeks,
          score: t.rice.score,
        }
      : null,
    groups: t.groups.map((g) => `${g.id} ${g.title}`),
    requests: t.requestCount,
    accounts: accountsWords(t.accountCount, t.arrEur, t.prospectCount, t.prospectArrEur),
    customers: { count: t.accountCount, arrEur: t.arrEur },
    prospects: { count: t.prospectCount, potentialArrEur: t.prospectArrEur },
    topAccounts: t.accounts.slice(0, 8).map((a) => ({
      id: a.account.id,
      what: orgLine(a.account, a.account.name),
      health: a.account.health,
      renewal: a.account.renewalDate ? dayMonthYear(a.account.renewalDate) : null,
      requests: a.requestCount,
    })),
    latestRequests: t.evidence.slice(0, 4).map((x) => requestLine(x, 160)),
    dependsOn: t.dependsOn.length > 0 ? t.dependsOn : null,
    waitingInReview:
      t.pendingChanges.length > 0
        ? t.pendingChanges.map(
            (c) => `${c.field} : ${c.before ?? '—'} → ${c.after ?? '—'} (${c.why})`,
          )
        : null,
    history: t.history.slice(-5).map((h) => `${shortDate(h.at)} : ${h.label}`),
  };
}

function readPriorities(s: CopilotSnapshot, i: CopilotInput<'read_priorities'>) {
  const p = s.priorities();
  const costOf = (ticketId: string, version: string | null) => {
    const t = s.c.tickets.get(ticketId);
    const v = t?.versions.find((x) => x.label === version);
    return v?.costEstimateUSD ?? null;
  };
  const horizons = p.horizons
    .filter((h) => !i.horizon || h.id === i.horizon)
    .map((h) => {
      const cost = h.rows.reduce((n, r) => n + (costOf(r.ticketId, r.version) ?? 0), 0);
      return {
        id: h.id,
        label: h.label,
        period: h.period,
        capacityPoints: h.capacityPoints,
        points: h.points,
        claudeCostUsd: Math.round(cost * 10) / 10,
        claudeCost: dollars(Math.round(cost * 10) / 10),
        versions: h.rows.length,
        rows: h.rows.slice(0, 15).map((r) => ({
          rank: r.rank,
          ticket: `${r.ticketId} ${r.version ?? ''}`.trim(),
          title: r.title,
          points: r.points,
          moscow: moscowWord(r.moscow),
          priority: priorityWord(r.priority),
          claudeCostUsd: costOf(r.ticketId, r.version),
          accounts: accountsWords(r.accountCount, r.arrEur, r.prospectCount, r.prospectArrEur),
          waiting:
            r.change === 'created'
              ? 'créé, à valider'
              : r.change === 'moved'
                ? 'déplacé, à valider'
                : r.change === 'updated'
                  ? 'changé, à valider'
                  : null,
        })),
        moreRows: h.rows.length > 15 ? h.rows.length - 15 : null,
      };
    });
  const c = p.cycle;
  return {
    summary: `Cycle : ${c.load.must} pts Must et ${c.load.should} pts Should sur ${c.capacityPoints} · ${c.fits ? 'capacité tenue' : 'capacité dépassée'} · ${plural(p.moves.length, 'mouvement')}`,
    cycle: {
      label: c.label,
      period: c.period,
      capacityPoints: c.capacityPoints,
      mustCapPoints: c.mustCapPoints,
      mustShouldCapPoints: c.mustShouldCapPoints,
      loadPoints: c.load,
      mustAndShouldPoints: c.load.must + c.load.should,
      fits: c.fits,
    },
    horizons,
    unplannedTickets: p.unplanned.length,
    moves: p.moves.slice(0, 8).map((m) => ({
      ticket: `${m.ticketId} ${m.version ?? ''}`.trim(),
      title: m.title,
      before: [
        horizonWord(m.before.horizon),
        moscowWord(m.before.moscow),
        priorityWord(m.before.priority),
      ]
        .filter(Boolean)
        .join(' · '),
      after: [
        horizonWord(m.after.horizon),
        moscowWord(m.after.moscow),
        priorityWord(m.after.priority),
      ]
        .filter(Boolean)
        .join(' · '),
      reason: m.reason,
      state: m.rejected ? 'refusé par le PO' : m.pending ? 'à valider' : 'validé',
      review: m.reviewGroupId,
    })),
  };
}

function listArrivals(s: CopilotSnapshot, i: CopilotInput<'list_arrivals'>) {
  let list = [...s.arrivals()].sort((a, b) => b.seq - a.seq).map((a) => arrivalView(s.c, a));
  if (i.liveOnly) list = list.filter((a) => a.live);
  if (i.newOnly) list = list.filter((a) => a.isNew);
  if (i.outcome) list = list.filter((a) => a.outcome === i.outcome);
  const outcomes: Record<string, number> = {};
  for (const a of list)
    outcomes[OUTCOME_WORDS[a.outcome] ?? a.outcome] =
      (outcomes[OUTCOME_WORDS[a.outcome] ?? a.outcome] ?? 0) + 1;
  const t = s.liveTest;
  const n = clamp(i.limit, 10, 20);
  const requests = list.reduce((k, a) => k + a.requestIds.length, 0);
  return {
    summary:
      list.length === 0
        ? t
          ? 'aucun élément'
          : 'aucun élément arrivé depuis la dernière validation, aucun test en direct joué'
        : `${plural(list.length, 'élément')} · ${plural(requests, 'demande')} · ${Object.entries(
            outcomes,
          )
            .map(([k, v]) => `${v} ${k}`)
            .join(', ')}`,
    liveTest: t
      ? {
          scenario: t.scenarioName,
          state:
            t.state === 'done'
              ? 'terminé, consolidé dans « À valider »'
              : t.state === 'running'
                ? 'en cours'
                : t.state === 'consolidating'
                  ? 'consolidation en cours'
                  : 'arrêté',
          size: t.size,
          arrived: t.arrived,
          processed: t.processed,
        }
      : null,
    lastValidation: shortDate(s.lastValidationAt),
    total: list.length,
    requests,
    outcomes,
    items: list.slice(0, n).map((a) => {
      const ref = sourceRefOf(a.source.kind, a.source.id, null);
      return {
        ref,
        what: `${a.source.label}${a.source.kind === 'ticket' ? '' : ` « ${a.title} »`}`,
        receivedAt: shortDate(a.receivedAt),
        from: orgLine(a.account, a.author.name),
        accountId: a.account?.id ?? null,
        outcome: OUTCOME_WORDS[a.outcome] ?? a.outcome,
        noiseReason: a.noiseReason,
        requests: a.requestIds.length > 0 ? a.requestIds : null,
        groups:
          a.groups.length > 0
            ? a.groups.map((g) => `${g.id} ${g.title}${g.isNew ? ' (nouveau groupe)' : ''}`)
            : null,
        hiddenInstruction: a.injection ? 'consigne cachée repérée et ignorée' : null,
        alert: a.alertId ? 'signalé au customer success' : null,
        live: a.live || null,
        excerpt: customerText(ref, a.text.replace(/\s+/g, ' ').trim(), 220),
      };
    }),
  };
}

function accountRequests(s: CopilotSnapshot) {
  const by = new Map<string, Request[]>();
  for (const r of s.requests()) {
    if (!r.account || r.status === 'rejected') continue;
    const list = by.get(r.account.id) ?? [];
    list.push(r);
    by.set(r.account.id, list);
  }
  return by;
}

const HEALTH_ORDER = { churned: 0, risk: 1, watch: 2, good: 3 } as const;

function listAccounts(s: CopilotSnapshot, i: CopilotInput<'list_accounts'>) {
  const requests = accountRequests(s);
  const groupsOf = (id: string) => {
    const count = new Map<string, number>();
    for (const r of requests.get(id) ?? []) count.set(r.groupId, (count.get(r.groupId) ?? 0) + 1);
    return [...count.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([g, n]) => `${g} ${s.c.groups.get(g)?.title ?? ''} (${n})`.trim());
  };
  const words = i.text ? searchWords(i.text) : [];
  const n = clamp(i.limit, 10, 20);
  if (i.prospects) {
    let list = backoffice.prospects.filter(
      (p) => words.length === 0 || hasAllWords(wordsOf(`${p.name} ${p.city} ${p.stage}`), words),
    );
    if (i.plans?.length) list = list.filter((p) => i.plans?.includes(p.plan));
    if (i.withRequests) list = list.filter((p) => requests.has(p.id));
    list = [...list].sort((a, b) => b.potentialArrEUR - a.potentialArrEUR);
    return {
      summary: `${plural(list.length, 'prospect')} · ${kEuros(list.reduce((k, p) => k + p.potentialArrEUR, 0))} potentiels`,
      total: list.length,
      potentialArrEur: list.reduce((k, p) => k + p.potentialArrEUR, 0),
      prospects: list.slice(0, n).map((p) => ({
        id: p.id,
        name: p.name,
        plan: PLAN_WORDS[p.plan],
        potentialArrEur: p.potentialArrEUR,
        stage: p.stage,
        decision: dayMonthYear(p.decisionDate),
        blockers: p.blockers.length > 0 ? p.blockers : null,
        requests: requests.get(p.id)?.length ?? 0,
        groups: groupsOf(p.id),
      })),
    };
  }
  let list = backoffice.accounts.filter(
    (a) => a.status === 'active' || i.health?.includes('churned'),
  );
  if (words.length > 0)
    list = list.filter((a) => hasAllWords(wordsOf(`${a.name} ${a.industry} ${a.city}`), words));
  if (i.health?.length) list = list.filter((a) => i.health?.includes(a.health.label));
  if (i.plans?.length) list = list.filter((a) => i.plans?.includes(a.plan));
  if (i.renewalBefore) list = list.filter((a) => a.renewalDate < (i.renewalBefore ?? ''));
  if (i.withRequests) list = list.filter((a) => requests.has(a.id));
  const sort = i.sort ?? 'arr';
  list = [...list].sort((a, b) =>
    sort === 'health'
      ? HEALTH_ORDER[a.health.label] - HEALTH_ORDER[b.health.label] ||
        a.health.score - b.health.score
      : sort === 'renewal'
        ? a.renewalDate.localeCompare(b.renewalDate)
        : b.arrEUR - a.arrEUR,
  );
  const arr = list.reduce((k, a) => k + a.arrEUR, 0);
  return {
    summary: `${plural(list.length, 'compte')} · ${kEuros(arr)} d’ARR`,
    total: list.length,
    trackedAccounts: backoffice.accounts.length,
    arrEur: arr,
    accounts: list.slice(0, n).map((a) => ({
      id: a.id,
      name: a.name,
      plan: PLAN_WORDS[a.plan],
      arrEur: a.arrEUR,
      health: `${a.health.score}/100, ${HEALTH_WORDS[a.health.label]}`,
      why: a.health.reasons[0] ?? null,
      renewal: dayMonthYear(a.renewalDate),
      followUp: a.followUp === 'am' ? `AM ${staffName(a.accountManagerId) ?? '—'}` : 'self-serve',
      requests: requests.get(a.id)?.length ?? 0,
      groups: groupsOf(a.id),
    })),
  };
}

function readAccount(s: CopilotSnapshot, i: CopilotInput<'read_account'>) {
  const org = findOrg(i.account);
  const reqs = accountRequests(s).get(org.id) ?? [];
  const groups = new Map<string, number>();
  for (const r of reqs) groups.set(r.groupId, (groups.get(r.groupId) ?? 0) + 1);
  const groupLines = [...groups.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([g, n]) => `${g} ${s.c.groups.get(g)?.title ?? ''} (${plural(n, 'demande')})`);
  const tickets = [...new Set(reqs.flatMap((r) => r.ticketIds))].map((id) => {
    const t = s.c.tickets.get(id);
    return t
      ? `${t.id} ${t.title} (${[priorityWord(t.priority), horizonWord(t.horizon)].filter(Boolean).join(', ')})`
      : id;
  });
  const arrivals = s
    .arrivals()
    .filter((a) => (a.enrichment?.account?.id ?? a.enrichment?.prospect?.id) === org.id)
    .map(
      (a) =>
        `${sourceRefOf(a.source.kind, a.source.id, null)} ${OUTCOME_WORDS[a.outcome] ?? a.outcome}`,
    );
  const notes = backoffice.notes
    .filter((n) => (n.accountId ?? n.prospectId) === org.id)
    .slice(-2)
    .map((n) => ({
      ref: n.id,
      at: dayMonth(n.at),
      by: `${n.authorName} (${n.authorRole === 'sales' ? 'commercial' : 'customer success'})`,
      text: customerText(n.id, n.text, 400),
    }));
  const common = {
    requests: reqs.length,
    latestRequests: reqs.slice(0, 6).map((r) => requestLine(r, 160)),
    groups: groupLines,
    tickets,
    arrivals: arrivals.length > 0 ? arrivals : null,
    notes: notes.length > 0 ? notes : null,
  };
  if (org.prospect) {
    const p = backoffice.prospects.find((x) => x.id === org.id);
    if (!p) throw new ToolInputError(`Prospect inconnu : ${org.id}.`);
    return {
      summary: `${p.name} · prospect ${PLAN_WORDS[p.plan]} · ${euros(p.potentialArrEUR)} potentiels · ${plural(reqs.length, 'demande')}`,
      id: p.id,
      name: p.name,
      prospect: true,
      plan: PLAN_WORDS[p.plan],
      seats: p.seats,
      potentialArrEur: p.potentialArrEUR,
      stage: p.stage,
      decision: dayMonthYear(p.decisionDate),
      nextStep: p.nextStep,
      blockers: p.blockers,
      competitor: p.competitor,
      salesOwner: staffName(p.salesOwnerId),
      ...common,
    };
  }
  const a = backoffice.accounts.find((x) => x.id === org.id);
  if (!a) throw new ToolInputError(`Compte inconnu : ${org.id}.`);
  const usage = Object.entries(a.featureUsage30d as Record<string, number>)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 5)
    .map(([k, v]) => `${k} ${v} %`);
  const logs = backoffice.logs
    .filter((l) => l.accountId === a.id)
    .slice(-3)
    .map((l) => `${dayMonth(l.at)} (${l.level}) : ${l.message}`);
  return {
    summary: `${a.name} · ${PLAN_WORDS[a.plan]} · ${euros(a.arrEUR)} d’ARR · santé ${a.health.score}/100 · ${plural(reqs.length, 'demande')}`,
    id: a.id,
    name: a.name,
    prospect: false,
    status: a.status === 'deleted' ? 'supprimé' : null,
    plan: PLAN_WORDS[a.plan],
    seats: a.seats,
    arrEur: a.arrEUR,
    industry: a.industry,
    city: a.city,
    customerSince: dayMonthYear(a.customerSince),
    renewal: dayMonthYear(a.renewalDate),
    followUp: a.followUp === 'am' ? `AM ${staffName(a.accountManagerId) ?? '—'}` : 'self-serve',
    health: {
      score: a.health.score,
      label: HEALTH_WORDS[a.health.label],
      reasons: a.health.reasons,
    },
    csmNote: a.csmNote ?? null,
    usage30d: usage,
    logs: logs.length > 0 ? logs : null,
    ...common,
  };
}

function listReview(s: CopilotSnapshot, i: CopilotInput<'list_review'>) {
  const review = s.review();
  const open = (g: (typeof review.groups)[number]) => g.stats.pending > 0;
  const groups = review.groups.filter((g) => i.all || open(g));
  const pending = review.groups.reduce((n, g) => n + g.stats.pending, 0);
  const itemLine = (it: (typeof groups)[number]['items'][number]) => {
    const state = it.rejected ? 'refusé' : it.validated ? 'validé' : 'à valider';
    if (it.kind === 'request')
      return {
        state,
        what: `${it.request.id} (${it.request.account?.name ?? it.request.author.name}) rejoint ${it.joined.groupId} ${it.joined.groupTitle}${it.joined.isNewGroup ? ', nouveau groupe' : `, qui avait ${plural(it.joined.before, 'demande')}`}`,
        flag: it.flag,
      };
    if (it.kind === 'ticket') {
      const moves = [
        it.priority.before !== it.priority.after &&
          `priorité ${priorityWord(it.priority.before) ?? '—'} → ${priorityWord(it.priority.after) ?? '—'}`,
        it.horizon.before !== it.horizon.after &&
          `horizon ${horizonWord(it.horizon.before) ?? '—'} → ${horizonWord(it.horizon.after) ?? '—'}`,
        it.moscow.before !== it.moscow.after &&
          `MoSCoW ${moscowWord(it.moscow.before) ?? '—'} → ${moscowWord(it.moscow.after) ?? '—'}`,
      ].filter((x): x is string => typeof x === 'string');
      return {
        state,
        what: `${it.ticketId} ${it.action === 'created' ? 'créé' : 'mis à jour'} : ${it.title}${moves.length > 0 ? ` (${moves.join(' ; ')})` : ''}`,
        why: it.reason,
        flag: it.flag,
      };
    }
    const d = it.draft;
    return {
      state,
      what: `brouillon ${DRAFT_MODE_WORDS[d.mode] ?? d.mode} : ${d.to.name}${d.to.role ? ` (${d.to.role})` : ''}, « ${d.subject} »`,
      requests: d.requestIds,
      where: d.via.label,
      flag: it.flag,
    };
  };
  return {
    summary:
      pending === 0
        ? 'rien n’attend dans « À valider »'
        : `${plural(pending, 'élément')} à valider dans ${plural(groups.filter(open).length, 'groupe')}`,
    lastValidation: `${shortDate(review.lastValidationAt)} par ${review.lastValidationBy}`,
    pendingItems: pending,
    groups: groups.map((g) => ({
      id: g.id,
      rank: g.stake?.rank ?? null,
      title: g.title,
      category: g.category,
      summary: g.summary,
      why: g.stake?.reason ?? null,
      pending: g.stats.pending,
      counts: {
        requests: g.stats.requests,
        ticketsCreated: g.stats.ticketsCreated,
        ticketsUpdated: g.stats.ticketsUpdated,
        drafts: g.stats.drafts,
      },
      accounts: accountsWords(
        g.stats.accounts.length,
        g.stats.arrEur,
        g.stats.prospects.length,
        g.stats.prospectArrEur,
      ),
      customers: g.stats.accounts.length > 0 ? g.stats.accounts : null,
      prospects: g.stats.prospects.length > 0 ? g.stats.prospects : null,
      items: g.items.map(itemLine),
      comments: g.comments.length > 0 ? g.comments.map((c) => `${c.author} : ${c.body}`) : null,
    })),
  };
}

// ─── the registry ──────────────────────────────────────────────────────────────────────────────

interface ToolDef<N extends CopilotToolName> {
  /** What it does and when to use it, for the model (French). */
  readonly description: string;
  readonly run: (s: CopilotSnapshot, input: CopilotInput<N>) => unknown;
}

export const COPILOT_TOOLS: { readonly [N in CopilotToolName]: ToolDef<N> } = {
  search_requests: {
    description:
      'Cherche dans les demandes des clients (mot pour mot, une par besoin exprimé) avec des filtres : mots, groupe, ticket, compte ou prospect, signal (risque de départ, vente bloquée, enjeu chiffré, consigne cachée), type, canal, plan, urgence, nouvelles depuis la dernière validation, période. Rend, sur toutes les demandes trouvées : leur nombre, les clients (et leur ARR) et les prospects (et leur ARR potentiel) comptés une fois, les groupes et les comptes les plus concernés ; puis les plus récentes, avec leur citation exacte et la pièce d’où elle vient. Pour toute question sur ce que demandent les clients, qui, combien et quand.',
    run: searchRequests,
  },
  list_groups: {
    description:
      'Liste les groupes de demandes (un besoin, dit par plusieurs) avec leurs chiffres calculés : demandes, nouvelles depuis la validation, clients et ARR, prospects et ARR potentiel, comptes Enterprise, tendance (émergent selon une règle écrite), tickets liés. Filtres : mots, type, zone, tendance, nouveaux ; tri par demandes, ARR, nouveautés ou récence.',
    run: listGroups,
  },
  read_group: {
    description:
      'Lit un groupe : description, chiffres (demandes, clients et ARR, prospects), tickets liés avec leur priorité et leur horizon, comptes concernés avec leur santé et leur renouvellement, et ses demandes les plus récentes mot pour mot.',
    run: readGroup,
  },
  read_request: {
    description:
      'Lit une demande en entier : citation, énoncé, auteur et compte, texte de la pièce d’où elle vient (ticket, mail, commentaire…), enrichissement du Back-office (plan, ARR, AM, renouvellement, santé, usage, journaux), ce qui existe déjà (tickets, doc) et ses voisines du groupe. À utiliser avant de citer ou de résumer une demande précise.',
    run: readRequest,
  },
  list_tickets: {
    description:
      'Liste les tickets du backlog (hors abandonnés), par horizon puis rang : priorité, MoSCoW, horizon, rang, points, coût Claude estimé, demandes et comptes concernés, s’il attend une validation (créé ou changé par POpilot). Donne aussi la charge du cycle. Filtres : mots, horizon, MoSCoW, priorité minimale, changés à valider.',
    run: listTickets,
  },
  read_ticket: {
    description:
      'Lit un ticket : résumé, user story et critères d’acceptation, découpage en versions (V1, V2…) avec leurs points, horizon, MoSCoW et coût Claude, priorité et justification notée, RICE, groupes, comptes et demandes qui le portent (les plus récentes mot pour mot), dépendances, changement qui attend dans « À valider », historique.',
    run: readTicket,
  },
  read_priorities: {
    description:
      'La priorisation telle que l’écran Priorisation la calcule sur les tickets et la roadmap : la capacité du cycle (court terme) et sa charge par MoSCoW avec les limites DSDM, chaque horizon avec ses versions classées (rang, points, priorité, coût Claude, comptes), le coût Claude de chaque horizon, et « ce qui a bougé » (avant, après, raison, validé ou à valider).',
    run: readPriorities,
  },
  list_arrivals: {
    description:
      'Les nouveaux retours : ce qui est arrivé dans les outils (support, mails, retours clients, notes CRM) depuis la dernière validation ou pendant un test en direct, et ce que POpilot en a tiré (demandes créées, groupes, nouveau groupe, à préciser, sans demande et pourquoi, consigne cachée repérée, résiliation signalée), avec l’état du dernier test en direct. Pour toute question sur ce qui vient d’arriver ou sur un test en direct.',
    run: listArrivals,
  },
  list_accounts: {
    description:
      'Les comptes clients suivis dans le Back-office (ou ses prospects) : plan, ARR, santé (score et raison), renouvellement, suivi (AM ou self-serve), et leurs demandes dans POpilot avec leurs groupes. Filtres : mots, santé (à risque, à surveiller…), plan, renouvellement avant une date, avec des demandes ; tri par ARR, santé ou renouvellement.',
    run: listAccounts,
  },
  read_account: {
    description:
      'Lit un compte ou un prospect du Back-office : plan, sièges, ARR (ou ARR potentiel et étape de vente), santé et ses raisons, renouvellement, AM, usage des fonctions, journaux, notes CRM, et ce que POpilot en sait : ses demandes (mot pour mot), ses groupes, les tickets qui les portent, ses nouveaux retours.',
    run: readAccount,
  },
  list_review: {
    description:
      'Ce qui attend le PO dans « À valider », groupé par sujet et classé par enjeu : pour chaque groupe (R-01…), son résumé et pourquoi il est à ce rang, les demandes qui ont rejoint un groupe, les tickets créés ou mis à jour (priorité, horizon, MoSCoW avant et après, raison) et les brouillons de réponse (à qui, objet, où ils seront posés), validés, refusés ou à valider.',
    run: listReview,
  },
};

/** The tools of the V2 copilot on one snapshot (the same for every step of an answer). */
export function copilotTools(snapshot: CopilotSnapshot): ToolSet {
  const tools: ToolSet = {};
  for (const name of COPILOT_TOOL_NAMES) {
    const def = COPILOT_TOOLS[name] as ToolDef<CopilotToolName>;
    tools[name] = aiTool({
      description: def.description,
      inputSchema: COPILOT_INPUTS[name],
      execute: async (input: unknown) => def.run(snapshot, input as never),
      toModelOutput: ({ output }) => ({ type: 'text', value: modelText(output) }),
    });
  }
  return tools;
}

/** Runs one tool on a snapshot, as the model would (the recorded questions are checked with it). */
export function runCopilotTool(snapshot: CopilotSnapshot, name: string, input: unknown): unknown {
  const def = (COPILOT_TOOLS as Record<string, ToolDef<CopilotToolName>>)[name];
  if (!def) throw new ToolInputError(`Outil inconnu : ${name}.`);
  const parsed = COPILOT_INPUTS[name as CopilotToolName].parse(input);
  return def.run(snapshot, parsed as never);
}
