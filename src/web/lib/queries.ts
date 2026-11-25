/**
 * Data of the interface, through TanStack Query (cache, loading and error states, « Réessayer »).
 * A block adds its own hooks next to its pages; after a model call, it invalidates `['ledger']`
 * so that the cost in the header follows.
 */
import { useQuery } from '@tanstack/react-query';
import { api } from './api.ts';

/** Keys of the queries, to invalidate them. */
export const queryKeys = {
  health: ['health'] as const,
  workspace: ['workspace'] as const,
  ledger: ['ledger'] as const,
};

/** Server state: mode of the calls, providers, data. */
export function useHealth() {
  return useQuery({ queryKey: queryKeys.health, queryFn: api.health, refetchInterval: 30_000 });
}

/** The company context of the demo. */
export function useWorkspace() {
  return useQuery({ queryKey: queryKeys.workspace, queryFn: api.workspace, staleTime: 60_000 });
}

/** The journal of model calls. */
export function useLedger() {
  return useQuery({
    queryKey: queryKeys.ledger,
    queryFn: () => api.ledger(),
    refetchInterval: 30_000,
  });
}
