/**
 * The live scenarios (S1, S2, S3: `RECORDED_SCENARIOS`) played end to end in replay (0 $, deterministic): the model layer of
 * the Worker (`createWorkerAi`, the recordings read as the Worker reads its static files, from
 * `data/replay`), POpilot's orchestration under Node, the tools' fakes. Every answer of the model
 * must be found (a missing recording fails, it never calls a model), and the result is measured
 * against the scenario's ground truth (`eval-metrics.ts`), with the deviations kept on purpose.
 */
import { INITIAL_AI_STATE } from '@popilot/ai/provider-state.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import {
  ArrivalsSchema,
  GroupsSchema,
  RequestDetailSchema,
  ReviewSchema,
  TicketDetailSchema,
  TicketsSchema,
} from '@popilot/popilot-api';
import { describe, expect, it } from 'vitest';
import { AssetCassettes, createWorkerAi } from '../src/ai/worker-ai.ts';
import type { ReviewRecord } from '../src/orchestration/records.ts';
import { RECORDED_SCENARIOS } from '../src/orchestration/requester.ts';
import { validateGroup } from '../src/orchestration/review.ts';
import {
  arrivalsView,
  groupsView,
  requestDetail,
  requestsView,
  reviewView,
  ticketDetail,
  ticketsView,
} from '../src/orchestration/views.ts';
import { measureScenario } from './eval-metrics.ts';
import { repoFiles } from './helpers.ts';
import { testWorld } from './orchestration-harness.ts';
import { truthOf } from './truth.ts';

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

/** Deviations from the ground truth measured and kept on purpose (journal of the chantier). */
const KEPT: Record<string, string[]> = {
  S1: [],
  // The update groups of the truth gather Altimance (vue Charge) and Néréis (export des temps) as
  // « ESN » accounts; POpilot gathers by group and ticket, not by segment of customers.
  S2: ['« ESN : vue Charge et export des temps »'],
  // Navéo (prospect Enterprise, 244 800 € potentiels, appel d'offres daté du 15/02) makes the
  // connection logs a condition: the model moves JAL-135 one notch up (2 → 3) and into the T1's
  // Must, without touching the cycle; the truth keeps it at 2. Defensible, said in the journal.
  S3: ['JAL-135 : priorité 3 (attendu 2)'],
};

describe('orchestration en rejeu, de bout en bout', () => {
  for (const id of RECORDED_SCENARIOS) {
    it(`${id} : chaque réponse du modèle est enregistrée, et le résultat suit la vérité terrain`, async () => {
      const w = testWorld(replayAi());
      await w.play(id);
      const errors = w.o.store
        .list<{
          id: string;
          steps: Array<{ status: string; label: string; detail: string | null }>;
        }>('v2.runs')
        .flatMap((r) =>
          r.steps
            // A replay miss on an arrival is a warning (it waits for the access code): none here.
            .filter((s) => s.status === 'error' || (s.detail ?? '').includes('code d’accès'))
            .map((s) => `${r.id} ${s.label} : ${s.detail}`),
        );
      expect(errors).toEqual([]);
      expect(w.o.store.state().liveTest?.state).toBe('done');
      const failures = measureScenario(w.o, truthOf(id)).flatMap((m) => m.failures);
      const unexpected = failures.filter((f) => !(KEPT[id] ?? []).some((k) => f.includes(k)));
      expect(unexpected).toEqual([]);
      // Every view of the contract holds for what the model wrote.
      ReviewSchema.parse(reviewView(w.o));
      ArrivalsSchema.parse(arrivalsView(w.o));
      GroupsSchema.parse(groupsView(w.o));
      for (const t of TicketsSchema.parse(ticketsView(w.o)).items.filter((x) => x.change !== null))
        TicketDetailSchema.parse(ticketDetail(w.o, t.id));
      for (const r of requestsView(w.o).items.filter((x) => x.isNew))
        RequestDetailSchema.parse(requestDetail(w.o, r.id));
      // Validated, every draft is posted in its tool.
      for (const g of w.o.store.list<ReviewRecord>('v2.review'))
        await validateGroup(w.o, g.id, true);
      const drafts = w.o.store
        .list<ReviewRecord>('v2.review')
        .flatMap((g) => g.items)
        .filter((i) => i.kind === 'draft');
      expect(drafts.every((d) => d.kind === 'draft' && d.draft.state === 'delivered')).toBe(true);
      w.sql.close();
    }, 120_000);
  }
});
