/**
 * The real models: Anthropic (`@ai-sdk/anthropic`, Messages API) and OpenAI (`@ai-sdk/openai`,
 * Responses API). The keys are passed explicitly (never read here from the environment) and stay
 * on the server.
 */
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import type { ProviderModels } from './model.ts';

/** Models of both providers; a provider without a key gives null. */
export function createProviderModels(keys: {
  anthropic?: string | undefined;
  openai?: string | undefined;
}): ProviderModels {
  const anthropic = keys.anthropic ? createAnthropic({ apiKey: keys.anthropic }) : null;
  const openai = keys.openai ? createOpenAI({ apiKey: keys.openai }) : null;
  return {
    configured: { anthropic: anthropic !== null, openai: openai !== null },
    anthropic: (modelId) => (anthropic ? anthropic(modelId) : null),
    openai: (modelId) => (openai ? openai.responses(modelId) : null),
  };
}
