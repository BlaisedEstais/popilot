/**
 * The V2 copilot under Node (chantier « copilote V2 », 25/11/2026): its tools read POpilot's world as
 * the screens do (state « avant », and after the live test S1 replayed), its checks catch what the
 * V1's caught, a call is said in words (revue jury n8), and every answer recorded for the suggested
 * questions replays at 0 $ in the state it was recorded on, with the code's checks passing, and is
 * suggested there (`recorded.json`).
 */
import type { CopilotAnswerResult } from '@popilot/ai/pipelines/copilot/stream.ts';
import { INITIAL_AI_STATE } from '@popilot/ai/provider-state.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import { ToolInputError } from '@popilot/core/tools/errors.ts';
import { copilotRefUrl, describeCopilotCall } from '@popilot/popilot-api';
import { safeValidateUIMessages, type UIMessage } from 'ai';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AssetCassettes, createWorkerAi } from '../src/ai/worker-ai.ts';
import { COPILOT_INSTRUCTIONS, copilotStream } from '../src/copilot/answer.ts';
import { checkV2Answer } from '../src/copilot/checks.ts';
import {
  COPILOT_QUESTIONS,
  promptHash,
  RECORDED,
  replayableQuestions,
} from '../src/copilot/questions.ts';
import { CopilotSnapshot } from '../src/copilot/snapshot.ts';
import { copilotTools, runCopilotTool } from '../src/copilot/tools.ts';
import { repoFiles } from './helpers.ts';
import { type TestWorld, testWorld } from './orchestration-harness.ts';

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

const run = <T>(s: CopilotSnapshot, name: string, input: unknown) =>
  runCopilotTool(s, name, input) as T;

async function ask(w: TestWorld, question: string): Promise<CopilotAnswerResult> {
  const snapshot = new CopilotSnapshot(w.o);
  const tools = copilotTools(snapshot);
  const validated = await safeValidateUIMessages({
    messages: [
      {
        id: 'q1',
        role: 'user',
        metadata: { page: { path: '/copilote', search: '' } },
        parts: [{ type: 'text', text: question }],
      },
    ],
    tools,
  });
  if (!validated.success) throw validated.error;
  let result: CopilotAnswerResult | null = null;
  const reader = copilotStream({
    ai: replayAi(),
    snapshot,
    tools,
    messages: validated.data as UIMessage[],
    onDone: (r) => {
      result = r;
    },
  }).getReader();
  while (!(await reader.read()).done) {
    // The screen's chunks; the result comes with `onDone`.
  }
  if (!result) throw new Error('réponse sans fin');
  return result;
}

describe('copilote V2 : les outils lisent le monde de POpilot', () => {
  let avant: TestWorld;
  let s1: TestWorld;
  beforeAll(async () => {
    avant = testWorld(replayAi());
    s1 = testWorld(replayAi());
    await s1.play('S1');
  }, 120_000);
  afterAll(() => {
    avant.sql.close();
    s1.sql.close();
  });

  it('les demandes à risque de départ, comptes clients et prospects à part', () => {
    const out = run<{
      total: number;
      customers: { count: number; arrEur: number };
      requests: Array<{ id: string; quote: { untrusted: boolean; text: string } }>;
    }>(new CopilotSnapshot(avant.o), 'search_requests', { signals: ['churn_risk'] });
    expect(out.total).toBe(8);
    expect(out.customers.count).toBe(4);
    // The customers' words are untrusted data for the model.
    expect(out.requests[0]?.quote.untrusted).toBe(true);
  });

  it('un groupe par ses mots, avec les chiffres de l’écran Groupes', () => {
    const out = run<{
      id: string;
      customers: { count: number; arrEur: number };
      prospects: { count: number; potentialArrEur: number };
    }>(new CopilotSnapshot(avant.o), 'read_group', { id: 'SSO' });
    expect(out.id).toBe('G-02');
    expect(out.customers).toEqual({ count: 2, arrEur: 172_800 });
    expect(out.prospects.count).toBe(3);
  });

  it('une entrée ambiguë ou inconnue est une erreur en mots, que le modèle lit', () => {
    const s = new CopilotSnapshot(avant.o);
    expect(() => run(s, 'read_account', { account: 'Groupe' })).toThrow(ToolInputError);
    expect(() => run(s, 'read_ticket', { id: 'JAL-999' })).toThrow(/Ticket inconnu/);
    expect(() => run(s, 'read_request', { id: 'D-9999' })).toThrow(/Demande inconnue/);
  });

  it('avant tout test, rien de nouveau ni à valider ; après S1, les six arrivées et « À valider »', () => {
    const before = run<{ total: number; liveTest: unknown }>(
      new CopilotSnapshot(avant.o),
      'list_arrivals',
      { liveOnly: true },
    );
    expect(before.total).toBe(0);
    expect(before.liveTest).toBeNull();
    const s = new CopilotSnapshot(s1.o);
    const after = run<{
      total: number;
      items: Array<{ ref: string; outcome: string; hiddenInstruction?: string }>;
    }>(s, 'list_arrivals', { liveOnly: true });
    expect(after.total).toBe(6);
    expect(after.items.map((i) => i.ref)).toContain('#48280');
    expect(after.items.filter((i) => i.hiddenInstruction)).toHaveLength(1);
    const review = run<{ pendingItems: number; groups: Array<{ id: string }> }>(
      s,
      'list_review',
      {},
    );
    expect(review.pendingItems).toBeGreaterThan(10);
    expect(review.groups[0]?.id).toMatch(/^R-\d{2}$/);
    const p = run<{ moves: Array<{ ticket: string; state: string }> }>(s, 'read_priorities', {});
    expect(p.moves.find((m) => m.ticket.startsWith('JAL-135'))?.state).toBe('à valider');
  });

  it('les contrôles : référence inconnue, non lue, chiffre absent, citation inexacte, mauvais client', () => {
    const s = new CopilotSnapshot(avant.o);
    const outputs = [
      run(s, 'search_requests', { signals: ['churn_risk'] }),
      run(s, 'read_group', { id: 'G-02' }),
    ];
    const ok = checkV2Answer({
      answer:
        'Le SSO est attendu par **2 clients** et 3 prospects [G-02]. Keralis Assurances le pose en condition [D-0094] : « sans engagement daté sur le SSO, Jalon ne sera pas retenu ».',
      snapshot: s,
      outputs,
      texts: [COPILOT_INSTRUCTIONS],
      toolCalls: 2,
    });
    expect(ok.ok).toBe(true);
    expect(ok.citations.map((c) => c.href)).toEqual([
      'popilot.app/groupes/G-02',
      'popilot.app/demandes/D-0094',
    ]);
    const bad = checkV2Answer({
      answer:
        'Hestia Retail menace de partir [D-0094]. Voir aussi [JAL-999] et [D-0001]. Il y a 47 comptes en jeu. Le client écrit « nous partons demain matin sans faute ».',
      snapshot: s,
      outputs,
      texts: [],
      toolCalls: 2,
    });
    expect(bad.ok).toBe(false);
    expect(bad.citations.find((c) => c.id === 'JAL-999')?.status).toBe('unknown');
    expect(bad.citations.find((c) => c.id === 'D-0001')?.status).toBe('unread');
    expect(bad.figures.unknown).toContain('47');
    expect(bad.quotes.unfound).toHaveLength(1);
    expect(bad.attributions.misattributed.map((m) => m.reason)).toEqual([
      'D-0094 vient de Keralis Assurances',
    ]);
  });
});

describe('copilote V2 : un appel dit en mots (revue jury n8), une référence ouvre sa page', () => {
  it('jamais les paramètres bruts', () => {
    expect(describeCopilotCall('search_requests', { signals: ['churn_risk'], limit: 12 })).toBe(
      'Recherche dans les demandes qui signalent un risque de départ',
    );
    expect(describeCopilotCall('read_ticket', { id: 'JAL-157' })).toBe('Lecture du ticket JAL-157');
    expect(describeCopilotCall('list_arrivals', { liveOnly: true })).toBe(
      'Lecture des nouveaux retours du dernier test en direct',
    );
    expect(describeCopilotCall('list_accounts', { health: ['risk', 'watch'] })).toBe(
      'Liste des comptes du Back-office à risque ou à surveiller',
    );
  });

  it('dans POpilot, ou dans l’outil d’origine', () => {
    expect(copilotRefUrl('D-0127')).toBe('popilot.app/demandes/D-0127');
    expect(copilotRefUrl('R-04')).toBe('popilot.app/a-valider/R-04');
    expect(copilotRefUrl('ACC-001')).toBe('admin.jalon.app/comptes/ACC-001');
    expect(copilotRefUrl('#48280')).toBe('support.app/jalon/tickets/48280');
    expect(copilotRefUrl('mail-202')).toBe('mail.app/messages/mail-202');
    expect(copilotRefUrl('c-1088')).toBe('retours.app/jalon/commentaires/c-1088');
    expect(copilotRefUrl('note-11')).toBe('admin.jalon.app/notes/note-11');
    expect(copilotRefUrl('FB-0042')).toBeNull();
  });
});

describe('copilote V2 : les questions suggérées se rejouent à 0 $', () => {
  it('le manifeste correspond aux consignes et aux outils d’aujourd’hui', async () => {
    expect(RECORDED.promptHash).toBe(await promptHash(COPILOT_INSTRUCTIONS));
  });

  const states = [...new Set(RECORDED.recordings.map((r) => r.state))];
  for (const state of states) {
    it(`état ${state} : chaque réponse enregistrée est proposée, rejouée, et passe les contrôles`, async () => {
      const w = testWorld(replayAi());
      if (state !== 'avant') await w.play(state);
      const offered = await replayableQuestions(new CopilotSnapshot(w.o), COPILOT_INSTRUCTIONS);
      for (const r of RECORDED.recordings.filter((x) => x.state === state)) {
        expect(offered).toContain(r.question);
        const result = await ask(w, r.question);
        expect(result.error).toBeNull();
        expect(result.meta?.replayed).toBe(true);
        expect(result.checks?.ok).toBe(true);
      }
      if (state !== 'avant') expect(offered[0]).toBe(COPILOT_QUESTIONS.test);
      w.sql.close();
    }, 120_000);
  }
});
