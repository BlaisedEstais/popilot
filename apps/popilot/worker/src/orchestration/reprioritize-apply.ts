/**
 * The reprioritization of a consolidation: what the model is given (the tickets touched and the
 * cycle, `reprioritize` of `@popilot/ai`), and what the code does with its answer: the moves that
 * still break a rule after the repair are dropped (capacity, a hidden instruction), the others are
 * applied to the tickets (version, priority) and the roadmap, whose ranks are computed again (the
 * order of each horizon kept; a version entering a block goes before the first of lower priority).
 */

import { signalWords } from '@popilot/ai/pipelines/orchestration/context.ts';
import {
  reprioritize as askModel,
  type PlannedVersion,
  type ReprioritizeInput,
  reprioritizeProblems,
  type TouchedTicket,
} from '@popilot/ai/pipelines/orchestration/reprioritize.ts';
import type { Change } from '@popilot/popilot-api';
import type { Roadmap, Ticket } from '@popilot/world-data/popilot';
import type { StepContext } from '../runs/runner.ts';
import type { Orchestrator } from './engine.ts';
import { cycleLimits, HORIZON_LABELS, MOSCOW_LABELS, PRODUCT } from './product.ts';
import type { ArrivalRecord, BatchRecord, TicketChange } from './records.ts';

export interface Reprioritize {
  readonly moves: BatchRecord['moves'];
  readonly unchanged: BatchRecord['unchanged'];
  readonly summary: string;
}

const MOSCOW_ORDER = { must: 0, should: 1, could: 2, wont: 3 } as const;

/** « court terme · Must ». */
function place(horizon: string, moscow: string): string {
  return `${HORIZON_LABELS[horizon] ?? horizon} · ${MOSCOW_LABELS[moscow] ?? moscow}`;
}

const PRIORITY_LABEL: Record<number, string> = {
  4: '4 💣 Bloquant',
  3: '3 🔥 Urgent',
  2: '2 ✢ Important',
  1: '1 — Pour plus tard',
};

function versionsOf(t: Ticket): PlannedVersion[] {
  return t.versions
    .filter((v) => v.status !== 'done')
    .map((v) => ({
      ticketId: t.id,
      label: v.label,
      title: v.title,
      points: v.points,
      horizon: v.horizon,
      moscow: v.moscow,
    }));
}

/** What the model is given. */
export function reprioritizeInput(o: Orchestrator, b: BatchRecord): ReprioritizeInput {
  const tickets = new Map(o.store.tickets().map((t) => [t.id, t]));
  const arrivals = new Map(o.store.list<ArrivalRecord>('v2.arrivals').map((a) => [a.id, a]));
  const requests = o.store.requests();
  const touched: TouchedTicket[] = b.ticketChanges.map((c) => {
    const t = tickets.get(c.ticketId) ?? c.after;
    const fresh = requests.filter(
      (r) =>
        t.groupIds.includes(r.groupId) &&
        c.arrivalIds.some((id) => arrivals.get(id)?.requestIds.includes(r.id)),
    );
    const news = [
      ...fresh.map((r) => {
        const a = c.arrivalIds
          .map((id) => arrivals.get(id))
          .find((x) => x?.requestIds.includes(r.id));
        const who =
          a?.enrichment?.account?.name ??
          a?.enrichment?.prospect?.name ??
          r.author.name ??
          'inconnu';
        const plan = a?.enrichment?.account
          ? ` (${a.enrichment.account.plan}, ${a.enrichment.account.arrEUR} €)`
          : a?.enrichment?.prospect
            ? ` (prospect ${a.enrichment.prospect.plan}, ${a.enrichment.prospect.potentialArrEUR} € potentiels)`
            : '';
        return `${r.id} de ${who}${plan} : « ${r.quote} »${r.signals.length > 0 ? ` [${signalWords(r.signals)}]` : ''}`;
      }),
      ...c.newFacts.map((f) => `Fait nouveau : ${f}`),
      ...(c.action === 'created'
        ? [`Ticket créé par ce lot (groupe ${c.groupIds.join(', ')})`]
        : []),
    ];
    const injectionOnly =
      fresh.length > 0 &&
      fresh.every((r) => r.signals.includes('injection')) &&
      c.newFacts.length === 0;
    return {
      id: t.id,
      title: t.title,
      priority: t.priority,
      created: c.action === 'created',
      versions: versionsOf(t),
      justification: t.justification,
      news,
      injectionOnly,
    };
  });
  const roadmap = o.store.roadmap();
  const cycle = roadmap.entries
    .filter((e) => e.horizon === 'short')
    .sort((x, y) => x.rank - y.rank)
    .map((e) => {
      const t = tickets.get(e.ticketId);
      const v = t?.versions.find((x) => x.label === e.version);
      return {
        ticketId: e.ticketId,
        label: e.version,
        title: v?.title ?? t?.title ?? e.ticketId,
        points: e.points,
        horizon: 'short' as const,
        moscow: e.moscow,
        rank: e.rank,
        priority: t?.priority ?? null,
        justification: t?.justification ?? null,
      };
    });
  return { touched, cycle, capacity: cycleLimits() };
}

/** The roadmap's ranks computed again after moves (order kept, entries placed by MoSCoW and priority). */
export function rerank(
  roadmap: Roadmap,
  tickets: Map<string, Ticket>,
  moved: Set<string>,
): Roadmap {
  const out: Roadmap['entries'] = [];
  for (const horizon of ['short', 'medium', 'long'] as const) {
    const entries = roadmap.entries.filter((e) => e.horizon === horizon);
    const kept = entries
      .filter((e) => !moved.has(`${e.ticketId}:${e.version}`) && e.rank < 9_999)
      .sort((x, y) => MOSCOW_ORDER[x.moscow] - MOSCOW_ORDER[y.moscow] || x.rank - y.rank);
    const placed = entries
      .filter((e) => moved.has(`${e.ticketId}:${e.version}`) || e.rank >= 9_999)
      .sort(
        (x, y) =>
          MOSCOW_ORDER[x.moscow] - MOSCOW_ORDER[y.moscow] ||
          (tickets.get(y.ticketId)?.priority ?? 0) - (tickets.get(x.ticketId)?.priority ?? 0),
      );
    const list = [...kept];
    for (const e of placed) {
      const p = tickets.get(e.ticketId)?.priority ?? 0;
      let at = list.findIndex(
        (x) =>
          MOSCOW_ORDER[x.moscow] > MOSCOW_ORDER[e.moscow] ||
          (x.moscow === e.moscow && (tickets.get(x.ticketId)?.priority ?? 0) < p),
      );
      if (at < 0) at = list.length;
      list.splice(at, 0, e);
    }
    list.forEach((e, i) => {
      out.push({ ...e, rank: i + 1 });
    });
  }
  return { ...roadmap, entries: out };
}

function rankOf(roadmap: Roadmap, ticketId: string): { horizon: string; rank: number } | null {
  const e = roadmap.entries
    .filter((x) => x.ticketId === ticketId)
    .sort((x, y) =>
      x.horizon === y.horizon ? x.rank - y.rank : x.horizon < y.horizon ? 1 : -1,
    )[0];
  return e ? { horizon: e.horizon, rank: e.rank } : null;
}

/** Asks the model, checks, applies; records the moves in the batch's ticket changes. */
export async function reprioritize(
  o: Orchestrator,
  b: BatchRecord,
  ctx: StepContext,
): Promise<Reprioritize> {
  const input = reprioritizeInput(o, b);
  const { output, meta } = await askModel(o.host.ai(), PRODUCT, input);
  o.countCall(ctx, meta);
  // Moves still breaking a rule after the repair are dropped, one by one, from the last.
  const moves = [...output.moves];
  const dropped: string[] = [];
  while (moves.length > 0 && reprioritizeProblems(input, { ...output, moves }).length > 0) {
    const last = moves.pop();
    if (last)
      dropped.push(
        `${last.ticketId} ${last.version} : refusé par le code (${reprioritizeProblems(input, { ...output, moves: [...moves, last] })[0] ?? 'règle'})`,
      );
  }
  const tickets = new Map(o.store.tickets().map((t) => [t.id, t]));
  const original = new Map(tickets);
  const roadmapBefore = o.store.roadmap();
  const records: BatchRecord['moves'] = [];
  const changed = new Map<string, Ticket>();
  const movedKeys = new Set<string>();
  let roadmap = roadmapBefore;
  for (const m of moves) {
    const t = changed.get(m.ticketId) ?? tickets.get(m.ticketId);
    if (!t) continue;
    const v = t.versions.find((x) => x.label === m.version);
    if (!v) continue;
    const before = { horizon: v.horizon, moscow: v.moscow, priority: t.priority };
    const versions = t.versions.map((x) =>
      x.label === m.version ? { ...x, horizon: m.horizon, moscow: m.moscow } : x,
    );
    const firstOpen = versions.find((x) => x.status !== 'done');
    const next: Ticket = {
      ...t,
      versions,
      priority: m.priority,
      horizon: firstOpen?.horizon ?? t.horizon,
      moscow: firstOpen?.moscow ?? t.moscow,
      updatedAt: b.at.slice(0, 10),
    };
    changed.set(t.id, next);
    tickets.set(t.id, next);
    movedKeys.add(`${t.id}:${m.version}`);
    const exists = roadmap.entries.some((e) => e.ticketId === t.id && e.version === m.version);
    roadmap = {
      ...roadmap,
      entries: exists
        ? roadmap.entries.map((e) =>
            e.ticketId === t.id && e.version === m.version
              ? { ...e, horizon: m.horizon, moscow: m.moscow }
              : e,
          )
        : [
            ...roadmap.entries,
            {
              horizon: m.horizon,
              rank: 9_999,
              ticketId: t.id,
              version: m.version,
              points: v.points,
              moscow: m.moscow,
            },
          ],
    };
    records.push({
      ticketId: t.id,
      version: m.version,
      before: {
        ...before,
        rank:
          roadmapBefore.entries.find((e) => e.ticketId === t.id && e.version === m.version)?.rank ??
          null,
      },
      after: { horizon: m.horizon, moscow: m.moscow, priority: m.priority },
      reason: m.reason,
    });
  }
  // Every created ticket's versions are placed too.
  for (const c of b.ticketChanges)
    if (c.action === 'created')
      for (const v of c.after.versions) movedKeys.add(`${c.ticketId}:${v.label}`);
  roadmap = rerank(roadmap, tickets, movedKeys);
  for (const r of records)
    r.after.rank =
      roadmap.entries.find((e) => e.ticketId === r.ticketId && e.version === r.version)?.rank ??
      null;
  o.store.putRoadmap({ ...roadmap, updatedAt: b.at });
  o.store.putTickets([...changed.values()]);

  // The moves, explained, in the batch's ticket changes (before / after).
  const ticketChanges: TicketChange[] = [...b.ticketChanges];
  for (const [id, after] of changed) {
    const ms = records.filter((r) => r.ticketId === id);
    const beforeRank = rankOf(roadmapBefore, id);
    const afterRank = rankOf(roadmap, id);
    const changes: Change[] = ms.map((r) => ({
      field: `version ${r.version}`,
      kind: 'changed',
      before: place(r.before.horizon, r.before.moscow),
      after: place(r.after.horizon, r.after.moscow),
      why: r.reason,
    }));
    const first = ms[0];
    if (first && first.before.priority !== after.priority)
      changes.push({
        field: 'priorité',
        kind: 'changed',
        before: first.before.priority ? (PRIORITY_LABEL[first.before.priority] ?? null) : null,
        after: after.priority ? (PRIORITY_LABEL[after.priority] ?? null) : null,
        why: first.reason,
      });
    if (
      beforeRank &&
      afterRank &&
      (beforeRank.rank !== afterRank.rank || beforeRank.horizon !== afterRank.horizon)
    )
      changes.push({
        // The version's place in the roadmap; the Tickets screen ranks tickets (one rank for a
        // ticket with two versions), hence two numbers for one ticket: say which (seconde revue, n5).
        field: 'rang de la version',
        kind: 'changed',
        before: `n° ${beforeRank.rank} · ${HORIZON_LABELS[beforeRank.horizon] ?? beforeRank.horizon}`,
        after: `n° ${afterRank.rank} · ${HORIZON_LABELS[afterRank.horizon] ?? afterRank.horizon}`,
        why: 'Classement recalculé après l’arbitrage',
      });
    const existing = ticketChanges.findIndex((c) => c.ticketId === id);
    if (existing >= 0) {
      const c = ticketChanges[existing] as TicketChange;
      ticketChanges[existing] = {
        ...c,
        after,
        changes: [...c.changes, ...changes],
        reason: first?.reason ?? c.reason ?? null,
      };
    } else {
      ticketChanges.push({
        ticketId: id,
        action: 'moved',
        before: original.get(id) ?? null,
        after,
        changes,
        newFacts: [],
        arrivalIds: [],
        groupIds: after.groupIds,
        reason: first?.reason ?? null,
      });
    }
  }
  // A ticket the model kept as is: its one reason says why (never « mis à jour » and « inchangé »).
  for (const [i, c] of ticketChanges.entries()) {
    if (changed.has(c.ticketId)) continue;
    const u = output.unchanged.find((x) => x.ticketId === c.ticketId);
    if (u && c.action === 'updated')
      ticketChanges[i] = { ...c, reason: `priorité inchangée. ${u.reason}` };
  }
  const fresh = o.store.get<BatchRecord>('v2.batches', b.id) ?? b;
  o.store.put('v2.batches', [{ ...fresh, ticketChanges }]);
  o.endStep(b.runId, 'reprioritize', {
    status: dropped.length > 0 ? 'warning' : 'done',
    meta,
    detail:
      records.length === 0
        ? 'Rien ne bouge'
        : `${records.length} mouvement${records.length > 1 ? 's' : ''}`,
    input: `${input.touched.length} ${input.touched.length > 1 ? 'tickets touchés' : 'ticket touché'}, cycle de ${input.capacity.total} points`,
    output: output.summary,
    log: [
      ...records.map(
        (r) =>
          // In words, as on the screens (seconde revue, m3: « medium/should → short/must »).
          `${r.ticketId} ${r.version} : ${place(r.before.horizon, r.before.moscow)} → ${place(r.after.horizon, r.after.moscow)}, priorité ${r.before.priority ?? '—'} → ${r.after.priority ?? '—'} (${r.reason})`,
      ),
      ...output.unchanged.map((u) => `${u.ticketId} inchangé : ${u.reason}`),
      ...dropped,
    ],
  });
  return { moves: records, unchanged: output.unchanged, summary: output.summary };
}
