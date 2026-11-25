/**
 * List prices of the models, in dollars per million tokens, to compute the cost of each call
 * from the tokens the provider reports. Dated and sourced: check them again before relying on
 * a cost older than three months.
 *
 * Sources, read on 18/11/2026:
 * - Anthropic: https://platform.claude.com/docs/en/about-claude/pricing (« Model pricing » and
 *   « Long context pricing »). A cache write is billed for a 5-minute cache (the only one we use).
 * - OpenAI: https://developers.openai.com/api/docs/pricing (Standard tier; « Short context:
 *   ≤272K input tokens »). The cache write is the « 30m write » column.
 */
import type { AiProvider, TokenUsage } from '@popilot/core/ledger.ts';
import { roundUsd } from '@popilot/core/ledger.ts';

/** Date the prices were read. */
export const PRICES_AS_OF = '2026-11-18';

/** Prices of one tier, in dollars per million tokens. */
export interface PriceTier {
  /** Input not read from the cache. */
  input: number;
  /** Output (reasoning included). */
  output: number;
  /** Input read from the cache. */
  cacheRead: number;
  /** Input written to the cache. */
  cacheWrite: number;
}

/** Prices of one model. */
export interface ModelPrice {
  /** Provider. */
  provider: AiProvider;
  /** Prices for a normal prompt. */
  standard: PriceTier;
  /** Higher prices once the prompt (all its input tokens) passes a length, when the model has them. */
  long?: { overTokens: number; tier: PriceTier };
}

/** Prices per model id. */
export const MODEL_PRICES: Record<string, ModelPrice> = {
  'claude-opus-5-5': {
    provider: 'anthropic',
    standard: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  },
  'claude-sonnet-5-5': {
    provider: 'anthropic',
    standard: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  },
  'claude-haiku-5-5': {
    provider: 'anthropic',
    standard: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    long: {
      overTokens: 100_000,
      tier: { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 },
    },
  },
  // A refusal fallback (`fallbacks: "default"`) may answer with an earlier model.
  'claude-opus-5': {
    provider: 'anthropic',
    standard: { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  },
  'claude-sonnet-5': {
    provider: 'anthropic',
    standard: { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  },
  'claude-opus-4-8': {
    provider: 'anthropic',
    standard: { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  },
  'gpt-6-luna': {
    provider: 'openai',
    standard: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    long: {
      overTokens: 272_000,
      tier: { input: 0.2, output: 0.75, cacheRead: 0.02, cacheWrite: 0.25 },
    },
  },
  'gpt-6.2-sol': {
    provider: 'openai',
    standard: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    long: { overTokens: 272_000, tier: { input: 4, output: 15, cacheRead: 0.2, cacheWrite: 5 } },
  },
};

/**
 * The price of a model: by its exact id, or the longest known id it starts with (a dated id such
 * as `claude-haiku-5-5-20261001`). An unknown model is priced as the most expensive model of its
 * provider, never as free, and `known` says so.
 */
export function priceOf(
  model: string,
  provider: AiProvider,
): { price: ModelPrice; known: boolean } {
  const exact = MODEL_PRICES[model];
  if (exact) return { price: exact, known: true };
  const prefix = Object.keys(MODEL_PRICES)
    .filter((id) => model.startsWith(id))
    .sort((a, b) => b.length - a.length)[0];
  if (prefix) return { price: MODEL_PRICES[prefix] as ModelPrice, known: true };
  const sameProvider = Object.values(MODEL_PRICES).filter((p) => p.provider === provider);
  const dearest = sameProvider.sort((a, b) => b.standard.output - a.standard.output)[0];
  if (!dearest) throw new Error(`Aucun prix connu pour le fournisseur ${provider}`);
  return { price: dearest, known: false };
}

/** Cost of a call in dollars, rounded to the millionth. */
export function costOf(
  model: string,
  provider: AiProvider,
  tokens: TokenUsage,
): { usd: number; known: boolean } {
  const { price, known } = priceOf(model, provider);
  const promptTokens = tokens.input + tokens.cacheRead + tokens.cacheWrite;
  const tier =
    price.long && promptTokens > price.long.overTokens ? price.long.tier : price.standard;
  const usd =
    (tokens.input * tier.input +
      tokens.output * tier.output +
      tokens.cacheRead * tier.cacheRead +
      tokens.cacheWrite * tier.cacheWrite) /
    1_000_000;
  return { usd: roundUsd(usd), known };
}
