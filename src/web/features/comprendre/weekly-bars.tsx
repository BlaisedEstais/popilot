/**
 * The weekly series of a need as small bars (7-day windows aligned on demoToday): the last bar is
 * the « 7 derniers jours » of the trend rule, the 4 before it its baseline. No chart library.
 */
import type { WeeklyCount } from '@popilot/core/need.ts';
import { formatDay } from './labels.ts';

function endOf(weekStart: string): string {
  return new Date(Date.parse(`${weekStart}T12:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
}

/** A sparkline for the list (no labels). */
export function WeeklySparkline({
  weekly,
  emphasize,
}: {
  weekly: readonly WeeklyCount[];
  emphasize: boolean;
}) {
  const max = Math.max(1, ...weekly.map((w) => w.count));
  const label = weekly.map((w) => w.count).join(', ');
  return (
    <div
      className="flex h-6 items-end gap-0.5"
      role="img"
      aria-label={`Occurrences par semaine : ${label}`}
    >
      {weekly.map((w, i) => (
        <div
          key={w.weekStart}
          className={
            i === weekly.length - 1 && emphasize
              ? 'w-1.5 rounded-sm bg-red-500'
              : w.count > 0
                ? 'w-1.5 rounded-sm bg-primary/60'
                : 'w-1.5 rounded-sm bg-muted'
          }
          style={{ height: `${Math.max(8, (w.count / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

/** The labelled chart of the detail: one bar per window, the windows of the rule marked. */
export function WeeklyChart({ weekly }: { weekly: readonly WeeklyCount[] }) {
  const max = Math.max(1, ...weekly.map((w) => w.count));
  return (
    <figure className="space-y-2">
      <div className="flex h-28 items-end gap-1.5">
        {weekly.map((w, i) => {
          const role =
            i === weekly.length - 1 ? 'recent' : i >= weekly.length - 5 ? 'baseline' : 'before';
          return (
            <div key={w.weekStart} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[0.7rem] text-muted-foreground tabular-nums">
                {w.count || ''}
              </span>
              <div
                className={
                  role === 'recent'
                    ? 'w-full rounded-t bg-primary'
                    : role === 'baseline'
                      ? 'w-full rounded-t bg-primary/45'
                      : 'w-full rounded-t bg-primary/20'
                }
                style={{ height: `${w.count === 0 ? 2 : Math.max(6, (w.count / max) * 88)}px` }}
                title={`Du ${formatDay(`${w.weekStart}T12:00:00Z`)} au ${formatDay(`${endOf(w.weekStart)}T12:00:00Z`)} : ${w.count}`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[0.7rem] text-muted-foreground">
        <span>
          {weekly[0] ? `semaine du ${formatDay(`${weekly[0].weekStart}T12:00:00Z`)}` : ''}
        </span>
        <span>7 derniers jours</span>
      </div>
      <figcaption className="text-xs text-muted-foreground">
        <span className="mr-1 inline-block size-2 rounded-sm bg-primary align-middle" /> 7 derniers
        jours
        <span className="mr-1 ml-3 inline-block size-2 rounded-sm bg-primary/45 align-middle" /> les
        4 semaines de comparaison
      </figcaption>
    </figure>
  );
}
