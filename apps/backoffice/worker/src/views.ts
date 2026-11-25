/**
 * What the back-office answers, from its state « avant » (`@popilot/world-data/backoffice`, in
 * memory: never changed by the demo) and the CRM notes added in the world. It is where POpilot
 * enriches a request: find the account behind an e-mail or a domain, then read its plan, ARR, AM,
 * renewal, usage, settings (current and past), logs and notes. Pure: tested on Node.
 */
import { fold } from '@popilot/worker-kit/text';
import { type Backoffice, JALON_BASE } from '@popilot/world-data/backoffice';

type Account = Backoffice['accounts'][number];
type Prospect = Backoffice['prospects'][number];
type Employee = Backoffice['staff'][number];
export type Note = Backoffice['notes'][number];

/** The demo's day (`DEMO_TODAY`). */
export const TODAY = '2026-11-27';

function person(
  data: Backoffice,
  id: string | null,
): { id: string; name: string; email: string; title: string } | null {
  if (id === null) return null;
  const e = data.staff.find((s) => s.id === id);
  return e ? { id: e.id, name: e.name, email: e.email, title: e.title } : null;
}

function daysUntil(date: string): number {
  return Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${TODAY}T00:00:00Z`)) / 86_400_000,
  );
}

/** One line of the accounts' list. */
export function accountSummary(data: Backoffice, a: Account) {
  return {
    id: a.id,
    name: a.name,
    domain: a.domain,
    status: a.status,
    plan: a.plan,
    seats: a.seats,
    activeUsers30d: a.activeUsers30d,
    arrEUR: a.arrEUR,
    industry: a.industry,
    city: a.city,
    customerSince: a.customerSince,
    renewalDate: a.renewalDate,
    renewalInDays: daysUntil(a.renewalDate),
    followUp: a.followUp,
    accountManager: person(data, a.accountManagerId),
    salesOwner: person(data, a.salesOwnerId),
    health: a.health,
    tags: a.tags,
  };
}
export type AccountSummary = ReturnType<typeof accountSummary>;

/** Filters of the accounts' list. */
export interface AccountFilters {
  readonly q?: string;
  readonly plan?: string;
  readonly followUp?: string;
  readonly health?: string;
  readonly status?: string;
  readonly am?: string;
  readonly sort?: 'arr' | 'name' | 'renewal' | 'health';
}

export function listAccounts(data: Backoffice, filters: AccountFilters = {}): AccountSummary[] {
  const words = fold(filters.q ?? '')
    .split(/\s+/)
    .filter(Boolean);
  const found = data.accounts.filter((a) => {
    if (filters.plan && a.plan !== filters.plan) return false;
    if (filters.followUp && a.followUp !== filters.followUp) return false;
    if (filters.health && a.health.label !== filters.health) return false;
    if (filters.status && a.status !== filters.status) return false;
    if (filters.am && a.accountManagerId !== filters.am) return false;
    if (words.length === 0) return true;
    const hay = fold(
      [
        a.id,
        a.name,
        a.domain,
        a.city,
        a.industry,
        ...a.tags,
        ...a.contacts.flatMap((c) => [c.name, c.email]),
      ].join(' '),
    );
    return words.every((w) => hay.includes(w));
  });
  const sort = filters.sort ?? 'arr';
  found.sort((x, y) => {
    if (sort === 'name') return x.name.localeCompare(y.name, 'fr');
    if (sort === 'renewal')
      return x.renewalDate < y.renewalDate ? -1 : x.renewalDate > y.renewalDate ? 1 : 0;
    if (sort === 'health') return x.health.score - y.health.score;
    return y.arrEUR - x.arrEUR || x.id.localeCompare(y.id);
  });
  return found.map((a) => accountSummary(data, a));
}

/** How an account was found from an e-mail, a domain or a name. */
export type MatchKind = 'contact' | 'domain' | 'name';

/**
 * The account (or prospect) behind an e-mail, a domain or a name: a known contact first, then the
 * e-mail's domain, then the name. Null when nothing matches (a public mention has no account: the
 * caller says so rather than guessing).
 */
export function findAccount(
  data: Backoffice,
  query: { email?: string; domain?: string; name?: string },
) {
  const email = query.email?.trim().toLowerCase();
  const domain = (query.domain ?? email?.split('@')[1] ?? '')
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
  const name = query.name ? fold(query.name) : '';
  const contactOf = (list: readonly { contacts: Account['contacts'] }[]) =>
    email ? list.find((x) => x.contacts.some((c) => c.email.toLowerCase() === email)) : undefined;

  let account: Account | undefined = contactOf(data.accounts) as Account | undefined;
  let prospect: Prospect | undefined = account
    ? undefined
    : (contactOf(data.prospects) as Prospect | undefined);
  let match: MatchKind | null = account || prospect ? 'contact' : null;
  if (!match && domain) {
    account = data.accounts.find((a) => a.domain === domain);
    prospect = account ? undefined : data.prospects.find((p) => p.domain === domain);
    if (account || prospect) match = 'domain';
  }
  if (!match && name.length >= 3) {
    account = data.accounts.find((a) => fold(a.name).includes(name) || name.includes(fold(a.name)));
    prospect = account ? undefined : data.prospects.find((p) => fold(p.name).includes(name));
    if (account || prospect) match = 'name';
  }
  const contact =
    email === undefined
      ? null
      : ((account ?? prospect)?.contacts.find((c) => c.email.toLowerCase() === email) ?? null);
  return {
    match,
    account: account ? accountSummary(data, account) : null,
    prospect: prospect ? prospectSummary(data, prospect) : null,
    contact,
  };
}

export function prospectSummary(data: Backoffice, p: Prospect) {
  return { ...p, salesOwner: person(data, p.salesOwnerId) };
}

/** Everything the back-office knows of an account: its card, people, usage, settings, logs, notes. */
export function accountDetail(data: Backoffice, id: string, notes: readonly Note[]) {
  const a = data.accounts.find((x) => x.id === id);
  if (!a) return null;
  return {
    account: {
      ...accountSummary(data, a),
      billing: a.billing,
      contacts: a.contacts,
      csmNote: a.csmNote ?? null,
      deletedAt: a.deletedAt ?? null,
      jalonOrganizationId: a.jalonOrganizationId,
    },
    usage: a.featureUsage30d,
    settings: data.settings.find((s) => s.accountId === id) ?? null,
    settingsHistory: settingsHistory(data, id),
    logs: data.logs.filter((l) => l.accountId === id).sort((x, y) => (x.at < y.at ? 1 : -1)),
    notes: notes.filter((n) => n.accountId === id).sort((x, y) => (x.at < y.at ? 1 : -1)),
    projects: data.projects.filter((p) => p.accountId === id),
  };
}

/** The changes of settings that concern an account: its own, and those made for every account. */
export function settingsHistory(data: Backoffice, accountId?: string) {
  return data.settingsHistory
    .filter((c) => accountId === undefined || c.accountId === accountId || c.accountId === null)
    .sort((x, y) => (x.at < y.at ? 1 : -1));
}

export function listLogs(
  data: Backoffice,
  filters: { accountId?: string; category?: string; level?: string; related?: string } = {},
) {
  return data.logs
    .filter(
      (l) =>
        (filters.accountId === undefined || l.accountId === filters.accountId) &&
        (filters.category === undefined || l.category === filters.category) &&
        (filters.level === undefined || l.level === filters.level) &&
        (filters.related === undefined || l.related === filters.related),
    )
    .sort((x, y) => (x.at < y.at ? 1 : -1))
    .map((l) => ({
      ...l,
      accountName: data.accounts.find((a) => a.id === l.accountId)?.name ?? null,
    }));
}

/** All the notes (state « avant » and added), newest first, with the name of their account. */
export function listNotes(
  data: Backoffice,
  notes: readonly Note[],
  filters: { accountId?: string; prospectId?: string; authorId?: string } = {},
) {
  return notes
    .filter(
      (n) =>
        (filters.accountId === undefined || n.accountId === filters.accountId) &&
        (filters.prospectId === undefined || n.prospectId === filters.prospectId) &&
        (filters.authorId === undefined || n.authorId === filters.authorId),
    )
    .sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : x.id < y.id ? 1 : -1))
    .map((n) => ({
      ...n,
      accountName: data.accounts.find((a) => a.id === n.accountId)?.name ?? null,
      prospectName: data.prospects.find((p) => p.id === n.prospectId)?.name ?? null,
    }));
}

const FEATURES = [
  'kanban',
  'liste',
  'gantt',
  'temps',
  'charge',
  'rapports',
  'mobile',
  'invites',
  'slack',
  'import',
  'api',
  'ia',
] as const;

/** The figures of the base: accounts, ARR, plans, health, renewals to come, usage. */
export function stats(data: Backoffice) {
  const active = data.accounts.filter((a) => a.status === 'active');
  const byPlan = (['enterprise', 'business', 'pro', 'free'] as const).map((plan) => {
    const list = active.filter((a) => a.plan === plan);
    return {
      plan,
      accounts: list.length,
      arrEUR: list.reduce((s, a) => s + a.arrEUR, 0),
      seats: list.reduce((s, a) => s + a.seats, 0),
    };
  });
  const health = (['good', 'watch', 'risk', 'churned'] as const).map((label) => {
    const list = active.filter((a) => a.health.label === label);
    return { label, accounts: list.length, arrEUR: list.reduce((s, a) => s + a.arrEUR, 0) };
  });
  const renewals = active
    .filter((a) => daysUntil(a.renewalDate) >= 0 && daysUntil(a.renewalDate) <= 90)
    .sort((x, y) => (x.renewalDate < y.renewalDate ? -1 : 1))
    .map((a) => accountSummary(data, a));
  const users = active.reduce((s, a) => s + a.activeUsers30d, 0);
  const usage = FEATURES.map((f) => ({
    feature: f,
    // Weighted by active users: the share of all active users of these accounts who used it.
    pct:
      users === 0
        ? 0
        : Math.round(
            active.reduce((s, a) => s + a.featureUsage30d[f] * a.activeUsers30d, 0) / users,
          ),
  }));
  const am = data.staff
    .filter((s) => active.some((a) => a.accountManagerId === s.id))
    .map((s) => {
      const list = active.filter((a) => a.accountManagerId === s.id);
      return {
        id: s.id,
        name: s.name,
        accounts: list.length,
        arrEUR: list.reduce((x, a) => x + a.arrEUR, 0),
      };
    });
  return {
    today: TODAY,
    /** The whole base of Jalon; the back-office follows only `followed` of its accounts. */
    base: JALON_BASE,
    followed: data.accounts.length,
    accounts: active.length,
    deleted: data.accounts.length - active.length,
    arrEUR: active.reduce((s, a) => s + a.arrEUR, 0),
    seats: active.reduce((s, a) => s + a.seats, 0),
    activeUsers30d: users,
    followUp: {
      am: active.filter((a) => a.followUp === 'am').length,
      selfServe: active.filter((a) => a.followUp === 'self_serve').length,
    },
    byPlan,
    health,
    renewals,
    usage,
    accountManagers: am,
    prospects: {
      count: data.prospects.length,
      potentialArrEUR: data.prospects.reduce((s, p) => s + p.potentialArrEUR, 0),
    },
  };
}

export function staffList(data: Backoffice): Employee[] {
  return data.staff;
}
