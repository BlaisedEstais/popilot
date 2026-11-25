/**
 * The analytics' API, from its page: same origin, under the app's mount (`/analytics/api/…`), with the
 * visitor's world in the gateway's cookie. Errors come back in French (`{ error: { message } }`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const BASE = import.meta.env.BASE_URL;

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function errorOf(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    return new ApiError(res.status, body.error?.message ?? `Erreur ${res.status}`);
  } catch {
    return new ApiError(res.status, `Erreur ${res.status}`);
  }
}

/** GET a path of the API (`features`, `features/gantt`). */
export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}api/${path}`, { credentials: 'same-origin' });
  if (!res.ok) throw await errorOf(res);
  return (await res.json()) as T;
}

/** Sends JSON to the API (`PATCH tasks/9103-006`). */
export async function apiSend<T>(
  method: 'POST' | 'PATCH',
  path: string,
  body: unknown,
): Promise<T> {
  const res = await fetch(`${BASE}api/${path}`, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await errorOf(res);
  return (await res.json()) as T;
}

/** A GET kept in state: data, error, loading, and `reload` (keeps the old data while it reloads). */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const seq = useRef(0);
  const load = useCallback(() => {
    if (path === null) return;
    const n = ++seq.current;
    setLoading(true);
    apiGet<T>(path)
      .then((value) => {
        if (n !== seq.current) return;
        setData(value);
        setError(null);
      })
      .catch((e: unknown) => {
        if (n !== seq.current) return;
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (n === seq.current) setLoading(false);
      });
  }, [path]);
  useEffect(load, [load]);
  return { data, error, loading, reload: load };
}
