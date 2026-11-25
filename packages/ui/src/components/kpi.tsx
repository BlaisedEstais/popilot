import { ArrowDownRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Sparkline } from '../charts/charts.tsx';
import { cn } from '../lib/cn.ts';
import { Card } from './card.tsx';
import { type Hue, IconChip } from './misc.tsx';

const SPARK: Partial<Record<Hue, string>> = {
  pilot: '#0b90a4',
  violet: '#6250d6',
  blue: '#2a78d6',
  sky: '#2a78d6',
  teal: '#1baf7a',
  emerald: '#1baf7a',
  amber: '#eda100',
  orange: '#eb6834',
};

/**
 * A key figure: what it counts, the figure (big, in the display face), how it moved and, under
 * it, the shape of the last hours. The delta says whether the move is good (`good`), not only
 * its direction: more feedback is neutral, more cost is not.
 */
export function Kpi({
  label,
  value,
  unit,
  icon,
  hue = 'ink',
  delta,
  trend,
  footer,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  icon?: LucideIcon;
  hue?: Hue;
  delta?: {
    value: ReactNode;
    direction: 'up' | 'down' | 'flat';
    good?: boolean;
    label?: ReactNode;
  };
  /** The last values, for the sparkline. */
  trend?: number[];
  footer?: ReactNode;
  className?: string;
}) {
  const DeltaIcon =
    delta?.direction === 'up' ? ArrowUpRight : delta?.direction === 'down' ? ArrowDownRight : null;
  const deltaTone =
    delta?.good === undefined
      ? 'text-muted-foreground bg-muted'
      : delta.good
        ? 'text-success-ink bg-success-soft'
        : 'text-danger-ink bg-danger-soft';
  return (
    <Card className={cn('flex flex-col overflow-hidden p-4.5', className)}>
      <div className="flex items-center gap-2.5">
        {icon ? <IconChip icon={icon} hue={hue} size="sm" /> : null}
        <span className="min-w-0 truncate text-[13px] font-medium text-secondary-foreground">
          {label}
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-1.5">
          <span className="font-display text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {value}
          </span>
          {unit ? <span className="text-sm font-medium text-muted-foreground">{unit}</span> : null}
        </div>
        {delta ? (
          <span
            className={cn(
              'mb-0.5 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11.5px] font-semibold tabular-nums',
              deltaTone,
            )}
          >
            {DeltaIcon ? <DeltaIcon className="size-3.5" aria-hidden /> : null}
            {delta.value}
          </span>
        ) : null}
      </div>
      {delta?.label ? (
        <p className="mt-1 text-[12px] text-muted-foreground">{delta.label}</p>
      ) : null}
      {trend ? (
        <Sparkline values={trend} color={SPARK[hue]} className="-mx-1 mt-3" height={34} />
      ) : null}
      {footer ? <div className="mt-3">{footer}</div> : null}
    </Card>
  );
}
