/**
 * The maquettes' router: the page's path lives in the hash (`#/a-valider/…`), as the fake browser
 * sets it. A link replaces the hash without a new entry of the real browser's history: the fake
 * browser keeps the history of its tabs itself (back, forward), told by `useBrowserBridge`.
 */
import { useCallback, useEffect, useState } from 'react';

function read(fallback: string): string {
  const raw = decodeURIComponent(window.location.hash.slice(1));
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
