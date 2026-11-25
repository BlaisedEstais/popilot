import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import type { Hue } from './misc.tsx';

const HALO: Record<Hue, string> = {
  pilot:
    'from-pilot-100 to-pilot-50 text-pilot-600 ring-pilot-200/70 dark:from-pilot-500/20 dark:to-pilot-500/5 dark:text-pilot-300',
  ink: 'from-ink-150 to-ink-50 text-ink-600 ring-ink-200 dark:from-white/10 dark:to-white/0 dark:text-ink-200',
  violet:
    'from-violet-100 to-violet-50 text-violet-600 ring-violet-200/70 dark:from-violet-400/20 dark:to-violet-400/5 dark:text-violet-200',
  blue: 'from-blue-100 to-blue-50 text-blue-600 ring-blue-200/70 dark:from-blue-400/20 dark:to-blue-400/5 dark:text-blue-200',
  sky: 'from-sky-100 to-sky-50 text-sky-600 ring-sky-200/70 dark:from-sky-400/20 dark:to-sky-400/5 dark:text-sky-200',
  teal: 'from-teal-100 to-teal-50 text-teal-600 ring-teal-200/70 dark:from-teal-400/20 dark:to-teal-400/5 dark:text-teal-200',
  emerald:
    'from-emerald-100 to-emerald-50 text-emerald-600 ring-emerald-200/70 dark:from-emerald-400/20 dark:to-emerald-400/5 dark:text-emerald-200',
  amber:
    'from-amber-100 to-amber-50 text-amber-600 ring-amber-200/70 dark:from-amber-400/20 dark:to-amber-400/5 dark:text-amber-200',
  orange:
    'from-orange-100 to-orange-50 text-orange-600 ring-orange-200/70 dark:from-orange-400/20 dark:to-orange-400/5 dark:text-orange-200',
  rose: 'from-rose-100 to-rose-50 text-rose-600 ring-rose-200/70 dark:from-rose-400/20 dark:to-rose-400/5 dark:text-rose-200',
};

/**
 * When there is nothing to show: a glyph in a soft halo, what it means in one line, what to do
 * (or why there is nothing to do). Never a bare « Aucun résultat ».
 */
export function EmptyState({
  icon: Icon,
  hue = 'ink',
  title,
  description,
  action,
  compact = false,
  className,
}: {
  icon: LucideIcon;
  hue?: Hue;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center text-center',
        compact ? 'px-4 py-8' : 'px-6 py-14',
        className,
      )}
    >
      <div className="relative">
        <div
          aria-hidden
          className={cn(
            'absolute -inset-3 rounded-[28px] bg-gradient-to-b opacity-50 blur-md',
            HALO[hue].split(' ').slice(0, 2).join(' '),
          )}
        />
        <div
          className={cn(
            'relative flex items-center justify-center rounded-2xl bg-gradient-to-b ring-1 ring-inset',
            compact ? 'size-11' : 'size-14',
            HALO[hue],
          )}
        >
          <Icon className={compact ? 'size-5' : 'size-6'} strokeWidth={1.75} aria-hidden />
        </div>
      </div>
      <h3
        className={cn(
          'mt-5 font-display font-semibold tracking-[-0.01em]',
          compact ? 'text-[15px]' : 'text-lg',
        )}
      >
        {title}
      </h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}
