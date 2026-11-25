/**
 * « Tout scorer » : asks the model for the items without a proposal, or whose proposal predates
 * new evidence. A long task of the server (`POST /api/prioritization/score`, `jobs.ts`): the first
 * call goes alone (it writes the prompt cache, read by the next ones for a tenth of the price),
 * then three at a time; a failed item does not stop the others. The page follows it with the
 * shared panel (progress, cost, duration, « Arrêter »); a reload finds it again.
 */

import { isJobActive, type JobView } from '@popilot/core/job.ts';
import type { PriorityItem } from '@popilot/core/prioritization.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { formatUsd } from '@/lib/format';
import { jobsApi, useJob } from '../jobs/api.ts';
import { JobPanel } from '../jobs/job-panel.tsx';
import { prioritizationKey } from './hooks.ts';
import type { Board } from './use-board.ts';

/** Average cost of a proposal when none is known yet (measured on 15 items, 18/11/2026). */
const DEFAULT_COST_USD = 0.04;

export function toScore(items: readonly PriorityItem[]): PriorityItem[] {
  return items.filter((i) => i.proposal === null || i.proposal.newEvidenceIds.length > 0);
}

/** What the job returns. */
interface ScoreResult {
  scored: string[];
  failed: Array<{ id: string; title: string; message: string }>;
}

function resultOf(job: JobView | null | undefined): ScoreResult | null {
  const r = job?.result as Partial<ScoreResult> | null | undefined;
  return r && Array.isArray(r.scored) && Array.isArray(r.failed) ? (r as ScoreResult) : null;
}

let followed: string | null = null;
let hidden = false;
const announced = new Set<string>();
const listeners = new Set<() => void>();
function emit() {
  for (const l of listeners) l();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useScoreAll(board: Board) {
  const client = useQueryClient();
  const id = useSyncExternalStore(subscribe, () => followed);
  const closed = useSyncExternalStore(subscribe, () => hidden);
  const job = useJob(id, (view) => {
    if (announced.has(view.id)) return;
    announced.add(view.id);
    void client.invalidateQueries({ queryKey: prioritizationKey });
    const result = resultOf(view);
    if (view.status === 'cancelled')
      toast.info(`Arrêté : ${plural(result?.scored.length ?? 0, 'item scoré', 'items scorés')}.`);
    else if (view.status === 'failed') toast.error(view.error?.message ?? 'Échec du score.');
    else if (result && result.failed.length > 0)
      toast.error(`${plural(result.failed.length, 'échec')} : voir le détail.`);
    else
      toast.success(
        `${plural(result?.scored.length ?? 0, 'item scoré', 'items scorés')} par l’IA, ${formatUsd(view.cost.usd)}.`,
      );
  });
  // A scoring started before a reload (or from another tab) is found again.
  useEffect(() => {
    if (followed !== null) return;
    jobsApi
      .list({ kind: 'arbitrer.score', active: true })
      .then((jobs) => {
        const first = jobs[0];
        if (first && followed === null) {
          followed = first.id;
          hidden = false;
          emit();
        }
      })
      .catch(() => undefined);
  }, []);
  const known = board.view.items.flatMap((i) =>
    i.proposal && !i.proposal.replayed ? [i.proposal.costUsd] : [],
  );
  const average = known.length ? known.reduce((s, c) => s + c, 0) / known.length : DEFAULT_COST_USD;
  const view = job.data ?? null;
  return {
    job: closed ? null : view,
    running: view ? isJobActive(view) : false,
    result: resultOf(view),
    average,
    start: async (items: readonly PriorityItem[]) => {
      if (items.length === 0) return;
      try {
        const started = await jobsApi.start('/api/prioritization/score', {
          itemIds: items.map((i) => i.id),
        });
        client.setQueryData(['jobs', started.id], started);
        followed = started.id;
        hidden = false;
        emit();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Lancement impossible.');
      }
    },
    cancel: () => {
      if (view) void jobsApi.cancel(view.id);
    },
    dismiss: () => {
      hidden = true;
      emit();
    },
  };
}

/** The panel of the scoring, under the header, while it runs or until closed. */
export function ScoreAllPanel({ scoring }: { scoring: ReturnType<typeof useScoreAll> }) {
  if (!scoring.job) return null;
  const failures = scoring.result?.failed ?? [];
  return (
    <JobPanel
      job={
        failures.length > 0 && scoring.job.error === null
          ? {
              ...scoring.job,
              error: {
                code: 'partial',
                message: `${plural(failures.length, 'item n’a', 'items n’ont')} pas pu être scoré${failures.length > 1 ? 's' : ''} : ${failures.map((f) => `« ${f.title} » (${f.message})`).join(' ; ')}`,
              },
            }
          : scoring.job
      }
      onCancel={scoring.cancel}
      onClose={scoring.dismiss}
      {...(failures.length > 0
        ? {
            onRetry: () => void scoring.start(failures.map((f) => ({ id: f.id }) as PriorityItem)),
          }
        : {})}
    />
  );
}

/** The button. */
export function ScoreAllButton({
  board,
  scoring,
}: {
  board: Board;
  scoring: ReturnType<typeof useScoreAll>;
}) {
  const pending = toScore(board.view.items);
  return (
    <Button
      size="sm"
      onClick={() => void scoring.start(pending)}
      disabled={pending.length === 0 || scoring.running}
      title={pending.length === 0 ? 'Chaque item a une proposition à jour.' : undefined}
    >
      {scoring.running ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : (
        <Sparkles aria-hidden />
      )}
      {scoring.running
        ? 'Score en cours…'
        : pending.length === 0
          ? 'Tout est scoré'
          : `Scorer ${plural(pending.length, 'item')} (≈ ${formatUsd(pending.length * scoring.average)})`}
    </Button>
  );
}
