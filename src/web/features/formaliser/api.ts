/**
 * The « Formaliser » routes, from the browser: each answer validated by the shared schemas
 * (`src/core/stories/api.ts`), and the hooks of the page (TanStack Query). A writing is a long
 * task of the server (`/api/jobs/:id`), polled every second while it goes; the stories and the
 * ledger are reloaded when it ends.
 */

import { isJobActive, type JobView } from '@popilot/core/job.ts';
import {
  type DraftRequest,
  type RegenerateRequest,
  RunStartedSchema,
  SplitResponseSchema,
  StoriesResponseSchema,
  StoryJobResultSchema,
  StoryResponseSchema,
} from '@popilot/core/stories/api.ts';
import type { StoryPatch } from '@popilot/core/stories/assemble.ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchJson } from '@/lib/api';
import { queryKeys } from '@/lib/queries';
import { jobKey, jobsApi } from '../jobs/api.ts';

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

/** Calls of the block. */
export const storiesApi = {
  list: () => fetchJson('/api/stories', StoriesResponseSchema),
  draft: (request: DraftRequest) =>
    fetchJson('/api/stories/drafts', RunStartedSchema, jsonInit('POST', request)).then(
      (r) => r.job,
    ),
  regenerate: (id: string, request: RegenerateRequest) =>
    fetchJson(`/api/stories/${id}/regenerate`, RunStartedSchema, jsonInit('POST', request)).then(
      (r) => r.job,
    ),
  patch: (id: string, baseVersion: number, patch: StoryPatch) =>
    fetchJson(
      `/api/stories/${id}`,
      StoryResponseSchema,
      jsonInit('PATCH', { baseVersion, patch }),
    ).then((r) => r.data),
  split: (id: string) =>
    fetchJson(`/api/stories/${id}/split`, SplitResponseSchema, jsonInit('POST')).then(
      (r) => r.data,
    ),
};

/** Keys of the block's queries. */
export const storyKeys = {
  all: ['stories'] as const,
};

/** The story a finished writing job produced, or null. */
export function storyIdOf(job: JobView | null | undefined): string | null {
  const parsed = StoryJobResultSchema.safeParse(job?.result);
  return parsed.success ? parsed.data.storyId : null;
}

/** The stories, the items to formalize and the latest runs. */
export function useStories() {
  return useQuery({ queryKey: storyKeys.all, queryFn: storiesApi.list });
}

/**
 * A writing job, polled every second until it ends; the stories and the ledger are reloaded then.
 * The job is reported ended only once the stories are reloaded, so that its story is there when
 * the page opens it (the promise of `invalidateQueries` resolves when the refetch is done, and
 * never rejects).
 */
export function useRun(id: string | null) {
  const client = useQueryClient();
  return useQuery({
    queryKey: jobKey(id ?? 'aucune'),
    enabled: id !== null,
    queryFn: async () => {
      const job = await jobsApi.get(id ?? '');
      if (!isJobActive(job)) {
        void client.invalidateQueries({ queryKey: queryKeys.ledger });
        await client.invalidateQueries({ queryKey: storyKeys.all, exact: true });
      }
      return job;
    },
    refetchInterval: (query) => (query.state.data && isJobActive(query.state.data) ? 1_000 : false),
  });
}

/** Starts a writing (a story, or one section again). */
export function useStartRun(onStarted: (job: JobView) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      request:
        | { kind: 'draft'; body: DraftRequest }
        | { kind: 'regenerate'; storyId: string; body: RegenerateRequest },
    ) =>
      request.kind === 'draft'
        ? storiesApi.draft(request.body)
        : storiesApi.regenerate(request.storyId, request.body),
    onSuccess: (job) => {
      client.setQueryData(jobKey(job.id), job);
      onStarted(job);
    },
  });
}

/** An edit of the PO on one section. */
export function usePatchStory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; baseVersion: number; patch: StoryPatch }) =>
      storiesApi.patch(v.id, v.baseVersion, v.patch),
    onSuccess: () => client.invalidateQueries({ queryKey: storyKeys.all, exact: true }),
  });
}

/** « Créer les stories découpées ». */
export function useSplitStory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => storiesApi.split(id),
    onSuccess: () => client.invalidateQueries({ queryKey: storyKeys.all, exact: true }),
  });
}
