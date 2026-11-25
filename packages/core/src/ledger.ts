/**
 * The journal of model calls (`data/runtime/ledger.jsonl`): one entry per call to a provider,
 * failed attempts included, with its tokens, cost and duration. Written by `src/ai`, read by the
 * server (`/api/ledger`), the monthly OpenAI cap and the evals. The summary is computed here,
 * by a pure function, so that the browser and the server agree on the figures.
 */
import { z } from 'zod';
import { IsoDateTimeSchema } from './common.ts';

/** Model providers. Anthropic by default; OpenAI only as the backup after a 402. */
export const AI_PROVIDERS = ['anthropic', 'openai'] as const;
export const AiProviderSchema = z.enum(AI_PROVIDERS);
export type AiProvider = z.infer<typeof AiProviderSchema>;

/** Kinds of failure of a model call. */
export const AI_ERROR_KINDS = [
  /** Credits spent (HTTP 402, `billing_error`): the backup takes over. */
  'billing',
  /** Too many requests (429): retried with a wait. */
  'rate_limit',
  /** Provider overloaded (529): retried with a wait. */
  'overloaded',
  /** Server error (5xx): retried with a wait. */
  'server',
  /** Time limit reached: retried with a wait. */
  'timeout',
  /** Network failure: retried with a wait. */
  'network',
  /** Key missing, wrong or not allowed (401, 403). */
  'auth',
  /** Request refused as invalid (400, 404, 413). */
  'bad_request',
  /** The model declined to answer (safety classifiers). */
  'refused',
  /** The answer did not match its schema, even after one more try. */
  'invalid_output',
  /** The monthly cap of the backup is reached. */
  'budget',
  /** Replay mode and no recorded answer for this request. */
  'replay_miss',
  /** Configuration problem (no key, unknown task). */
  'config',
  /** Anything else. */
  'other',
] as const;
export const AiErrorKindSchema = z.enum(AI_ERROR_KINDS);
export type AiErrorKind = z.infer<typeof AiErrorKindSchema>;

/** Tokens of one call, the four billed kinds apart (plus reasoning, already counted in output). */
export const TokenUsageSchema = z.object({
  /** Input tokens not read from the cache. */
  input: z.number().int().min(0),
  /** Output tokens (reasoning included). */
  output: z.number().int().min(0),
  /** Input tokens read from the prompt cache. */
  cacheRead: z.number().int().min(0),
  /** Input tokens written to the prompt cache. */
  cacheWrite: z.number().int().min(0),
  /** Part of the output spent on reasoning, when the provider says it. */
  reasoning: z.number().int().min(0),
});
export type TokenUsage = z.infer<typeof TokenUsageSchema>;

/** One call to a provider (or one replayed answer). */
export const LedgerEntrySchema = z.object({
  /** Entry id. */
  id: z.string().min(1),
  /** When the call ended. */
  at: IsoDateTimeSchema,
  /** Groups the attempts and the steps of one task call. */
  callId: z.string().min(1),
  /** Task (`analyze_feedback`, `write_story`…). */
  task: z.string().min(1),
  /** Provider that answered or failed. */
  provider: AiProviderSchema,
  /** Model that answered (as the provider reports it), or the model asked when it failed. */
  model: z.string().min(1),
  /** Model the task asked for, before any backup. */
  requestedModel: z.string().min(1),
  /** Attempt number for this provider (1, then 2, 3 after a retryable error). */
  attempt: z.number().int().min(1),
  /** True when the backup answered because Anthropic's credits are spent. */
  fallback: z.boolean(),
  /** True when the answer was replayed from a recording: nothing was billed. */
  replayed: z.boolean(),
  /** Tokens. */
  tokens: TokenUsageSchema,
  /** Cost in dollars at the list price of `src/ai/prices.ts` (0 for a replay or a failure). */
  costUsd: z.number().min(0),
  /** Duration of the call, in milliseconds. */
  durationMs: z.number().int().min(0),
  /** Outcome of the call. */
  outcome: z.enum(['ok', 'error']),
  /** The failure, or null. */
  error: z
    .object({
      /** Kind of failure. */
      kind: AiErrorKindSchema,
      /** HTTP status, when there is one. */
      status: z.number().int().nullable(),
      /** Message, shortened, without any secret. */
      message: z.string(),
    })
    .nullable(),
  /** Fingerprint of the request (the key of its recording), when known. */
  fingerprint: z.string().nullable(),
  /**
   * A replayed answer: what the original call cost and lasted when it was recorded (its tokens are
   * in `tokens`). Absent for a real call and for entries written before 24/11/2026.
   */
  original: z
    .object({ costUsd: z.number().min(0), durationMs: z.number().int().min(0) })
    .optional(),
  /**
   * When the call ended in the demo's world (V2, POpilot: « Vendredi 27 novembre · 11:00 »), which
   * the screens show rather than the real hour (seconde revue du 25/11). Absent in the V1.
   */
  worldAt: IsoDateTimeSchema.optional(),
});
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

/** Totals for one group of calls. */
export const LedgerTotalsSchema = z.object({
  /** Number of calls. */
  calls: z.number().int().min(0),
  /** Failed calls. */
  errors: z.number().int().min(0),
  /** Replayed calls. */
  replayed: z.number().int().min(0),
  /** Cost in dollars. */
  costUsd: z.number().min(0),
  /** Total duration, in milliseconds. */
  durationMs: z.number().min(0),
  /** Tokens, summed. */
  tokens: TokenUsageSchema,
});
export type LedgerTotals = z.infer<typeof LedgerTotalsSchema>;

/** What the header and the Réglages page show. */
export const LedgerSummarySchema = z.object({
  /** All calls. */
  total: LedgerTotalsSchema,
  /** Per task. */
  byTask: z.record(z.string(), LedgerTotalsSchema),
  /** Per model. */
  byModel: z.record(z.string(), LedgerTotalsSchema),
  /** Per provider. */
  byProvider: z.record(AiProviderSchema, LedgerTotalsSchema),
  /** Current calendar month (UTC), `AAAA-MM`. */
  month: z.string().regex(/^\d{4}-\d{2}$/),
  /** Spending of the current month per provider, in dollars (the OpenAI cap uses it). */
  monthUsd: z.record(AiProviderSchema, z.number().min(0)),
  /** Last call, or null. */
  lastCallAt: IsoDateTimeSchema.nullable(),
});
export type LedgerSummary = z.infer<typeof LedgerSummarySchema>;

function emptyTotals(): LedgerTotals {
  return {
    calls: 0,
    errors: 0,
    replayed: 0,
    costUsd: 0,
    durationMs: 0,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
  };
}

function add(totals: LedgerTotals, entry: LedgerEntry): void {
  totals.calls += 1;
  if (entry.outcome === 'error') totals.errors += 1;
  if (entry.replayed) totals.replayed += 1;
  totals.costUsd = roundUsd(totals.costUsd + entry.costUsd);
  totals.durationMs += entry.durationMs;
  totals.tokens.input += entry.tokens.input;
  totals.tokens.output += entry.tokens.output;
  totals.tokens.cacheRead += entry.tokens.cacheRead;
  totals.tokens.cacheWrite += entry.tokens.cacheWrite;
  totals.tokens.reasoning += entry.tokens.reasoning;
}

/** Rounds dollars to the millionth, so that sums of small costs stay readable and stable. */
export function roundUsd(usd: number): number {
  return Math.round(usd * 1e6) / 1e6;
}

/** Calendar month (UTC) of a date, `AAAA-MM`. */
export function utcMonth(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/** Sums the ledger per task, model and provider, and the spending of the current month. Pure. */
export function summarizeLedger(entries: readonly LedgerEntry[], now: Date): LedgerSummary {
  const month = utcMonth(now);
  const total = emptyTotals();
  const byTask: Record<string, LedgerTotals> = {};
  const byModel: Record<string, LedgerTotals> = {};
  const byProvider: Record<AiProvider, LedgerTotals> = {
    anthropic: emptyTotals(),
    openai: emptyTotals(),
  };
  const monthUsd: Record<AiProvider, number> = { anthropic: 0, openai: 0 };
  let lastCallAt: string | null = null;
  for (const entry of entries) {
    add(total, entry);
    byTask[entry.task] ??= emptyTotals();
    add(byTask[entry.task] as LedgerTotals, entry);
    byModel[entry.model] ??= emptyTotals();
    add(byModel[entry.model] as LedgerTotals, entry);
    add(byProvider[entry.provider], entry);
    if (utcMonth(new Date(entry.at)) === month) {
      monthUsd[entry.provider] = roundUsd(monthUsd[entry.provider] + entry.costUsd);
    }
    if (lastCallAt === null || Date.parse(entry.at) > Date.parse(lastCallAt)) lastCallAt = entry.at;
  }
  return { total, byTask, byModel, byProvider, month, monthUsd, lastCallAt };
}
