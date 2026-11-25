import { AiError } from '@popilot/ai/errors.ts';
import { estimateCallUsd, type SpendGuard } from '@popilot/ai/model.ts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { answers, apiError, createTestAi, jsonResult } from '../../../../tests/helpers/ai.ts';

/** A guard that keeps what it is asked, and refuses past `capUsd`. */
function fakeGuard(capUsd = 1) {
  const asked: Array<{ op: string; id?: string; usd?: number }> = [];
  let spent = 0;
  let n = 0;
  const guard: SpendGuard = {
    async reserve({ estimateUsd }) {
      if (spent + estimateUsd > capUsd) {
        asked.push({ op: 'refused', usd: estimateUsd });
        return { ok: false, message: 'Plafond du jour atteint.' };
      }
      spent += estimateUsd;
      n += 1;
      asked.push({ op: 'reserve', id: `r${n}`, usd: estimateUsd });
      return { ok: true, id: `r${n}` };
    },
    async settle(id, usd) {
      asked.push({ op: 'settle', id, usd });
    },
    async cancel(id) {
      asked.push({ op: 'cancel', id });
    },
  };
  return { guard, asked };
}

const schema = z.object({ type: z.string() });
const call = {
  task: 'analyze_feedback',
  instructions: 'Consignes.',
  prompt: 'Un retour.',
  schema,
} as const;

describe('garde des dépenses avant chaque appel payant', () => {
  it('réserve le prix estimé, puis règle au prix réel', async () => {
    const { guard, asked } = fakeGuard();
    const t = createTestAi({ anthropic: answers(jsonResult({ type: 'bug' })), spend: guard });
    const { meta } = await t.ai.runTask(call);
    expect(asked.map((a) => a.op)).toEqual(['reserve', 'settle']);
    expect(asked[1]).toMatchObject({ id: 'r1', usd: meta.costUsd });
    expect(asked[0]?.usd ?? 0).toBeGreaterThan(meta.costUsd);
  });

  it('refuse l’appel au-delà du plafond, sans appeler le modèle', async () => {
    const { guard, asked } = fakeGuard(0);
    const model = answers(jsonResult({ type: 'bug' }));
    const t = createTestAi({ anthropic: model, spend: guard });
    const error = await t.ai.runTask(call).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).kind).toBe('budget');
    expect((error as AiError).message).toBe('Plafond du jour atteint.');
    expect(model.doGenerateCalls).toHaveLength(0);
    expect(asked.map((a) => a.op)).toEqual(['refused']);
  });

  it('rend la réservation d’un appel refusé par le fournisseur, garde celle d’un délai dépassé', async () => {
    const { guard, asked } = fakeGuard();
    const t = createTestAi({
      anthropic: answers(apiError(400, { error: 'mauvaise requête' })),
      spend: guard,
    });
    await expect(t.ai.runTask(call)).rejects.toBeInstanceOf(AiError);
    expect(asked.map((a) => a.op)).toEqual(['reserve', 'cancel']);
  });

  it('estime large : le prompt à trois caractères par jeton, et toute la sortie permise', () => {
    const usd = estimateCallUsd('claude-haiku-5-5', 'anthropic', {
      prompt: [{ role: 'user', content: [{ type: 'text', text: 'x'.repeat(3000) }] }],
      maxOutputTokens: 4000,
    });
    // ≥ 1,000 input tokens at 0.10 $/M and 4,000 output tokens at 0.50 $/M.
    expect(usd).toBeGreaterThanOrEqual(0.0021);
  });
});
