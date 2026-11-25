/**
 * A source tool's API, from its own page (same origin, under its mount: `/support/api/…`). The
 * gateway adds the visitor's world; errors come back in French (`{ error: { code, message } }`).
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface Api {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
}

/** The API of the tool mounted at `base` (`/support/`, Vite's `import.meta.env.BASE_URL`). */
export function createApi(base: string): Api {
  const root = base.endsWith('/') ? base.slice(0, -1) : base;
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${root}${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text === '' ? null : JSON.parse(text);
    } catch {
      data = null;
    }
    if (!res.ok) {
      const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
      throw new ApiError(
        res.status,
        err?.code ?? 'http',
        err?.message ?? `L’outil a répondu ${res.status}.`,
      );
    }
    return data as T;
  }
  return {
    get: (path) => call('GET', path),
    post: (path, body) => call('POST', path, body ?? {}),
    patch: (path, body) => call('PATCH', path, body ?? {}),
    put: (path, body) => call('PUT', path, body ?? {}),
    delete: (path) => call('DELETE', path),
  };
}

/** The visitor's world, as the tool's Worker wrote it on `<html>` (`w4k2…x7q · génération 1`). */
export function worldLabel(): string | null {
  if (typeof document === 'undefined') return null;
  return document.documentElement.dataset.worldLabel ?? null;
}
