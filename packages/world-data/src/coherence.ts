/**
 * Cross-checks of the world: every identifier that crosses tools points to something that exists, and
 * says the same thing on both sides (an account's name and domain, an account manager, a quote that is
 * a substring of its source, a roadmap that respects the capacity…). Pure: returns the problems found,
 * in French, one per line; an empty list means the world is consistent.
 */
import type { Backoffice } from './backoffice.ts';
import { COST_BY_POINTS } from './common.ts';
import type { Feedback } from './feedback.ts';
import { formResponseText } from './feedback.ts';
import type { Inbox } from './inbox.ts';
import type { Jalon } from './jalon.ts';
import type { Popilot, Request } from './popilot.ts';
import { shortTermLimits, shortTermLoad } from './popilot.ts';
import { type Arrival, arrivalText, type Scenario } from './scenarios.ts';
import type { Support } from './support.ts';

export interface WorldData {
  backoffice: Backoffice;
  support: Support;
  inbox: Inbox;
  feedback: Feedback;
  jalon: Jalon;
  popilot: Popilot;
  scenarios: Scenario[];
}

const JALON_DOMAIN = 'jalon.example';

function domainOf(email: string): string {
  return email.slice(email.indexOf('@') + 1);
}

/** Every problem of the world, in French. */
export function checkWorld(w: WorldData): string[] {
  const issues: string[] = [];
  const add = (message: string) => issues.push(message);

  const accounts = new Map(w.backoffice.accounts.map((a) => [a.id, a]));
  const prospects = new Map(w.backoffice.prospects.map((p) => [p.id, p]));
  const staff = new Map(w.backoffice.staff.map((s) => [s.id, s]));
  const staffEmails = new Set(w.backoffice.staff.map((s) => s.email));
  const projects = new Map(w.backoffice.projects.map((p) => [p.id, p]));

  // --- Back-office ------------------------------------------------------------------------------
  for (const a of w.backoffice.accounts) {
    if ((a.followUp === 'am') !== (a.accountManagerId !== null))
      add(`${a.id} : suivi « ${a.followUp} » incohérent avec son AM`);
    if (a.accountManagerId && staff.get(a.accountManagerId)?.team !== 'customer_success')
      add(`${a.id} : son AM ${a.accountManagerId} n’est pas au customer success`);
    if (a.salesOwnerId && staff.get(a.salesOwnerId)?.team !== 'ventes')
      add(`${a.id} : son commercial ${a.salesOwnerId} n’est pas aux ventes`);
    for (const c of a.contacts)
      if (domainOf(c.email) !== a.domain)
        add(`${a.id} : contact ${c.email} hors du domaine ${a.domain}`);
    if (a.activeUsers30d > a.seats && a.plan !== 'free')
      add(`${a.id} : plus d’utilisateurs actifs que de sièges`);
    if (a.jalonOrganizationId !== `ORG-${String(1000 + Number(a.id.slice(4))).padStart(4, '0')}`)
      add(`${a.id} : organisation Jalon inattendue`);
    if (a.status === 'active' && !w.backoffice.settings.some((s) => s.accountId === a.id))
      add(`${a.id} : pas de réglages`);
  }
  for (const p of w.backoffice.prospects) {
    if (staff.get(p.salesOwnerId)?.team !== 'ventes') add(`${p.id} : commercial inconnu`);
    for (const c of p.contacts)
      if (domainOf(c.email) !== p.domain) add(`${p.id} : contact ${c.email} hors du domaine`);
  }
  for (const n of w.backoffice.notes) {
    const author = staff.get(n.authorId);
    if (!author || author.name !== n.authorName) add(`${n.id} : auteur incohérent`);
    if (n.accountId && !accounts.has(n.accountId)) add(`${n.id} : compte inconnu ${n.accountId}`);
    if (n.prospectId && !prospects.has(n.prospectId))
      add(`${n.id} : prospect inconnu ${n.prospectId}`);
  }
  for (const p of w.backoffice.projects)
    if (!accounts.has(p.accountId)) add(`projet ${p.id} : compte inconnu`);
  for (const s of w.backoffice.settings)
    if (!accounts.has(s.accountId)) add(`réglages : compte inconnu ${s.accountId}`);
  for (const c of w.backoffice.settingsHistory)
    if (c.accountId && !accounts.has(c.accountId)) add(`${c.id} : compte inconnu`);
  for (const l of w.backoffice.logs) {
    if (l.accountId && !accounts.has(l.accountId)) add(`${l.id} : compte inconnu`);
    if (l.projectId) {
      const p = projects.get(l.projectId);
      if (!p) add(`${l.id} : projet inconnu ${l.projectId}`);
      else if (l.accountId && p.accountId !== l.accountId)
        add(`${l.id} : projet ${l.projectId} d’un autre compte`);
    }
  }

  // --- Support ----------------------------------------------------------------------------------
  const agents = new Map(w.support.agents.map((a) => [a.id, a]));
  const supportGroups = new Set(w.support.groups.map((g) => g.id));
  const macros = new Set(w.support.macros.map((m) => m.id));
  const ticketIds = new Set(w.support.tickets.map((t) => t.id));
  const mailIds = new Set(w.inbox.messages.map((m) => m.id));
  for (const a of w.support.agents) {
    if (!staff.has(a.employeeId)) add(`${a.id} : salarié inconnu`);
    for (const g of a.groupIds) if (!supportGroups.has(g)) add(`${a.id} : groupe inconnu ${g}`);
  }
  for (const t of w.support.tickets) {
    const acc = accounts.get(t.organization.accountId);
    if (!acc) add(`ticket ${t.id} : compte inconnu`);
    else {
      if (acc.name !== t.organization.name)
        add(`ticket ${t.id} : organisation « ${t.organization.name} » ≠ ${acc.name}`);
      if (domainOf(t.requester.email) !== acc.domain)
        add(`ticket ${t.id} : demandeur hors du domaine du compte`);
    }
    if (t.assigneeId && !agents.has(t.assigneeId)) add(`ticket ${t.id} : agent inconnu`);
    if (!supportGroups.has(t.groupId)) add(`ticket ${t.id} : groupe inconnu`);
    for (const l of t.linkedTicketIds)
      if (!ticketIds.has(l)) add(`ticket ${t.id} : ticket lié inconnu ${l}`);
    for (const f of t.followerIds) if (!staff.has(f)) add(`ticket ${t.id} : abonné inconnu ${f}`);
    const first = t.messages[0];
    if (first?.author.kind !== 'customer' || first.at !== t.createdAt)
      add(`ticket ${t.id} : le premier message n’est pas la demande du client`);
    let previous = '';
    for (const m of t.messages) {
      if (!m.id.startsWith(`${t.id}-`)) add(`ticket ${t.id} : message ${m.id} mal numéroté`);
      if (previous && Date.parse(m.at) < Date.parse(previous))
        add(`ticket ${t.id} : messages dans le désordre`);
      previous = m.at;
      if (Date.parse(m.at) > Date.parse(t.updatedAt))
        add(`ticket ${t.id} : message après la dernière mise à jour`);
      if (m.author.kind === 'agent' && !agents.has(m.author.agentId))
        add(`ticket ${t.id} : agent inconnu dans un message`);
      if (m.macroId && !macros.has(m.macroId)) add(`ticket ${t.id} : macro inconnue`);
      if (m.mailRef && !mailIds.has(m.mailRef)) add(`ticket ${t.id} : mail inconnu ${m.mailRef}`);
    }
    if ((t.status === 'solved' || t.status === 'closed') !== (t.solvedAt !== null))
      add(`ticket ${t.id} : statut et date de résolution incohérents`);
    if (t.status === 'new' && t.messages.length > 1)
      add(`ticket ${t.id} : nouveau, mais déjà une réponse`);
  }

  // --- Inbox ------------------------------------------------------------------------------------
  const messages = new Map(w.inbox.messages.map((m) => [m.id, m]));
  const listAddresses = new Set(w.inbox.mailbox.lists.map((l) => l.address));
  const labels = new Set(w.inbox.mailbox.labels.map((l) => l.id));
  for (const m of w.inbox.messages) {
    for (const l of m.labels) if (!labels.has(l)) add(`${m.id} : libellé inconnu ${l}`);
    if (m.deliveredVia === 'list' && (!m.listAddress || !listAddresses.has(m.listAddress)))
      add(`${m.id} : liste inconnue`);
    if (m.deliveredVia === 'attached') {
      const wrapper = m.embeddedIn ? messages.get(m.embeddedIn) : undefined;
      const carried = wrapper?.attachments.some(
        (a) => a.kind === 'message' && a.messageRef === m.id,
      );
      if (!wrapper || !carried) add(`${m.id} : transfert introuvable`);
      else if (Date.parse(wrapper.date) <= Date.parse(m.date))
        add(`${m.id} : transféré avant d’avoir été écrit`);
      if (m.labels.length) add(`${m.id} : un original joint ne doit pas avoir de libellé`);
    }
    for (const a of m.attachments)
      if (a.kind === 'message' && messages.get(a.messageRef)?.embeddedIn !== m.id)
        add(`${m.id} : pièce jointe ${a.messageRef} incohérente`);
    const d = domainOf(m.from.email);
    if (d === JALON_DOMAIN && !staffEmails.has(m.from.email) && !listAddresses.has(m.from.email))
      add(`${m.id} : expéditeur de Jalon inconnu`);
  }

  // --- Feedback ---------------------------------------------------------------------------------
  const campaigns = new Set(w.feedback.npsCampaigns.map((c) => c.id));
  const forms = new Map(w.feedback.forms.map((f) => [f.id, f]));
  const platforms = new Set(w.feedback.platforms.map((p) => p.id));
  const checkAccountEmail = (what: string, accountId: string, email: string) => {
    const acc = accounts.get(accountId);
    if (!acc) add(`${what} : compte inconnu ${accountId}`);
    else if (domainOf(email) !== acc.domain) add(`${what} : ${email} hors du domaine de ${acc.id}`);
  };
  for (const c of w.feedback.comments) {
    checkAccountEmail(c.id, c.accountId, c.user.email);
    if (c.projectId) {
      const p = projects.get(c.projectId);
      if (!p) add(`${c.id} : projet ${c.projectId} absent du back-office`);
      else if (p.accountId !== c.accountId)
        add(`${c.id} : projet ${c.projectId} d’un autre compte`);
    }
  }
  for (const r of w.feedback.npsResponses) {
    checkAccountEmail(r.id, r.accountId, r.userEmail);
    if (!campaigns.has(r.campaignId)) add(`${r.id} : campagne inconnue`);
  }
  for (const r of w.feedback.formResponses) {
    checkAccountEmail(r.id, r.accountId, r.user.email);
    const form = forms.get(r.formId);
    if (!form) add(`${r.id} : formulaire inconnu`);
    else
      for (const k of Object.keys(r.answers))
        if (!form.fields.some((f) => f.key === k)) add(`${r.id} : champ ${k} absent du formulaire`);
  }
  for (const m of w.feedback.mentions)
    if (!platforms.has(m.platform)) add(`${m.id} : plateforme inconnue`);

  // --- Jalon ------------------------------------------------------------------------------------
  const members = new Map(w.jalon.members.map((m) => [m.id, m]));
  const jProjects = new Map(w.jalon.projects.map((p) => [p.id, p]));
  const tasks = new Map(w.jalon.tasks.map((t) => [t.id, t]));
  if (
    !members.has(w.jalon.organization.ownerId) ||
    members.get(w.jalon.organization.ownerId)?.role !== 'owner'
  )
    add('Jalon : propriétaire de l’organisation incohérent');
  for (const m of w.jalon.members)
    if (m.employeeId && staff.get(m.employeeId)?.email !== m.email)
      add(`${m.id} : salarié de Jalon incohérent`);
  for (const p of w.jalon.projects) {
    for (const id of [p.ownerId, ...p.memberIds, ...p.guestIds])
      if (!members.has(id)) add(`projet ${p.id} : membre inconnu ${id}`);
    for (const id of p.guestIds)
      if (members.get(id)?.role !== 'guest') add(`projet ${p.id} : ${id} n’est pas un invité`);
    if (projects.has(p.id)) add(`projet ${p.id} : identifiant déjà pris par un projet client`);
  }
  for (const t of w.jalon.tasks) {
    const p = jProjects.get(t.projectId);
    if (!p) add(`tâche ${t.id} : projet inconnu`);
    if (!t.id.startsWith(`${t.projectId}-`)) add(`tâche ${t.id} : identifiant hors de son projet`);
    if (t.assigneeId && !members.has(t.assigneeId)) add(`tâche ${t.id} : personne inconnue`);
    if (t.endDate < t.startDate) add(`tâche ${t.id} : fin avant le début`);
    if (p && !p.kanban.columns.includes(t.kanbanColumn))
      add(`tâche ${t.id} : colonne inconnue « ${t.kanbanColumn} »`);
    if (p && t.swimlane && !p.kanban.swimlanes.includes(t.swimlane))
      add(`tâche ${t.id} : couloir inconnu`);
    for (const d of t.dependencies) {
      const dep = tasks.get(d.taskId);
      if (!dep || dep.projectId !== t.projectId)
        add(`tâche ${t.id} : dépendance inconnue ${d.taskId}`);
      else if (dep.endDate > t.startDate)
        add(`tâche ${t.id} : commence avant la fin de ${d.taskId} (lien fin-début)`);
    }
  }
  for (const e of w.jalon.timeEntries) {
    const t = tasks.get(e.taskId);
    if (!t || t.projectId !== e.projectId) add(`${e.id} : tâche inconnue`);
    if (!members.has(e.userId)) add(`${e.id} : personne inconnue`);
  }
  for (const r of w.jalon.workload)
    if (!members.has(r.userId)) add(`charge : personne inconnue ${r.userId}`);
  for (const d of w.jalon.dashboards)
    for (const wdg of d.widgets)
      for (const p of wdg.projectIds) if (!jProjects.has(p)) add(`${d.id} : projet inconnu ${p}`);
  for (const id of w.jalon.settings.ai.featureIds)
    if (!w.jalon.aiFeatures.some((f) => f.id === id)) add(`Jalon : fonction IA inconnue ${id}`);

  // --- POpilot ----------------------------------------------------------------------------------
  const groups = new Map(w.popilot.groups.map((g) => [g.id, g]));
  const tickets = new Map(w.popilot.tickets.map((t) => [t.id, t]));
  const sourceText = (r: Request): string | undefined => {
    const { tool, kind, id } = r.source;
    if (tool === 'support') return w.support.tickets.find((t) => t.id === id)?.messages[0]?.body;
    if (tool === 'inbox') return messages.get(id)?.body;
    if (tool === 'backoffice') return w.backoffice.notes.find((n) => n.id === id)?.text;
    if (kind === 'comment') return w.feedback.comments.find((c) => c.id === id)?.text;
    if (kind === 'nps') return w.feedback.npsResponses.find((n) => n.id === id)?.comment;
    if (kind === 'form') {
      const f = w.feedback.formResponses.find((x) => x.id === id);
      return f && formResponseText(f);
    }
    if (kind === 'mention') return w.feedback.mentions.find((m) => m.id === id)?.text;
    return undefined;
  };
  for (const r of w.popilot.requests) {
    if (!groups.has(r.groupId)) add(`${r.id} : groupe inconnu ${r.groupId}`);
    const text = sourceText(r);
    if (text === undefined) add(`${r.id} : source introuvable ${r.source.tool}/${r.source.id}`);
    else if (!text.includes(r.quote)) add(`${r.id} : la citation n’est pas dans sa source`);
    if (r.source.via && messages.get(r.source.id)?.embeddedIn !== r.source.via)
      add(`${r.id} : transfert incohérent`);
    if (r.accountId && !accounts.has(r.accountId)) add(`${r.id} : compte inconnu`);
    if (r.prospectId && !prospects.has(r.prospectId)) add(`${r.id} : prospect inconnu`);
    if (r.author.email && r.accountId) {
      const d = domainOf(r.author.email);
      const acc = accounts.get(r.accountId);
      if (acc && d !== acc.domain && d !== JALON_DOMAIN)
        add(`${r.id} : auteur hors du domaine du compte`);
    }
    if (
      Date.parse(r.receivedAt) < Date.parse(r.expressedAt) ||
      Date.parse(r.createdAt) < Date.parse(r.receivedAt)
    )
      add(`${r.id} : dates dans le désordre`);
  }
  for (const g of w.popilot.groups) {
    if (!w.popilot.requests.some((r) => r.groupId === g.id)) add(`${g.id} : groupe sans demande`);
    for (const t of g.ticketIds)
      if (!tickets.get(t)?.groupIds.includes(g.id))
        add(`${g.id} : le ticket ${t} ne pointe pas vers le groupe`);
  }
  for (const t of w.popilot.tickets) {
    for (const g of t.groupIds)
      if (!groups.get(g)?.ticketIds.includes(t.id))
        add(`${t.id} : le groupe ${g} ne pointe pas vers le ticket`);
    for (const id of [t.parentId, t.mergedInto, ...t.dependsOn])
      if (id && !tickets.has(id)) add(`${t.id} : ticket lié inconnu ${id}`);
    if ((t.status === 'merged') !== (t.mergedInto !== null)) add(`${t.id} : fusion incohérente`);
    const open = t.status !== 'done' && t.status !== 'merged' && t.status !== 'dropped';
    if (open !== t.versions.length > 0) add(`${t.id} : versions incohérentes avec le statut`);
    if (t.versions.length) {
      const points = t.versions.reduce((s, v) => s + v.points, 0);
      if (t.storyPoints !== points) add(`${t.id} : ${t.storyPoints} points au lieu de ${points}`);
      for (const v of t.versions)
        if (COST_BY_POINTS[v.points] !== v.costEstimateUSD)
          add(`${t.id} ${v.label} : coût estimé hors barème`);
      const first = t.versions[0];
      if (first && (t.moscow !== first.moscow || t.horizon !== first.horizon))
        add(`${t.id} : MoSCoW ou horizon différents de sa première version`);
      if (t.rice) {
        const reach = new Set(
          w.popilot.requests
            .filter((r) => t.groupIds.includes(r.groupId) && r.accountId)
            .map((r) => r.accountId),
        ).size;
        if (t.rice.reach !== reach) add(`${t.id} : reach ${t.rice.reach} au lieu de ${reach}`);
        if (t.rice.effortPoints !== points) add(`${t.id} : effort RICE différent des points`);
        const score =
          Math.round(((t.rice.reach * t.rice.impact * t.rice.confidence) / (points / 13)) * 10) /
          10;
        if (Math.abs(score - t.rice.score) > 0.051)
          add(`${t.id} : score RICE ${t.rice.score} au lieu de ${score}`);
      }
    }
    if (t.status === 'done' && (t.costActualUSD === null || t.deliveredAt === null))
      add(`${t.id} : livré sans coût réel ni date`);
    if (t.story) {
      const ids = new Set(w.popilot.requests.map((r) => r.id));
      const refs = [...t.story.context.matchAll(/\[(D-\d{4})\]/g)].map((m) => m[1] ?? '');
      for (const id of [
        ...refs,
        ...t.story.evidence.map((e) => e.requestId),
        ...t.story.acceptanceCriteria.flatMap((c) => c.requestIds),
      ]) {
        if (!ids.has(id)) add(`${t.id} : la story cite une demande inconnue ${id}`);
      }
      for (const e of t.story.evidence) {
        const r = w.popilot.requests.find((x) => x.id === e.requestId);
        const text = r && sourceText(r);
        if (e.quote && text !== undefined && !text.includes(e.quote))
          add(`${t.id} : preuve « ${e.quote.slice(0, 30)}… » absente de sa source`);
      }
      for (const a of t.story.estimation.anchors)
        if (!tickets.get(a.ticketId)?.isReference)
          add(`${t.id} : ancre ${a.ticketId} qui n’est pas une référence`);
    }
  }
  const placed = new Set<string>();
  for (const e of w.popilot.roadmap.entries) {
    const v = tickets.get(e.ticketId)?.versions.find((x) => x.label === e.version);
    if (!v) add(`roadmap : version inconnue ${e.ticketId} ${e.version}`);
    else if (v.horizon !== e.horizon || v.points !== e.points || v.moscow !== e.moscow)
      add(`roadmap : ${e.ticketId} ${e.version} différent du ticket`);
    const key = `${e.ticketId}/${e.version}`;
    if (placed.has(key)) add(`roadmap : ${key} placé deux fois`);
    placed.add(key);
  }
  for (const t of w.popilot.tickets)
    for (const v of t.versions)
      if (!placed.has(`${t.id}/${v.label}`)) add(`roadmap : ${t.id} ${v.label} absent`);
  for (const h of ['short', 'medium', 'long'] as const) {
    const ranks = w.popilot.roadmap.entries.filter((e) => e.horizon === h).map((e) => e.rank);
    if (ranks.some((r, i) => r !== i + 1)) add(`roadmap : rangs de « ${h} » non consécutifs`);
  }
  const short = w.popilot.roadmap.horizons.find((h) => h.id === 'short');
  if (short?.capacityPoints) {
    const lim = shortTermLimits(short.capacityPoints);
    const load = shortTermLoad(w.popilot.roadmap);
    if (load.must > lim.must) add(`roadmap : Must ${load.must} > ${lim.must}`);
    if (load.must + load.should > lim.mustShould)
      add(`roadmap : Must + Should ${load.must + load.should} > ${lim.mustShould}`);
    if (load.must + load.should + load.could > lim.total)
      add(`roadmap : ${load.must + load.should + load.could} points > ${lim.total}`);
  }
  for (const d of w.popilot.docs)
    for (const id of d.ticketIds) if (!tickets.has(id)) add(`${d.id} : ticket inconnu ${id}`);

  // --- Scenarios --------------------------------------------------------------------------------
  const avantIds = new Set<string>([
    ...w.support.tickets.map((t) => t.id),
    ...w.inbox.messages.map((m) => m.id),
    ...w.feedback.comments.map((c) => c.id),
    ...w.feedback.npsResponses.map((n) => n.id),
    ...w.feedback.formResponses.map((f) => f.id),
    ...w.feedback.mentions.map((m) => m.id),
    ...w.backoffice.notes.map((n) => n.id),
  ]);
  const liveIds = new Set<string>();
  for (const s of w.scenarios) {
    if (s.size !== s.arrivals.length)
      add(`${s.id} : ${s.arrivals.length} arrivées au lieu de ${s.size}`);
    let offset = -1;
    s.arrivals.forEach((a, i) => {
      if (a.seq !== i + 1) add(`${a.id} : rang ${a.seq} au lieu de ${i + 1}`);
      if (!a.id.startsWith(`${s.id}-`)) add(`${a.id} : hors de son scénario`);
      if (a.offsetMs < offset) add(`${a.id} : arrive avant la précédente`);
      if (a.delayMs !== a.offsetMs - Math.max(offset, 0)) add(`${a.id} : délai incohérent`);
      offset = a.offsetMs;
      if (Date.parse(a.at) <= Date.parse('2026-11-27T09:00:00+01:00'))
        add(`${a.id} : arrive avant la dernière validation de l’état « avant »`);
      for (const rec of [a.payload, ...a.attached]) {
        if (avantIds.has(rec.id)) add(`${a.id} : ${rec.id} existe déjà dans l’état « avant »`);
        if (liveIds.has(rec.id)) add(`${a.id} : ${rec.id} déjà utilisé par une autre arrivée`);
        liveIds.add(rec.id);
      }
      for (const problem of checkArrival(a, accounts, prospects, staff, w))
        add(`${a.id} : ${problem}`);
    });
  }
  return issues;
}

function checkArrival(
  a: Arrival,
  accounts: Map<string, Backoffice['accounts'][number]>,
  prospects: Map<string, Backoffice['prospects'][number]>,
  staff: Map<string, Backoffice['staff'][number]>,
  w: WorldData,
): string[] {
  const out: string[] = [];
  const accountEmail = (accountId: string, email: string) => {
    const acc = accounts.get(accountId);
    if (!acc) out.push(`compte inconnu ${accountId}`);
    else if (domainOf(email) !== acc.domain) out.push(`${email} hors du domaine de ${accountId}`);
  };
  switch (a.kind) {
    case 'ticket': {
      const acc = accounts.get(a.payload.organization.accountId);
      if (!acc || acc.name !== a.payload.organization.name) out.push('organisation incohérente');
      accountEmail(a.payload.organization.accountId, a.payload.requester.email);
      break;
    }
    case 'comment':
      accountEmail(a.payload.accountId, a.payload.user.email);
      if (
        a.payload.projectId &&
        w.backoffice.projects.find((p) => p.id === a.payload.projectId)?.accountId !==
          a.payload.accountId
      )
        out.push('projet incohérent');
      break;
    case 'nps':
      accountEmail(a.payload.accountId, a.payload.userEmail);
      break;
    case 'form':
      accountEmail(a.payload.accountId, a.payload.user.email);
      if (!w.feedback.forms.some((f) => f.id === a.payload.formId)) out.push('formulaire inconnu');
      break;
    case 'note':
      if (!staff.has(a.payload.authorId)) out.push('auteur inconnu');
      if (a.payload.prospectId && !prospects.has(a.payload.prospectId))
        out.push('prospect inconnu');
      break;
    case 'email':
      for (const m of a.attached)
        if (
          m.embeddedIn !== a.payload.id ||
          !a.payload.attachments.some((x) => x.kind === 'message' && x.messageRef === m.id)
        )
          out.push(`original ${m.id} mal joint`);
      break;
    case 'mention':
      break;
  }
  if (!arrivalText(a).trim()) out.push('texte vide');
  return out;
}
