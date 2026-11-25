/**
 * The API client of the screens, chosen at build time: the HTTP one (`@popilot/popilot-api/http`,
 * the only one for production) or the demo dataset (`VITE_POPILOT_API=demo`). The demo's import is
 * dynamic behind a constant Vite replaces: a production build does not contain it.
 * In demo mode, `?vitesse=8` in the address plays the live test eight times faster (the tests).
 */
import type { PopilotApi } from '@popilot/popilot-api';
import { createHttpApi } from '@popilot/popilot-api/http';
import { createContext, useContext } from 'react';

export async function createApi(): Promise<PopilotApi> {
  if (import.meta.env.VITE_POPILOT_API === 'demo') {
    const { createDemoApi } = await import('@popilot/popilot-api/demo');
    const speed = Number(new URLSearchParams(window.location.search).get('vitesse')) || 1;
    return createDemoApi({ speed });
  }
  return createHttpApi({ base: import.meta.env.BASE_URL });
}

export const ApiContext = createContext<PopilotApi | null>(null);

export function useApi(): PopilotApi {
  const api = useContext(ApiContext);
  if (!api) throw new Error('ApiContext manquant');
  return api;
}

/** The keys of the queries, one place (the live channel invalidates them). */
export const keys = {
  dashboard: ['dashboard'] as const,
  liveTest: ['live-test'] as const,
  scenarios: ['scenarios'] as const,
  arrivals: ['arrivals'] as const,
  requests: ['requests'] as const,
  request: (id: string) => ['requests', id] as const,
  groups: ['groups'] as const,
  group: (id: string) => ['groups', id] as const,
  tickets: ['tickets'] as const,
  ticket: (id: string) => ['tickets', id] as const,
  prioritization: ['prioritization'] as const,
  priorities: ['priorities'] as const,
  review: ['review'] as const,
  settings: ['settings'] as const,
  costs: ['costs'] as const,
  ledger: ['ledger'] as const,
};
