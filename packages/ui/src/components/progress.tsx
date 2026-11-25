import { cn } from '../lib/cn.ts';
import { formatUsd } from '../lib/format.ts';

/** A thin bar. */
export function Progress({
  value,
  max = 100,
  tone = 'agent',
  className,
  label,
}: {
  value: number;
  max?: number;
  tone?: 'agent' | 'success' | 'warning' | 'danger' | 'ink';
  className?: string;
  /** Read by screen readers. */
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const fill = {
    agent: 'bg-[linear-gradient(90deg,var(--color-pilot-400),var(--color-pilot-600))]',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    ink: 'bg-ink-800 dark:bg-white',
  }[tone];
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-500 ease-out', fill)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/**
 * Where a group stands: validated (green), still to validate (amber), reopened or commented
 * (cyan). Two px of surface between the segments.
 */
export function SegmentedProgress({
  segments,
  className,
}: {
  segments: { value: number; tone: 'success' | 'warning' | 'agent' | 'muted'; label: string }[];
  className?: string;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const fill = {
    success: 'bg-success',
    warning: 'bg-warning',
    agent: 'bg-agent',
    muted: 'bg-ink-200 dark:bg-white/15',
  } as const;
  return (
    <div
      className={cn('flex h-1.5 w-full gap-[2px] overflow-hidden rounded-full', className)}
      role="img"
      aria-label={segments.map((s) => `${s.value} ${s.label}`).join(', ')}
    >
      {segments
        .filter((s) => s.value > 0)
        .map((s) => (
          <div
            key={s.label}
            className={cn('h-full first:rounded-l-full last:rounded-r-full', fill[s.tone])}
            style={{ width: `${(s.value / total) * 100}%` }}
          />
        ))}
    </div>
  );
}

/**
 * The spending of the day against its ceiling (20 $ a day in the cahier V2, § 8): green, amber
 * from 60 % (the mail alert), red from 90 %.
 */
export function BudgetMeter({
  spent,
  limit,
  label = 'Coût du jour',
  className,
}: {
  spent: number;
  limit: number;
  label?: string;
  className?: string;
}) {
  const ratio = limit > 0 ? spent / limit : 0;
  const tone = ratio >= 0.9 ? 'danger' : ratio >= 0.6 ? 'warning' : 'success';
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2 text-[12px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">
          {formatUsd(spent)}{' '}
          <span className="text-muted-foreground">
            sur {Number.isInteger(limit) ? `${limit} $` : formatUsd(limit)}
          </span>
        </span>
      </div>
      <Progress value={spent} max={limit} tone={tone} label={label} />
    </div>
  );
}
