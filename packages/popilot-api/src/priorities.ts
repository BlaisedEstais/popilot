/**
 * The Priorisation screen on the V2 tickets and roadmap (vague 3, 💣 1): one builder, pure, used by
 * POpilot's Worker and by the demo dataset, so that the capacity, the MoSCoW load, the horizons and
 * the ranks are the same figures as the dashboard's « Arbitrer » card and the Tickets screen.
 *
 * Ranks are renumbered per horizon (1, 2, 3… without gaps) whatever the roadmap kept: an
 * arbitration that takes a version out of a horizon leaves no hole.
 */
import type { Roadmap, Ticket } from '@popilot/world-data/popilot';
import type { Priorities, PriorityMove, PriorityRow } from './views.ts';

/** DSDM limits of the cycle: Must ≤ 60 % of the capacity, Must + Should ≤ 80 %. */
export const MUST_RATIO = 0.6;
export const MUST_SHOULD_RATIO = 0.8;

const HORIZONS = ['short', 'medium', 'long'] as const;

/** The roadmap with its ranks renumbered per horizon (1, 2, 3…), in the order of its ranks. */
export function renumberRoadmap(roadmap: Roadmap): Roadmap {
  const entries = [...roadmap.entries];
  const out: Roadmap['entries'] = [];
  for (const h of HORIZONS) {
    const inH = entries
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => e.horizon === h)
      .sort((a, b) => a.e.rank - b.e.rank || a.i - b.i);
    inH.forEach(({ e }, n) => {
      out.push({ ...e, rank: n + 1 });
    });
  }
  return { ...roadmap, entries: out };
}

/** The accounts behind a ticket, as `TicketSummary` counts them (customers, prospects apart). */
export interface TicketReach {
  readonly requestCount: number;
  readonly accountCount: number;
  readonly arrEur: number;
  readonly prospectCount: number;
  readonly prospectArrEur: number;
}

export interface PrioritiesInput {
  readonly roadmap: Roadmap;
  readonly tickets: readonly Ticket[];
  readonly reach: (ticket: Ticket) => TicketReach;
  /** Tickets changed by the agent and still waiting in « À valider ». */
  readonly pending: ReadonlyMap<string, 'created' | 'updated' | 'moved'>;
  /** « Ce qui a bougé », newest first. */
  readonly moves: readonly PriorityMove[];
  readonly lastValidationAt: string;
}

const LIGHTING =
  'Les chiffres de cet écran sont ceux des tickets et de la roadmap (capacité, MoSCoW, horizons, rangs). Les scores RICE et le score pondéré de la V1, calculés sur ses propres preuves, restent un éclairage de l’arbitrage, pas la décision.';

/** The view `GET /api/priorities`. */
export function buildPriorities(input: PrioritiesInput): Priorities {
  const roadmap = renumberRoadmap(input.roadmap);
  const tickets = new Map(input.tickets.map((t) => [t.id, t]));
  const row = (t: Ticket, entry: Roadmap['entries'][number] | null): PriorityRow => {
    const version = entry ? t.versions.find((v) => v.label === entry.version) : undefined;
    return {
      ticketId: t.id,
      title: t.title,
      type: t.type,
      area: t.area,
      status: t.status,
      version: entry?.version ?? null,
      versionTitle: version?.title ?? null,
      points: entry?.points ?? t.storyPoints,
      horizon: entry?.horizon ?? t.horizon,
      moscow: entry?.moscow ?? t.moscow,
      priority: t.priority,
      rank: entry?.rank ?? null,
      ...input.reach(t),
      rice: t.rice
        ? {
            reach: t.rice.reach,
            impact: t.rice.impact,
            confidence: t.rice.confidence,
            effortPoints: t.rice.effortPoints,
            effortWeeks: t.rice.effortWeeks,
            score: t.rice.score,
          }
        : null,
      justification: t.justification,
      change: input.pending.get(t.id) ?? null,
      hasStory: t.story !== null,
    };
  };

  const horizons = roadmap.horizons.map((h) => {
    const rows = roadmap.entries
      .filter((e) => e.horizon === h.id)
      .map((e) => {
        const t = tickets.get(e.ticketId);
        return t ? row(t, e) : null;
      })
      .filter((r): r is PriorityRow => r !== null);
    return {
      id: h.id,
      label: h.label,
      period: h.period,
      capacityPoints: h.capacityPoints,
      points: rows.reduce((n, r) => n + (r.points ?? 0), 0),
      rows,
    };
  });

  const planned = new Set(roadmap.entries.map((e) => e.ticketId));
  const unplanned = input.tickets
    .filter(
      (t) =>
        !planned.has(t.id) &&
        t.status !== 'done' &&
        t.status !== 'merged' &&
        t.status !== 'dropped',
    )
    .map((t) => row(t, null))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.ticketId.localeCompare(b.ticketId));

  const short = roadmap.horizons.find((h) => h.id === 'short');
  const capacity = short?.capacityPoints ?? 0;
  const load = { must: 0, should: 0, could: 0, wont: 0 };
  for (const e of roadmap.entries) if (e.horizon === 'short') load[e.moscow] += e.points;
  const mustCap = Math.round(capacity * MUST_RATIO * 10) / 10;
  const mustShouldCap = Math.round(capacity * MUST_SHOULD_RATIO * 10) / 10;
  return {
    cycle: {
      label: short?.label ?? 'Court terme',
      period: short?.period ?? '',
      capacityPoints: capacity,
      mustCapPoints: mustCap,
      mustShouldCapPoints: mustShouldCap,
      load,
      fits: load.must <= mustCap && load.must + load.should <= mustShouldCap,
    },
    horizons,
    unplanned,
    moves: [...input.moves],
    lastValidationAt: input.lastValidationAt,
    lighting: LIGHTING,
  };
}
