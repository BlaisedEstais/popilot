import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { uniqueKeys } from '../lib/unique-keys.ts';

export type Hue =
  | 'pilot'
  | 'ink'
  | 'violet'
  | 'blue'
  | 'sky'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'orange'
  | 'rose';

const CHIP: Record<Hue, { soft: string; solid: string }> = {
  pilot: {
    soft: 'bg-pilot-50 text-pilot-600 ring-pilot-100 dark:bg-pilot-500/15 dark:text-pilot-300 dark:ring-pilot-500/20',
    solid: 'bg-gradient-to-br from-pilot-500 to-pilot-700 text-white ring-pilot-700/20',
  },
  ink: {
    soft: 'bg-ink-100 text-ink-700 ring-ink-200 dark:bg-white/8 dark:text-ink-200 dark:ring-white/10',
    solid: 'bg-gradient-to-br from-ink-700 to-ink-950 text-white ring-ink-950/20',
  },
  violet: {
    soft: 'bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-400/15 dark:text-violet-200 dark:ring-violet-400/20',
    solid: 'bg-gradient-to-br from-violet-500 to-violet-700 text-white ring-violet-700/20',
  },
  blue: {
    soft: 'bg-blue-50 text-blue-600 ring-blue-100 dark:bg-blue-400/15 dark:text-blue-200 dark:ring-blue-400/20',
    solid: 'bg-gradient-to-br from-blue-500 to-blue-700 text-white ring-blue-700/20',
  },
  sky: {
    soft: 'bg-sky-50 text-sky-600 ring-sky-100 dark:bg-sky-400/15 dark:text-sky-200 dark:ring-sky-400/20',
    solid: 'bg-gradient-to-br from-sky-400 to-sky-600 text-white ring-sky-600/20',
  },
  teal: {
    soft: 'bg-teal-50 text-teal-600 ring-teal-100 dark:bg-teal-400/15 dark:text-teal-200 dark:ring-teal-400/20',
    solid: 'bg-gradient-to-br from-teal-400 to-teal-600 text-white ring-teal-600/20',
  },
  emerald: {
    soft: 'bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-400/15 dark:text-emerald-200 dark:ring-emerald-400/20',
    solid: 'bg-gradient-to-br from-emerald-500 to-emerald-700 text-white ring-emerald-700/20',
  },
  amber: {
    soft: 'bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-400/15 dark:text-amber-200 dark:ring-amber-400/20',
    solid: 'bg-gradient-to-br from-amber-400 to-amber-600 text-white ring-amber-600/20',
  },
  orange: {
    soft: 'bg-orange-50 text-orange-600 ring-orange-100 dark:bg-orange-400/15 dark:text-orange-200 dark:ring-orange-400/20',
    solid: 'bg-gradient-to-br from-orange-400 to-orange-600 text-white ring-orange-600/20',
  },
  rose: {
    soft: 'bg-rose-50 text-rose-600 ring-rose-100 dark:bg-rose-400/15 dark:text-rose-200 dark:ring-rose-400/20',
    solid: 'bg-gradient-to-br from-rose-500 to-rose-700 text-white ring-rose-700/20',
  },
};

const CHIP_SIZE = {
  sm: 'size-7 rounded-lg [&_svg]:size-3.5',
  md: 'size-9 rounded-xl [&_svg]:size-[18px]',
  lg: 'size-11 rounded-2xl [&_svg]:size-5',
} as const;

/** An icon in a colored rounded square: the head of a KPI, a section, an empty state. */
export function IconChip({
  icon: Icon,
  hue = 'ink',
  solid = false,
  size = 'md',
  className,
}: {
  icon: LucideIcon;
  hue?: Hue;
  solid?: boolean;
  size?: keyof typeof CHIP_SIZE;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center ring-1 ring-inset',
        CHIP_SIZE[size],
        solid ? CHIP[hue].solid : CHIP[hue].soft,
        className,
      )}
    >
      <Icon strokeWidth={2} />
    </span>
  );
}

/** A key of the keyboard: « ⌘ », « Entrée ». */
export function Kbd({ className, ...props }: ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border bg-card px-1 font-sans text-[11px] font-medium text-muted-foreground shadow-[0_1px_0_0_var(--border)]',
        className,
      )}
      {...props}
    />
  );
}

export function Separator({
  className,
  orientation = 'horizontal',
}: {
  className?: string;
  orientation?: 'horizontal' | 'vertical';
}) {
  return (
    <div
      role="none"
      className={cn(
        'shrink-0 bg-border',
        orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px',
        className,
      )}
    />
  );
}

/** A placeholder while something loads: a soft block with a light sweeping across. */
export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <div
      aria-hidden
      style={style}
      className={cn(
        'rounded-md bg-muted bg-[linear-gradient(100deg,transparent_20%,oklch(1_0_0/0.55)_50%,transparent_80%)] bg-[length:200%_100%] animate-shimmer dark:bg-[linear-gradient(100deg,transparent_20%,oklch(1_0_0/0.06)_50%,transparent_80%)]',
        className,
      )}
    />
  );
}

/** A label and its value, in a two-column list (a customer's plan, ARR, AM…). */
export function KeyValues({
  items,
  className,
}: {
  items: { label: string; value: ReactNode }[];
  className?: string;
}) {
  // Two facts may share a label (two renewals, two usages): keys stay unique (seconde revue, N1).
  const keys = uniqueKeys(items.map((item) => item.label));
  return (
    <dl className={cn('grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]', className)}>
      {items.map((item, i) => (
        <div key={keys[i]} className="contents">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="min-w-0 text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** An identifier in mono: « JAL-160 », « #48262 ». */
export function Mono({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn('font-mono text-[12px] tracking-tight text-secondary-foreground', className)}
      {...props}
    />
  );
}
