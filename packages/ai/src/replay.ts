/**
 * Record and replay of model answers (`LLM_MODE=record` / `replay`). A request is identified by
 * its fingerprint: a hash of the task, the model asked and every parameter sent to the provider
 * (prompt, schema, tools, effort…), keys sorted. Its answer is stored in
 * `<LLM_REPLAY_DIR>/<task>/<fingerprint>.json` (committed: the e2e tests and the demo without
 * network read them). In replay, an unknown request fails clearly instead of calling a model.
 * Nothing volatile may enter a prompt (no real clock: use `workspace.demoToday`), or the
 * fingerprint changes at every run.
 */
import { createHash } from 'node:crypto';
import type {
  LanguageModelV4CallOptions,
  LanguageModelV4GenerateResult,
  LanguageModelV4StreamPart,
} from '@ai-sdk/provider';
import type { AiProvider } from '@popilot/core/ledger.ts';
import { z } from 'zod';

/** Bump when the fingerprint recipe changes (every recording becomes unknown). */
export const FINGERPRINT_VERSION = 1;

/** Turns a value into plain JSON with sorted keys (bytes in base64, dates in ISO). */
export function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Uint8Array) return { $bytes: Buffer.from(value).toString('base64') };
  if (value instanceof Date) return value.toISOString();
  if (value instanceof URL) return value.href;
  if (Array.isArray(value)) return value.map((v) => (v === undefined ? null : canonicalize(v)));
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    const v = (value as Record<string, unknown>)[key];
    if (v !== undefined && typeof v !== 'function') out[key] = canonicalize(v);
  }
  return out;
}

/** The parameters that define a request (the abort signal and headers do not). */
export function requestKey(params: LanguageModelV4CallOptions): unknown {
  const { abortSignal: _signal, headers: _headers, includeRawChunks: _raw, ...rest } = params;
  return canonicalize(rest);
}

/** Fingerprint of a request: 24 hex characters of a SHA-256. */
export function fingerprint(
  task: string,
  model: string,
  params: LanguageModelV4CallOptions,
): string {
  const payload = JSON.stringify({
    v: FINGERPRINT_VERSION,
    task,
    model,
    params: requestKey(params),
  });
  return createHash('sha256').update(payload).digest('hex').slice(0, 24);
}

const ServedBySchema = z.object({
  provider: z.enum(['anthropic', 'openai']),
  model: z.string(),
  fallback: z.boolean(),
});

const CassetteBaseSchema = z.object({
  version: z.literal(1),
  fingerprint: z.string(),
  task: z.string(),
  model: z.string(),
  recordedAt: z.string(),
  servedBy: ServedBySchema,
  costUsd: z.number(),
  durationMs: z.number(),
  request: z.unknown(),
});

export const CassetteSchema = z.discriminatedUnion('kind', [
  CassetteBaseSchema.extend({
    kind: z.literal('generate'),
    result: z.record(z.string(), z.unknown()),
  }),
  CassetteBaseSchema.extend({
    kind: z.literal('stream'),
    parts: z.array(z.record(z.string(), z.unknown())),
  }),
]);
export type Cassette = z.infer<typeof CassetteSchema>;

/** Who answered a recorded request. */
export interface ServedBy {
  provider: AiProvider;
  model: string;
  fallback: boolean;
}

/** A generate result as plain JSON (no request/response bodies, dates in ISO). */
export function serializeGenerateResult(
  result: LanguageModelV4GenerateResult,
): Record<string, unknown> {
  return canonicalize({
    content: result.content,
    structuredOutputText: result.structuredOutputText,
    finishReason: result.finishReason,
    usage: result.usage,
    providerMetadata: result.providerMetadata,
    warnings: result.warnings,
    response: result.response
      ? {
          id: result.response.id,
          modelId: result.response.modelId,
          timestamp: result.response.timestamp,
        }
      : undefined,
  }) as Record<string, unknown>;
}

/** The generate result back from its JSON. */
export function reviveGenerateResult(json: Record<string, unknown>): LanguageModelV4GenerateResult {
  const result = structuredClone(json) as unknown as LanguageModelV4GenerateResult;
  const timestamp = (json.response as { timestamp?: string } | undefined)?.timestamp;
  if (result.response && typeof timestamp === 'string')
    result.response.timestamp = new Date(timestamp);
  return result;
}

/** A stream part as plain JSON (errors as their message, raw chunks dropped). */
export function serializeStreamPart(
  part: LanguageModelV4StreamPart,
): Record<string, unknown> | undefined {
  if (part.type === 'raw') return undefined;
  if (part.type === 'error') {
    return {
      type: 'error',
      error: part.error instanceof Error ? part.error.message : String(part.error),
    };
  }
  return canonicalize(part) as Record<string, unknown>;
}

/** The stream part back from its JSON. */
export function reviveStreamPart(json: Record<string, unknown>): LanguageModelV4StreamPart {
  const part = structuredClone(json) as unknown as LanguageModelV4StreamPart;
  if (part.type === 'response-metadata' && typeof json.timestamp === 'string')
    part.timestamp = new Date(json.timestamp);
  return part;
}

/**
 * Where the recordings are: files of `data/replay` for the V1 (`CassetteStore`, `src/node/ai.ts`),
 * the static files of POpilot's Worker for the V2 (`_replay/<task>/<fingerprint>.json`).
 */
export interface Cassettes {
  /** The recording of a request, or undefined. A damaged recording is an error, not a miss. */
  load(task: string, fp: string): Promise<Cassette | undefined>;
  /** Saves a recording (record mode). */
  save(cassette: Cassette): Promise<void>;
  /** Number of recordings of a task (for the error message of a miss). */
  count(task: string): Promise<number>;
}

/** A recording read from its JSON (`where` names it in the error). */
export function parseCassette(raw: unknown, where: string): Cassette {
  const parsed = CassetteSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Enregistrement illisible : ${where}`);
  return parsed.data;
}
