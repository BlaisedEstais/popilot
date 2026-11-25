import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { ANTHROPIC_PAUSE_MS } from '@popilot/ai/config.ts';
import { AiError } from '@popilot/ai/errors.ts';
import { replayMissMessage } from '@popilot/ai/model.ts';
import { isStepCount, tool as tool_ } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  answers,
  apiError,
  billingError,
  createTestAi,
  jsonResult,
  streams,
  textResult,
  textStreamParts,
} from '../../helpers/ai.ts';

const Answer = z.object({ ok: z.boolean(), score: z.number().int().min(1).max(5) });
const ask = {
  task: 'healthcheck' as const,
  instructions: 'Réponds au format demandé.',
  prompt: 'Test',
  schema: Answer,
};

async function expectAiError(promise: Promise<unknown>, kind: string): Promise<AiError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AiError);
  expect((error as AiError).kind).toBe(kind);
  return error as AiError;
}

describe('runTask : appel nominal', () => {
  it('valide la réponse, la compte dans le ledger au prix de la table', async () => {
    const t = createTestAi({
      anthropic: answers(
        jsonResult({ ok: true, score: 4 }, { input: 1_000, output: 200 }, 'claude-haiku-5-5'),
      ),
    });
    const { output, meta } = await t.ai.runTask(ask);
    expect(output).toEqual({ ok: true, score: 4 });
    expect(t.ledger.entries).toHaveLength(1);
    const [entry] = t.ledger.entries;
    expect(entry).toMatchObject({
      provider: 'anthropic',
      model: 'claude-haiku-5-5',
      outcome: 'ok',
      replayed: false,
      fallback: false,
    });
    // Haiku 5.5 : 1 000 × 0,10 $ + 200 × 0,50 $ par million = 0,0002 $.
    expect(entry?.costUsd).toBe(0.0002);
    expect(meta).toMatchObject({
      provider: 'anthropic',
      replayed: false,
      fallback: false,
      calls: 1,
      costUsd: 0.0002,
    });
  });

  it('met en cache le prompt système et passe l’effort de la tâche', async () => {
    const anthropic = answers(jsonResult({ ok: true, score: 1 }));
    const t = createTestAi({ anthropic });
    await t.ai.runTask(ask);
    const call = anthropic.doGenerateCalls[0];
    expect(call?.prompt[0]).toMatchObject({
      role: 'system',
      providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
    });
    expect(call?.reasoning).toBe('low');
    expect(call?.responseFormat).toMatchObject({ type: 'json' });
    // One-shot call: no cache on the conversation (it would be written and never read).
    expect(call?.providerOptions?.anthropic).not.toHaveProperty('cacheControl');
  });
});

describe('runTask : secours OpenAI sur 402', () => {
  it('bascule sur OpenAI, met Anthropic en pause 6 h, puis le réessaie', async () => {
    const anthropic = answers(billingError(), jsonResult({ ok: true, score: 5 }));
    const openai = answers(
      jsonResult({ ok: true, score: 3 }, { input: 1_000, output: 100 }, 'gpt-6-luna'),
    );
    const t = createTestAi({ anthropic, openai });

    const first = await t.ai.runTask(ask);
    expect(first.output.score).toBe(3);
    expect(first.meta).toMatchObject({ provider: 'openai', fallback: true });
    expect(t.ledger.entries.map((e) => [e.provider, e.outcome, e.error?.kind ?? null])).toEqual([
      ['anthropic', 'error', 'billing'],
      ['openai', 'ok', null],
    ]);
    const pausedUntil = (await t.state.get()).anthropic.pausedUntil;
    expect(pausedUntil).toBe(new Date(t.now().getTime() + ANTHROPIC_PAUSE_MS).toISOString());

    // Pendant la pause, Anthropic n'est pas appelé.
    await t.ai.runTask(ask);
    expect(anthropic.doGenerateCalls).toHaveLength(1);
    expect(openai.doGenerateCalls).toHaveLength(2);

    // Après la pause, Anthropic est réessayé (et répond).
    t.advance(ANTHROPIC_PAUSE_MS + 60_000);
    const later = await t.ai.runTask(ask);
    expect(later.meta.provider).toBe('anthropic');
    expect(anthropic.doGenerateCalls).toHaveLength(2);
  });

  it('reconnaît aussi l’ancien message « credit balance is too low » (400)', async () => {
    const anthropic = answers(
      apiError(400, {
        error: {
          type: 'invalid_request_error',
          message: 'Your credit balance is too low to access the Anthropic API.',
        },
      }),
    );
    const t = createTestAi({ anthropic, openai: answers(jsonResult({ ok: true, score: 2 })) });
    const { meta } = await t.ai.runTask(ask);
    expect(meta.fallback).toBe(true);
  });

  it('sans clé OpenAI, dit clairement que les crédits sont épuisés', async () => {
    const t = createTestAi({ anthropic: answers(billingError()), openai: null });
    const error = await expectAiError(t.ai.runTask(ask), 'billing');
    expect(error.message).toMatch(/Crédits Anthropic épuisés/);
  });

  it('refuse au-delà du plafond mensuel OpenAI, calculé sur le ledger du mois', async () => {
    const openai = answers(jsonResult({ ok: true, score: 2 }));
    const t = createTestAi({ anthropic: answers(billingError()), openai, openaiMonthlyCapUsd: 30 });
    const base = {
      callId: 'c',
      task: 'healthcheck',
      provider: 'openai' as const,
      model: 'gpt-6.2-sol',
      requestedModel: 'claude-opus-5-5',
      attempt: 1,
      fallback: true,
      replayed: false,
      tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
      durationMs: 10,
      outcome: 'ok' as const,
      error: null,
      fingerprint: null,
    };
    // Le mois dernier ne compte pas ; ce mois-ci, 30 $ déjà dépensés.
    await t.ledger.append({ ...base, id: 'old', at: '2026-10-15T10:00:00.000Z', costUsd: 25 });
    await t.ledger.append({ ...base, id: 'now', at: '2026-11-20T10:00:00.000Z', costUsd: 30 });
    const error = await expectAiError(t.ai.runTask(ask), 'budget');
    expect(error.message).toMatch(/30\.00 \$ dépensés sur 30 \$/);
    expect(openai.doGenerateCalls).toHaveLength(0);
  });
});

describe('runTask : reprises', () => {
  it('réessaie après un 429 et un 529, avec attente croissante', async () => {
    const anthropic = answers(apiError(429), apiError(529), jsonResult({ ok: true, score: 1 }));
    const t = createTestAi({ anthropic });
    const { meta } = await t.ai.runTask(ask);
    expect(meta.calls).toBe(3);
    expect(t.ledger.entries.map((e) => e.error?.kind ?? 'ok')).toEqual([
      'rate_limit',
      'overloaded',
      'ok',
    ]);
    // Attente : base × 2^(n−1), dont la moitié tirée au hasard (0,5 ici) : 75 puis 150 ms.
    expect(t.sleeps).toEqual([75, 150]);
  });

  it('respecte le retry-after du fournisseur', async () => {
    const t = createTestAi({
      anthropic: answers(
        apiError(429, {}, { 'retry-after': '0.5' }),
        jsonResult({ ok: true, score: 1 }),
      ),
    });
    await t.ai.runTask(ask);
    expect(t.sleeps).toEqual([500]);
  });

  it('abandonne après trois tentatives', async () => {
    const t = createTestAi({ anthropic: answers(apiError(500)) });
    await expectAiError(t.ai.runTask(ask), 'server');
    expect(t.ledger.entries).toHaveLength(3);
  });

  it('ne réessaie pas une requête refusée (400)', async () => {
    const t = createTestAi({
      anthropic: answers(apiError(400, { error: { message: 'max_tokens: invalid' } })),
    });
    await expectAiError(t.ai.runTask(ask), 'bad_request');
    expect(t.ledger.entries).toHaveLength(1);
    expect(t.sleeps).toEqual([]);
  });

  it('retire le repli sur refus si le compte n’a pas la bêta', async () => {
    const anthropic = answers(
      apiError(400, {
        error: {
          message:
            'Unexpected value(s) `server-side-fallback-2026-07-01` for the `anthropic-beta` header.',
        },
      }),
      jsonResult({ ok: true, score: 2 }),
    );
    const t = createTestAi({ anthropic });
    await t.ai.runTask({ ...ask, task: 'score_item' });
    expect(anthropic.doGenerateCalls[0]?.providerOptions?.anthropic).toMatchObject({
      fallbacks: 'default',
    });
    expect(anthropic.doGenerateCalls[1]?.providerOptions?.anthropic).not.toHaveProperty(
      'fallbacks',
    );
  });

  it('sans clé Anthropic, explique quoi faire', async () => {
    const t = createTestAi({ anthropic: null });
    const error = await expectAiError(t.ai.runTask(ask), 'config');
    expect(error.message).toMatch(/ANTHROPIC_API_KEY/);
  });
});

describe('runTask : sortie invalide', () => {
  it('relance une fois avec les erreurs, puis accepte la réponse corrigée', async () => {
    const anthropic = answers(
      jsonResult({ ok: 'oui', score: 9 }),
      jsonResult({ ok: true, score: 5 }),
    );
    const t = createTestAi({ anthropic });
    const { output, meta } = await t.ai.runTask(ask);
    expect(output).toEqual({ ok: true, score: 5 });
    expect(meta.calls).toBe(2);
    const repair = JSON.stringify(anthropic.doGenerateCalls[1]?.prompt);
    expect(repair).toContain('pas valide');
    expect(repair).toContain('score');
  });

  it('échoue clairement si la relance est encore invalide', async () => {
    const t = createTestAi({ anthropic: answers(textResult('pas du JSON')) });
    const error = await expectAiError(t.ai.runTask(ask), 'invalid_output');
    expect(error.message).toMatch(/même après une relance/);
  });

  it('applique les contrôles du code (check) avec la même relance', async () => {
    const anthropic = answers(
      jsonResult({ ok: true, score: 1 }),
      jsonResult({ ok: true, score: 3 }),
    );
    const t = createTestAi({ anthropic });
    const { output } = await t.ai.runTask({
      ...ask,
      check: (o) => (o.score < 2 ? ['score trop bas'] : []),
    });
    expect(output.score).toBe(3);
    expect(JSON.stringify(anthropic.doGenerateCalls[1]?.prompt)).toContain('score trop bas');
  });
});

describe('enregistrement et rejeu', () => {
  it('enregistre en mode record, rejoue sans appel en mode replay', async () => {
    const replayDir = mkdtempSync(path.join(tmpdir(), 'boussole-cassettes-'));
    const live = answers(
      jsonResult({ ok: true, score: 4 }, { input: 500, output: 50 }, 'claude-haiku-5-5'),
    );
    const recorder = createTestAi({ anthropic: live, mode: 'record', replayDir });
    await recorder.ai.runTask(ask);
    expect(readdirSync(path.join(replayDir, 'healthcheck'))).toHaveLength(1);

    const unused = answers(new Error('ne doit pas être appelé'));
    const player = createTestAi({ anthropic: unused, mode: 'replay', replayDir });
    const { output, meta } = await player.ai.runTask(ask);
    expect(output).toEqual({ ok: true, score: 4 });
    expect(meta).toMatchObject({ replayed: true, costUsd: 0, model: 'claude-haiku-5-5' });
    expect(unused.doGenerateCalls).toHaveLength(0);
    expect(player.ledger.entries[0]).toMatchObject({ replayed: true, costUsd: 0 });
  });

  it('en mode hybride, rejoue ce qui est enregistré et appelle le modèle pour le reste, sans l’enregistrer', async () => {
    const replayDir = mkdtempSync(path.join(tmpdir(), 'boussole-cassettes-'));
    const recorder = createTestAi({
      anthropic: answers(jsonResult({ ok: true, score: 4 })),
      mode: 'record',
      replayDir,
    });
    await recorder.ai.runTask(ask);
    const live = answers(jsonResult({ ok: true, score: 2 }, { input: 500, output: 50 }));
    const t = createTestAi({ anthropic: live, mode: 'hybrid', replayDir });
    const replayed = await t.ai.runTask(ask);
    expect(replayed.output.score).toBe(4);
    expect(replayed.meta).toMatchObject({ replayed: true, costUsd: 0 });
    expect(live.doGenerateCalls).toHaveLength(0);
    const fresh = await t.ai.runTask({ ...ask, prompt: 'Une question imprévue' });
    expect(fresh.output.score).toBe(2);
    expect(fresh.meta.replayed).toBe(false);
    expect(fresh.meta.costUsd).toBeGreaterThan(0);
    expect(live.doGenerateCalls).toHaveLength(1);
    expect(readdirSync(path.join(replayDir, 'healthcheck'))).toHaveLength(1);
  });

  it('change de mode sans redémarrer ; l’enregistrement ne se choisit qu’au démarrage', async () => {
    const replayDir = mkdtempSync(path.join(tmpdir(), 'boussole-cassettes-'));
    const live = answers(jsonResult({ ok: true, score: 1 }));
    const t = createTestAi({ anthropic: live, mode: 'live', replayDir });
    t.ai.setMode('replay');
    expect(t.ai.mode).toBe('replay');
    expect((await t.ai.status()).mode).toBe('replay');
    await expectAiError(t.ai.runTask(ask), 'replay_miss');
    expect(live.doGenerateCalls).toHaveLength(0);
    t.ai.setMode('live');
    expect((await t.ai.runTask(ask)).meta.replayed).toBe(false);
    expect(() => t.ai.setMode('record' as 'live')).toThrow(/au démarrage/);
    const recorder = createTestAi({ mode: 'record', replayDir });
    expect(() => recorder.ai.setMode('live')).toThrow(/figé/);
    expect(await recorder.ai.status()).toMatchObject({ mode: 'record', modeLocked: true });
  });

  it('en mode replay, une requête inconnue échoue en mots pour le PO, l’empreinte dans le détail', async () => {
    const t = createTestAi({
      anthropic: answers(jsonResult({ ok: true, score: 1 })),
      mode: 'replay',
    });
    const error = await expectAiError(t.ai.runTask(ask), 'replay_miss');
    expect(error.message).toBe(
      'Pas de réponse enregistrée pour ce test de connexion : passez en Hybride (Réglages) pour interroger le modèle.',
    );
    expect(error.message).not.toMatch(/empreinte|LLM_MODE/);
    expect(error.detail).toMatch(/empreinte [0-9a-f]{24}/);
    expect(error.detail).toMatch(/LLM_MODE=record/);
    expect(replayMissMessage('copilot')).toBe(
      'Pas de réponse enregistrée pour cette question : passez en Hybride (Réglages) pour interroger le modèle.',
    );
    expect(replayMissMessage('tâche inconnue')).toMatch(/pour cette demande :/);
  });

  it('une autre consigne donne une autre empreinte', async () => {
    const replayDir = mkdtempSync(path.join(tmpdir(), 'boussole-cassettes-'));
    const recorder = createTestAi({
      anthropic: answers(jsonResult({ ok: true, score: 4 })),
      mode: 'record',
      replayDir,
    });
    await recorder.ai.runTask(ask);
    const player = createTestAi({ mode: 'replay', replayDir });
    await expectAiError(player.ai.runTask({ ...ask, prompt: 'Autre question' }), 'replay_miss');
  });
});

describe('streamTask', () => {
  it('diffuse le texte, compte l’appel à la fin, et se rejoue', async () => {
    const replayDir = mkdtempSync(path.join(tmpdir(), 'boussole-cassettes-'));
    const t = createTestAi({
      anthropic: streams(
        textStreamParts('Bonjour Camille, voici le point', { input: 300, output: 30 }),
      ),
      mode: 'record',
      replayDir,
    });
    const { result, meta } = t.ai.streamTask({
      task: 'copilot',
      instructions: 'Tu aides le PO.',
      messages: [{ role: 'user', content: 'Bonjour' }],
    });
    expect(await result.text).toBe('Bonjour Camille, voici le point');
    const m = await meta;
    expect(m).toMatchObject({ task: 'copilot', replayed: false, calls: 1 });
    // Opus 5.5 : 300 × 4 $ + 30 × 20 $ par million = 0,0018 $.
    expect(m.costUsd).toBe(0.0018);

    const player = createTestAi({ mode: 'replay', replayDir });
    const again = player.ai.streamTask({
      task: 'copilot',
      instructions: 'Tu aides le PO.',
      messages: [{ role: 'user', content: 'Bonjour' }],
    });
    expect(await again.result.text).toBe('Bonjour Camille, voici le point');
    expect((await again.meta).replayed).toBe(true);
  });

  it('met en cache la conversation à chaque étape (cache automatique), en plus du prompt système', async () => {
    const end = textStreamParts('x').at(-1);
    if (end?.type !== 'finish') throw new Error('flux sans fin');
    const tool = (id: string): LanguageModelV4StreamPart[] => [
      { type: 'stream-start', warnings: [] },
      { type: 'tool-call', toolCallId: id, toolName: 'lire', input: '{}' },
      { ...end, finishReason: { unified: 'tool-calls', raw: 'tool_use' } },
    ];
    const steps = [tool('c1'), tool('c2'), textStreamParts('Voici la réponse.')];
    let i = 0;
    const anthropic = new MockLanguageModelV4({
      doStream: async () => {
        const parts = steps[Math.min(i, steps.length - 1)] ?? [];
        i += 1;
        return {
          stream: new ReadableStream<LanguageModelV4StreamPart>({
            start(controller) {
              for (const part of parts) controller.enqueue(part);
              controller.close();
            },
          }),
        };
      },
    });
    const t = createTestAi({ anthropic });
    const { result } = t.ai.streamTask({
      task: 'copilot',
      instructions: 'Tu aides le PO.',
      messages: [{ role: 'user', content: 'Bonjour' }],
      tools: { lire: tool_({ inputSchema: z.object({}), execute: async () => ({ lu: true }) }) },
      stopWhen: isStepCount(5),
    });
    expect(await result.text).toBe('Voici la réponse.');
    expect(anthropic.doStreamCalls).toHaveLength(3);
    for (const call of anthropic.doStreamCalls) {
      // Top-level `cache_control`: Anthropic moves the breakpoint to the last block of each step.
      expect(call.providerOptions?.anthropic).toMatchObject({
        cacheControl: { type: 'ephemeral' },
      });
      expect(call.prompt[0]).toMatchObject({
        role: 'system',
        providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
      });
    }
    // The third step sends the two tool results (what the cache spares it from paying again).
    expect(anthropic.doStreamCalls[2]?.prompt.filter((m) => m.role === 'tool')).toHaveLength(2);
  });
});

describe('status', () => {
  it('dit quelles clés sont présentes, la pause et la dépense du mois', async () => {
    const t = createTestAi({
      anthropic: answers(billingError()),
      openai: answers(jsonResult({ ok: true, score: 1 }, { input: 1_000_000 }, 'gpt-6-luna')),
    });
    await t.ai.runTask(ask);
    const status = await t.ai.status();
    expect(status.mode).toBe('live');
    expect(status.anthropic.configured).toBe(true);
    expect(status.anthropic.pausedUntil).not.toBeNull();
    expect(status.openai).toMatchObject({ configured: true, capUsd: 30 });
    expect(status.openai.monthUsd).toBeGreaterThan(0.09);
  });
});
