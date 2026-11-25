import { type LedgerEntry, summarizeLedger } from '@popilot/core/ledger.ts';
import { describe, expect, it } from 'vitest';

const entry = (over: Partial<LedgerEntry>): LedgerEntry => ({
  id: 'e',
  at: '2026-11-27T09:00:00.000Z',
  callId: 'c',
  task: 'analyze_feedback',
  provider: 'anthropic',
  model: 'claude-haiku-5-5',
  requestedModel: 'claude-haiku-5-5',
  attempt: 1,
  fallback: false,
  replayed: false,
  tokens: { input: 100, output: 10, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
  costUsd: 0.000015,
  durationMs: 800,
  outcome: 'ok',
  error: null,
  fingerprint: null,
  ...over,
});

describe('résumé du ledger', () => {
  it('additionne par tâche, modèle et fournisseur, et isole le mois en cours', () => {
    const summary = summarizeLedger(
      [
        entry({ id: '1' }),
        entry({ id: '2', task: 'write_story', model: 'claude-opus-5-5', costUsd: 0.12 }),
        entry({ id: '3', provider: 'openai', model: 'gpt-6-luna', fallback: true, costUsd: 0.01 }),
        entry({
          id: '4',
          provider: 'openai',
          model: 'gpt-6-luna',
          at: '2026-10-31T23:59:59.000Z',
          costUsd: 5,
        }),
        entry({
          id: '5',
          outcome: 'error',
          costUsd: 0,
          error: { kind: 'rate_limit', status: 429, message: 'x' },
        }),
        entry({ id: '6', replayed: true, costUsd: 0 }),
      ],
      new Date('2026-11-27T10:00:00.000Z'),
    );
    expect(summary.total).toMatchObject({ calls: 6, errors: 1, replayed: 1, costUsd: 5.130015 });
    expect(summary.byTask.write_story?.costUsd).toBe(0.12);
    expect(summary.byModel['gpt-6-luna']?.calls).toBe(2);
    expect(summary.byProvider.openai.costUsd).toBe(5.01);
    expect(summary.month).toBe('2026-11');
    expect(summary.monthUsd).toEqual({ anthropic: 0.120015, openai: 0.01 });
    expect(summary.lastCallAt).toBe('2026-11-27T09:00:00.000Z');
  });

  it('un ledger vide', () => {
    const summary = summarizeLedger([], new Date('2026-11-27T10:00:00.000Z'));
    expect(summary.total.calls).toBe(0);
    expect(summary.lastCallAt).toBeNull();
  });
});
