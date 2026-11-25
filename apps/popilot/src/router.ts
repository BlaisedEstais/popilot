/**
 * The app's router: the page's path lives in the hash (`#/a-valider/rg-…/di-S1-01`), as the fake
 * browser sets it (`@popilot/ui/bridge`). A link replaces the hash without a new entry of the real
 * browser's history: the fake browser keeps each tab's history itself (back, forward).
 */
import { useCallback, useEffect, useState } from 'react';

/**
 * The addresses that moved (Blaise's feedback, 25/11): « Groupes » is now a view of « Demandes ».
 * The old ones keep working (links in the tools, the deck, the recorded answers, the MCP): they
 * lead to the new place, which replaces them in the tab's history.
 */
export function canonicalPath(path: string): string {
  return path.replace(/^\/groupes(?=$|[/?])/, '/demandes/groupes');
}

function read(fallback: string): string {
  const raw = decodeURIComponent(window.location.hash.slice(1));
  return raw.startsWith('/') && raw.length > 1 ? raw : fallback;
}

/**
 * The path of the page and the function that changes it; the third value says that the path was
 * redirected (an old address): the fake browser then replaces the tab's address instead of adding.
 */
export function useHashPath(fallback: string): [string, (path: string) => void, boolean] {
  const [state, setState] = useState(() => {
    const asked = read(fallback);
    const path = canonicalPath(asked);
    if (path !== asked) window.history.replaceState(null, '', `#${path}`);
    return { path, redirected: path !== asked };
  });
  const navigate = useCallback((next: string) => {
    const path = canonicalPath(next);
    if (`#${path}` !== window.location.hash) window.history.replaceState(null, '', `#${path}`);
    setState({ path, redirected: path !== next });
  }, []);
  useEffect(() => {
    const onChange = () => navigate(read(fallback));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, [fallback, navigate]);
  return [state.path, navigate, state.redirected];
}

/** The segments of a path: `/a-valider/g/i` → `['a-valider', 'g', 'i']`. */
export function segments(path: string): string[] {
  return path.split('?')[0]?.split('/').filter(Boolean) ?? [];
}

/** A query parameter of the hash path (`/demandes?groupe=G-01`). */
export function param(path: string, name: string): string | null {
  const query = path.split('?')[1];
  return query ? new URLSearchParams(query).get(name) : null;
}

/** The same path with one query parameter set (or removed with null). */
export function withParam(path: string, name: string, value: string | null): string {
  const [base, query] = path.split('?');
  const params = new URLSearchParams(query ?? '');
  if (value === null) params.delete(name);
  else params.set(name, value);
  const q = params.toString();
  return q ? `${base}?${q}` : (base ?? '/');
}
