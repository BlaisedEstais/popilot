/**
 * Where the brief stands, when it is not simply up to date: being written, written by the
 * template (and why), or older than the data (and what changed since). Before the courrier of the
 * day, a brief older than the data is expected (the PO accepted a merge, wrote a story): the brief
 * is not written again at each of the PO's gestures, the courrier writes it again; the banner says
 * so calmly, and the facts below are those of now, written without AI.
 */

import type { BriefView } from '@popilot/core/brief/schema.ts';
import type { JobView } from '@popilot/core/job.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import { AlertTriangle, History, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Fold } from '@/components/fold';
import { Button } from '@/components/ui/button';
import { formatTime } from '@/lib/format';
import { useCourrier } from '../courrier/api.ts';

function Banner({
  tone,
  icon,
  children,
  action,
}: {
  tone: 'info' | 'warning';
  icon: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="status"
      className={
        tone === 'warning'
          ? 'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm'
          : 'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm'
      }
    >
      <span className="shrink-0">{icon}</span>
      <div className="min-w-[12rem] flex-1">{children}</div>
      {action}
    </div>
  );
}

/** The banner of the brief, or nothing when it is up to date. */
export function BriefStatus({
  view,
  job,
  onWrite,
  disabled,
}: {
  view: BriefView;
  job: JobView | null;
  onWrite: () => void;
  disabled: boolean;
}) {
  const brief = view.brief;
  // The job followed by the page is fresher than the view (which is not polled).
  const running =
    job && (job.status === 'queued' || job.status === 'running')
      ? job
      : job === null
        ? view.job
        : null;
  if (running)
    return (
      <Banner
        tone="info"
        icon={<Loader2 className="size-4 animate-spin text-primary" aria-hidden />}
      >
        <span className="font-medium">Rédaction du brief par l’IA</span>
        <span className="text-muted-foreground">
          {' '}
          : {running.progress.message.toLowerCase()}.{' '}
          {brief?.source === 'template'
            ? 'En attendant, le brief ci-dessous est écrit par gabarit à partir des mêmes faits.'
            : ''}
        </span>
      </Banner>
    );
  if (job?.status === 'failed')
    return (
      <Banner
        tone="warning"
        icon={<AlertTriangle className="size-4 text-amber-700" aria-hidden />}
        action={
          <Button size="sm" variant="outline" onClick={onWrite} disabled={disabled}>
            <RefreshCw aria-hidden />
            Réessayer
          </Button>
        }
      >
        La rédaction n’a pas abouti : {job.error?.message ?? 'erreur inconnue'}
      </Banner>
    );
  if (!brief) return null;
  if (view.status === 'stale' && view.previous)
    return <StaleBanner view={view} onWrite={onWrite} disabled={disabled} />;
  if (brief.source === 'template' && brief.failure)
    return (
      <Banner
        tone="warning"
        icon={<AlertTriangle className="size-4 text-amber-700" aria-hidden />}
        action={
          <Button size="sm" variant="outline" onClick={onWrite} disabled={disabled}>
            <RefreshCw aria-hidden />
            Réessayer avec l’IA
          </Button>
        }
      >
        <span className="font-medium">Brief écrit sans IA, par gabarit, à partir des faits.</span>{' '}
        <span className="text-muted-foreground">{brief.failure}</span>
      </Banner>
    );
  return null;
}

/** The facts changed since the last brief: calm before the courrier (it writes the brief again). */
function StaleBanner({
  view,
  onWrite,
  disabled,
}: {
  view: BriefView;
  onWrite: () => void;
  disabled: boolean;
}) {
  const live = useCourrier().view.data?.live;
  const before = live !== undefined && live.imported < live.total;
  const changes = view.changedSinceBrief;
  return (
    <Banner
      tone={before ? 'info' : 'warning'}
      icon={
        <History
          className={before ? 'size-4 text-muted-foreground' : 'size-4 text-amber-700'}
          aria-hidden
        />
      }
      action={
        <Button
          size="sm"
          variant={before ? 'ghost' : 'outline'}
          onClick={onWrite}
          disabled={disabled}
        >
          <RefreshCw aria-hidden />
          Rédiger avec l’IA
        </Button>
      }
    >
      <p>
        <span className="font-medium">
          {before
            ? `Vous avez avancé depuis le brief de ${formatTime(view.previous?.createdAt ?? '')} : il se réécrira avec le courrier du jour.`
            : `Les données ont changé depuis le brief de ${formatTime(view.previous?.createdAt ?? '')}.`}
        </span>{' '}
        <span className="text-muted-foreground">
          En attendant, les points ci-dessous sont recalculés sur les faits actuels, sans IA.
        </span>
      </p>
      {changes.length > 0 ? (
        <Fold
          className="mt-1"
          summary={`${plural(changes.length, 'fait a changé', 'faits ont changé')}`}
        >
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Fold>
      ) : null}
    </Banner>
  );
}
