/**
 * « Le courrier du jour », from the browser: the view (`GET /api/courrier`, polled while the run
 * goes so that each arrival shows up as soon as it is analyzed), the start of a run, and the run
 * followed on screen (one at a time, shared by every component of the page: the button of the
 * header and the card). The card shows the run while it goes, then the last run, which the server
 * keeps: a reload shows it again, until the PO closes it (`POST /api/courrier/close`) or goes back
 * to the morning of the demo (the runs are forgotten).
 */

import {
  CourrierRunSchema,
  type CourrierView,
  CourrierViewSchema,
} from '@popilot/core/courrier.ts';
import { isJobActive, type JobView } from '@popilot/core/job.ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { fetchJson } from '@/lib/api';
import { jobsApi, useJob } from '../jobs/api.ts';

/** Key of the view. */
export const courrierKey = ['courrier'] as const;

/** Kind of the job of the courrier (`src/server/routes/courrier.ts`). */
const COURRIER_KIND = 'courrier.run';

let followed: string | null = null;
/** Runs whose end was already announced (one toast per run, whatever the component). */
const announced = new Set<string>();
const listeners = new Set<() => void>();
function emit() {
  for (const l of listeners) l();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The run followed on screen, its view, and how to start or close it. */
export function useCourrier() {
  const client = useQueryClient();
  const id = useSyncExternalStore(subscribe, () => followed);
  const job = useJob(id, (view) => {
    if (announced.has(view.id)) return;
    announced.add(view.id);
    // Everything the run changed: feedbacks, needs, ranking, brief, ledger.
    void client.invalidateQueries();
    if (view.status === 'succeeded') toast.success('Courrier du jour : analysé et reclassé.');
    if (view.status === 'failed')
      toast.error(`Courrier du jour : ${view.error?.message ?? 'échec'}`);
  });
  const running = job.data ? isJobActive(job.data) : false;
  const view = useQuery({
    queryKey: courrierKey,
    queryFn: () => fetchJson('/api/courrier', CourrierViewSchema),
    refetchInterval: running ? 1_500 : false,
  });
  // The run started elsewhere (another page, before a reload) is found again, running or ended:
  // the server keeps the last jobs until it restarts (their log, in the card).
  useEffect(() => {
    if (followed !== null) return;
    jobsApi
      .list({ kind: COURRIER_KIND })
      .then((jobs) => {
        const last = jobs[0];
        if (!last || followed !== null) return;
        // A run that ended before the reload was announced then: no second toast.
        if (!isJobActive(last)) announced.add(last.id);
        followed = last.id;
        emit();
      })
      .catch(() => undefined);
  }, []);
  const start = useMutation({
    mutationFn: () => jobsApi.start('/api/courrier'),
    onSuccess: (started: JobView) => {
      client.setQueryData(['jobs', started.id], started);
      followed = started.id;
      emit();
      void client.invalidateQueries({ queryKey: courrierKey });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : 'Lancement impossible.'),
  });
  const close = useMutation({
    mutationFn: (runId: string) =>
      fetchJson('/api/courrier/close', z.object({ run: CourrierRunSchema }), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: runId }),
      }),
    // The card goes at once; the server keeps it closed after a reload.
    onMutate: (runId) =>
      client.setQueryData<CourrierView>(courrierKey, (old) =>
        old?.lastRun?.id === runId
          ? { ...old, lastRun: { ...old.lastRun, closedAt: new Date().toISOString() } }
          : old,
      ),
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : 'Fermeture impossible.'),
    onSettled: () => client.invalidateQueries({ queryKey: courrierKey }),
  });
  const lastRun = view.data?.lastRun ?? null;
  return {
    job: job.data ?? null,
    running,
    view,
    /** True while the card is shown: a run that goes on, then the last run until it is closed. */
    open: running || (lastRun !== null && lastRun.closedAt === null),
    start: () => start.mutate(),
    starting: start.isPending,
    cancel: () => {
      if (job.data) void jobsApi.cancel(job.data.id);
    },
    close: () => {
      if (lastRun) close.mutate(lastRun.id);
    },
  };
}
