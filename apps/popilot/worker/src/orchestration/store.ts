/**
 * POpilot's state on the V2 model (cahier V2 § 3 to 6), for one world and generation, in the SQL of
 * `AgentWorld` (the same tables as the V1's Store, `SqlCollections`, under names `v2.*`):
 *
 * - **requests, groups, tickets, roadmap**: the state « avant » of `@popilot/world-data/popilot` stays
 *   in memory, never copied; only what the demo changes or creates is written (an overlay, one row
 *   per element changed). A world that only visits writes nothing; a live test S1 writes a few dozen
 *   rows. Reads merge the two (the overlay wins).
 * - **arrivals** (POpilot's inbox), **runs** (the dashboard's feed), **batches** (consolidations),
 *   **review** (« À valider »), **history** (events of a ticket), and the **state** (cursors of the
 *   tools' feeds, counters, triggers, live test, last validation).
 *
 * How the two models meet: the V1's views (prioritization, stories, copilot) keep the V1's Store and
 * its demo state; the V2 model is the one of the new screens (requests, groups, tickets, « À valider »)
 * and of the orchestration. They share the backlog's ids (`JAL-xxx`): the tickets of the V2 are the
 * items of the V1's backlog plus the ones POpilot created (architecture § 9 bis).
 */
import type { Sql } from '@popilot/platform/sql';
import type { Triggers } from '@popilot/popilot-api';
import {
  type Group,
  GroupSchema,
  popilot,
  type Request,
  RequestSchema,
  type Roadmap,
  RoadmapSchema,
  type Ticket,
  TicketSchema,
} from '@popilot/world-data/popilot';
import { z } from 'zod';
import { SqlCollections } from '../store/sql-collections.ts';
import { FEED_TOOLS, type FeedTool } from './sources.ts';

/** Internal records (built by code, never by a browser): checked loosely, keyed by `id`. */
const Records = z.array(z.looseObject({ id: z.string().min(1) }));

export const V2_COLLECTIONS = {
  'v2.requests': { schema: z.array(RequestSchema), layout: { kind: 'rows', key: 'id' } },
  'v2.groups': { schema: z.array(GroupSchema), layout: { kind: 'rows', key: 'id' } },
  'v2.tickets': { schema: z.array(TicketSchema), layout: { kind: 'rows', key: 'id' } },
  'v2.roadmap': { schema: RoadmapSchema, layout: { kind: 'object' } },
  'v2.arrivals': { schema: Records, layout: { kind: 'rows', key: 'id' } },
  'v2.runs': { schema: Records, layout: { kind: 'rows', key: 'id' } },
  'v2.batches': { schema: Records, layout: { kind: 'rows', key: 'id' } },
  'v2.review': { schema: Records, layout: { kind: 'rows', key: 'id' } },
  'v2.history': { schema: Records, layout: { kind: 'rows', key: 'id' } },
  'v2.state': { schema: z.looseObject({ version: z.literal(1) }), layout: { kind: 'object' } },
} as const;
type Name = keyof typeof V2_COLLECTIONS;

/** The triggers by default (state « avant »: `popilot/state.json`, said in words there). */
export const DEFAULT_TRIGGERS: Triggers = {
  perItem: true,
  batchSize: 6,
  schedule: { enabled: true, days: ['mon', 'wed', 'fri'], time: '08:30' },
  weeklyReview: { enabled: true, day: 'fri', time: '17:00' },
};

/** A live test, as kept. */
export interface LiveTestState {
  readonly id: string;
  readonly scenarioId: string;
  readonly scenarioName: string;
  state: 'running' | 'consolidating' | 'done' | 'stopped';
  readonly size: number;
  arrived: number;
  processed: number;
  readonly startedAt: string;
  readonly startedReal: number;
  endedReal: number | null;
  readonly playDurationSec: number;
  readonly tools: string[];
  /** Index of the next arrival to post, and when (real time, ms). */
  next: number;
  nextAt: number;
  /** Delays divided by this (the smoke plays fast); 1 in the demo. */
  readonly speed: number;
  /** The arrivals of a free generation (posted like a scenario's). */
  readonly generated: unknown[] | null;
}

/** POpilot's state of a world. */
export interface V2State {
  readonly version: 1;
  lastValidationAt: string;
  lastValidationBy: string;
  lastBatchAt: string;
  cursors: Record<FeedTool, number>;
  toolModes: Record<FeedTool, 'http' | 'sim'> | null;
  counters: {
    arrival: number;
    request: number;
    group: number;
    ticket: number;
    batch: number;
    review: number;
    comment: number;
  };
  triggers: Triggers;
  liveTest: LiveTestState | null;
  worldUsed: boolean;
  /** Mode of the model calls of the tasks (the last page's: replay, or hybrid with the access code). */
  mode: 'replay' | 'hybrid' | 'record' | 'live';
  /**
   * The world's clock: a world instant and the real instant it was set (ms). `until`: the clock
   * stops there (the state « avant » waits at 10:59 for its first test, 25/11: launched at 11:00, a
   * test once took the clock back from 11:03 when the world had been reset minutes before).
   */
  clock: { world: number; real: number; until?: number };
  /** Real time of the last read of every feed (ms). */
  lastPullAll: number;
}

/**
 * Until its first test, the world's clock runs from 10:58:30 and waits at 10:59:59: « Petit »
 * starts at 11:00 (its arrivals are dated so, and their dates enter the prompts), so its launch
 * moves the clock forward however long ago the world was reset. « Moyen » starts at 14:00;
 * « Classique » at 10:05, before (its dates too are recorded).
 */
export const BEFORE_FIRST_TEST = '2026-11-27T10:59:59+01:00';

function maxNumber(ids: readonly string[], re: RegExp): number {
  let max = 0;
  for (const id of ids) {
    const m = re.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

/** The state of a world that has just been created (the state « avant »). */
export function initialState(nowReal: number): V2State {
  return {
    version: 1,
    lastValidationAt: popilot.state.lastValidationAt,
    lastValidationBy: 'Camille Martin',
    lastBatchAt: popilot.state.lastBatchAt,
    cursors: Object.fromEntries(FEED_TOOLS.map((t) => [t, 0])) as Record<FeedTool, number>,
    toolModes: null,
    counters: {
      arrival: 0,
      request: maxNumber(
        popilot.requests.map((r) => r.id),
        /^D-(\d+)$/,
      ),
      group: maxNumber(
        popilot.groups.map((g) => g.id),
        /^G-(\d+)$/,
      ),
      ticket: maxNumber(
        popilot.tickets.map((t) => t.id),
        /^JAL-(\d+)$/,
      ),
      batch: 0,
      review: 0,
      comment: 0,
    },
    triggers: DEFAULT_TRIGGERS,
    liveTest: null,
    worldUsed: false,
    mode: 'replay',
    clock: {
      world: Date.parse('2026-11-27T10:58:30+01:00'),
      real: nowReal,
      until: Date.parse(BEFORE_FIRST_TEST),
    },
    lastPullAll: 0,
  };
}

/** The V2 collections of one world, the state « avant » in memory under the overlay. */
export class PopilotStore {
  readonly collections: SqlCollections<typeof V2_COLLECTIONS>;
  private readonly nowReal: () => number;
  private stateCache: V2State | null = null;

  constructor(sql: Sql, nowReal: () => number = () => Date.now()) {
    this.collections = new SqlCollections(sql, V2_COLLECTIONS);
    this.nowReal = nowReal;
  }

  // ─── state ────────────────────────────────────────────────────────────────────────────────

  state(): V2State {
    if (this.stateCache) return this.stateCache;
    const stored = this.collections.read('v2.state') as V2State | undefined;
    this.stateCache = stored ?? initialState(this.nowReal());
    return this.stateCache;
  }

  /** Changes the state (and writes it). */
  update(change: (s: V2State) => void): V2State {
    const s = structuredClone(this.state());
    change(s);
    this.collections.write('v2.state', s);
    this.stateCache = s;
    return s;
  }

  /** A new id from a counter. */
  nextId(counter: keyof V2State['counters'], format: (n: number) => string): string {
    let id = '';
    this.update((s) => {
      s.counters[counter] += 1;
      id = format(s.counters[counter]);
    });
    return id;
  }

  // ─── the overlay (requests, groups, tickets) ──────────────────────────────────────────────

  private overlay<T extends { id: string }>(name: Name, base: readonly T[]): T[] {
    const changed = this.collections.read(name) as T[];
    if (changed.length === 0) return [...base];
    const byId = new Map(changed.map((x) => [x.id, x]));
    const out = base.map((x) => byId.get(x.id) ?? x);
    const known = new Set(base.map((x) => x.id));
    for (const x of changed) if (!known.has(x.id)) out.push(x);
    return out;
  }

  private putOverlay<T extends { id: string }>(name: Name, items: readonly T[]): void {
    if (items.length === 0) return;
    const changed = this.collections.read(name) as T[];
    const byId = new Map(changed.map((x) => [x.id, x]));
    for (const item of items) byId.set(item.id, item);
    this.collections.write(name, [...byId.values()]);
  }

  requests(): Request[] {
    return this.overlay('v2.requests', popilot.requests);
  }
  putRequests(items: readonly Request[]): void {
    this.putOverlay('v2.requests', items);
  }

  groups(): Group[] {
    return this.overlay('v2.groups', popilot.groups);
  }
  putGroups(items: readonly Group[]): void {
    this.putOverlay('v2.groups', items);
  }

  tickets(): Ticket[] {
    return this.overlay('v2.tickets', popilot.tickets);
  }
  putTickets(items: readonly Ticket[]): void {
    this.putOverlay('v2.tickets', items);
  }

  roadmap(): Roadmap {
    return (this.collections.read('v2.roadmap') as Roadmap | undefined) ?? popilot.roadmap;
  }
  putRoadmap(roadmap: Roadmap): void {
    this.collections.write('v2.roadmap', roadmap);
  }

  // ─── internal records ─────────────────────────────────────────────────────────────────────

  list<T>(name: 'v2.arrivals' | 'v2.runs' | 'v2.batches' | 'v2.review' | 'v2.history'): T[] {
    return this.collections.read(name) as T[];
  }

  get<T extends { id: string }>(
    name: 'v2.arrivals' | 'v2.runs' | 'v2.batches' | 'v2.review' | 'v2.history',
    id: string,
  ): T | undefined {
    return this.list<T>(name).find((x) => x.id === id);
  }

  /** Writes records (added or replaced), keeping the order (new ones at the end). */
  put<T extends { id: string }>(
    name: 'v2.arrivals' | 'v2.runs' | 'v2.batches' | 'v2.review' | 'v2.history',
    items: readonly T[],
    keep?: number,
  ): void {
    if (items.length === 0) return;
    const current = this.list<T>(name);
    const byId = new Map(current.map((x) => [x.id, x]));
    for (const item of items) byId.set(item.id, item);
    let all = [...byId.values()];
    if (keep !== undefined && all.length > keep) all = all.slice(all.length - keep);
    this.collections.write(name, all);
  }

  /** Forgets every V2 collection (tests). */
  clear(): void {
    this.collections.clear();
    this.stateCache = null;
  }
}
