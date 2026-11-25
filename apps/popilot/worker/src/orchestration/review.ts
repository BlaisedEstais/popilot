/**
 * « À valider » (cahier V2 § 6): what a consolidation changed, in coherent groups (« Nouveaux bugs »,
 * « Sécurité et droits »…), each with its elements (the new requests and the group they joined, the
 * tickets created or updated and moved, the drafts of reply) and an explanation in Markdown, before /
 * after, centred on what is new, with links. Built by code from the batch (deterministic, free).
 *
 * Then the PO's actions: validate an element or a group (a validated draft is posted in its tool as
 * a reply or a draft, a validated request leaves an internal note on its ticket: nothing leaves the
 * demo for real), comment (a follow-up, without blocking), edit a draft.
 */

import {
  autoSend,
  autoSentFlag,
  flagKind,
  type ReviewStake,
  type ReviewTone,
  renumberRoadmap,
} from '@popilot/popilot-api';
import { backoffice } from '@popilot/world-data/backoffice';
import type { Group, Request, Ticket } from '@popilot/world-data/popilot';
import { type Orchestrator, sourceLabel } from './engine.ts';
import {
  accountsPhrase,
  dayMonth,
  dollars,
  euros,
  frenchDates,
  HORIZON_LABELS,
  KIND_LABELS,
  kEuros,
  MOSCOW_LABELS,
  PLAN_LABELS,
  PRIORITY_LABELS,
  plural,
} from './product.ts';
import type {
  ArrivalRecord,
  BatchRecord,
  CommentRecord,
  DraftRecord,
  ReviewItemRecord,
  ReviewRecord,
  RoadmapEntry,
  TicketChange,
} from './records.ts';

const AREA_CATEGORY: Record<string, { category: string; tone: ReviewTone }> = {
  'admin-securite': { category: 'Sécurité et droits', tone: 'violet' },
  gantt: { category: 'Planning Gantt', tone: 'sky' },
  kanban: { category: 'Kanban', tone: 'teal' },
  'projets-taches': { category: 'Projets et tâches', tone: 'teal' },
  temps: { category: 'Temps et facturation client', tone: 'orange' },
  charge: { category: 'Vue Charge', tone: 'orange' },
  rapports: { category: 'Rapports et partage', tone: 'sky' },
  integrations: { category: 'Intégrations, imports et exports', tone: 'teal' },
  mobile: { category: 'Appli mobile', tone: 'sky' },
  notifications: { category: 'Notifications', tone: 'slate' },
  facturation: { category: 'Facturation', tone: 'slate' },
  api: { category: 'API', tone: 'slate' },
  plateforme: { category: 'Plateforme', tone: 'slate' },
};

/** Union-find over the keys of a batch (groups `g:`, tickets `t:`). */
class Components {
  private readonly parent = new Map<string, string>();
  find(x: string): string {
    const p = this.parent.get(x) ?? x;
    if (p === x) {
      this.parent.set(x, x);
      return x;
    }
    const root = this.find(p);
    this.parent.set(x, root);
    return root;
  }
  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

const link = (label: string, url: string) => `[${label}](${url})`;
const groupLink = (g: Group) => link(`${g.id} ${g.title}`, `popilot.app/groupes/${g.id}`);
const ticketLink = (t: { id: string; title: string }) =>
  link(`${t.id} ${t.title}`, `popilot.app/tickets/${t.id}`);

function who(a: ArrivalRecord): string {
  const e = a.enrichment;
  if (e?.account)
    return `${e.account.name} (${PLAN_LABELS[e.account.plan] ?? e.account.plan}, ${euros(e.account.arrEUR)}${e.account.followUp === 'am' ? `, AM ${e.amName ?? ''}` : ''})`;
  if (e?.prospect)
    return `${e.prospect.name} (prospect, ${euros(e.prospect.potentialArrEUR)} potentiels)`;
  return a.source.author.name;
}

/** The customers and prospects behind a group's requests, with their ARR (🔥 4). */
function groupAccounts(all: readonly Request[], groupId: string): string {
  const reqs = all.filter((r) => r.groupId === groupId);
  const customers = new Set(reqs.map((r) => r.accountId).filter((x): x is string => !!x));
  const prospectIds = new Set(reqs.map((r) => r.prospectId).filter((x): x is string => !!x));
  let arr = 0;
  for (const id of customers) arr += ACCOUNTS.get(id)?.arrEUR ?? 0;
  let potential = 0;
  for (const id of prospectIds) potential += PROSPECTS.get(id)?.potentialArrEUR ?? 0;
  return accountsPhrase(customers.size, arr, prospectIds.size, potential);
}

const ACCOUNTS = new Map(backoffice.accounts.map((a) => [a.id, a]));
const PROSPECTS = new Map(backoffice.prospects.map((p) => [p.id, p]));

/** « Court terme · Must », from the code's ids. */
function placeLabel(horizon: string | null, moscow: string | null): string {
  return [horizon ? HORIZON_LABELS[horizon] : null, moscow ? MOSCOW_LABELS[moscow] : null]
    .filter((x): x is string => !!x)
    .join(' · ');
}

const MONTHS: Record<string, number> = {
  janvier: 1,
  février: 2,
  fevrier: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  août: 8,
  aout: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  décembre: 12,
  decembre: 12,
};
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** `AAAA-MM-JJ` of a day in the world (Paris), `n` days after `at`'s. */
function dayAfter(at: string, n: number): string {
  const d = new Date(`${at.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The day `d/m` falls on, this year or the next (a date already past is next year's). */
function nextDate(at: string, day: number, month: number, year?: number): string | null {
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  let y = year ?? Number(at.slice(0, 4));
  let iso = `${y}-${pad(month)}-${pad(day)}`;
  if (year === undefined && iso < dayAfter(at, -1)) {
    y += 1;
    iso = `${y}-${pad(month)}-${pad(day)}`;
  }
  return iso;
}

/**
 * The dates a fact read in a message gives (seconde revue, N2: « revue avec son client lundi »):
 * « 15 janvier », « 15/01 », « lundi » (the next one), « demain ». The reading keeps the facts as the
 * text says them (`read.ts`, « Les faits »); the code turns them into days of the world's calendar.
 */
export function datesInFact(fact: string, at: string): string[] {
  const text = fact.toLowerCase();
  const out: string[] = [];
  for (const m of text.matchAll(
    /\b(\d{1,2})(?:er)?\s+(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)(?:\s+(\d{4}))?/g,
  )) {
    const d = nextDate(at, Number(m[1]), MONTHS[m[2] ?? ''] ?? 0, m[3] ? Number(m[3]) : undefined);
    if (d) out.push(d);
  }
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g)) {
    const y = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : undefined;
    const d = nextDate(at, Number(m[1]), Number(m[2]), y);
    if (d) out.push(d);
  }
  const today = new Date(`${at.slice(0, 10)}T12:00:00Z`).getUTCDay();
  for (const m of text.matchAll(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/g)) {
    const wanted = WEEKDAYS.indexOf(m[1] ?? '');
    // The next one, never today: « lundi » said on a Friday is in three days.
    out.push(dayAfter(at, ((wanted - today + 6) % 7) + 1));
  }
  if (/\bdemain\b/.test(text)) out.push(dayAfter(at, 1));
  return out;
}

/** Why an element asks the PO to look (`flagKind` `look`), in a few words, or null. */
function lookReason(i: ReviewItemRecord): string | null {
  if (flagKind(i.flag) !== 'look') return null;
  if (i.kind === 'ticket')
    return i.flag?.startsWith('Déplacé')
      ? `${i.ticketId} déplacé pour tenir la capacité`
      : `la priorité de ${i.ticketId} change`;
  if (i.kind === 'draft') return `brouillon à ${i.draft.to.name} à revoir`;
  return (i.flag ?? '').replace(/^À regarder\s*:\s*/, '');
}

/**
 * The stake of a review group (🔥 9): to look at (and why), the ARR concerned, the nearest deadline.
 * Only what the PO must decide counts as « à regarder » (`flagKind` `look`): a hidden instruction,
 * neutralized, is an alert, not a stake (N2). The deadlines: renewals, prospects' decisions, and the
 * dates the messages give (« revue avec le client lundi »), within 120 days.
 */
export function stakeOf(
  items: readonly ReviewItemRecord[],
  arrivals: readonly ArrivalRecord[],
  at: string,
): Omit<ReviewStake, 'rank'> {
  const why = [...new Set(items.map(lookReason).filter((x): x is string => !!x))];
  const lookAt = why.length > 0;
  const customers = new Map<string, { arr: number; renewal: string | null }>();
  const prospects = new Map<string, { arr: number; decision: string | null }>();
  for (const a of arrivals) {
    const e = a.enrichment;
    if (e?.account)
      customers.set(e.account.name, { arr: e.account.arrEUR, renewal: e.account.renewalDate });
    else if (e?.prospect)
      prospects.set(e.prospect.name, {
        arr: e.prospect.potentialArrEUR,
        decision: e.prospect.decisionDate,
      });
  }
  const arrEur = [...customers.values()].reduce((n, x) => n + x.arr, 0);
  const prospectArrEur = [...prospects.values()].reduce((n, x) => n + x.arr, 0);
  const now = Date.parse(at);
  const horizon = now + 120 * 86_400_000;
  const inWindow = (d: string) => Date.parse(d) >= now - 86_400_000 && Date.parse(d) <= horizon;
  const deadlines: Array<{ at: string; label: string }> = [];
  for (const [name, c] of customers)
    if (c.renewal && inWindow(c.renewal))
      deadlines.push({
        at: c.renewal,
        label: `renouvellement de ${name} le ${dayMonth(c.renewal)}`,
      });
  for (const [name, p] of prospects)
    if (p.decision && inWindow(p.decision))
      deadlines.push({ at: p.decision, label: `décision de ${name} le ${dayMonth(p.decision)}` });
  for (const a of arrivals) {
    const name =
      a.enrichment?.account?.name ?? a.enrichment?.prospect?.name ?? a.source.author.name;
    for (const fact of a.reading?.facts ?? []) {
      const day = datesInFact(fact, at)
        .filter((d) => inWindow(`${d}T09:00:00+01:00`))
        .sort()[0];
      if (!day) continue;
      const said = fact.trim().replace(/[.;]+$/, '');
      deadlines.push({
        at: `${day}T09:00:00+01:00`,
        label: `${name} le ${dayMonth(day)} : « ${said.length > 90 ? `${said.slice(0, 89).trimEnd()}…` : said} »`,
      });
    }
  }
  deadlines.sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  const due = deadlines[0] ?? null;
  const reason = [
    lookAt ? `À regarder : ${why.join(', ')}` : null,
    arrEur > 0 ? `${kEuros(arrEur)} d’ARR` : null,
    prospectArrEur > 0 ? `${kEuros(prospectArrEur)} potentiels` : null,
    due ? due.label : null,
  ]
    .filter((x): x is string => !!x)
    .join(' · ');
  return {
    lookAt,
    arrEur,
    prospectArrEur,
    dueAt: due ? (due.at.length === 10 ? `${due.at}T09:00:00+01:00` : due.at) : null,
    dueLabel: due ? due.label.charAt(0).toUpperCase() + due.label.slice(1) : null,
    reason: reason || 'Petite demande, sans compte à enjeu',
  };
}

/** Orders review groups by stake: « À regarder » first, then the ARR concerned, then the deadline. */
export function byStake(
  a: { id: string; stake?: Omit<ReviewStake, 'rank'> | null },
  b: { id: string; stake?: Omit<ReviewStake, 'rank'> | null },
): number {
  const x = a.stake;
  const y = b.stake;
  if (!x || !y) return 0;
  return (
    Number(y.lookAt) - Number(x.lookAt) ||
    y.arrEur + y.prospectArrEur - (x.arrEur + x.prospectArrEur) ||
    (x.dueAt ? Date.parse(x.dueAt) : Number.POSITIVE_INFINITY) -
      (y.dueAt ? Date.parse(y.dueAt) : Number.POSITIVE_INFINITY) ||
    a.id.localeCompare(b.id)
  );
}

/**
 * The groups of « À valider » for a batch: one per subject (vague 3, 🔥 10). A subject is a group of
 * requests, with the tickets of that group; a ticket that covers two touched groups joins them, and
 * a version moved out for the capacity goes with the one that entered. An element whose requests fall
 * in two groups gives each group its request (never joins them); its draft goes with its first group.
 */
export function buildReview(o: Orchestrator, b: BatchRecord): ReviewRecord[] {
  const arrivals = b.arrivalIds
    .map((id) => o.arrival(id))
    .filter((a): a is ArrivalRecord => !!a && a.requestIds.length > 0);
  const groups = new Map(o.store.groups().map((g) => [g.id, g]));
  const requests = new Map(o.store.requests().map((r) => [r.id, r]));
  const all = o.store.requests();
  const batchRequestIds = new Set(arrivals.flatMap((a) => a.requestIds));
  const touched = new Set(
    arrivals.flatMap((a) =>
      a.requestIds.map((id) => requests.get(id)?.groupId).filter((g): g is string => !!g),
    ),
  );
  const c = new Components();
  for (const g of touched) c.find(`g:${g}`);
  for (const t of b.ticketChanges) {
    c.find(`t:${t.ticketId}`);
    for (const g of t.groupIds) if (touched.has(g)) c.union(`g:${g}`, `t:${t.ticketId}`);
  }
  // A version moved out for the capacity goes with the one that entered.
  const entering = b.moves.find((m) => m.after.horizon === 'short' && m.before.horizon !== 'short');
  for (const t of b.ticketChanges)
    if (t.arrivalIds.length === 0 && entering && entering.ticketId !== t.ticketId)
      c.union(`t:${entering.ticketId}`, `t:${t.ticketId}`);

  const roadmap = o.store.roadmap();
  const comps = new Map<
    string,
    { groupIds: string[]; changes: TicketChange[]; requestIds: string[]; drafts: DraftRecord[] }
  >();
  const comp = (key: string) => {
    const root = c.find(key);
    let v = comps.get(root);
    if (!v) {
      v = { groupIds: [], changes: [], requestIds: [], drafts: [] };
      comps.set(root, v);
    }
    return v;
  };
  for (const g of touched) comp(`g:${g}`).groupIds.push(g);
  for (const t of b.ticketChanges) comp(`t:${t.ticketId}`).changes.push(t);
  for (const a of arrivals)
    for (const rid of a.requestIds) {
      const g = requests.get(rid)?.groupId;
      if (g) comp(`g:${g}`).requestIds.push(rid);
    }
  for (const d of b.drafts) {
    const a = arrivals.find((x) => x.id === d.arrivalId);
    const first = a?.requestIds.map((id) => requests.get(id)?.groupId).find((g) => !!g);
    if (first) comp(`g:${first}`).drafts.push(d);
  }

  const out: ReviewRecord[] = [];
  const at = b.at;
  const since = o.store.state().lastValidationAt;
  for (const { groupIds: gids, changes, requestIds, drafts } of comps.values()) {
    if (requestIds.length === 0 && changes.length === 0 && drafts.length === 0) continue;
    const as = arrivals.filter((a) => a.requestIds.some((id) => requestIds.includes(id)));
    const groupIds = [...new Set([...gids, ...changes.flatMap((x) => x.groupIds)])].filter((g) =>
      groups.has(g),
    );
    const fresh = (g: string) => requestIds.filter((id) => requests.get(id)?.groupId === g).length;
    // The subject: the group whose ticket was created, else a new group, else the one with most news.
    const createdGroup = changes.find((x) => x.action === 'created')?.groupIds[0];
    const newGroup = gids.find((g) => as.some((a) => a.newGroupIds.includes(g)));
    const busiest = [...gids].sort((x, y) => fresh(y) - fresh(x))[0];
    const main =
      groups.get(createdGroup ?? newGroup ?? busiest ?? changes[0]?.groupIds[0] ?? '') ?? null;
    const isNew = gids.some((g) => as.some((a) => a.newGroupIds.includes(g)));
    const newBug = gids.some(
      (g) => as.some((a) => a.newGroupIds.includes(g)) && groups.get(g)?.kind === 'bug',
    );
    const clarify =
      gids.some((g) => groups.get(g)?.kind === 'to_clarify') ||
      requestIds.some((id) => requests.get(id)?.status === 'to_clarify');
    const area = AREA_CATEGORY[main?.area ?? ''] ?? {
      category: 'Autres demandes',
      tone: 'slate' as ReviewTone,
    };
    const { category, tone } = newBug
      ? { category: 'Nouveaux bugs', tone: 'rose' as ReviewTone }
      : clarify
        ? { category: 'À préciser', tone: 'amber' as ReviewTone }
        : area;
    const created = changes.filter((x) => x.action === 'created');
    const moved = b.moves.filter((m) => changes.some((x) => x.ticketId === m.ticketId));
    const what =
      created.length > 0
        ? created.length === 1
          ? 'un ticket créé'
          : `${created.length} tickets créés`
        : moved.length > 0
          ? 'repriorisation proposée'
          : isNew
            ? clarify
              ? 'une demande à préciser'
              : 'un nouveau besoin'
            : requestIds.length === 1
              ? 'une demande de plus'
              : `${requestIds.length} demandes de plus`;
    const title = main ? `${main.title} : ${what}` : what;
    const items: ReviewItemRecord[] = [];
    for (const rid of requestIds) {
      const r = requests.get(rid);
      const a = as.find((x) => x.requestIds.includes(rid));
      if (!r || !a) continue;
      const before = all.filter(
        (x) => x.groupId === r.groupId && !batchRequestIds.has(x.id),
      ).length;
      items.push({
        id: `${b.id}-${rid}`,
        kind: 'request',
        requestId: rid,
        arrivalId: a.id,
        groupId: r.groupId,
        isNewGroup: a.newGroupIds.includes(r.groupId),
        before,
        delivered: null,
        validated: false,
        validatedAt: null,
        flag: r.signals.includes('injection')
          ? 'Consigne cachée dans le message : ignorée, sans effet'
          : r.status === 'to_clarify'
            ? 'Demande floue : une question part au client'
            : null,
      });
    }
    for (const x of changes) {
      const t = x.after;
      const before = x.before;
      items.push({
        id: `${b.id}-${t.id}`,
        kind: 'ticket',
        ticketId: t.id,
        action: x.action === 'created' ? 'created' : 'updated',
        changes: x.changes,
        reason: x.reason ?? null,
        before: {
          moscow: before?.moscow ?? null,
          priority: before?.priority ?? null,
          horizon: before?.horizon ?? null,
        },
        after: { moscow: t.moscow, priority: t.priority, horizon: t.horizon },
        proposal: null,
        undo: {
          ticket: before,
          entries: (b.roadmapBefore ?? []).filter((e) => e.ticketId === t.id),
        },
        redo: { ticket: t, entries: roadmap.entries.filter((e) => e.ticketId === t.id) },
        validated: false,
        validatedAt: null,
        flag:
          x.action === 'moved'
            ? 'Déplacé pour tenir la capacité du cycle'
            : before && before.priority !== t.priority
              ? 'À regarder : la priorité change'
              : null,
      });
    }
    for (const d of drafts) {
      // An internal mail the code finds right leaves on its own (`autoSend`): shown, nothing to do.
      // Marked here, sent by `sendAutoDrafts` right after (the batch's « À valider » step).
      const auto = autoSend(d);
      items.push({
        id: d.id,
        kind: 'draft',
        draft: auto ? { ...d, auto: true } : d,
        validated: auto,
        validatedAt: auto ? at : null,
        flag: auto
          ? autoSentFlag(d.to)
          : d.problems.length > 0
            ? `À regarder : ${d.problems[0]}`
            : d.mode === 'question'
              ? 'Question ouverte au client'
              : null,
      });
    }

    // The explanation, in Markdown: what is new, in its context, before / after, with links.
    const lines: string[] = [];
    if (as.length > 0)
      lines.push(
        `**Ce qui arrive** : ${as.map((a) => `${sourceLabel(a.source)}, ${who(a)}`).join(' ; ')}.`,
      );
    for (const g of groupIds.map((id) => groups.get(id)).filter((x): x is Group => !!x)) {
      const n = fresh(g.id);
      // « Rattachée » only when a request of this batch arrives in the group (💣 3).
      if (n === 0) continue;
      const total = all.filter((r) => r.groupId === g.id).length;
      lines.push(
        as.some((a) => a.newGroupIds.includes(g.id))
          ? `**Nouveau groupe** ${groupLink(g)} (${KIND_LABELS[g.kind] ?? g.kind}${g.kind === 'to_clarify' ? ', en observation' : ''}) : ${g.description}`
          : `**Rattachée à** ${groupLink(g)} : ${total - n} → ${plural(total, 'demande')} ; ${groupAccounts(all, g.id)}.`,
      );
    }
    for (const x of changes) {
      const t = x.after;
      if (x.action === 'created') {
        lines.push(
          `**Ticket créé** ${ticketLink(t)} : priorité ${t.priority ? PRIORITY_LABELS[t.priority] : '—'} ; ${t.versions.map((v) => `${v.label} ${v.points} pts (${placeLabel(v.horizon, v.moscow)}, environ ${dollars(v.costEstimateUSD)} avec Claude Code)`).join(', ')}.`,
        );
        if (t.justification) lines.push(t.justification);
      } else {
        // One reason per ticket, after its title; the fields below, before / after (💣 3).
        const head = `**${x.action === 'moved' ? 'Déplacé' : 'Mis à jour'}** ${ticketLink(t)}${x.reason ? ` : ${x.reason}` : ''}`;
        const bullets = x.changes.map(
          (ch) => `- ${ch.field} : ${ch.before ? `~~${ch.before}~~ → ` : ''}${ch.after ?? '—'}`,
        );
        lines.push([head, ...bullets].join('\n'));
      }
    }
    if (moved.length > 0 && b.arbitration) lines.push(`**Arbitrage proposé** : ${b.arbitration}`);
    for (const d of drafts)
      lines.push(
        `**${autoSend(d) ? 'Envoyé d’office' : 'Brouillon'}** à ${d.to.name}${d.to.role ? ` (${d.to.role})` : ''} : ${d.rule}${autoSend(d) ? ' Mail interne : il part sans attendre la validation.' : ''}`,
      );
    if (as.some((a) => a.reading?.injection))
      lines.push(
        '**Consigne cachée** : lue comme du texte, signalée, sans aucun effet sur la priorité ni le brouillon.',
      );

    const id = o.store.nextId('review', (n) => `R-${String(n).padStart(2, '0')}`);
    const customers = [...new Set(as.map((a) => a.enrichment?.account?.name).filter((x) => !!x))];
    const whoLine = [...new Set(as.map(who))].join(', ');
    const sent = drafts.filter((d) => autoSend(d)).length;
    const counts = [
      changes.length > 0 ? plural(changes.length, 'ticket') : null,
      drafts.length > sent ? plural(drafts.length - sent, 'brouillon') : null,
      sent > 0 ? plural(sent, 'mail interne envoyé', 'mails internes envoyés') : null,
    ].filter((x): x is string => !!x);
    out.push({
      id,
      batchId: b.id,
      title,
      category,
      tone,
      isNew,
      summary: [whoLine || customers.join(', ') || 'Arbitrage du cycle', ...counts].join(' · '),
      explanation: lines.join('\n\n'),
      since,
      updatedAt: at,
      validated: false,
      validatedAt: null,
      items,
      comments: [],
      groupIds,
      ticketIds: changes.map((x) => x.ticketId),
      arrivalIds: as.map((a) => a.id),
      origin: 'batch',
      stake: stakeOf(items, as, at),
    });
  }
  // A group whose only elements left on their own is decided already (`settle`).
  return out.map((g) => settle(g, at)).sort(byStake);
}

/**
 * Sends the internal mails of a consolidation (`autoSend`), as a validated draft is delivered, but
 * sent rather than left as a draft: in the colleague's thread when there is one. A mail the tool
 * could not send goes back to « À valider », flagged, for the PO to validate (nothing is lost).
 */
export async function sendAutoDrafts(
  o: Orchestrator,
  groups: ReviewRecord[],
): Promise<ReviewRecord[]> {
  const out: ReviewRecord[] = [];
  for (const g of groups) {
    const items: ReviewItemRecord[] = [];
    for (const i of g.items) {
      if (i.kind !== 'draft' || !i.draft.auto || i.draft.state === 'delivered') {
        items.push(i);
        continue;
      }
      const draft = await deliverDraft(o, i.draft);
      items.push(
        draft.state === 'delivered'
          ? { ...i, draft }
          : {
              ...i,
              draft: { ...i.draft, auto: false, deliveredLabel: draft.deliveredLabel },
              validated: false,
              validatedAt: null,
              flag: `À regarder : l’envoi d’office a échoué (${draft.deliveredLabel ?? 'outil muet'})`,
            },
      );
    }
    out.push(settle({ ...g, items }, g.updatedAt));
  }
  return out.sort(byStake);
}

// ─── the PO's actions ──────────────────────────────────────────────────────────────────────────

export class ReviewError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function findGroup(o: Orchestrator, groupId: string): ReviewRecord {
  const g = o.store.get<ReviewRecord>('v2.review', groupId);
  if (!g) throw new ReviewError(404, 'not_found', `Groupe à valider inconnu : ${groupId}.`);
  return g;
}

function findItem(o: Orchestrator, itemId: string): ReviewRecord {
  const g = o.store
    .list<ReviewRecord>('v2.review')
    .find((x) => x.items.some((i) => i.id === itemId));
  if (!g) throw new ReviewError(404, 'not_found', `Élément à valider inconnu : ${itemId}.`);
  return g;
}

/** Posts a validated draft in its tool (a reply, a draft in the thread): nothing leaves for real. */
async function deliverDraft(o: Orchestrator, d: DraftRecord): Promise<DraftRecord> {
  if (d.state === 'delivered') return d;
  const tools = await o.host.tools();
  // Posted as it was shown: French dates (seconde revue, n7).
  const text = frenchDates(
    d.customerReply && (d.mode === 'am' || d.mode === 'support')
      ? `${d.body}\n\n---\nProposition de réponse au client :\n${d.customerReply}`
      : d.body,
  );
  try {
    let label: string;
    // At POpilot's world time: the tool shows the hour POpilot shows (seconde revue, m6).
    const at = o.worldNow();
    if (d.delivery.kind === 'ticket_reply')
      label = (await tools.support.addMessage(d.delivery.ticketId, text, true, at)).label;
    else if (d.delivery.kind === 'feedback_reply')
      label = (await tools.feedback.reply(d.delivery.itemId, text, at)).label;
    else {
      const mail = {
        threadId: d.delivery.threadId,
        to: d.delivery.to,
        subject: frenchDates(d.subject),
        body: text,
        at,
      };
      // An internal mail sent on its own leaves the box (`autoSend`); otherwise a draft, as before.
      label = d.auto
        ? `Envoyé d’office : ${(await tools.inbox.sendMail(mail)).label.toLowerCase()}`
        : (await tools.inbox.createDraft(mail)).label;
    }
    return { ...d, state: 'delivered', deliveredAt: o.worldNow(), deliveredLabel: label };
  } catch (error) {
    return {
      ...d,
      state: 'validated',
      deliveredAt: null,
      deliveredLabel: `Validé, mais l’outil n’a pas répondu : ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/** A validated request whose source is a support ticket: an internal note on it. */
async function noteRequest(
  o: Orchestrator,
  item: Extract<ReviewItemRecord, { kind: 'request' }>,
): Promise<string | null> {
  if (item.delivered) return item.delivered;
  const a = o.arrival(item.arrivalId);
  if (a?.source.reply.tool !== 'support') return null;
  const group = o.store.groups().find((g) => g.id === item.groupId);
  const tickets = group?.ticketIds.join(', ');
  try {
    const tools = await o.host.tools();
    const out = await tools.support.addMessage(
      a.source.reply.ticketId,
      `POpilot : demande ${item.requestId} rattachée au groupe ${group?.id ?? item.groupId} « ${group?.title ?? ''} »${tickets ? `, ticket ${tickets}` : ''}. Validé par Camille.`,
      false,
      o.worldNow(),
    );
    return out.label;
  } catch {
    return null;
  }
}

/** Applies a proposal of the PO's Claude Code once validated. */
function applyProposal(o: Orchestrator, proposal: Ticket): void {
  o.store.putTickets([proposal]);
  const groups = o.store.groups();
  const changed: Group[] = [];
  for (const gid of proposal.groupIds) {
    const g = groups.find((x) => x.id === gid);
    if (g && !g.ticketIds.includes(proposal.id))
      changed.push({ ...g, ticketIds: [...g.ticketIds, proposal.id], status: 'open' });
  }
  o.store.putGroups(changed);
}

/** Moves a request to a group (a proposal of the PO's Claude Code, validated). */
function applyMove(o: Orchestrator, requestId: string, group: Group, isNew: boolean): void {
  const r = o.store.requests().find((x) => x.id === requestId);
  if (!r) return;
  const existing = o.store.groups().find((g) => g.id === group.id);
  if (isNew && !existing) o.store.putGroups([group]);
  o.store.putRequests([{ ...r, groupId: group.id }]);
}

/** Puts a ticket's roadmap entries to `entries` (the others kept), ranks renumbered per horizon. */
function setEntries(o: Orchestrator, ticketId: string, entries: readonly RoadmapEntry[]): void {
  const roadmap = o.store.roadmap();
  o.store.putRoadmap(
    renumberRoadmap({
      ...roadmap,
      entries: [...roadmap.entries.filter((e) => e.ticketId !== ticketId), ...entries],
    }),
  );
}

/**
 * Refuses an element, or takes the refusal back (m19). A ticket change is undone (the ticket as it
 * was, its roadmap entries put back; a created ticket withdrawn), a draft is not posted, a request
 * is marked `rejected`; taking it back applies the change again. A proposal of the PO's Claude Code
 * was never applied: it is only marked.
 */
function applyRefusal(
  o: Orchestrator,
  item: ReviewItemRecord,
  rejected: boolean,
): ReviewItemRecord {
  const at = o.worldNow();
  const marks = { rejected, rejectedAt: rejected ? at : null };
  if (item.kind === 'draft')
    return {
      ...item,
      ...marks,
      draft: {
        ...item.draft,
        state: rejected ? 'rejected' : 'draft',
        deliveredAt: null,
        deliveredLabel: rejected ? 'Refusé par Camille : rien ne part' : null,
      },
    };
  if (item.kind === 'request') {
    const r = o.store.requests().find((x) => x.id === item.requestId);
    if (!r) return { ...item, ...marks };
    if (rejected) {
      o.store.putRequests([{ ...r, status: 'rejected' }]);
      return { ...item, ...marks, statusBefore: r.status === 'rejected' ? 'linked' : r.status };
    }
    o.store.putRequests([{ ...r, status: item.statusBefore ?? 'linked' }]);
    return { ...item, ...marks };
  }
  if (item.proposal || !item.undo || !item.redo) return { ...item, ...marks };
  const created = item.undo.ticket === null;
  if (rejected) {
    if (created) {
      o.store.putTickets([{ ...item.redo.ticket, status: 'dropped' }]);
      o.store.putGroups(
        o.store
          .groups()
          .filter((g) => g.ticketIds.includes(item.ticketId))
          .map((g) => ({ ...g, ticketIds: g.ticketIds.filter((t) => t !== item.ticketId) })),
      );
    } else if (item.undo.ticket) o.store.putTickets([item.undo.ticket]);
    setEntries(o, item.ticketId, item.undo.entries);
  } else {
    o.store.putTickets([item.redo.ticket]);
    if (created)
      o.store.putGroups(
        o.store
          .groups()
          .filter(
            (g) =>
              item.redo?.ticket.groupIds.includes(g.id) && !g.ticketIds.includes(item.ticketId),
          )
          .map((g) => ({ ...g, ticketIds: [...g.ticketIds, item.ticketId] })),
      );
    setEntries(o, item.ticketId, item.redo.entries);
  }
  o.store.put('v2.history', [
    {
      id: `${item.id}-${rejected ? 'no' : 'back'}-${Date.parse(at)}`,
      ticketId: item.ticketId,
      at,
      by: 'po',
      label: rejected
        ? `Refusé par Camille : ${created ? 'ticket retiré' : 'changement défait'}`
        : 'Refus repris par Camille : changement rétabli',
    },
  ]);
  o.host.events.emit({ type: 'data', changed: ['tickets', 'groups', 'prioritization'] });
  return { ...item, ...marks };
}

async function setItem(
  o: Orchestrator,
  g: ReviewRecord,
  itemId: string,
  validated: boolean,
): Promise<ReviewRecord> {
  const at = o.worldNow();
  const items: ReviewItemRecord[] = [];
  for (const original of g.items) {
    if (original.id !== itemId || original.validated === validated) {
      items.push(original);
      continue;
    }
    // An internal mail sent on its own has left: there is nothing to take back (`autoSend`).
    if (!validated && original.kind === 'draft' && original.draft.auto)
      throw new ReviewError(
        409,
        'auto_sent',
        `Mail interne envoyé d’office à ${original.draft.to.name} : il est parti, rien à reprendre.`,
      );
    // Validating a refused element takes the refusal back first.
    const item = validated && original.rejected ? applyRefusal(o, original, false) : original;
    if (item.kind === 'draft') {
      const draft = validated ? await deliverDraft(o, item.draft) : item.draft;
      items.push({ ...item, draft, validated, validatedAt: validated ? at : null });
    } else if (item.kind === 'request') {
      if (validated && item.move) applyMove(o, item.requestId, item.move.group, item.move.isNew);
      const delivered = validated && !item.move ? await noteRequest(o, item) : item.delivered;
      items.push({ ...item, delivered, validated, validatedAt: validated ? at : null });
    } else {
      if (validated && item.proposal) applyProposal(o, item.proposal);
      if (validated)
        o.store.put('v2.history', [
          {
            id: `${item.id}-ok-${Date.parse(at)}`,
            ticketId: item.ticketId,
            at,
            by: 'po',
            label: 'Validé par Camille',
          },
        ]);
      items.push({ ...item, validated, validatedAt: validated ? at : null });
    }
  }
  const takenBack = validated && g.items.some((i) => i.id === itemId && i.rejected);
  return settle(
    {
      ...g,
      items,
      comments: takenBack ? refusalTakenBack(g.comments, itemId) : g.comments,
      updatedAt: at,
    },
    at,
  );
}

/** A group is validated once every element is decided (at least one validated). */
function settle(g: ReviewRecord, at: string): ReviewRecord {
  const decided = g.items.every((i) => i.validated || i.rejected);
  const validated = decided && g.items.some((i) => i.validated);
  return { ...g, validated, validatedAt: validated ? (g.validatedAt ?? at) : null };
}

function refusalComment(
  o: Orchestrator,
  g: ReviewRecord,
  body: string | null,
  itemId: string | null,
): CommentRecord[] {
  if (!body) return g.comments;
  const id = o.store.nextId('comment', (n) => `C-${String(n).padStart(3, '0')}`);
  return [
    ...g.comments,
    {
      id,
      author: 'Camille Martin',
      role: 'Product Owner',
      agent: false,
      at: o.worldNow(),
      body,
      itemId,
      followUp: {
        label: 'Refus noté : la raison est reprise à la prochaine consolidation',
        ticketId: null,
      },
    },
  ];
}

/** The note a refusal left, once it is taken back (« Reprendre »: seconde revue, n2). */
export const REFUSAL_TAKEN_BACK = 'Refus repris : le changement est rétabli';

/** After « Reprendre », the PO's why stays, but its note no longer says the refusal holds (n2). */
function refusalTakenBack(comments: CommentRecord[], itemId: string | null): CommentRecord[] {
  return comments.map((c) =>
    c.itemId === itemId && c.followUp?.label.startsWith('Refus noté')
      ? { ...c, followUp: { label: REFUSAL_TAKEN_BACK, ticketId: null } }
      : c,
  );
}

export function rejectItem(
  o: Orchestrator,
  itemId: string,
  rejected: boolean,
  comment: string | null,
): ReviewRecord {
  const g = findItem(o, itemId);
  const item = g.items.find((i) => i.id === itemId);
  if (!item) throw new ReviewError(404, 'not_found', `Élément à valider inconnu : ${itemId}.`);
  if (item.kind === 'draft' && item.draft.auto)
    throw new ReviewError(
      409,
      'auto_sent',
      `Mail interne envoyé d’office à ${item.draft.to.name} : il est parti, rien à refuser.`,
    );
  if (rejected && item.validated)
    throw new ReviewError(
      409,
      'already_validated',
      'Cet élément est déjà validé : annulez la validation avant de le refuser.',
    );
  const items = g.items.map((i) =>
    i.id === itemId && (i.rejected ?? false) !== rejected ? applyRefusal(o, i, rejected) : i,
  );
  const at = o.worldNow();
  return saveReview(
    o,
    settle(
      {
        ...g,
        items,
        comments: rejected
          ? refusalComment(o, g, comment, itemId)
          : refusalTakenBack(g.comments, itemId),
        updatedAt: at,
      },
      at,
    ),
  );
}

export function rejectGroup(
  o: Orchestrator,
  groupId: string,
  rejected: boolean,
  comment: string | null,
): ReviewRecord {
  const g = findGroup(o, groupId);
  const open = g.items.filter((i) => !i.validated);
  if (rejected && open.length === 0)
    throw new ReviewError(
      409,
      'already_validated',
      'Tout le groupe est déjà validé : annulez la validation avant de le refuser.',
    );
  const items = g.items.map((i) =>
    !i.validated && (i.rejected ?? false) !== rejected ? applyRefusal(o, i, rejected) : i,
  );
  const at = o.worldNow();
  return saveReview(
    o,
    settle(
      {
        ...g,
        items,
        comments: rejected
          ? refusalComment(o, g, comment, null)
          : refusalTakenBack(g.comments, null),
        updatedAt: at,
      },
      at,
    ),
  );
}

function saveReview(o: Orchestrator, g: ReviewRecord): ReviewRecord {
  o.store.put('v2.review', [g]);
  // Everything validated: the last validation moves (« depuis la dernière validation »).
  const groups = o.store.list<ReviewRecord>('v2.review');
  if (groups.length > 0 && groups.every((x) => x.items.every((i) => i.validated || i.rejected)))
    o.store.update((s) => {
      s.lastValidationAt = o.worldNow();
      s.worldUsed = true;
    });
  else
    o.store.update((s) => {
      s.worldUsed = true;
    });
  o.host.events.emit({ type: 'review', counts: reviewCounts(o) });
  return g;
}

export async function validateItem(
  o: Orchestrator,
  itemId: string,
  validated: boolean,
): Promise<ReviewRecord> {
  const g = findItem(o, itemId);
  return saveReview(o, await setItem(o, g, itemId, validated));
}

export async function validateGroup(
  o: Orchestrator,
  groupId: string,
  validated: boolean,
): Promise<ReviewRecord> {
  let g = findGroup(o, groupId);
  // Validating a group leaves its refused elements refused; un-validating leaves them too, and the
  // internal mails sent on their own (`autoSend`).
  for (const item of g.items)
    if (!item.rejected && !(item.kind === 'draft' && item.draft.auto))
      g = await setItem(o, g, item.id, validated);
  return saveReview(o, settle(g, o.worldNow()));
}

export function comment(
  o: Orchestrator,
  groupId: string,
  body: string,
  itemId: string | null,
): ReviewRecord {
  const g = findGroup(o, groupId);
  if (itemId !== null && !g.items.some((i) => i.id === itemId))
    throw new ReviewError(404, 'not_found', `Élément inconnu dans ce groupe : ${itemId}.`);
  const id = o.store.nextId('comment', (n) => `C-${String(n).padStart(3, '0')}`);
  const target = itemId === null ? null : g.items.find((i) => i.id === itemId);
  // A remark on a draft is about the draft (m15): retouch it, or refuse it; not a ticket's follow-up.
  const onDraft = target?.kind === 'draft';
  const ticketId = onDraft
    ? null
    : target?.kind === 'ticket'
      ? target.ticketId
      : (g.ticketIds[0] ?? null);
  const c: CommentRecord = {
    id,
    author: 'Camille Martin',
    role: 'Product Owner',
    agent: false,
    at: o.worldNow(),
    body,
    itemId,
    followUp: onDraft
      ? {
          label: `Remarque sur le brouillon à ${target.draft.to.name} : retouchez-le (« Modifier ») avant de le valider, ou refusez-le`,
          ticketId: null,
        }
      : {
          label: `Suite notée${ticketId ? ` sur ${ticketId}` : ''} : reprise à la prochaine consolidation, sans bloquer la validation`,
          ticketId,
        },
  };
  if (ticketId)
    o.store.put('v2.history', [
      {
        id: `${id}-h`,
        ticketId,
        at: c.at,
        by: 'po',
        label: `Commentaire de Camille : ${body.slice(0, 120)}`,
      },
    ]);
  return saveReview(o, { ...g, comments: [...g.comments, c], updatedAt: c.at });
}

export function editDraft(
  o: Orchestrator,
  itemId: string,
  subject: string,
  body: string,
): ReviewRecord {
  const g = findItem(o, itemId);
  const item = g.items.find((i) => i.id === itemId);
  if (item?.kind !== 'draft')
    throw new ReviewError(400, 'not_a_draft', 'Seul un brouillon de réponse se modifie.');
  if (item.draft.auto)
    throw new ReviewError(
      409,
      'auto_sent',
      'Mail interne déjà envoyé d’office : il ne se modifie plus.',
    );
  // « Enregistrer » without a change marks nothing (25/11: « Retouché par vous » on an untouched
  // draft); a draft retouched earlier keeps its mark.
  if (subject === item.draft.subject && body === item.draft.body) return g;
  const items = g.items.map((i) =>
    i.id === itemId && i.kind === 'draft'
      ? { ...i, draft: { ...i.draft, subject, body, edited: true } }
      : i,
  );
  return saveReview(o, { ...g, items, updatedAt: o.worldNow() });
}

/** The counts of « À valider » (the sidebar's badge, the dashboard). */
export function reviewCounts(o: Orchestrator) {
  const groups = o.store.list<ReviewRecord>('v2.review');
  const items = groups.flatMap((g) => g.items);
  const open = (i: ReviewItemRecord) => !i.validated && !i.rejected;
  return {
    groups: groups.filter((g) => g.items.some(open)).length,
    items: items.length,
    pending: items.filter(open).length,
    drafts: items.filter((i) => i.kind === 'draft' && open(i)).length,
    autoSent: items.filter((i) => i.kind === 'draft' && i.draft.auto).length,
  };
}
