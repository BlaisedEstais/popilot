/**
 * The page's path lives in the hash (`#/jalon/tickets/48262`), as the fake browser sets it
 * (`@popilot/ui` bridge). A link replaces the hash without a new entry of the real browser's
 * history: the fake browser keeps each tab's history itself (back, forward).
 */
import { useCallback, useEffect, useState } from 'react';

function read(fallback: string): string {
  let raw = window.location.hash.slice(1);
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // Keep it as it is.
  }
  return raw.startsWith('/') && raw.length > 1 ? raw : fallback;
}

export function useHashPath(fallback: string): [string, (path: string) => void] {
  const [path, setPath] = useState(() => read(fallback));
  useEffect(() => {
    const onChange = () => setPath(read(fallback));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, [fallback]);
  const navigate = useCallback((next: string) => {
    if (`#${next}` !== window.location.hash) window.history.replaceState(null, '', `#${next}`);
    setPath(next);
  }, []);
  return [path, navigate];
}

/** The parts of a path (`/jalon/tickets/48262` → `['jalon', 'tickets', '48262']`). */
export function segments(path: string): string[] {
  return path.split(/[?#]/)[0]?.split('/').filter(Boolean) ?? [];
}

/** The query of a hash path (`/x?vue=ouverts` → `vue=ouverts`). */
export function queryOf(path: string): URLSearchParams {
  const i = path.indexOf('?');
  return new URLSearchParams(i < 0 ? '' : path.slice(i + 1));
}
