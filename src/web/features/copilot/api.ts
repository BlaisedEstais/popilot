/**
 * What the panel asks the server besides the answers: the questions to start with and the tools
 * (`GET /api/copilot`), and the actions of the cards, applied only by the PO's click through the
 * APIs of the blocks (the copilot itself never writes).
 */

import type { OverrideRequest, WeightsUpdate } from '@popilot/core/prioritization.ts';
import { CopilotInfoSchema } from '@popilot/core/tools/chat.ts';
import type { PageContext } from '@popilot/core/tools/page.ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchJson } from '@/lib/api';
import { queryKeys } from '@/lib/queries';
import { prioritizationApi } from '../arbitrer/api.ts';
import { storiesApi } from '../formaliser/api.ts';

/** The questions to start with (for the open page), the tools, the model. */
export function useCopilotInfo(page: PageContext, enabled: boolean) {
  return useQuery({
    queryKey: ['copilot', 'info', page.path, page.search],
    enabled,
    staleTime: 30_000,
    queryFn: () =>
      fetchJson(
        `/api/copilot?path=${encodeURIComponent(page.path)}&search=${encodeURIComponent(page.search)}`,
        CopilotInfoSchema,
      ),
  });
}

/** After an action, every screen reads the data again (ranking, stories, ledger). */
function useRefreshAll() {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries();
    void client.invalidateQueries({ queryKey: queryKeys.ledger });
  };
}

/** « Appliquer » a correction proposed by the copilot (the PO's note goes with it). */
export function useApplyChange() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ itemId, request }: { itemId: string; request: OverrideRequest }) =>
      prioritizationApi.override(itemId, request),
    onSuccess: refresh,
  });
}

/** « Appliquer ces poids » from a simulation. */
export function useApplyWeights() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: (update: WeightsUpdate) => prioritizationApi.saveWeights(update),
    onSuccess: refresh,
  });
}

/** « Rédiger la story »: starts the writing of the « Formaliser » block. */
export function useDraftStory() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: (itemId: string) => storiesApi.draft({ itemId }),
    onSuccess: refresh,
  });
}
