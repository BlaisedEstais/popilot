/**
 * Errors of the model layer: one class (`AiError`) with a kind, a French message for the PO,
 * and the rule of what is retried. `classifyError` turns whatever a provider throws (an
 * `APICallError` of the AI SDK, a timeout, a network failure) into one of these kinds.
 */

import type { AiErrorKind } from '@popilot/core/ledger.ts';
import { APICallError } from 'ai';

/** Kinds worth a new attempt after a wait. */
export const RETRYABLE_KINDS: ReadonlySet<AiErrorKind> = new Set([
  'rate_limit',
  'overloaded',
  'server',
  'timeout',
  'network',
]);

/** An error of the model layer, with a message meant for the interface. */
export class AiError extends Error {
  /** Kind of failure. */
  readonly kind: AiErrorKind;
  /** Task that failed. */
  readonly task: string;
  /** HTTP status, when there is one. */
  readonly status: number | null;
  /**
   * Technical detail for the developers (a fingerprint, a variable to set), never shown to the
   * PO: it goes to the server's log, the message stays in the PO's words.
   */
  readonly detail: string | null;

  constructor(
    kind: AiErrorKind,
    message: string,
    options: { task: string; status?: number | null; cause?: unknown; detail?: string },
  ) {
    super(message, { cause: options.cause });
    this.name = 'AiError';
    this.kind = kind;
    this.task = options.task;
    this.status = options.status ?? null;
    this.detail = options.detail ?? null;
  }

  /** True when the same call may succeed after a wait. */
  get retryable(): boolean {
    return RETRYABLE_KINDS.has(this.kind);
  }
}

/** What `classifyError` finds. */
export interface ClassifiedError {
  /** Kind of failure. */
  kind: AiErrorKind;
  /** HTTP status, or null. */
  status: number | null;
  /** Provider's message, shortened, without secrets. */
  message: string;
  /** Wait asked by the provider (`retry-after`), in milliseconds, or null. */
  retryAfterMs: number | null;
}

/** Removes anything that looks like an API key, and shortens. */
export function sanitizeMessage(message: string, max = 300): string {
  const clean = message
    .replace(/\b(sk|sk-ant|sk-proj)-[A-Za-z0-9_-]{8,}/g, '[clé masquée]')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function retryAfterMs(headers: Record<string, string> | undefined): number | null {
  if (!headers) return null;
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  const ms = Number(lower['retry-after-ms']);
  if (Number.isFinite(ms) && ms >= 0) return ms;
  const seconds = Number(lower['retry-after']);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  return null;
}

/** Classifies an error thrown by a provider call. Pure. */
export function classifyError(error: unknown): ClassifiedError {
  if (error instanceof AiError) {
    return { kind: error.kind, status: error.status, message: error.message, retryAfterMs: null };
  }
  if (APICallError.isInstance(error)) {
    const status = error.statusCode ?? null;
    const body = `${error.responseBody ?? ''} ${error.message}`;
    const message = sanitizeMessage(error.message || body);
    const wait = retryAfterMs(error.responseHeaders);
    // Credits spent: Anthropic answers 402 `billing_error`; older answers were a 400 « credit balance is too low »;
    // OpenAI answers 429 `insufficient_quota`.
    if (status === 402 || /billing_error/.test(body) || /credit balance is too low/i.test(body)) {
      return { kind: 'billing', status, message, retryAfterMs: null };
    }
    if (/insufficient_quota/.test(body))
      return { kind: 'billing', status, message, retryAfterMs: null };
    if (status === 401 || status === 403)
      return { kind: 'auth', status, message, retryAfterMs: null };
    if (status === 429) return { kind: 'rate_limit', status, message, retryAfterMs: wait };
    if (status === 529 || /overloaded_error/.test(body))
      return { kind: 'overloaded', status, message, retryAfterMs: wait };
    if (status === 408) return { kind: 'timeout', status, message, retryAfterMs: wait };
    if (status !== null && status >= 500)
      return { kind: 'server', status, message, retryAfterMs: wait };
    if (status !== null && status >= 400)
      return { kind: 'bad_request', status, message, retryAfterMs: null };
    return { kind: error.isRetryable ? 'network' : 'other', status, message, retryAfterMs: wait };
  }
  if (error instanceof Error) {
    const message = sanitizeMessage(error.message);
    if (error.name === 'TimeoutError')
      return { kind: 'timeout', status: null, message, retryAfterMs: null };
    const code = 'code' in error ? String(error.code) : '';
    const causeCode =
      error.cause instanceof Error && 'code' in error.cause ? String(error.cause.code) : '';
    if (
      /ECONNRESET|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|UND_ERR/.test(
        `${code} ${causeCode}`,
      ) ||
      (error.name === 'TypeError' && /fetch failed/i.test(error.message))
    ) {
      return { kind: 'network', status: null, message, retryAfterMs: null };
    }
    return { kind: 'other', status: null, message, retryAfterMs: null };
  }
  return {
    kind: 'other',
    status: null,
    message: sanitizeMessage(String(error)),
    retryAfterMs: null,
  };
}

/** True when the caller aborted the call (no retry then). */
export function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/** The French message shown for a failure, by kind. */
export function describeFailure(kind: AiErrorKind, provider: string, detail: string): string {
  const who = provider === 'openai' ? 'OpenAI (secours)' : 'Anthropic';
  switch (kind) {
    case 'billing':
      return `${who} : crédits épuisés (${detail}).`;
    case 'auth':
      return `${who} : clé d’API refusée ou absente. Vérifiez le fichier .env (${detail}).`;
    case 'rate_limit':
      return `${who} : trop de requêtes, réessayez dans un instant (${detail}).`;
    case 'overloaded':
      return `${who} : service surchargé, réessayez dans un instant (${detail}).`;
    case 'server':
      return `${who} : erreur du service (${detail}).`;
    case 'timeout':
      return `${who} : pas de réponse dans le délai (${detail}).`;
    case 'network':
      return `${who} : réseau injoignable (${detail}).`;
    case 'bad_request':
      return `${who} : requête refusée (${detail}).`;
    default:
      return `${who} : échec de l’appel (${detail}).`;
  }
}
