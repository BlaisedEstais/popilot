/**
 * Data of the home page: the view of the brief (`GET /api/brief`), the writing (`POST
 * /api/brief/regenerate`, a job followed every second), validated by the schemas of
 * `src/core/brief/schema.ts`. After a writing, the ledger is invalidated (the cost in the header).
 */

import { BriefViewSchema } from '@popilot/core/brief/schema.ts';
import { isJobActive, JobResponseSchema, type JobView } from '@popilot/core/job.ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchJson } from '@/lib/api';
import { queryKeys } from '@/lib/queries';

export const briefKey = ['brief'] as const;

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** The routes of the brief. */
export const briefApi = {
  view: () => fetchJson('/api/brief', BriefViewSchema),
  regenerate: (body: { force: boolean; trigger: 'auto' | 'manual' }) =>
    fetchJson('/api/brief/regenerate', JobResponseSchema, json(body)),
  job: (id: string) => fetchJson(`/api/jobs/${encodeURIComponent(id)}`, JobResponseSchema),
};

/**
 * The view of the brief (the facts are computed at each read: it is reloaded when a writing
 * ends, not polled while it runs).
 */
export function useBrief() {
  return useQuery({ queryKey: briefKey, queryFn: briefApi.view });
}

/**
 * The writing of the brief: starts the job (or follows one started elsewhere, by the courrier du
 * jour for instance) every second through `/api/jobs/:id`, then reloads the view and the ledger.
 * `job` is the job followed (running, or just ended with its result or its error).
 */
export function useBriefWriting(running: JobView | null = null) {
  const client = useQueryClient();
  const [jobId, setJobId] = useState<string | null>(null);
  const start = useMutation({
    mutationFn: briefApi.regenerate,
    onSuccess: ({ job }) => setJobId(job.id),
  });
  // A writing started elsewhere is followed as if it were ours.
  const runningId = running && isJobActive(running) ? running.id : null;
  useEffect(() => {
    if (runningId !== null) setJobId(runningId);
  }, [runningId]);
  const job = useQuery({
    queryKey: ['jobs', jobId],
    queryFn: async () => (await briefApi.job(jobId as string)).job,
    enabled: jobId !== null,
    refetchInterval: (query) =>
      query.state.data && !isJobActive(query.state.data) ? false : 1_000,
  });
  const ended = job.data && !isJobActive(job.data) ? job.data.id : null;
  useEffect(() => {
    if (ended === null) return;
    void client.invalidateQueries({ queryKey: briefKey });
    void client.invalidateQueries({ queryKey: queryKeys.ledger });
  }, [ended, client]);
  const current: JobView | null = job.data ?? null;
  return {
    start: (options: { force: boolean; trigger: 'auto' | 'manual' }) => start.mutate(options),
    starting: start.isPending,
    startError: start.error,
    job: current,
    running: start.isPending || (current !== null && isJobActive(current)),
  };
}
