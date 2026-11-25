/**
 * The long tasks of the server (`/api/jobs/*`), from the browser: one job followed at a time per
 * place on screen, polled every second while it runs; when it ends, `onDone` runs once (to reload
 * what the job changed and the cost of the calls).
 */

import {
  isJobActive,
  JobListResponseSchema,
  JobResponseSchema,
  type JobView,
} from '@popilot/core/job.ts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { fetchJson } from '@/lib/api';
import { queryKeys } from '@/lib/queries';

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

/** Calls of the jobs. */
export const jobsApi = {
  get: (id: string) => fetchJson(`/api/jobs/${id}`, JobResponseSchema).then((r) => r.job),
  list: (filter: { kind?: string; active?: boolean } = {}) =>
    fetchJson(
      `/api/jobs?${new URLSearchParams({
        ...(filter.kind ? { kind: filter.kind } : {}),
        ...(filter.active === undefined ? {} : { active: filter.active ? '1' : '0' }),
      }).toString()}`,
      JobListResponseSchema,
    ).then((r) => r.jobs),
  cancel: (id: string) =>
    fetchJson(`/api/jobs/${id}/cancel`, JobResponseSchema, jsonInit('POST')).then((r) => r.job),
  /** Starts a job by a route of a block (`POST`, answer `202 { job }`). */
  start: (url: string, body: unknown = {}) =>
    fetchJson(url, JobResponseSchema, jsonInit('POST', body)).then((r) => r.job),
};

/** Key of a job's query. */
export const jobKey = (id: string) => ['jobs', id] as const;

/**
 * A job, polled every second while it runs. `onDone` is called once when it ends (with the
 * ledger reloaded), even if the job ended before the page looked at it.
 */
export function useJob(id: string | null, onDone?: (job: JobView) => void) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: jobKey(id ?? 'aucune'),
    queryFn: () => jobsApi.get(id as string),
    enabled: id !== null,
    refetchInterval: (q) => {
      const view = q.state.data;
      return view && isJobActive(view) ? 1_000 : false;
    },
  });
  const announced = useRef<string | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const view = query.data;
  useEffect(() => {
    if (!view || isJobActive(view) || announced.current === view.id) return;
    announced.current = view.id;
    void client.invalidateQueries({ queryKey: queryKeys.ledger });
    done.current?.(view);
  }, [view, client]);
  return query;
}
