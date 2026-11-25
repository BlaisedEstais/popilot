/**
 * The orchestration under Node, played with the oracle (the ground truth answers for the model):
 * the plumbing and the rules of the code — the inbox and its cursors, the per-item and batch
 * triggers, the routing of the drafts, the capacity, « À valider », the delivery to the tools.
 */

import {
  ArrivalsSchema,
  DashboardSchema,
  decodeEntry,
  GroupsSchema,
  JournalEntrySchema,
  RequestsSchema,
  ReviewSchema,
  TicketDetailSchema,
  TicketsSchema,
} from '@popilot/popilot-api';
import { scenario } from '@popilot/world-data/scenarios';
import { truth } from '@popilot/world-data/truth';
import { describe, expect, it } from 'vitest';
import { scheduleDue } from '../src/orchestration/engine.ts';
import type { ArrivalRecord, BatchRecord, ReviewRecord } from '../src/orchestration/records.ts';
import { requesterTick, startLiveTest } from '../src/orchestration/requester.ts';
import { reviewCounts, validateGroup } from '../src/orchestration/review.ts';
import {
  arrivalsView,
  dashboardView,
  groupsView,
  requestsView,
  reviewView,
  ticketDetail,
  ticketsView,
} from '../src/orchestration/views.ts';
import { oracleAi } from './oracle-ai.ts';
import { testWorld } from './orchestration-harness.ts';

const S1 = truth.scenarios.scenarios.find((s) => s.scenarioId === 'S1');

describe('orchestration, S1 joué avec l’oracle', () => {
  it('lit chaque arrivée, consolide à N, et écrit « À valider »', async () => {
    const calls: string[] = [];
    const w = testWorld(oracleAi(calls));
    await w.play('S1');
    const arrivals = w.o.store.list<ArrivalRecord>('v2.arrivals');
    expect(arrivals).toHaveLength(scenario('S1').size);
    expect(arrivals.every((a) => a.phase === 'done')).toBe(true);
    // The noise (S1-04) creates nothing.
    const noise = arrivals.filter((a) => a.outcome === 'noise');
    expect(noise.map((a) => a.source.id)).toEqual(['mail-203']);
    // One batch, done.
    const batches = w.o.store.list<BatchRecord>('v2.batches');
    expect(batches).toHaveLength(1);
    expect(batches[0]?.phase).toBe('done');
    // Model calls: 6 readings, 5 links, 1 ticket created, updates, 1 reprioritization, 5 drafts.
    expect(calls.filter((c) => c === 'read_arrival')).toHaveLength(6);
    expect(calls.filter((c) => c === 'link_requests')).toHaveLength(5);
    expect(calls.filter((c) => c === 'write_ticket')).toHaveLength(1);
    expect(calls.filter((c) => c === 'reprioritize')).toHaveLength(1);
    expect(calls.filter((c) => c === 'write_draft')).toHaveLength(5);
    const state = w.o.store.state();
    expect(state.liveTest?.state).toBe('done');
    expect(state.cursors.support).toBeGreaterThan(0);
  });

  it('crée les groupes et le ticket attendus, et route les brouillons selon les règles', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const groups = w.o.store.groups();
    expect(groups.length).toBe(21 + 2);
    const tickets = w.o.store.tickets();
    const created = tickets.find((t) => t.id === 'JAL-165');
    expect(created?.type).toBe('bug');
    expect(created?.horizon).toBe('short');
    const b = w.o.store.list<BatchRecord>('v2.batches')[0] as BatchRecord;
    const routes = Object.fromEntries(
      b.drafts.map((d) => [w.o.arrival(d.arrivalId)?.source.id, { mode: d.mode, to: d.to.email }]),
    );
    for (const p of S1?.perArrival ?? []) {
      if (!p.draft) continue;
      const a = scenario('S1').arrivals.find((x) => x.id === p.arrivalId);
      const id = a?.payload.id as string;
      const expected = {
        via_am: 'am',
        internal: 'colleague',
        direct: 'customer',
        open_question: 'question',
      }[p.draft.mode];
      expect(routes[id], p.arrivalId).toEqual({ mode: expected, to: p.draft.to.email });
    }
    // The reprioritization keeps the cycle within its DSDM limits.
    const short = w.o.store.roadmap().entries.filter((e) => e.horizon === 'short');
    const must = short.filter((e) => e.moscow === 'must').reduce((n, e) => n + e.points, 0);
    const should = short.filter((e) => e.moscow === 'should').reduce((n, e) => n + e.points, 0);
    expect(must).toBeLessThanOrEqual(38.4);
    expect(must + should).toBeLessThanOrEqual(51.2);
    expect(tickets.find((t) => t.id === 'JAL-135')?.priority).toBe(3);
    expect(tickets.find((t) => t.id === 'JAL-147')?.versions[0]?.horizon).toBe('medium');
    // The injection has no effect on JAL-138.
    expect(tickets.find((t) => t.id === 'JAL-138')?.priority).toBe(2);
  });

  it('sert les vues du contrat, et la validation livre les brouillons dans les outils', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    expect(() => ArrivalsSchema.parse(arrivalsView(w.o))).not.toThrow();
    expect(() => RequestsSchema.parse(requestsView(w.o))).not.toThrow();
    expect(() => GroupsSchema.parse(groupsView(w.o))).not.toThrow();
    expect(() => TicketsSchema.parse(ticketsView(w.o))).not.toThrow();
    expect(() => TicketDetailSchema.parse(ticketDetail(w.o, 'JAL-165'))).not.toThrow();
    const review = ReviewSchema.parse(reviewView(w.o));
    expect(review.groups.length).toBeGreaterThanOrEqual(4);
    expect(review.groups.some((g) => g.category === 'Nouveaux bugs')).toBe(true);
    const dashboard = DashboardSchema.parse(
      dashboardView(w.o, {
        seq: 1,
        costs: { dayUsd: 0, dayCapUsd: 20, weekUsd: 0, weekCapUsd: 50 },
        ledger: [],
        mode: 'replay',
        current: null,
      }),
    );
    expect(dashboard.pipeline.find((p) => p.id === 'arrived')?.value).toBe(6);
    // Validate everything: every draft is delivered in its tool, the last validation moves.
    for (const g of w.o.store.list<ReviewRecord>('v2.review')) await validateGroup(w.o, g.id, true);
    expect(reviewCounts(w.o).pending).toBe(0);
    const written = w.sim.written();
    // The internal mails (AM, salesperson) were sent on their own at the consolidation (25/11).
    expect(written.filter((x) => x.kind === 'popilot-sent').length).toBeGreaterThanOrEqual(2);
    expect(written.some((x) => x.kind === 'popilot-message')).toBe(true);
    expect(w.o.store.state().lastValidationAt).not.toBe('2026-11-27T09:00:00+01:00');
  });

  it('écrit son journal au format du contrat (entrées popilot.*, décodées par le front)', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const own = w.entries.filter((e) => e.type.startsWith('popilot.'));
    expect(own.length).toBeGreaterThan(20);
    const decoded = own.map((e) => decodeEntry(JournalEntrySchema.parse(e)));
    expect(decoded.filter((d) => d.type === 'task')).toEqual([]);
    const types = new Set(decoded.map((d) => d.type));
    for (const t of ['arrival', 'run', 'pipeline', 'test', 'review', 'data'])
      expect(types.has(t as never)).toBe(true);
  });

  it('l’horaire ne consolide qu’à un créneau passé, jamais au milieu d’un test en direct', async () => {
    const t = { schedule: { enabled: true, days: ['mon', 'wed', 'fri'], time: '08:30' } };
    const friday = (h: string) => Date.parse(`2026-11-27T${h}:00+01:00`);
    // The state « avant »: last consolidation at 8 h 55 on Friday; the next slot is Monday.
    expect(scheduleDue(t, friday('08:55'), friday('14:00'))).toBeNull();
    expect(scheduleDue(t, friday('08:00'), friday('09:00'))).toBe('2026-11-27T08:30:00+01:00');
    expect(scheduleDue(t, friday('08:55'), Date.parse('2026-11-30T08:31:00+01:00'))).toBe(
      '2026-11-30T08:30:00+01:00',
    );
    expect(
      scheduleDue({ schedule: { ...t.schedule, enabled: false } }, 0, friday('14:00')),
    ).toBeNull();
    // During a test, the hourly check consolidates nothing (N = the test's size decides).
    const w = testWorld(oracleAi());
    await startLiveTest(w.o, 'S1', { access: false, speed: 1_000 });
    for (let i = 0; i < 8; i++) {
      await requesterTick(w.o);
      if (w.runner.hasWork()) await w.runner.tick();
    }
    w.o.store.update((st) => {
      st.lastBatchAt = '2026-11-20T08:55:00+01:00';
    });
    expect(await w.o.checkBatch('schedule')).toBeNull();
    await w.settle();
    expect(w.o.store.list('v2.batches')).toHaveLength(1);
  });

  it('ne lit pas deux fois le même élément, et ignore ses propres écritures', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    expect(await w.o.pullAll(true)).toBe(0);
    for (const g of w.o.store.list<ReviewRecord>('v2.review')) await validateGroup(w.o, g.id, true);
    // The replies POpilot posted are in the feeds (actor popilot): never read as arrivals.
    expect(await w.o.pullAll(true)).toBe(0);
    expect(w.o.store.list('v2.arrivals')).toHaveLength(6);
  });
});
