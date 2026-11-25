/**
 * The state that survives a restart: whether Anthropic is paused after a 402 (credits spent),
 * and until when. Kept in a small JSON file (`data/runtime/ai-state.json`), written atomically.
 * After the pause (6 h), Anthropic is tried again; if it still answers 402, a new pause starts.
 */

import { IsoDateTimeSchema } from '@popilot/core/common.ts';
import { z } from 'zod';
import { ANTHROPIC_PAUSE_MS } from './config.ts';

export const AiStateSchema = z.object({
  version: z.literal(1),
  anthropic: z.object({
    /** End of the pause, or null when Anthropic is in use. */
    pausedUntil: IsoDateTimeSchema.nullable(),
    /** When the pause started. */
    pausedAt: IsoDateTimeSchema.nullable(),
    /** Provider's message that started it. */
    reason: z.string().nullable(),
  }),
});
export type AiState = z.infer<typeof AiStateSchema>;

export const INITIAL_AI_STATE: AiState = {
  version: 1,
  anthropic: { pausedUntil: null, pausedAt: null, reason: null },
};

/** Reads and changes the provider state. */
export interface ProviderState {
  /** The state. */
  get(): Promise<AiState>;
  /** End of the current pause of Anthropic at `now`, or null when it is not paused. */
  anthropicPausedUntil(now: Date): Promise<string | null>;
  /** Pauses Anthropic for 6 hours from `now`. */
  pauseAnthropic(now: Date, reason: string): Promise<void>;
  /** Ends the pause (Anthropic is tried at the next call). */
  resumeAnthropic(): Promise<void>;
}

/** Shared logic, over a load/save pair. */
export abstract class BaseProviderState implements ProviderState {
  protected abstract load(): Promise<AiState>;
  protected abstract save(state: AiState): Promise<void>;

  get(): Promise<AiState> {
    return this.load();
  }

  async anthropicPausedUntil(now: Date): Promise<string | null> {
    const { pausedUntil } = (await this.load()).anthropic;
    return pausedUntil !== null && Date.parse(pausedUntil) > now.getTime() ? pausedUntil : null;
  }

  async pauseAnthropic(now: Date, reason: string): Promise<void> {
    await this.save({
      version: 1,
      anthropic: {
        pausedUntil: new Date(now.getTime() + ANTHROPIC_PAUSE_MS).toISOString(),
        pausedAt: now.toISOString(),
        reason,
      },
    });
  }

  async resumeAnthropic(): Promise<void> {
    await this.save(INITIAL_AI_STATE);
  }
}

/** The state in memory, for the tests. */
export class MemoryProviderState extends BaseProviderState {
  state: AiState = INITIAL_AI_STATE;

  protected async load(): Promise<AiState> {
    return this.state;
  }

  protected async save(state: AiState): Promise<void> {
    this.state = AiStateSchema.parse(state);
  }
}
