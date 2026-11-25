/**
 * The incident banner of Jalon (`status-banner.json`): the slowness of Gantt v2 on plannings of
 * more than 1 000 tasks, since the Gantt v2 release of 17/11 (the date JAL-157 gives). It sits above every page, as a SaaS shows its incidents;
 * it can be hidden for the session, and comes back on a large planning.
 */
import { cn } from '@popilot/ui';
import { TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { shortDate } from '../lib/labels.ts';
import type { Bootstrap } from '../lib/types.ts';

export function IncidentBanner({
  banner,
  force = false,
  className,
}: {
  banner: Bootstrap['statusBanner'];
  /** Shown even when hidden by the visitor (on a large planning). */
  force?: boolean;
  className?: string;
}) {
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem('jalon-banner-hidden') === banner.since;
    } catch {
      return false;
    }
  });
  if (!banner.active || (hidden && !force)) return null;
  return (
    <div
      role="status"
      data-testid="incident-banner"
      className={cn(
        'flex shrink-0 items-center gap-3 border-b border-warning-line bg-warning-soft px-6 py-2.5 text-[13px] text-warning-ink',
        className,
      )}
    >
      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-warning text-ink-950">
        <TriangleAlert className="size-3.5" strokeWidth={2.5} />
      </span>
      <p className="min-w-0 flex-1 leading-snug">
        <span className="font-semibold">Incident en cours depuis le {shortDate(banner.since)}</span>
        <span className="text-warning-ink/90"> · {banner.text}</span>
      </p>
      {force ? null : (
        <button
          type="button"
          aria-label="Masquer pour cette session"
          className="inline-flex size-7 items-center justify-center rounded-md hover:bg-warning/20"
          onClick={() => {
            setHidden(true);
            try {
              sessionStorage.setItem('jalon-banner-hidden', banner.since);
            } catch {
              // No storage (private window): hidden until the next load only.
            }
          }}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
