/**
 * The app's router: the page's path lives in the hash (`#/projets/9101/gantt`), as the fake
 * browser sets it (`@popilot/ui` bridge: back, forward and the address bar send a path). A link
 * replaces the hash without a new entry of the real browser's history: the fake browser keeps the
 * history of its tabs itself.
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

/** Props of a link inside the app: a real `href` (copyable), the click routed in place. */
export function linkProps(go: (path: string) => void, path: string) {
  return {
    href: `#${path}`,
    onClick: (e: { preventDefault: () => void; metaKey?: boolean; ctrlKey?: boolean }) => {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      go(path);
    },
  };
}
