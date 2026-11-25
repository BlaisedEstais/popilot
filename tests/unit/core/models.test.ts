import { MODEL_PRICES } from '@popilot/ai/prices.ts';
import { modelName } from '@popilot/core/models.ts';
import { describe, expect, it } from 'vitest';

describe('le nom des modèles à l’écran', () => {
  it('écrit un nom lisible, jamais l’identifiant', () => {
    expect(modelName('claude-haiku-5-5')).toBe('Claude Haiku 5.5');
    expect(modelName('claude-opus-5-5')).toBe('Claude Opus 5.5');
    expect(modelName('claude-sonnet-5-5')).toBe('Claude Sonnet 5.5');
    // A dated id served by the provider, an older model, the backup.
    expect(modelName('claude-haiku-5-5-20261001')).toBe('Claude Haiku 5.5');
    expect(modelName('claude-opus-5')).toBe('Claude Opus 5');
    expect(modelName('claude-opus-4-8')).toBe('Claude Opus 4.8');
    expect(modelName('gpt-6.2-sol')).toBe('GPT-6.2 Sol');
    expect(modelName('gpt-6-luna')).toBe('GPT-6 Luna');
  });

  it('nomme chaque modèle que l’appli sait appeler', () => {
    for (const id of Object.keys(MODEL_PRICES)) {
      const name = modelName(id);
      expect(name, id).not.toBe(id);
      expect(name, id).toMatch(/^(Claude [A-Z][a-z]+ \d+(\.\d+)?|GPT-[\d.]+ [A-Z][a-z]+)$/);
    }
  });
});
