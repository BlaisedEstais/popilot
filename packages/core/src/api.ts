/**
 * Shapes of the JSON API shared by the server (`src/server`) and the browser (`src/web`), which
 * validates what it receives. Convention: a route that calls the model answers
 * `{ data, ai: AiCallMeta[] }`, so that the interface can show the cost, the duration and the
 * « rejoué » badge of each call; an error answers `{ error: { code, message } }`.
 */
import { z } from 'zod';
import { IsoDateSchema, IsoDateTimeSchema } from './common.ts';
import {
  AiErrorKindSchema,
  AiProviderSchema,
  LedgerEntrySchema,
  LedgerSummarySchema,
  TokenUsageSchema,
} from './ledger.ts';

/**
 * Modes of the model calls (see `LLM_MODE`): `live` (real calls), `hybrid` (the recorded answers
 * are replayed, the other requests go to the model without being recorded: the demo path is
 * identical and fast, an unplanned question still gets an answer), `record` (real calls, each
 * answer recorded; only from the environment) and `replay` (recorded answers only, no network).
 */
export const LlmModeSchema = z.enum(['live', 'hybrid', 'record', 'replay']);
/** How model calls are made: for real, for real and recorded, mixed, or replayed from recordings. */
export type LlmMode = z.infer<typeof LlmModeSchema>;

/** Modes the PO may switch to from Réglages, without a restart (`record` stays an env setting). */
export const SWITCHABLE_LLM_MODES = ['live', 'hybrid', 'replay'] as const;
export const SwitchableLlmModeSchema = z.enum(SWITCHABLE_LLM_MODES);

/** What one task call cost and who answered it, returned next to the data. */
export const AiCallMetaSchema = z.object({
  /** Call id (the `callId` of its ledger entries). */
  callId: z.string().min(1),
  /** Task. */
  task: z.string().min(1),
  /** Provider of the final answer. */
  provider: AiProviderSchema,
  /** Model of the final answer. */
  model: z.string().min(1),
  /** True when every answer of the call was replayed from a recording. */
  replayed: z.boolean(),
  /** True when the OpenAI backup answered. */
  fallback: z.boolean(),
  /** Provider calls made (attempts and the repair try included). */
  calls: z.number().int().min(0),
  /** Cost of the call, in dollars. */
  costUsd: z.number().min(0),
  /** Wall-clock duration, in milliseconds. */
  durationMs: z.number().int().min(0),
  /** Tokens, summed. */
  tokens: TokenUsageSchema,
  /**
   * A replayed call: the original price and duration of its recorded answers (the replay costs 0 $
   * and takes a few milliseconds). Absent for a real call.
   */
  original: z
    .object({ costUsd: z.number().min(0), durationMs: z.number().int().min(0) })
    .optional(),
});
export type AiCallMeta = z.infer<typeof AiCallMetaSchema>;

/** Where the app state comes from. */
export const StoreInfoSchema = z.object({
  /** True once the state was seeded. */
  initialized: z.boolean(),
  /** Dataset the state was seeded from: the demo (`data/demo`) or the small test dataset. */
  seedSource: z.enum(['demo', 'fixture']).nullable(),
  /** When it was seeded. */
  seededAt: IsoDateTimeSchema.nullable(),
  /** The « today » of the demo. */
  demoToday: IsoDateSchema.nullable(),
});
export type StoreInfo = z.infer<typeof StoreInfoSchema>;

/** `GET /api/health`. */
export const HealthSchema = z.object({
  /** Always true when the server answers. */
  ok: z.literal(true),
  /** App version (package.json). */
  version: z.string(),
  /** Server time. */
  now: IsoDateTimeSchema,
  /** Model calls. */
  llm: z.object({
    /** Mode of the calls. */
    mode: LlmModeSchema,
    /** Mode the server started in (`LLM_MODE`), restored at the next start. */
    defaultMode: LlmModeSchema.default('live'),
    /** True when the mode cannot be changed from Réglages (started with `LLM_MODE=record`). */
    modeLocked: z.boolean().default(false),
    /** Anthropic, the default provider. */
    anthropic: z.object({
      /** True when a key is set (its value never leaves the server). */
      configured: z.boolean(),
      /** End of the pause after a 402 (credits spent), or null. */
      pausedUntil: IsoDateTimeSchema.nullable(),
    }),
    /** OpenAI, the backup. */
    openai: z.object({
      /** True when a key is set. */
      configured: z.boolean(),
      /** Spent this month, in dollars. */
      monthUsd: z.number().min(0),
      /** Monthly cap, in dollars. */
      capUsd: z.number().min(0),
    }),
  }),
  /** App state. */
  store: StoreInfoSchema,
});
export type Health = z.infer<typeof HealthSchema>;

/** `GET /api/ledger`: the summary and the last entries, newest first. */
export const LedgerResponseSchema = z.object({
  /** Totals. */
  summary: LedgerSummarySchema,
  /** Last entries, newest first. */
  entries: z.array(LedgerEntrySchema),
});
export type LedgerResponse = z.infer<typeof LedgerResponseSchema>;

/** Error codes of the API: the AI error kinds, plus the server's own. */
export const ApiErrorCodeSchema = z.union([
  AiErrorKindSchema,
  z.enum(['not_found', 'invalid_request', 'store_error', 'internal']),
]);

/** Body of an error answer. */
export const ApiErrorBodySchema = z.object({
  /** The error. */
  error: z.object({
    /** Machine-readable code. */
    code: ApiErrorCodeSchema,
    /** What happened, in French, for the PO. */
    message: z.string(),
  }),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

/** `PUT /api/llm/mode`: the mode of the calls, until the server restarts. */
export const LlmModeRequestSchema = z.object({ mode: SwitchableLlmModeSchema }).strict();
