import type { NeedView } from '@popilot/core/need.ts';
import { computeNeedViews } from '@popilot/core/needs/stats.ts';
import { buildPriorityItems, isRankable, itemIdOfNeed } from '@popilot/core/scoring/items.ts';
import { describe, expect, it } from 'vitest';
import { fixtureContext } from '../../fixtures/arbitrer/jeu.ts';

describe('le classement lit les besoins de « Comprendre »', () => {
  it('un besoin vidé par une réanalyse sort du classement (il reste visible dans « Besoins »)', () => {
    const ctx = fixtureContext({ live: false, records: [] });
    const gantt = ctx.needs.find((n) => n.id === 'N-001');
    if (!gantt) throw new Error('N-001');
    expect(isRankable(gantt)).toBe(true);
    // Every request of the need points to a feedback that no longer has it (a new analysis).
    const emptied = computeNeedViews([{ ...gantt, requestIds: ['FB-9999:r1'] }], {
      workspace: ctx.workspace,
      feedbacks: ctx.feedbacks,
      analyses: ctx.analyses,
    })[0] as NeedView;
    expect(emptied.stats.feedbackIds).toEqual([]);
    expect(isRankable(emptied)).toBe(false);
    const items = buildPriorityItems({
      ...ctx,
      needs: ctx.needs.map((n) => (n.id === 'N-001' ? emptied : n)),
    }).items;
    expect(items.some((i) => i.id === 'N-001')).toBe(false);
    expect(buildPriorityItems(ctx).items.some((i) => i.id === 'N-001')).toBe(true);
  });

  it('un besoin mène à l’item sous lequel il est classé', () => {
    const backlog = [
      { id: 'JAL-1', status: 'idea' },
      { id: 'JAL-2', status: 'done' },
      { id: 'JAL-3', status: 'in_progress' },
    ] as never;
    const workspace = { backlog };
    expect(itemIdOfNeed({ id: 'N-001', backlogId: null }, workspace)).toBe('N-001');
    expect(itemIdOfNeed({ id: 'N-002', backlogId: 'JAL-1' }, workspace)).toBe('JAL-1');
    // A need asked again after its item was delivered is an item of its own.
    expect(itemIdOfNeed({ id: 'N-003', backlogId: 'JAL-2' }, workspace)).toBe('N-003');
    // An item in progress is out of the ranking.
    expect(itemIdOfNeed({ id: 'N-004', backlogId: 'JAL-3' }, workspace)).toBeNull();
  });
});
