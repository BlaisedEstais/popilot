/**
 * Small helpers of the tools' JSON APIs: reading a JSON body against a zod schema (errors in
 * French, `problem` of `@popilot/platform/worker`), the pagination and search parameters, and a
 * path matcher (`/api/accounts/:id`) without a router dependency.
 */
import { problem } from '@popilot/platform/worker';
import type { z } from 'zod';

/** Largest JSON body a tool accepts (a feedback, a note, a task change): 64 kB. */
export const MAX_BODY_BYTES = 64 * 1024;

/** A body read and checked, or the error answer to give. */
export type BodyResult<T> = { ok: true; value: T } | { ok: false; response: Response };

/** Reads a JSON body and checks it against `schema`. */
export async function readJson<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<BodyResult<z.infer<S>>> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.toLowerCase().includes('application/json'))
    return {
      ok: false,
      response: problem(415, 'content_type', 'Corps attendu en JSON (application/json).'),
    };
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES)
    return { ok: false, response: problem(413, 'too_large', 'Corps trop long (64 ko au plus).') };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, response: problem(400, 'bad_json', 'Corps illisible : JSON invalide.') };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first?.path.length ? ` (${first.path.join('.')})` : '';
    return {
      ok: false,
      response: problem(400, 'invalid', `Corps refusé${where} : ${first?.message ?? 'invalide'}.`),
    };
  }
  return { ok: true, value: parsed.data };
}

/** `?limit=` within [1, max], `fallback` when absent or wrong. */
export function readLimit(url: URL, fallback = 50, max = 500): number {
  const value = Number(url.searchParams.get('limit') ?? fallback);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(Math.max(1, Math.trunc(value)), max);
}

/** `?q=`, trimmed and lowercased ('' when absent). */
export function readQuery(url: URL, name = 'q'): string {
  return (url.searchParams.get(name) ?? '').trim().toLowerCase();
}

/**
 * Matches a path against a pattern with `:params` (`/api/accounts/:id/usage`); returns the
 * params (decoded) or null.
 */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/');
  const s = path.split('/');
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    const part = p[i] as string;
    const seg = s[i] as string;
    if (part.startsWith(':')) {
      if (seg === '') return null;
      try {
        params[part.slice(1)] = decodeURIComponent(seg);
      } catch {
        return null;
      }
    } else if (part !== seg) return null;
  }
  return params;
}

/** The answer to a method the path does not take. */
export function methodNotAllowed(allowed: readonly string[]): Response {
  const res = problem(405, 'method', `Méthode non prise en charge (${allowed.join(', ')}).`);
  res.headers.set('allow', allowed.join(', '));
  return res;
}
