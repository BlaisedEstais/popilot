/**
 * Data of the « Priorisation » page (TanStack Query). The view is fetched once; a correction or a
 * proposal replaces its item in the cache, so the page re-ranks without reloading everything.
 * After a model call, the ledger is invalidated so that the cost in the header follows.
 */

import type {
  OverrideRequest,
  PrioritizationView,
  PriorityItem,
  WeightsUpdate,
} from '@popilot/core/prioritization.ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queries';
import { prioritizationApi } from './api.ts';

export const prioritizationKey = ['prioritization'] as const;

/** The view of the page. */
export function usePrioritization() {
  return useQuery({
    queryKey: prioritizationKey,
    queryFn: prioritizationApi.view,
    staleTime: 5_000,
  });
}

/** Replaces one item in the cached view. */
export function useReplaceItem() {
  const client = useQueryClient();
  return (item: PriorityItem) =>
    client.setQueryData<PrioritizationView>(prioritizationKey, (view) =>
      view ? { ...view, items: view.items.map((i) => (i.id === item.id ? item : i)) } : view,
    );
}

/** Saves the weights (the page debounces the calls). */
export function useSaveWeights() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (update: WeightsUpdate) => prioritizationApi.saveWeights(update),
    onSuccess: (saved) =>
      client.setQueryData<PrioritizationView>(prioritizationKey, (view) =>
        view ? { ...view, ...saved } : view,
      ),
  });
}

/** A correction of the PO. */
export function useOverride() {
  const replace = useReplaceItem();
  return useMutation({
    mutationFn: ({ itemId, request }: { itemId: string; request: OverrideRequest }) =>
      prioritizationApi.override(itemId, request),
    onSuccess: replace,
  });
}

/** Back to the proposal. */
export function useClearOverride() {
  const replace = useReplaceItem();
  return useMutation({
    mutationFn: ({
      itemId,
      input,
      objectiveId,
    }: {
      itemId: string;
      input: string;
      objectiveId: string | null;
    }) => prioritizationApi.clearOverride(itemId, input, objectiveId),
    onSuccess: replace,
  });
}

/** The model's proposal for one item. */
export function useScoreItem() {
  const replace = useReplaceItem();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => prioritizationApi.score(itemId),
    onSuccess: (result) => {
      replace(result.data);
      void client.invalidateQueries({ queryKey: queryKeys.ledger });
    },
  });
}

/** A photo of the ranking. */
export function useSnapshot() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ label, trigger }: { label: string; trigger?: 'manual' | 'scoring' }) =>
      prioritizationApi.snapshot(label, trigger),
    onSuccess: () => client.invalidateQueries({ queryKey: prioritizationKey }),
  });
}
