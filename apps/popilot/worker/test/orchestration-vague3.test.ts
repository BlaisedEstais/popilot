/**
 * The corrections of the jury's review (vague 3, 24/11/2026), played with the oracle at 0 $:
 * the prioritization on the V2 tickets (💣 1), « À valider » readable (one reason per ticket, no
 * « Rattachée » without a request, never updated and unchanged at once: 💣 3), ordered by stake
 * (🔥 9), one subject per group (🔥 10), the refusal (m19), the story of a ticket entering the cycle
 * (🔥 7), the churn signalled (🔥 5), the steps in error counted (🔥 3), customers and prospects
 * apart (🔥 4), ranks without gaps (🔥 11).
 */
import {
  DashboardSchema,
  PrioritiesSchema,
  ReviewSchema,
  TicketsSchema,
} from '@popilot/popilot-api';
import { describe, expect, it, vi } from 'vitest';
import type { ArrivalRecord, ReviewRecord } from '../src/orchestration/records.ts';
import {
  rejectGroup,
  rejectItem,
  reviewCounts,
  validateGroup,
} from '../src/orchestration/review.ts';
import {
  dashboardView,
  groupsView,
  prioritiesView,
  reviewView,
  ticketsView,
} from '../src/orchestration/views.ts';
import { oracleAi } from './oracle-ai.ts';
import { testWorld } from './orchestration-harness.ts';

// A scenario played under Node takes 2 to 5 s, more on the shared Mac under load (25/11: 5,2 s).
vi.setConfig({ testTimeout: 60_000 });

const EXTRAS = {
  seq: 1,
  costs: { dayUsd: 0, dayCapUsd: 20, weekUsd: 0, weekCapUsd: 50 },
  ledger: [],
  mode: 'replay' as const,
  current: null,
};

function contiguous(ranks: number[]): boolean {
  return ranks.every((r, i) => r === i + 1);
}

describe('vague 3, S1 avec l’oracle', () => {
  it('sert la priorisation sur les tickets de la V2, cohérente avec les tickets (💣 1, 🔥 11)', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const p = PrioritiesSchema.parse(prioritiesView(w.o));
    const t = TicketsSchema.parse(ticketsView(w.o));
    // The same capacity and load as the Tickets screen and the « Arbitrer » card.
    expect(p.cycle.load).toEqual(t.cycle.load);
    expect(p.cycle.capacityPoints).toBe(64);
    expect(p.cycle.mustCapPoints).toBe(38.4);
    expect(p.cycle.mustShouldCapPoints).toBe(51.2);
    expect(p.cycle.fits).toBe(true);
    // Ranks without gaps, per horizon, in both screens.
    for (const h of p.horizons) expect(contiguous(h.rows.map((r) => r.rank ?? 0))).toBe(true);
    for (const horizon of ['short', 'medium', 'long'] as const)
      expect(
        contiguous(t.items.filter((x) => x.horizon === horizon && x.rank).map((x) => x.rank ?? 0)),
      ).toBe(true);
    // « Ce qui a bougé » reads the V2's arbitration: JAL-135 enters, waiting for the PO.
    const jal135 = p.moves.find((m) => m.ticketId === 'JAL-135');
    expect(jal135?.after.horizon).toBe('short');
    expect(jal135?.pending).toBe(true);
    expect(jal135?.reviewGroupId).not.toBeNull();
    w.sql.close();
  });

  it('écrit « À valider » lisible : une raison par ticket, rien de faux (💣 3, 🔥 4, 🔥 9)', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const review = ReviewSchema.parse(reviewView(w.o));
    for (const g of review.groups) {
      const text = g.explanation;
      // No reason repeated in brackets after each field, no « Inchangé » next to « Mis à jour ».
      expect(text).not.toMatch(/^- [^\n]+ \([^\n]+\)$/m);
      expect(text).not.toContain('**Inchangé**');
      // « Rattachée » only with a request of the batch: never « n → n demandes ».
      for (const m of text.matchAll(/(\d+) → (\d+) demandes?/g)) expect(m[1]).not.toBe(m[2]);
      // No English written by the code, no « (s) » (the data's own texts may say « reach »).
      expect(text).not.toMatch(
        /horizon (short|medium|long)|\((feature|improvement)\)|RICE · reach|≈ \d+\.\d/,
      );
      expect(text).not.toContain('(s)');
      expect(g.stake).not.toBeNull();
      // Customers and prospects apart.
      for (const name of g.stats.prospects) expect(g.stats.accounts).not.toContain(name);
    }
    // Ordered by stake: the ranks follow the list, « À regarder » first.
    expect(review.groups.map((g) => g.stake?.rank)).toEqual(review.groups.map((_, i) => i + 1));
    const lookAt = review.groups.map((g) => g.stake?.lookAt ?? false);
    expect(lookAt).toEqual([...lookAt].sort((a, b) => Number(b) - Number(a)));
    // A ticket entering the cycle without a story gets one, to read (🔥 7).
    const jal135 = w.o.store.tickets().find((t) => t.id === 'JAL-135');
    expect(jal135?.story?.acceptanceCriteria.length).toBeGreaterThanOrEqual(3);
    const item = review.groups
      .flatMap((g) => g.items)
      .find((i) => i.kind === 'ticket' && i.ticketId === 'JAL-135');
    expect(item?.kind === 'ticket' && item.changes.some((c) => c.field === 'user story')).toBe(
      true,
    );
    expect(item?.kind === 'ticket' && item.reason).toBeTruthy();
    // Groups: customers and prospects counted apart, the « emerging » needs two voices (m12).
    for (const g of groupsView(w.o).items)
      if (g.trend === 'emerging')
        expect(g.accountCount + g.prospectCount).toBeGreaterThanOrEqual(2);
    w.sql.close();
  });

  it('refuse un élément : le changement est défait, puis rétabli (m19)', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const before = w.o.store.list<ReviewRecord>('v2.review');
    const item = before
      .flatMap((g) => g.items)
      .find((i) => i.kind === 'ticket' && i.ticketId === 'JAL-135');
    expect(item).toBeDefined();
    if (item?.kind !== 'ticket') return;
    const loadAfter = ticketsView(w.o).cycle.load;
    const original = item.undo?.ticket;
    // Refused: JAL-135 goes back to its state before (priority, horizon), the cycle's load too.
    rejectItem(w.o, item.id, true, 'Pas avant le comité de janvier.');
    const back = w.o.store.tickets().find((t) => t.id === 'JAL-135');
    expect(back?.priority).toBe(original?.priority);
    expect(back?.horizon).toBe(original?.horizon);
    expect(w.o.store.roadmap().entries.filter((e) => e.ticketId === 'JAL-135')).toEqual(
      item.undo?.entries.map((e) =>
        expect.objectContaining({ ticketId: e.ticketId, horizon: e.horizon, version: e.version }),
      ),
    );
    const total = (l: Record<string, number>) => Object.values(l).reduce((n, x) => n + x, 0);
    expect(total(ticketsView(w.o).cycle.load)).toBeLessThan(total(loadAfter));
    const moves = prioritiesView(w.o).moves.filter((m) => m.ticketId === 'JAL-135');
    expect(moves.every((m) => m.rejected && !m.pending)).toBe(true);
    const g = reviewView(w.o).groups.find((x) => x.items.some((i) => i.id === item.id));
    expect(g?.comments.at(-1)?.body).toBe('Pas avant le comité de janvier.');
    // Taken back: applied again.
    rejectItem(w.o, item.id, false, null);
    expect(w.o.store.tickets().find((t) => t.id === 'JAL-135')?.priority).toBe(3);
    expect(ticketsView(w.o).cycle.load).toEqual(loadAfter);
    w.sql.close();
  });

  it('refuse un ticket créé et un groupe entier : retiré, rien ne part (m19)', async () => {
    const w = testWorld(oracleAi());
    await w.play('S1');
    const groups = w.o.store.list<ReviewRecord>('v2.review');
    const bug = groups.find((g) =>
      g.items.some((i) => i.kind === 'ticket' && i.action === 'created'),
    );
    expect(bug).toBeDefined();
    if (!bug) return;
    rejectGroup(w.o, bug.id, true, null);
    expect(ticketsView(w.o).items.some((t) => t.id === 'JAL-165')).toBe(false);
    expect(w.o.store.roadmap().entries.some((e) => e.ticketId === 'JAL-165')).toBe(false);
    // Everything else validated: the rejected drafts are never posted.
    for (const g of w.o.store.list<ReviewRecord>('v2.review'))
      if (g.id !== bug.id) await validateGroup(w.o, g.id, true);
    expect(reviewCounts(w.o).pending).toBe(0);
    const rejectedDrafts = (
      w.o.store.list<ReviewRecord>('v2.review').find((g) => g.id === bug.id)?.items ?? []
    ).filter((i) => i.kind === 'draft');
    for (const d of rejectedDrafts) expect(d.kind === 'draft' && d.draft.state).toBe('rejected');
    // All decided: the last validation moves.
    expect(w.o.store.state().lastValidationAt).not.toBe('2026-11-27T09:00:00+01:00');
    // Taken back: the ticket is there again.
    rejectGroup(w.o, bug.id, false, null);
    expect(ticketsView(w.o).items.some((t) => t.id === 'JAL-165')).toBe(true);
    w.sql.close();
  });
});

describe('vague 3, S2 avec l’oracle', () => {
  it('signale la résiliation au customer success, enrichie, sans demande (🔥 5)', async () => {
    const w = testWorld(oracleAi());
    await w.play('S2');
    const churn = w.o.store
      .list<ArrivalRecord>('v2.arrivals')
      .find((a) => a.source.id === 'rep-006');
    expect(churn?.outcome).toBe('churn');
    expect(churn?.requestIds).toEqual([]);
    expect(churn?.enrichment?.account?.name).toBe('Clé de Sol Productions');
    const dashboard = DashboardSchema.parse(dashboardView(w.o, EXTRAS));
    expect(dashboard.alerts.map((a) => a.title)).toContain('Résiliation : Clé de Sol Productions');
    expect(dashboard.errors.steps).toBe(0);
    // A group of « À valider » per subject: no group mixes two groups of requests (🔥 10).
    for (const g of w.o.store.list<ReviewRecord>('v2.review')) {
      const reqGroups = new Set(g.items.flatMap((i) => (i.kind === 'request' ? [i.groupId] : [])));
      const ticketGroups = g.items.flatMap((i) =>
        i.kind === 'ticket'
          ? (w.o.store.tickets().find((t) => t.id === i.ticketId)?.groupIds ?? [])
          : [],
      );
      for (const rg of reqGroups) if (reqGroups.size > 1) expect(ticketGroups).toContain(rg);
    }
    w.sql.close();
  });
});
