/**
 * The panel of a long task, the same on every page (« Tout analyser », « Tout scorer », the
 * writing of a story, « Le courrier du jour »): what it does, its steps when it has some, its
 * progress, its duration, the cost of its model calls (and how many were replayed), its last log
 * lines, « Arrêter » while it runs, its error in words with « Réessayer » when it failed.
 */

import type { JobStep, JobView } from '@popilot/core/job.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CircleDashed,
  CircleX,
  History,
  Loader2,
  MinusCircle,
  RotateCw,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDuration, formatUsd } from '@/lib/format';

/** Milliseconds the job has been running (ticking every second while it runs). */
function useElapsed(job: JobView): number {
  const active = job.status === 'queued' || job.status === 'running';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [active]);
  if (!job.startedAt) return 0;
  const end = job.finishedAt ? Date.parse(job.finishedAt) : now;
  return Math.max(0, end - Date.parse(job.startedAt));
}

/** A progress bar (`role="progressbar"`). */
export function ProgressBar({ done, total }: { done: number; total: number | null }) {
  const share = total && total > 0 ? Math.min(1, done / total) : null;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total ?? undefined}
      aria-valuenow={done}
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className={
          share === null
            ? 'h-full w-1/3 animate-pulse rounded-full bg-primary/60'
            : 'h-full rounded-full bg-primary transition-[width] duration-500'
        }
        style={share === null ? undefined : { width: `${Math.round(share * 100)}%` }}
      />
    </div>
  );
}

function StepIcon({ status }: { status: JobStep['status'] }) {
  switch (status) {
    case 'done':
      return <Check className="size-4 text-emerald-600" aria-hidden />;
    case 'running':
      return <Loader2 className="size-4 animate-spin text-primary" aria-hidden />;
    case 'skipped':
      return <MinusCircle className="size-4 text-muted-foreground" aria-hidden />;
    case 'error':
      return <AlertTriangle className="size-4 text-destructive" aria-hidden />;
    default:
      return <CircleDashed className="size-4 text-muted-foreground/60" aria-hidden />;
  }
}

/** The panel of a job (running or just finished). */
export function JobPanel({
  job,
  title,
  onCancel,
  onClose,
  onRetry,
  stepHints,
}: {
  job: JobView;
  /** What the job works on, after its label (« · SSO SAML 2.0 »). */
  title?: string;
  onCancel: () => void;
  onClose?: () => void;
  onRetry?: () => void;
  /** What a step does, shown while it is pending or running. */
  stepHints?: Record<string, string>;
}) {
  const active = job.status === 'queued' || job.status === 'running';
  const elapsed = useElapsed(job);
  const last = job.log.slice(-3);
  return (
    <Card size="sm" className="border-primary/20" data-testid="job-panel" aria-live="polite">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 font-medium">
            {active ? (
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
            ) : job.status === 'succeeded' ? (
              <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
            ) : (
              <CircleX className="size-4 text-destructive" aria-hidden />
            )}
            {job.label}
            {title ? <span className="font-normal text-muted-foreground">· {title}</span> : null}
            <span className="font-normal text-muted-foreground" data-testid="job-status">
              · {job.progress.message}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
            {job.progress.total && job.steps.length === 0 ? (
              <span>
                {job.progress.done} / {job.progress.total}
              </span>
            ) : null}
            <span>{formatDuration(elapsed)}</span>
            <span title="Coût des appels au modèle de cette tâche">
              {formatUsd(job.cost.usd)} · {job.cost.calls} appel{job.cost.calls >= 2 ? 's' : ''}
            </span>
            {job.cost.replayed > 0 ? (
              <Badge variant="secondary">
                <History aria-hidden />
                {job.cost.replayed === job.cost.calls
                  ? 'rejoué'
                  : plural(job.cost.replayed, 'rejoué')}
              </Badge>
            ) : null}
            {active ? (
              <Button variant="ghost" size="xs" onClick={onCancel}>
                Arrêter
              </Button>
            ) : onClose ? (
              <Button variant="ghost" size="icon-xs" onClick={onClose} aria-label="Fermer">
                <X aria-hidden />
              </Button>
            ) : null}
          </div>
        </div>
        {job.steps.length > 0 ? (
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {job.steps.map((step) => (
              <li
                key={step.id}
                className="rounded-lg border p-2.5 data-[status=running]:border-primary/40 data-[status=running]:bg-primary/5"
                data-status={step.status}
              >
                <div className="flex items-center gap-2 text-sm font-medium">
                  <StepIcon status={step.status} />
                  {step.label}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {step.status === 'running' || step.status === 'pending'
                    ? (stepHints?.[step.id] ?? '')
                    : step.note || '—'}
                </p>
                {step.costUsd > 0 ? (
                  <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                    {formatUsd(step.costUsd)} · {formatDuration(step.durationMs)}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        ) : active ? (
          <ProgressBar done={job.progress.done} total={job.progress.total} />
        ) : null}
        {job.error ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-start gap-2 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {job.error.message}
            </p>
            {onRetry && !active ? (
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RotateCw aria-hidden />
                Réessayer
              </Button>
            ) : null}
          </div>
        ) : null}
        {last.length > 0 ? (
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {last.map((line) => (
              <li
                key={`${line.at}-${line.message}`}
                className={line.level === 'info' ? undefined : 'text-amber-700'}
              >
                {line.message}
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}
