/**
 * Envoi d'office (Blaise, 25/11/2026 ; cahier V2 § 4) : un brouillon pour un collègue (AM,
 * commercial, responsable du support), par mail interne, que le contrôle du code trouve juste, part
 * à la consolidation sans attendre « À valider » ; les réponses aux clients, aux prospects et aux
 * mentions publiques attendent toujours le PO. Testé sur la règle seule, puis sur tous les
 * brouillons de S1, S2 et S3 rejoués (les vraies réponses enregistrées, 0 $) : le rejeu ne change
 * pas, c'est du code après la rédaction.
 */

import { INITIAL_AI_STATE } from '@popilot/ai/provider-state.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import {
  autoSend,
  DashboardSchema,
  type DraftMode,
  flagKind,
  INTERNAL_DRAFT_MODES,
  ReviewSchema,
} from '@popilot/popilot-api';
import { describe, expect, it, vi } from 'vitest';
import { AssetCassettes, createWorkerAi } from '../src/ai/worker-ai.ts';
import type { ReviewRecord } from '../src/orchestration/records.ts';
import {
  editDraft,
  ReviewError,
  rejectItem,
  reviewCounts,
  validateGroup,
  validateItem,
} from '../src/orchestration/review.ts';
import { dashboardView, reviewView } from '../src/orchestration/views.ts';
import { repoFiles } from './helpers.ts';
import { testWorld } from './orchestration-harness.ts';

vi.setConfig({ testTimeout: 120_000 });

function replayAi() {
  return createWorkerAi({
    mode: 'replay',
    cassettes: new AssetCassettes(repoFiles()),
    ledger: { append: async () => undefined, readAll: async () => [], monthUsd: async () => 0 },
    state: {
      get: async () => INITIAL_AI_STATE,
      anthropicPausedUntil: async () => null,
      pauseAnthropic: async () => undefined,
      resumeAnthropic: async () => undefined,
    },
    providers: createProviderModels({}),
    spend: {
      reserve: async () => ({ ok: false, message: 'Aucun appel réel dans ce test.' }),
      settle: async () => undefined,
      cancel: async () => undefined,
    },
    openaiMonthlyCapUsd: 0,
    log: () => undefined,
  });
}

const MODES: DraftMode[] = ['colleague', 'am', 'support', 'customer', 'question', 'public'];
const TOOLS = ['inbox', 'support', 'feedback'];

describe('la règle d’envoi d’office', () => {
  it('un mail interne part seul ; une réponse au client attend le PO', () => {
    for (const mode of MODES)
      for (const tool of TOOLS)
        expect(autoSend({ mode, via: { tool } }), `${mode} par ${tool}`).toBe(
          ['colleague', 'am', 'support'].includes(mode) && tool === 'inbox',
        );
    expect(INTERNAL_DRAFT_MODES).toEqual(['colleague', 'am', 'support']);
  });

  it('un mail interne que le code trouve faux attend le PO', () => {
    expect(autoSend({ mode: 'am', via: { tool: 'inbox' }, problems: [] })).toBe(true);
    expect(
      autoSend({ mode: 'am', via: { tool: 'inbox' }, problems: ['une date promise au client'] }),
    ).toBe(false);
  });
});

describe('S1, S2, S3 rejoués : chaque brouillon suit la règle', () => {
  for (const id of ['S1', 'S2', 'S3'] as const)
    it(`${id} : les mails internes partent à la consolidation, les réponses aux clients attendent`, async () => {
      const w = testWorld(replayAi());
      await w.play(id);
      // The replay is unchanged: no step in error, no « pas de réponse enregistrée ».
      const errors = w.o.store
        .list<{ steps: Array<{ status: string; label: string; detail: string | null }> }>('v2.runs')
        .flatMap((r) => r.steps)
        .filter((s) => s.status === 'error' || /enregistr/.test(s.detail ?? ''));
      expect(errors).toEqual([]);

      const groups = w.o.store.list<ReviewRecord>('v2.review');
      const drafts = groups.flatMap((g) => g.items).filter((i) => i.kind === 'draft');
      expect(drafts.length).toBeGreaterThan(0);
      for (const i of drafts) {
        if (i.kind !== 'draft') continue;
        const d = i.draft;
        const internal = INTERNAL_DRAFT_MODES.includes(d.mode) && d.via.tool === 'inbox';
        expect(d.auto ?? false, `${d.mode} → ${d.to.name}`).toBe(autoSend(d));
        expect(autoSend(d)).toBe(internal && d.problems.length === 0);
        if (d.auto) {
          // Sent, for information: validated, posted, flagged « Envoyé d'office à … ».
          expect(i.validated).toBe(true);
          expect(d.state).toBe('delivered');
          expect(d.deliveredLabel).toMatch(/^Envoyé d’office : mail envoyé/);
          expect(i.flag).toBe(`Envoyé d’office à ${d.to.name}${d.to.role ? `, ${d.to.role}` : ''}`);
          expect(flagKind(i.flag)).toBe('info');
        } else {
          expect(i.validated).toBe(false);
          expect(d.state).toBe('draft');
        }
      }
      const sent = drafts.filter((i) => i.kind === 'draft' && i.draft.auto);
      const counts = reviewCounts(w.o);
      expect(counts.autoSent).toBe(sent.length);
      expect(w.sim.written('inbox').filter((x) => x.kind === 'popilot-sent').length).toBe(
        sent.length,
      );
      // Every internal mail of these scenarios is right for the code: all of them leave.
      expect(sent.length).toBe(
        drafts.filter(
          (i) =>
            i.kind === 'draft' &&
            INTERNAL_DRAFT_MODES.includes(i.draft.mode) &&
            i.draft.via.tool === 'inbox',
        ).length,
      );
      if (id === 'S1') expect(sent.length).toBe(2);
      else expect(sent.length).toBeGreaterThan(0);

      // The views: the contract holds, the counters say it.
      const review = ReviewSchema.parse(reviewView(w.o));
      const viewSent = review.groups.flatMap((g) => g.items).filter((x) => x.kind === 'draft');
      expect(viewSent.filter((x) => x.kind === 'draft' && x.draft.auto).length).toBe(sent.length);
      expect(review.groups.reduce((n, g) => n + g.stats.autoSent, 0)).toBe(sent.length);
      const dashboard = DashboardSchema.parse(
        dashboardView(w.o, {
          seq: 1,
          costs: { dayUsd: 0, dayCapUsd: 20, weekUsd: 0, weekCapUsd: 50 },
          ledger: [],
          mode: 'replay',
          current: null,
        }),
      );
      expect(dashboard.review.autoSent).toBe(sent.length);
      expect(dashboard.review.drafts).toBe(drafts.length - sent.length);

      // Sent is sent: neither taken back, nor refused, nor edited; a group's validation skips it.
      const first = sent[0];
      if (first) {
        await expect(validateItem(w.o, first.id, false)).rejects.toBeInstanceOf(ReviewError);
        expect(() => rejectItem(w.o, first.id, true, null)).toThrow(/envoyé d’office/);
        expect(() => editDraft(w.o, first.id, 'x', 'y')).toThrow(/envoyé d’office/);
      }
      for (const g of w.o.store.list<ReviewRecord>('v2.review'))
        await validateGroup(w.o, g.id, true);
      expect(reviewCounts(w.o).pending).toBe(0);
      expect(w.sim.written('inbox').filter((x) => x.kind === 'popilot-sent').length).toBe(
        sent.length,
      );
      w.sql.close();
    });
});

describe('S1 : ce que l’envoi d’office change dans « À valider »', () => {
  it('Sarah Benali (AM) et Julien Morel (commercial) reçoivent leur mail sans attendre', async () => {
    const w = testWorld(replayAi());
    await w.play('S1');
    const items = w.o.store.list<ReviewRecord>('v2.review').flatMap((g) => g.items);
    const sent = items.flatMap((i) => (i.kind === 'draft' && i.draft.auto ? [i.draft] : []));
    expect(sent.map((d) => `${d.mode} → ${d.to.name}`).sort()).toEqual([
      'am → Sarah Benali',
      'colleague → Julien Morel',
    ]);
    const counts = reviewCounts(w.o);
    // Before the rule, every element waited: pending + sent.
    expect(counts.pending + counts.autoSent).toBe(items.length);
    expect(counts.drafts).toBe(3);
    w.sql.close();
  });
});
