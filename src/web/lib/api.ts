/**
 * Calls to the server API, validated with the shared schemas of `src/core/api.ts`: a drift
 * between the server and the interface shows up as a clear error, not as a blank screen.
 */

import { ApiErrorBodySchema, HealthSchema, LedgerResponseSchema } from '@popilot/core/api.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import type { z } from 'zod';

/** An error of the API, with the French message of the server. */
export class ApiError extends Error {
  /** HTTP status (0 when the server did not answer). */
  readonly status: number;
  /** Error code of the API. */
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** Fetches a route of the API and validates the answer. */
export async function fetchJson<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { Accept: 'application/json' }, ...init });
  } catch {
    throw new ApiError(
      0,
      'network',
      'Le serveur ne répond pas. Vérifiez qu’il tourne (pnpm dev), puis réessayez.',
    );
  }
  const body: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const parsed = ApiErrorBodySchema.safeParse(body);
    if (parsed.success)
      throw new ApiError(res.status, parsed.data.error.code, parsed.data.error.message);
    throw new ApiError(res.status, 'internal', `Erreur ${res.status} du serveur.`);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(
      res.status,
      'invalid_response',
      `Réponse inattendue du serveur pour ${path}.`,
    );
  }
  return parsed.data;
}

/** The routes of the skeleton. */
export const api = {
  health: () => fetchJson('/api/health', HealthSchema),
  workspace: () => fetchJson('/api/workspace', WorkspaceSchema),
  ledger: (limit = 200) => fetchJson(`/api/ledger?limit=${limit}`, LedgerResponseSchema),
};
