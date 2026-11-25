/**
 * The consolidation (cahier V2 § 3, « quand N éléments attendent, ou selon un horaire »), a task by
 * steps, one model call per step at most:
 *
 * 1. **group** (code): the groups the batch touched, created ones included; which get a ticket
 *    (`regles-tri.md` § Un ticket: a bug, two customer accounts, or a strong signal), which stay in
 *    observation, which tickets get an update;
 * 2. **ticket** (one step per ticket): `write_ticket` for a created ticket, `update_ticket` for the
 *    others (evidence added; context, justification, open questions when a fact changes);
 * 3. **reprioritize** (one step): the moves proposed by the model, checked by the code (capacity of
 *    the cycle, balance, no effect of a hidden instruction), the roadmap's ranks computed again;
 * 4. **draft** (one step per element with requests): the route by code, the text by `write_draft`;
 * 5. **review** (code): « À valider » written (`review.ts`), the live test ends.
 */
import {
  type DraftInput,
  draftProblems,
  writeDraft,
} from '@popilot/ai/pipelines/orchestration/drafts.ts';
import {
  type Evidence,
  type NewTicketOutput,
  type TicketStoryOutput,
  updateTicket,
  writeTicket,
  writeTicketStory,
} from '@popilot/ai/pipelines/orchestration/tickets.ts';
import type { Change, Run } from '@popilot/popilot-api';
import { POINTS } from '@popilot/world-data/common';
import {
  type Group,
  popilot,
  type Request,
  StorySchema,
  type Ticket,
} from '@popilot/world-data/popilot';
import type { StepContext, StepOutcome } from '../runs/runner.ts';
import { BATCH_TASK, type Orchestrator, sourceLabel } from './engine.ts';
import { accountLine } from './enrich.ts';
import { pendingStep } from './events.ts';
import {
  ANCHORS,
  COST_SCALE,
  claudeCost,
  cycleLimits,
  dollars,
  euros,
  HORIZON_LABELS,
  later,
  MOSCOW_LABELS,
  PLAN_LABELS,
  PRIORITY_LABELS,
  PRODUCT,
  plural,
  plusMinutes,
  staffName,
} from './product.ts';
import type {
  ArrivalRecord,
  BatchRecord,
  DraftRecord,
  TicketChange,
  TicketJob,
} from './records.ts';
import { type Reprioritize, reprioritize } from './reprioritize-apply.ts';
import { buildReview, reviewCounts, sendAutoDrafts } from './review.ts';
import { routeDraft } from './routing.ts';
import { liveTestView } from './views.ts';

type Outcome = StepOutcome<{ batchId: string }>;

const STATUS_LABELS: Record<string, string> = {
  todo: 'à faire',
  in_progress: 'en cours',
  done: 'livrée',
};

/** « Cycle hiver : 30/11/2026 → 08/01/2027 … », for the drafts (a date the model must not invent). */
const CYCLE_PERIOD =
  popilot.roadmap.horizons.find((h) => h.id === 'short')?.period.split(' (')[0] ?? 'cycle en cours';

/** « 30/11/2026 → 08/01/2027 », the dates of the cycle. */
const CYCLE_DATES = CYCLE_PERIOD.replace(/^[^:]*:\s*/, '');

/**
 * What the drafts are told of a ticket (its state and when), one sentence. A ticket already being
 * developed is not « au programme du cycle » that starts on Monday: its work has begun and goes on
 * in that cycle, version by version (seconde revue du 25/11, n9: three drafts said JAL-157 was both
 * « en cours de développement » and « au programme du cycle d’hiver qui démarre lundi »).
 */
export function ticketFact(t: Ticket): string {
  const prio = t.priority ? `, priorité ${PRIORITY_LABELS[t.priority] ?? t.priority}` : '';
  if (t.status === 'in_progress') {
    const versions = t.versions
      .filter((v) => v.status !== 'done')
      .map(
        (v) =>
          `${v.label} « ${v.title} » ${v.status === 'in_progress' ? 'en cours de développement' : v.horizon === 'short' ? 'à suivre dans ce cycle' : `prévue au ${HORIZON_LABELS[v.horizon] ?? v.horizon}`}`,
      );
    return `Ticket ${t.id} « ${t.title} » : développement déjà commencé, il se poursuit dans le cycle d’hiver (${CYCLE_DATES}), qui commence lundi${versions.length > 0 ? ` (${versions.join(' ; ')})` : ''}${prio}.`;
  }
  return `Ticket ${t.id} « ${t.title} » : ${t.status === 'ready' ? 'prêt à démarrer, le développement n’a pas commencé' : t.status === 'done' ? 'livré' : 'à l’étude'}${prio}${t.horizon ? `, ${t.horizon === 'short' ? `au programme du cycle en cours (${CYCLE_PERIOD})` : HORIZON_LABELS[t.horizon]}` : ''}.`;
}

/** Creates a batch of the waiting arrivals and starts its task. */
export async function startBatch(
  o: Orchestrator,
  waiting: ArrivalRecord[],
  reason: string,
): Promise<string> {
  const id = o.store.nextId('batch', (n) => `B-${String(n).padStart(2, '0')}`);
  const at = plusMinutes(
    waiting.reduce((max, a) => later(max, a.source.at), waiting[0]?.source.at ?? o.worldNow()),
    2,
  );
  const runId = `run-${id}`;
  // The world's clock reaches the batch's time (two minutes after its last arrival), so that its
  // steps are dated after it, never before (m6); it never goes back.
  if (Date.parse(at) > o.worldMs()) o.setClock(at);
  const batch: BatchRecord = {
    id,
    at,
    reason,
    arrivalIds: waiting.map((a) => a.id),
    runId,
    phase: 'group',
    groupIds: [],
    newGroupIds: [],
    watching: [],
    ticketJobs: [],
    ticketIndex: 0,
    ticketChanges: [],
    moves: [],
    unchanged: [],
    arbitration: null,
    drafts: [],
    draftIndex: 0,
    reviewGroupIds: [],
  };
  o.store.put('v2.batches', [batch]);
  o.store.put(
    'v2.arrivals',
    waiting.map((a) => ({ ...a, batchId: id })),
  );
  o.store.update((s) => {
    if (s.liveTest && s.liveTest.state === 'running') s.liveTest.state = 'consolidating';
  });
  const run: Run = {
    id: runId,
    kind: 'batch',
    arrivalId: null,
    at,
    status: 'queued',
    channel: null,
    title: `Consolidation de ${waiting.length} élément${waiting.length > 1 ? 's' : ''}`,
    meta: reason,
    steps: [
      pendingStep('group', 'group', 'Regroupement'),
      pendingStep('reprioritize', 'reprioritize', 'Repriorisation'),
      pendingStep('review', 'review', '« À valider »'),
    ],
    durationMs: 0,
    costUsd: 0,
    original: null,
    outcome: null,
  };
  o.saveRun(run);
  const test = o.store.state().liveTest;
  if (test) o.host.events.emit({ type: 'test', test: liveTestView(o, test) });
  await o.host.startTask(BATCH_TASK, { batchId: id });
  return id;
}

function batchOf(o: Orchestrator, id: string): BatchRecord | undefined {
  return o.store.get<BatchRecord>('v2.batches', id);
}

function saveBatch(o: Orchestrator, b: BatchRecord): void {
  o.store.put('v2.batches', [b]);
}

/** Inserts steps in a batch's run (one per ticket, one per draft) before a step. */
function insertSteps(o: Orchestrator, runId: string, before: string, steps: Run['steps']): void {
  const run = o.run(runId);
  if (!run) return;
  const at = run.steps.findIndex((s) => s.id === before);
  const list = [...run.steps];
  list.splice(at < 0 ? list.length : at, 0, ...steps);
  o.saveRun({ ...run, steps: list });
}

/** One step of a batch. */
export async function batchStep(o: Orchestrator, id: string, ctx: StepContext): Promise<Outcome> {
  const b = batchOf(o, id);
  if (!b) return { done: true, result: null, label: 'Lot inconnu' };
  switch (b.phase) {
    case 'group':
      return groupPhase(o, b);
    case 'ticket':
      return ticketPhase(o, b, ctx);
    case 'reprioritize':
      return reprioritizePhase(o, b, ctx);
    case 'story':
      return storyPhase(o, b, ctx);
    case 'draft':
      return draftPhase(o, b, ctx);
    case 'review':
      return reviewPhase(o, b);
    default:
      return { done: true, result: null };
  }
}

// ─── 1. group ──────────────────────────────────────────────────────────────────────────────────

/** Distinct customer accounts of a set of requests. */
function accountsOf(requests: readonly Request[]): Set<string> {
  return new Set(requests.map((r) => r.accountId).filter((x): x is string => x !== null));
}

function groupPhase(o: Orchestrator, b: BatchRecord): Outcome {
  o.startStep(b.runId, 'group', 'Groupes touchés, seuils des tickets');
  const t0 = o.host.now();
  const arrivals = b.arrivalIds.map((id) => o.arrival(id)).filter((a): a is ArrivalRecord => !!a);
  const requests = o.store.requests();
  const batchRequestIds = new Set(arrivals.flatMap((a) => a.requestIds));
  const groupIds = [...new Set(arrivals.flatMap((a) => a.groupIds))];
  const newGroupIds = arrivals.flatMap((a) => a.newGroupIds);
  const groups = new Map(o.store.groups().map((g) => [g.id, g]));
  const tickets = new Map(o.store.tickets().map((t) => [t.id, t]));
  const jobs: TicketJob[] = [];
  const watching: string[] = [];
  const updates = new Map<string, Set<string>>();
  const log: string[] = [];
  const changedGroups: Group[] = [];
  for (const gid of groupIds) {
    const g = groups.get(gid);
    if (!g) continue;
    const reqs = requests.filter((r) => r.groupId === gid);
    const open = g.ticketIds
      .map((t) => tickets.get(t))
      .filter((t): t is Ticket => !!t && t.status !== 'merged' && t.status !== 'dropped');
    if (open.length > 0) {
      for (const t of open.slice(0, 1))
        updates.set(t.id, (updates.get(t.id) ?? new Set()).add(gid));
      continue;
    }
    const accounts = accountsOf(reqs);
    const strong = reqs.some(
      (r) =>
        batchRequestIds.has(r.id) &&
        (r.signals.includes('sales_blocker') || r.signals.includes('churn_risk')),
    );
    if (g.kind === 'to_clarify') {
      watching.push(gid);
      log.push(`${gid} ${g.title} : à préciser, en observation, sans ticket`);
    } else if (g.kind === 'bug' || accounts.size >= 2 || strong) {
      jobs.push({ kind: 'create', groupId: gid });
      log.push(
        `${gid} ${g.title} : ticket à créer (${g.kind === 'bug' ? 'bug' : accounts.size >= 2 ? `${accounts.size} comptes` : 'signal fort'})`,
      );
      if (g.status !== 'open') changedGroups.push({ ...g, status: 'open' });
    } else {
      watching.push(gid);
      log.push(`${gid} ${g.title} : ${accounts.size} compte, en observation`);
    }
  }
  for (const [ticketId, gids] of updates) {
    jobs.push({ kind: 'update', ticketId, groupIds: [...gids] });
    log.push(`${ticketId} : mis à jour (${[...gids].join(', ')})`);
  }
  o.store.putGroups(changedGroups);
  const roadmapBefore = o.store.roadmap().entries;
  o.endStep(b.runId, 'group', {
    status: 'done',
    durationMs: o.host.now() - t0,
    detail: `${groupIds.length} groupe${groupIds.length > 1 ? 's' : ''} touché${groupIds.length > 1 ? 's' : ''}, ${newGroupIds.length} nouveau${newGroupIds.length > 1 ? 'x' : ''}`,
    input: `${arrivals.length} éléments, ${batchRequestIds.size} demandes`,
    output: `${plural(jobs.filter((j) => j.kind === 'create').length, 'ticket')} à créer, ${updates.size} à mettre à jour, ${watching.length} en observation`,
    log,
  });
  insertSteps(
    o,
    b.runId,
    'reprioritize',
    jobs.map((j, i) =>
      pendingStep(
        `ticket-${i + 1}`,
        'ticket',
        j.kind === 'create' ? `Ticket créé (${j.groupId})` : `Ticket ${j.ticketId} mis à jour`,
      ),
    ),
  );
  saveBatch(o, {
    ...b,
    phase: jobs.length > 0 ? 'ticket' : 'reprioritize',
    groupIds,
    newGroupIds,
    watching,
    ticketJobs: jobs,
    roadmapBefore,
  });
  return { state: { batchId: b.id }, label: 'Regroupement' };
}

// ─── 2. tickets ────────────────────────────────────────────────────────────────────────────────

function evidenceOf(
  o: Orchestrator,
  requests: readonly Request[],
  newIds: Set<string>,
): Evidence[] {
  const arrivals = o.store.list<ArrivalRecord>('v2.arrivals');
  return requests.map((r) => {
    const a = arrivals.find((x) => x.requestIds.includes(r.id));
    const account = a?.enrichment
      ? accountLine(a.enrichment, r.author.name ?? '?')
      : accountName(r);
    return {
      id: r.id,
      quote: r.quote,
      account,
      date: r.receivedAt.slice(0, 10),
      signals: r.signals,
      isNew: newIds.has(r.id),
    };
  });
}

function accountName(r: Request): string {
  return r.accountId ?? r.prospectId ?? r.author.name ?? 'inconnu';
}

/** Accounts of requests, one line each (for the prompts). */
async function accountLines(o: Orchestrator, requests: readonly Request[]): Promise<string[]> {
  const tools = await o.host.tools();
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const r of requests) {
    const id = r.accountId ?? r.prospectId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (r.accountId) {
      const a = await tools.backoffice.account(r.accountId);
      if (a)
        lines.push(
          `${a.name} · ${PLAN_LABELS[a.plan] ?? a.plan} · ${euros(a.arrEUR)} · ${a.followUp === 'am' ? `AM ${staffName(a.accountManagerId) ?? ''}` : 'self-serve'}`,
        );
    } else if (r.prospectId) {
      const p = await tools.backoffice.prospect(r.prospectId);
      if (p)
        lines.push(
          `${p.name} · prospect ${PLAN_LABELS[p.plan] ?? p.plan} · ${euros(p.potentialArrEUR)} potentiels · décision ${p.decisionDate ?? '—'}`,
        );
    }
    if (lines.length >= 25) break;
  }
  return lines;
}

function capacityText(o: Orchestrator): string {
  const roadmap = o.store.roadmap();
  const load = { must: 0, should: 0, could: 0, wont: 0 };
  for (const e of roadmap.entries) if (e.horizon === 'short') load[e.moscow] += e.points;
  const l = cycleLimits();
  return `Capacité ${l.total} points. Charge : Must ${load.must} (limite ${l.must}), Must + Should ${load.must + load.should} (limite ${l.mustShould}), Could ${load.could}.`;
}

function dateOnly(iso: string): string {
  return iso.slice(0, 10);
}

/** The ticket POpilot creates from the model's text: the computations by code. */
export function buildTicket(
  id: string,
  out: NewTicketOutput,
  group: Group,
  requests: readonly Request[],
  at: string,
): Ticket {
  const versions = out.versions.map((v) => ({
    label: v.label,
    title: v.title,
    scope: v.scope,
    points: v.points,
    horizon: v.horizon,
    moscow: v.moscow,
    status: 'todo' as const,
    costEstimateUSD: claudeCost(v.points),
  }));
  const points = versions.reduce((n, v) => n + v.points, 0);
  const reach = accountsOf(requests).size;
  const impact = Number(out.impact) as 3 | 2 | 1 | 0.5 | 0.25;
  const confidence = Number(out.confidence) as 1 | 0.8 | 0.5;
  const weeks = Math.max(0.01, Math.round((points / 13) * 100) / 100);
  const anchor = ANCHORS.find((a) => a.id === out.anchor) ?? ANCHORS[0];
  const estimatePoints = (POINTS.find((p) => p >= points) ?? 40) as (typeof POINTS)[number];
  const story = StorySchema.safeParse({
    personaId: 'client',
    asA: out.asA,
    iWant: out.iWant,
    soThat: out.soThat,
    context: out.context,
    evidence: requests.map((r) => ({ requestId: r.id, quote: r.quote })),
    acceptanceCriteria: out.acceptanceCriteria.map((c) => ({
      title: c.title,
      kind: c.kind,
      steps: c.steps.map((s) => ({
        keyword:
          s.keyword === 'Étant donné que' && /^[aeiouyéèêh]/i.test(s.text)
            ? "Étant donné qu'"
            : s.keyword,
        text: s.keyword === 'Étant donné que' && /^[aeiouyéèêh]/i.test(s.text) ? s.text : s.text,
      })),
      requestIds: [],
    })),
    rules: out.rules,
    edgeCases: out.edgeCases,
    outOfScope: out.outOfScope,
    dependencies: [],
    openQuestions: out.openQuestions,
    estimation: {
      points: estimatePoints,
      confidence: confidence === 1 ? 'high' : confidence === 0.8 ? 'medium' : 'low',
      anchors: anchor
        ? [
            {
              ticketId: anchor.id,
              points: anchor.points as (typeof POINTS)[number],
              comparison:
                points < anchor.points ? 'smaller' : points > anchor.points ? 'larger' : 'similar',
              // The comparison in one line; the reasoning is the estimation's (said once, m5).
              rationale: `Comparée à ${anchor.id} « ${anchor.title} » (${anchor.points} points)`,
            },
          ]
        : [],
      rationale: out.estimationRationale,
    },
    invest: (
      ['independent', 'negotiable', 'valuable', 'estimable', 'small', 'testable'] as const
    ).map((criterion) => ({ criterion, ok: true, comment: '' })),
    definitionOfReady: [
      {
        item: 'Critères d’acceptation testables',
        ok: out.acceptanceCriteria.length >= 3,
        note: '',
      },
      { item: 'Estimée par comparaison à une référence', ok: true, note: anchor?.id ?? '' },
      {
        item: 'Questions ouvertes tranchées',
        ok: out.openQuestions.length === 0,
        note: plural(out.openQuestions.length, 'question'),
      },
      { item: 'Relue et validée par le PO', ok: false, note: 'À valider' },
    ],
  });
  const first = versions[0];
  const description = [
    `**Origine** : créé par POpilot le ${at.slice(8, 10)}/${at.slice(5, 7)} à partir du groupe ${group.id} (${group.title}), ${plural(requests.length, 'demande')} de ${plural(reach, 'client')}.`,
    '',
    out.summary,
    ...(out.technical.length > 0
      ? ['', '## Détails techniques', ...out.technical.map((t) => `- ${t}`)]
      : []),
  ].join('\n');
  return {
    id,
    title: out.title,
    summary: out.summary,
    description,
    type: out.type,
    area: group.area,
    status: 'idea',
    priority: out.priority,
    moscow: first?.moscow ?? null,
    horizon: first?.horizon ?? null,
    justification: out.justification,
    groupIds: [group.id],
    parentId: null,
    mergedInto: null,
    dependsOn: [],
    objectiveIds: [],
    storyPoints: points,
    versions,
    rice: {
      reach,
      impact,
      confidence,
      effortPoints: points,
      effortWeeks: weeks,
      score: Math.round(((reach * impact * confidence) / weeks) * 10) / 10,
    },
    costEstimateUSD: versions.reduce((n, v) => n + v.costEstimateUSD, 0),
    costActualUSD: null,
    isReference: false,
    labels: ['popilot'],
    createdAt: dateOnly(at),
    updatedAt: dateOnly(at),
    deliveredAt: null,
    origin: 'popilot',
    story: story.success ? story.data : null,
  };
}

async function ticketPhase(o: Orchestrator, b: BatchRecord, ctx: StepContext): Promise<Outcome> {
  const job = b.ticketJobs[b.ticketIndex];
  const stepId = `ticket-${b.ticketIndex + 1}`;
  if (!job) {
    saveBatch(o, { ...b, phase: 'reprioritize' });
    return { state: { batchId: b.id } };
  }
  const arrivals = b.arrivalIds.map((id) => o.arrival(id)).filter((a): a is ArrivalRecord => !!a);
  const batchRequestIds = new Set(arrivals.flatMap((a) => a.requestIds));
  const requests = o.store.requests();
  let change: TicketChange | null = null;
  try {
    if (job.kind === 'create') {
      const group = o.store.groups().find((g) => g.id === job.groupId);
      if (!group) throw new Error(`Groupe ${job.groupId} introuvable.`);
      o.startStep(b.runId, stepId, `Rédaction du ticket du groupe ${group.id}`);
      const reqs = requests.filter((r) => r.groupId === group.id);
      const groupArrivals = arrivals.filter((a) => a.groupIds.includes(group.id));
      const groupFacts = [
        ...new Set(
          groupArrivals.flatMap((a) => [
            ...(a.reading?.facts ?? []),
            ...(a.enrichment?.facts ?? []),
          ]),
        ),
      ];
      const { output, meta } = await writeTicket(o.host.ai(), PRODUCT, {
        group,
        evidence: evidenceOf(o, reqs, batchRequestIds),
        accounts: await accountLines(o, reqs),
        facts: groupFacts,
        anchors: ANCHORS,
        capacity: capacityText(o),
        costScale: COST_SCALE,
      });
      o.countCall(ctx, meta);
      const id = o.store.nextId('ticket', (n) => `JAL-${n}`);
      const ticket = buildTicket(id, output, group, reqs, b.at);
      o.store.putTickets([ticket]);
      const current = o.store.groups().find((g) => g.id === group.id) ?? group;
      o.store.putGroups([{ ...current, status: 'open', ticketIds: [...current.ticketIds, id] }]);
      const roadmap = o.store.roadmap();
      o.store.putRoadmap({
        ...roadmap,
        entries: [
          ...roadmap.entries,
          ...ticket.versions.map((v) => ({
            horizon: v.horizon,
            rank: 9_999,
            ticketId: id,
            version: v.label,
            points: v.points,
            moscow: v.moscow,
          })),
        ],
      });
      change = {
        ticketId: id,
        action: 'created',
        before: null,
        after: ticket,
        changes: [
          {
            field: 'ticket',
            kind: 'added',
            before: null,
            after: `${id} ${ticket.title}`,
            why: `Groupe ${group.id} : ${group.kind === 'bug' ? 'un bug confirmé a son ticket tout de suite' : `${accountsOf(reqs).size} comptes`}`,
          },
          {
            field: 'priorité',
            kind: 'added',
            before: null,
            after: ticket.priority
              ? (PRIORITY_LABELS[ticket.priority] ?? String(ticket.priority))
              : '—',
            why: ticket.justification ?? 'Priorité proposée à la création',
          },
          ...ticket.versions.map((v) => ({
            field: `version ${v.label}`,
            kind: 'added' as const,
            before: null,
            after: `${v.title} · ${v.points} pts · ${HORIZON_LABELS[v.horizon] ?? v.horizon} · ${MOSCOW_LABELS[v.moscow] ?? v.moscow} · environ ${dollars(v.costEstimateUSD)} avec Claude Code`,
            why: v.scope ?? 'Découpage proposé à la création',
          })),
        ],
        newFacts: [],
        arrivalIds: groupArrivals.map((a) => a.id),
        groupIds: [group.id],
        reason: null,
      };
      o.endStep(b.runId, stepId, {
        status: 'done',
        meta,
        detail: `${id} ${ticket.title}`,
        input: `${group.id} · ${plural(reqs.length, 'demande')}`,
        output: `Priorité ${ticket.priority ? (PRIORITY_LABELS[ticket.priority] ?? ticket.priority) : '—'} · ${ticket.versions.map((v) => `${v.label} ${v.points} pts (${HORIZON_LABELS[v.horizon] ?? v.horizon})`).join(', ')}`,
        log: [ticket.justification ?? ''],
      });
    } else {
      const before = o.store.tickets().find((t) => t.id === job.ticketId);
      if (!before) throw new Error(`Ticket ${job.ticketId} introuvable.`);
      o.startStep(b.runId, stepId, `Ce que changent les nouvelles demandes de ${before.id}`);
      const reqs = requests.filter((r) => before.groupIds.includes(r.groupId));
      const fresh = reqs.filter((r) => batchRequestIds.has(r.id));
      const old = reqs.filter((r) => !batchRequestIds.has(r.id));
      const groupArrivals = arrivals.filter((a) =>
        a.groupIds.some((g) => job.groupIds.includes(g)),
      );
      const ticketFacts = [
        ...new Set(
          groupArrivals.flatMap((a) => [
            ...(a.reading?.facts ?? []),
            ...(a.enrichment?.facts ?? []),
          ]),
        ),
      ];
      const group = o.store.groups().find((g) => g.id === job.groupIds[0]);
      const { output, meta } = await updateTicket(o.host.ai(), PRODUCT, {
        ticket: {
          id: before.id,
          title: before.title,
          summary: before.summary,
          priority: before.priority,
          status: before.status,
          justification: before.justification,
          context: before.story?.context ?? null,
          openQuestions: before.story?.openQuestions ?? [],
          versions: before.versions.map(
            (v) =>
              `${v.label} ${v.title} (${v.points} pts, ${HORIZON_LABELS[v.horizon] ?? v.horizon}, ${MOSCOW_LABELS[v.moscow] ?? v.moscow}, ${STATUS_LABELS[v.status] ?? v.status})`,
          ),
        },
        group: { id: group?.id ?? job.groupIds[0] ?? '', title: group?.title ?? '' },
        accountsBefore: await accountLines(o, old),
        evidence: evidenceOf(o, fresh, batchRequestIds),
        facts: ticketFacts,
      });
      o.countCall(ctx, meta);
      const after = structuredClone(before);
      const changes: Change[] = [];
      const why = output.newFacts[0] ?? output.summary;
      after.updatedAt = dateOnly(b.at);
      changes.push({
        field: 'preuves',
        kind: 'added',
        before: null,
        after: fresh
          .map((r) => `${r.id} « ${r.quote.slice(0, 90)}${r.quote.length > 90 ? '…' : ''} »`)
          .join(' ; '),
        why: 'Nouvelle demande rattachée à son groupe',
      });
      if (after.story) {
        after.story.evidence = [
          ...after.story.evidence,
          ...fresh.map((r) => ({ requestId: r.id, quote: r.quote })),
        ];
        if (output.contextAddition)
          after.story.context = `${after.story.context}\n\n${output.contextAddition}`;
        if (output.openQuestions.length > 0)
          after.story.openQuestions = [...after.story.openQuestions, ...output.openQuestions];
      } else if (output.contextAddition || output.openQuestions.length > 0) {
        after.description = [
          after.description,
          '',
          `**Mise à jour du ${b.at.slice(8, 10)}/${b.at.slice(5, 7)}** : ${output.contextAddition ?? ''}`,
          ...output.openQuestions.map((q) => `- Question ouverte : ${q}`),
        ]
          .join('\n')
          .trim();
      }
      if (output.contextAddition)
        changes.push({
          field: 'contexte',
          kind: 'added',
          before: null,
          after: output.contextAddition,
          why,
        });
      for (const q of output.openQuestions)
        changes.push({ field: 'question ouverte', kind: 'added', before: null, after: q, why });
      if (output.justification && output.justification !== before.justification) {
        after.justification = output.justification;
        changes.push({
          field: 'justification',
          kind: 'changed',
          before: before.justification,
          after: output.justification,
          why,
        });
      }
      if (after.rice) {
        const reach = accountsOf(reqs).size;
        if (reach !== after.rice.reach) {
          changes.push({
            field: 'RICE · portée (comptes)',
            kind: 'changed',
            before: String(after.rice.reach),
            after: String(reach),
            why: 'Comptes distincts des demandes de ses groupes',
          });
          const score =
            Math.round(
              ((reach * after.rice.impact * after.rice.confidence) / after.rice.effortWeeks) * 10,
            ) / 10;
          after.rice = { ...after.rice, reach, score };
        }
      }
      o.store.putTickets([after]);
      change = {
        ticketId: before.id,
        action: 'updated',
        before,
        after,
        changes,
        newFacts: output.newFacts,
        arrivalIds: groupArrivals.map((a) => a.id),
        groupIds: job.groupIds,
        reason: why,
      };
      o.endStep(b.runId, stepId, {
        status: 'done',
        meta,
        detail: `${before.id} : ${output.summary}`,
        input: plural(fresh.length, 'nouvelle demande', 'nouvelles demandes'),
        output:
          output.newFacts.length > 0
            ? `Fait nouveau : ${output.newFacts.join(' ; ')}`
            : 'Preuve ajoutée, rien d’autre ne change',
        log: changes.map((c) => `${c.field} : ${c.after ?? ''}`),
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    o.endStep(b.runId, stepId, { status: 'error', detail: message, log: [message] });
  }
  const fresh = batchOf(o, b.id) ?? b;
  const next = fresh.ticketIndex + 1;
  saveBatch(o, {
    ...fresh,
    ticketChanges: change ? [...fresh.ticketChanges, change] : fresh.ticketChanges,
    ticketIndex: next,
    phase: next < fresh.ticketJobs.length ? 'ticket' : 'reprioritize',
  });
  o.host.events.emit({ type: 'data', changed: ['tickets', 'groups'] });
  return { state: { batchId: b.id }, label: 'Ticket' };
}

// ─── 3. reprioritize ───────────────────────────────────────────────────────────────────────────

async function reprioritizePhase(
  o: Orchestrator,
  b: BatchRecord,
  ctx: StepContext,
): Promise<Outcome> {
  const fresh = batchOf(o, b.id) ?? b;
  let result: Reprioritize | null = null;
  if (fresh.ticketChanges.length === 0) {
    o.endStep(b.runId, 'reprioritize', { status: 'skipped', detail: 'Aucun ticket touché' });
  } else {
    o.startStep(b.runId, 'reprioritize', 'Faits nouveaux, équilibre, capacité du cycle');
    try {
      result = await reprioritize(o, fresh, ctx);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      o.endStep(b.runId, 'reprioritize', { status: 'error', detail: message, log: [message] });
    }
  }
  const after = batchOf(o, b.id) ?? fresh;
  const arrivals = after.arrivalIds
    .map((id) => o.arrival(id))
    .filter((a): a is ArrivalRecord => !!a);
  const drafts: DraftRecord[] = [];
  for (const a of arrivals) {
    if (!a.reading || a.requestIds.length === 0) continue;
    const route = routeDraft(a.source, a.reading, a.enrichment);
    if (route.mode === null) continue;
    drafts.push({
      id: `${after.id}-draft-${drafts.length + 1}`,
      arrivalId: a.id,
      mode: route.mode,
      rule: route.rule,
      to: route.to,
      cc: route.cc,
      via: route.via,
      delivery: route.delivery,
      subject: a.source.title.startsWith('Re:') ? a.source.title : `Re: ${a.source.title}`,
      body: '',
      customerReply: null,
      hypotheses: [],
      requestIds: a.requestIds,
      state: 'draft',
      deliveredAt: null,
      deliveredLabel: null,
      edited: false,
      problems: [],
    });
  }
  // A ticket that enters the cycle without a user story gets one, proposed in « À valider » (🔥 7).
  const before = new Set(
    (after.roadmapBefore ?? []).filter((e) => e.horizon === 'short').map((e) => e.ticketId),
  );
  const tickets = new Map(o.store.tickets().map((t) => [t.id, t]));
  const storyJobs = [
    ...new Set(
      o.store
        .roadmap()
        .entries.filter((e) => e.horizon === 'short' && !before.has(e.ticketId))
        .map((e) => e.ticketId),
    ),
  ].filter((id) => tickets.get(id)?.story === null);
  insertSteps(o, b.runId, 'review', [
    ...storyJobs.map((id) => pendingStep(`story-${id}`, 'ticket', `User story de ${id}`)),
    ...drafts.map((d, i) => pendingStep(`draft-${i + 1}`, 'draft', `Brouillon pour ${d.to.name}`)),
  ]);
  saveBatch(o, {
    ...after,
    moves: result?.moves ?? after.moves,
    unchanged: result?.unchanged ?? after.unchanged,
    arbitration: result?.summary ?? after.arbitration,
    drafts,
    draftIndex: 0,
    storyJobs,
    storyIndex: 0,
    phase: storyJobs.length > 0 ? 'story' : drafts.length > 0 ? 'draft' : 'review',
  });
  return { state: { batchId: b.id }, label: 'Repriorisation' };
}

// ─── 3 bis. the story of a ticket entering the cycle ────────────────────────────────────────────

/** A user story from the model's text: the computations (evidence, estimation, readiness) by code. */
export function storyFromOutput(
  out: TicketStoryOutput,
  requests: readonly Request[],
  points: number,
): Ticket['story'] {
  const anchor = ANCHORS.find((a) => a.id === out.anchor) ?? ANCHORS[0];
  const estimatePoints = (POINTS.find((p) => p >= points) ?? 40) as (typeof POINTS)[number];
  const parsed = StorySchema.safeParse({
    personaId: 'client',
    asA: out.asA,
    iWant: out.iWant,
    soThat: out.soThat,
    context: out.context,
    evidence: requests.map((r) => ({ requestId: r.id, quote: r.quote })),
    acceptanceCriteria: out.acceptanceCriteria.map((c) => ({
      title: c.title,
      kind: c.kind,
      steps: c.steps.map((s) => ({
        keyword:
          s.keyword === 'Étant donné que' && /^[aeiouyéèêh]/i.test(s.text)
            ? "Étant donné qu'"
            : s.keyword,
        text: s.text,
      })),
      requestIds: [],
    })),
    rules: out.rules,
    edgeCases: out.edgeCases,
    outOfScope: out.outOfScope,
    dependencies: [],
    openQuestions: out.openQuestions,
    estimation: {
      points: estimatePoints,
      confidence: 'medium',
      anchors: anchor
        ? [
            {
              ticketId: anchor.id,
              points: anchor.points as (typeof POINTS)[number],
              comparison:
                points < anchor.points ? 'smaller' : points > anchor.points ? 'larger' : 'similar',
              // The comparison in one line; the reasoning is the estimation's (said once, m5).
              rationale: `Comparée à ${anchor.id} « ${anchor.title} » (${anchor.points} points)`,
            },
          ]
        : [],
      rationale: out.estimationRationale,
    },
    invest: (
      ['independent', 'negotiable', 'valuable', 'estimable', 'small', 'testable'] as const
    ).map((criterion) => ({ criterion, ok: true, comment: '' })),
    definitionOfReady: [
      {
        item: 'Critères d’acceptation testables',
        ok: out.acceptanceCriteria.length >= 3,
        note: '',
      },
      { item: 'Estimée par comparaison à une référence', ok: true, note: anchor?.id ?? '' },
      {
        item: 'Questions ouvertes tranchées',
        ok: out.openQuestions.length === 0,
        note: plural(out.openQuestions.length, 'question'),
      },
      { item: 'Relue et validée par le PO', ok: false, note: 'À valider' },
    ],
  });
  return parsed.success ? parsed.data : null;
}

async function storyPhase(o: Orchestrator, b: BatchRecord, ctx: StepContext): Promise<Outcome> {
  const fresh = batchOf(o, b.id) ?? b;
  const jobs = fresh.storyJobs ?? [];
  const index = fresh.storyIndex ?? 0;
  const ticketId = jobs[index];
  if (ticketId) {
    const stepId = `story-${ticketId}`;
    try {
      const ticket = o.store.tickets().find((t) => t.id === ticketId);
      if (!ticket) throw new Error(`Ticket ${ticketId} introuvable.`);
      o.startStep(b.runId, stepId, `${ticketId} entre dans le cycle : sa user story`);
      const entry = o.store
        .roadmap()
        .entries.find((e) => e.ticketId === ticketId && e.horizon === 'short');
      const version = ticket.versions.find((v) => v.label === entry?.version) ?? ticket.versions[0];
      const group = o.store.groups().find((g) => g.id === ticket.groupIds[0]) ?? null;
      const requests = o.store.requests().filter((r) => ticket.groupIds.includes(r.groupId));
      const arrivals = fresh.arrivalIds
        .map((id) => o.arrival(id))
        .filter((a): a is ArrivalRecord => !!a);
      const batchRequestIds = new Set(arrivals.flatMap((a) => a.requestIds));
      const facts = [
        ...new Set(
          arrivals
            .filter((a) => a.groupIds.some((g) => ticket.groupIds.includes(g)))
            .flatMap((a) => [...(a.reading?.facts ?? []), ...(a.enrichment?.facts ?? [])]),
        ),
      ];
      const { output, meta } = await writeTicketStory(o.host.ai(), PRODUCT, {
        ticket: {
          id: ticket.id,
          title: ticket.title,
          summary: ticket.summary,
          description: ticket.description,
          justification: ticket.justification,
          versions: ticket.versions.map(
            (v) =>
              `${v.label} ${v.title} (${v.points} pts, ${HORIZON_LABELS[v.horizon] ?? v.horizon}, ${MOSCOW_LABELS[v.moscow] ?? v.moscow})`,
          ),
        },
        entering: {
          label: version?.label ?? 'V1',
          title: version?.title ?? ticket.title,
          points: version?.points ?? ticket.storyPoints ?? 5,
        },
        group: group ? { id: group.id, title: group.title, description: group.description } : null,
        evidence: evidenceOf(o, requests.slice(-12), batchRequestIds),
        facts,
        anchors: ANCHORS,
      });
      o.countCall(ctx, meta);
      const story = storyFromOutput(output, requests.slice(-12), version?.points ?? 5);
      if (story) {
        const withStory = { ...ticket, story };
        o.store.putTickets([withStory]);
        const added: Change[] = [
          {
            field: 'user story',
            kind: 'added',
            before: null,
            after: `En tant ${/^[aeiouyéèêh]/i.test(story.asA) ? 'qu’' : 'que '}${story.asA}, je veux ${story.iWant}, afin de ${story.soThat}`,
            why: `${version?.label ?? 'La version'} entre dans le cycle : l’équipe a besoin de sa story pour la démarrer`,
          },
          {
            field: 'critères d’acceptation',
            kind: 'added',
            before: null,
            after: story.acceptanceCriteria.map((c) => c.title).join(' ; '),
            why: 'Écrits avec la story, à relire',
          },
        ];
        const current = batchOf(o, b.id) ?? fresh;
        const changes = current.ticketChanges.map((c) =>
          c.ticketId === ticketId
            ? { ...c, after: withStory, changes: [...c.changes, ...added] }
            : c,
        );
        saveBatch(o, { ...current, ticketChanges: changes });
      }
      o.endStep(b.runId, stepId, {
        status: story ? 'done' : 'warning',
        meta,
        detail: story
          ? `${plural(story.acceptanceCriteria.length, 'critère')} d’acceptation, à relire`
          : 'Story illisible : à rédiger à la main',
        input: `${ticketId} · ${version?.label ?? ''} ${version?.points ?? ''} pts`,
        output: story ? `En tant que ${story.asA}, je veux ${story.iWant}` : null,
        log: story ? story.acceptanceCriteria.map((c) => c.title) : [],
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      o.endStep(b.runId, stepId, { status: 'error', detail: message, log: [message] });
    }
  }
  const after = batchOf(o, b.id) ?? fresh;
  const next = index + 1;
  saveBatch(o, {
    ...after,
    storyIndex: next,
    phase: next < jobs.length ? 'story' : after.drafts.length > 0 ? 'draft' : 'review',
  });
  o.host.events.emit({ type: 'data', changed: ['tickets'] });
  return { state: { batchId: b.id }, label: 'User story' };
}

// ─── 4. drafts ─────────────────────────────────────────────────────────────────────────────────

function draftInput(o: Orchestrator, b: BatchRecord, d: DraftRecord): DraftInput {
  const a = o.arrival(d.arrivalId);
  const reading = a?.reading;
  const requests = o.store.requests().filter((r) => d.requestIds.includes(r.id));
  const groups = new Map(o.store.groups().map((g) => [g.id, g]));
  const tickets = new Map(o.store.tickets().map((t) => [t.id, t]));
  const all = o.store.requests();
  const known: string[] = [];
  for (const r of requests) {
    const g = groups.get(r.groupId);
    if (!g) continue;
    const others = accountsOf(
      all.filter((x) => x.groupId === g.id && x.accountId !== r.accountId),
    ).size;
    const isNew = a?.newGroupIds.includes(g.id) ?? false;
    known.push(
      `Besoin « ${g.title} »${isNew ? ' (nouveau, ouvert aujourd’hui)' : ''}${others > 0 ? ` : ${others === 1 ? 'un autre client le demande aussi' : `${others} autres clients le demandent aussi`}` : ' : premier client à le demander'}.`,
    );
    for (const tid of g.ticketIds) {
      const t = tickets.get(tid);
      if (!t) continue;
      known.push(ticketFact(t));
    }
  }
  for (const doc of a?.enrichment?.docs ?? []) {
    const page = PRODUCT.docs.find((p) => p.id === doc.id);
    if (page)
      known.push(
        `Documentation ${page.id} « ${page.title} » : ${page.content.slice(0, 500).replace(/\s+/g, ' ')}`,
      );
  }
  if (d.mode === 'am' || d.mode === 'colleague' || d.mode === 'support')
    for (const f of a?.enrichment?.facts ?? []) known.push(f);
  const pending =
    d.mode === 'colleague' || d.mode === 'am'
      ? b.moves.map(
          (m) =>
            `${m.ticketId} ${m.version} : ${HORIZON_LABELS[m.before.horizon] ?? m.before.horizon} → ${HORIZON_LABELS[m.after.horizon] ?? m.after.horizon}, priorité ${m.before.priority ?? '—'} → ${m.after.priority ?? '—'} (${m.reason}), proposé, pas encore validé par le PO`,
        )
      : [];
  const firstName =
    d.mode === 'customer' || d.mode === 'question'
      ? (a?.source.author.name.split(/\s+/)[0] ?? '')
      : (d.to.name.split(/\s+/)[0] ?? '');
  return {
    mode: d.mode,
    to: `${d.to.name}${d.to.role ? `, ${d.to.role}` : ''}`,
    firstName,
    about: a ? accountLine(a.enrichment, a.source.author.name) : '—',
    channel: a ? `${a.source.channel} (${sourceLabel(a.source)})` : '—',
    text: a ? a.source.parts.map((p) => p.text).join('\n\n') : '',
    requests: requests.map((r) => `${r.statement} (« ${r.quote} »)`),
    known,
    pending,
    hypotheses: reading?.requests.flatMap((r) => r.hypotheses) ?? [],
    injection: reading?.injection !== null && reading?.injection !== undefined,
  };
}

async function draftPhase(o: Orchestrator, b: BatchRecord, ctx: StepContext): Promise<Outcome> {
  const fresh = batchOf(o, b.id) ?? b;
  const d = fresh.drafts[fresh.draftIndex];
  const stepId = `draft-${fresh.draftIndex + 1}`;
  let written: DraftRecord | null = null;
  if (d) {
    o.startStep(b.runId, stepId, `${d.rule}`);
    try {
      const input = draftInput(o, fresh, d);
      const injectionQuote = o.arrival(d.arrivalId)?.reading?.injection?.quote ?? null;
      const { output, meta } = await writeDraft(o.host.ai(), PRODUCT, input, injectionQuote);
      o.countCall(ctx, meta);
      const problems = draftProblems(input, output, injectionQuote);
      written = {
        ...d,
        subject: output.subject,
        body: output.body,
        customerReply: output.customerReply,
        hypotheses: output.hypotheses,
        problems,
      };
      o.endStep(b.runId, stepId, {
        status: problems.length > 0 ? 'warning' : 'done',
        meta,
        detail: `${d.mode === 'am' ? 'À l’AM' : d.mode === 'colleague' ? 'Au collègue' : d.mode === 'question' ? 'Question ouverte' : d.mode === 'support' ? 'À la responsable du support' : d.mode === 'public' ? 'Réponse publique' : 'Réponse directe'} : ${d.to.name}`,
        input: input.requests.join(' ; '),
        output: output.body.split('\n').slice(0, 3).join(' '),
        log: [d.rule, ...problems.map((p) => `À regarder : ${p}`)],
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      o.endStep(b.runId, stepId, { status: 'error', detail: message, log: [message] });
    }
  }
  const after = batchOf(o, b.id) ?? fresh;
  const drafts = after.drafts.map((x, i) => (i === after.draftIndex && written ? written : x));
  const next = after.draftIndex + 1;
  saveBatch(o, {
    ...after,
    drafts,
    draftIndex: next,
    phase: next < drafts.length ? 'draft' : 'review',
  });
  return { state: { batchId: b.id }, label: 'Brouillon' };
}

// ─── 5. review ─────────────────────────────────────────────────────────────────────────────────

async function reviewPhase(o: Orchestrator, b: BatchRecord): Promise<Outcome> {
  o.startStep(b.runId, 'review', 'Les mises à jour, par groupes cohérents');
  const t0 = o.host.now();
  const fresh = batchOf(o, b.id) ?? b;
  // Drafts that could not be written are left out (their step says why).
  const batch = { ...fresh, drafts: fresh.drafts.filter((d) => d.body.trim() !== '') };
  // Internal mails leave on their own (`autoSend`): code after the writing, no model call.
  const groups = await sendAutoDrafts(o, buildReview(o, batch));
  o.store.put('v2.review', groups);
  const sent = groups.flatMap((g) => g.items).filter((i) => i.kind === 'draft' && i.draft.auto);
  const history = [
    ...batch.ticketChanges.map((c, i) => ({
      id: `${b.id}-h-${i + 1}`,
      ticketId: c.ticketId,
      at: b.at,
      by: 'agent' as const,
      label:
        c.action === 'created'
          ? 'Créé par POpilot (à valider)'
          : `Mis à jour par POpilot : ${c.changes.map((x) => x.field).join(', ')} (à valider)`,
    })),
  ];
  o.store.put('v2.history', history);
  o.endStep(b.runId, 'review', {
    status: 'done',
    durationMs: o.host.now() - t0,
    detail: `${groups.length} groupe${groups.length > 1 ? 's' : ''} à valider${sent.length > 0 ? `, ${plural(sent.length, 'mail interne envoyé', 'mails internes envoyés')} d’office` : ''}`,
    output: groups.map((g) => g.title).join(' · '),
    log: [
      ...groups.map((g) => `${g.category} : ${g.title} (${plural(g.items.length, 'élément')})`),
      ...sent.map((i) =>
        i.kind === 'draft'
          ? `Envoyé d’office à ${i.draft.to.name} : ${i.draft.deliveredLabel ?? 'mail interne'}`
          : '',
      ),
    ],
  });
  // The batch keeps every route, even a draft its model call could not write (its step says why).
  saveBatch(o, { ...fresh, phase: 'done', reviewGroupIds: groups.map((g) => g.id) });
  o.store.update((s) => {
    s.lastBatchAt = b.at;
    if (s.liveTest && s.liveTest.state === 'consolidating') {
      s.liveTest.state = 'done';
      s.liveTest.endedReal = o.host.now();
    }
  });
  const created = batch.ticketChanges.filter((c) => c.action === 'created').length;
  const updated = batch.ticketChanges.length - created;
  o.endRun(
    b.runId,
    'done',
    `${plural(created, 'ticket créé', 'tickets créés')}, ${updated} mis à jour, ${plural(batch.moves.length, 'mouvement')}, ${plural(batch.drafts.length, 'brouillon')}`,
  );
  o.host.events.emit({
    type: 'data',
    changed: ['requests', 'groups', 'tickets', 'prioritization'],
  });
  o.host.events.emit({ type: 'review', counts: reviewCounts(o) });
  const test = o.store.state().liveTest;
  if (test) o.host.events.emit({ type: 'test', test: liveTestView(o, test) });
  return {
    done: true,
    result: { reviewGroupIds: groups.map((g) => g.id) },
    label: '« À valider »',
  };
}
