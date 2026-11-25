/**
 * Who is signed in to Jalon in this tab. By default Camille Martin, the PO, administrator of the
 * demo organisation; for the demo, the visitor can sign in as one of three customers
 * (`PERSONAS`), the only users whose « Votre avis » reaches the feedback tool (a comment needs a
 * customer account). The widget always writes as the session's user, and the sidebar shows that
 * user (jury review of 24/11/2026, m17: an opinion sent from Camille's session was signed by a
 * customer). Kept for the tab (`sessionStorage`), forgotten when it closes.
 */
import { useCallback, useState } from 'react';
import { PERSONAS, type Persona } from './feedback.ts';

const KEY = 'jalon-session-user';

/** The session's customer (null: Camille, the organisation's administrator), and how to change it. */
export function useSessionUser(): readonly [Persona | null, (key: string | null) => void] {
  const [key, setKey] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(KEY);
    } catch {
      return null;
    }
  });
  const set = useCallback((next: string | null) => {
    setKey(next);
    try {
      if (next) sessionStorage.setItem(KEY, next);
      else sessionStorage.removeItem(KEY);
    } catch {
      // No storage (private window): the choice lasts until the next load.
    }
  }, []);
  return [PERSONAS.find((p) => p.key === key) ?? null, set] as const;
}
