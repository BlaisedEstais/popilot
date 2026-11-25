/**
 * Data of the « Comprendre » screens: the calls to `/api/comprendre/*` and `/api/jobs/*`
 * (answers validated by the schemas of `src/core`), the TanStack Query hooks, and the long task
 * currently followed by the block (shared by the « Feedbacks » and « Besoins » pages).
 */

import {
  FeedbacksResponseSchema,
  ImportResultSchema,
  jobEndNotice,
  LiveStatusSchema,
  NeedDetailSchema,
  type NeedPatch,
  NeedsResponseSchema,
  type PasteFeedback,
} from '@popilot/core/comprendre.ts';
import {
  isJobActive,
  JobListResponseSchema,
  JobResponseSchema,
  type JobView,
} from '@popilot/core/job.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import type { z } from 'zod';
import { fetchJson } from '@/lib/api';
import { queryKeys } from '@/lib/queries';

/** Keys of the queries of the block. */
export const comprendreKeys = {
  feedbacks: ['comprendre', 'feedbacks'] as const,
  needs: ['comprendre', 'needs'] as const,
  live: ['comprendre', 'live'] as const,
  job: (id: string) => ['jobs', id] as const,
};

function send<T>(path: string, schema: z.ZodType<T>, method: string, body?: unknown): Promise<T> {
  return fetchJson(path, schema, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
}

export const comprendreApi = {
  feedbacks: () => fetchJson('/api/comprendre/feedbacks', FeedbacksResponseSchema),
  needs: () => fetchJson('/api/comprendre/needs', NeedsResponseSchema),
  live: () => fetchJson('/api/comprendre/live', LiveStatusSchema),
  importSources: () => send('/api/comprendre/feedbacks/import', ImportResultSchema, 'POST'),
  analyzeAll: (force = false) =>
    send('/api/comprendre/analyze', JobResponseSchema, 'POST', { force }),
  consolidate: () => send('/api/comprendre/consolidate', JobResponseSchema, 'POST'),
  liveNext: () => send('/api/comprendre/live/next', JobResponseSchema, 'POST', { count: 1 }),
  reanalyze: (id: string) =>
    send(`/api/comprendre/feedbacks/${id}/analyze`, JobResponseSchema, 'POST'),
  paste: (message: PasteFeedback) =>
    send('/api/comprendre/feedbacks/paste', JobResponseSchema, 'POST', message),
  patchNeed: (id: string, patch: NeedPatch) =>
    send(`/api/comprendre/needs/${id}`, NeedDetailSchema, 'PATCH', patch),
  mergeNeed: (id: string, intoId: string) =>
    send(`/api/comprendre/needs/${id}/merge`, NeedDetailSchema, 'POST', { intoId }),
  decideProposal: (id: string, action: 'accept' | 'dismiss') =>
    send(`/api/comprendre/proposals/${id}`, NeedsResponseSchema, 'POST', { action }),
  job: (id: string) => fetchJson(`/api/jobs/${id}`, JobResponseSchema),
  activeJobs: () => fetchJson('/api/jobs?active=1', JobListResponseSchema),
  cancel: (id: string) => send(`/api/jobs/${id}/cancel`, JobResponseSchema, 'POST'),
};

export function useFeedbacks() {
  return useQuery({ queryKey: comprendreKeys.feedbacks, queryFn: comprendreApi.feedbacks });
}

export function useNeeds() {
  return useQuery({ queryKey: comprendreKeys.needs, queryFn: comprendreApi.needs });
}

export function useLiveStatus() {
  return useQuery({ queryKey: comprendreKeys.live, queryFn: comprendreApi.live });
}

// ---------- the long task followed by the block ----------

let followedJobId: string | null = null;
const listeners = new Set<() => void>();
/** Jobs whose end was already announced (one toast per job, whatever the page). */
const announced = new Set<string>();
function setFollowed(id: string | null) {
  followedJobId = id;
  for (const l of listeners) l();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The job of the block being followed (one at a time), its state, and how to start one. */
export function useComprendreJob() {
  const queryClient = useQueryClient();
  const id = useSyncExternalStore(subscribe, () => followedJobId);
  const job = useQuery({
    queryKey: comprendreKeys.job(id ?? 'aucune'),
    queryFn: () => comprendreApi.job(id as string),
    enabled: id !== null,
    refetchInterval: (query) => {
      const view = query.state.data?.job;
      return view && isJobActive(view) ? 1000 : false;
    },
  });
  // A job started from another page (or before a reload) is found again.
  useEffect(() => {
    if (followedJobId !== null) return;
    comprendreApi
      .activeJobs()
      .then(({ jobs }) => {
        // The courrier du jour shares the lane but has its own card.
        const mine = jobs.find((j) => j.kind.startsWith('comprendre.'));
        if (mine && followedJobId === null) setFollowed(mine.id);
      })
      .catch(() => undefined);
  }, []);
  const view = job.data?.job;
  useEffect(() => {
    if (!view || isJobActive(view) || announced.has(view.id)) return;
    announced.add(view.id);
    void queryClient.invalidateQueries({ queryKey: ['comprendre'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.ledger });
    // « échec » and why when the job failed (a pasted message whose analysis failed included).
    const notice = jobEndNotice(view);
    if (notice) toast[notice.level](notice.text);
  }, [view, queryClient]);
  const start = useMutation({
    mutationFn: (run: () => Promise<{ job: JobView }>) => run(),
    onSuccess: ({ job: started }) => {
      queryClient.setQueryData(comprendreKeys.job(started.id), { job: started });
      setFollowed(started.id);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Échec du lancement.'),
  });
  return {
    job: view ?? null,
    running: view ? isJobActive(view) : false,
    start: (run: () => Promise<{ job: JobView }>) => start.mutate(run),
    starting: start.isPending,
    dismiss: () => setFollowed(null),
    cancel: () => {
      if (view) void comprendreApi.cancel(view.id);
    },
  };
}

/** The actions of the PO on the needs, each refreshing the block's data. */
export function useNeedActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['comprendre'] });
  const onError = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : 'Action impossible.');
  const patch = useMutation({
    mutationFn: ({ id, change }: { id: string; change: NeedPatch }) =>
      comprendreApi.patchNeed(id, change),
    onSuccess: () => refresh(),
    onError,
  });
  const merge = useMutation({
    mutationFn: ({ id, intoId }: { id: string; intoId: string }) =>
      comprendreApi.mergeNeed(id, intoId),
    onSuccess: (target) => {
      toast.success(`Fusionné dans ${target.id} · ${target.label}.`);
      void refresh();
    },
    onError,
  });
  const decide = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'accept' | 'dismiss' }) =>
      comprendreApi.decideProposal(id, action),
    onSuccess: (_data, { action }) => {
      toast.success(action === 'accept' ? 'Fusion faite.' : 'Proposition écartée.');
      void refresh();
    },
    onError,
  });
  return { patch, merge, decide };
}

/** Imports the sources (no model call). */
export function useImportSources() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: comprendreApi.importSources,
    onSuccess: (result) => {
      toast.success(
        result.imported > 0
          ? `${plural(result.imported, 'retour importé', 'retours importés')}.`
          : 'Les retours étaient déjà importés.',
      );
      if (result.issues.length > 0)
        toast.warning(`${plural(result.issues.length, 'élément mal lu', 'éléments mal lus')}.`);
      void queryClient.invalidateQueries({ queryKey: ['comprendre'] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Import impossible.'),
  });
}
