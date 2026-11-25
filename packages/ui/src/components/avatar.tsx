import { Navigation2 } from 'lucide-react';
import { cn } from '../lib/cn.ts';

const HUES = [
  'bg-violet-100 text-violet-700 dark:bg-violet-400/20 dark:text-violet-200',
  'bg-sky-100 text-sky-700 dark:bg-sky-400/20 dark:text-sky-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200',
  'bg-teal-100 text-teal-700 dark:bg-teal-400/20 dark:text-teal-200',
  'bg-orange-100 text-orange-700 dark:bg-orange-400/20 dark:text-orange-200',
  'bg-blue-100 text-blue-700 dark:bg-blue-400/20 dark:text-blue-200',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200',
  'bg-rose-100 text-rose-700 dark:bg-rose-400/20 dark:text-rose-200',
];

function hueOf(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length] ?? HUES[0] ?? '';
}

function initials(name: string): string {
  const parts = name
    .replace(/[^\p{L}\s-]/gu, '')
    .split(/[\s-]+/)
    .filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

const SIZE = {
  xs: 'size-5 text-[9px]',
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-xs',
  lg: 'size-10 text-sm',
} as const;

/**
 * A person's initials on a tint taken from their name (always the same for the same name); the
 * agent has its own: the pilot's arrowhead on cyan.
 */
export function Avatar({
  name,
  agent = false,
  size = 'md',
  className,
}: {
  name: string;
  agent?: boolean;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  if (agent) {
    return (
      <span
        role="img"
        aria-label={name}
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full bg-[linear-gradient(140deg,var(--color-pilot-400),var(--color-pilot-700))] text-white ring-2 ring-card',
          SIZE[size],
          className,
        )}
      >
        <Navigation2 className="size-[55%] rotate-45 fill-white" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold ring-2 ring-card',
        SIZE[size],
        hueOf(name),
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

/** Overlapping avatars, then « +3 ». */
export function AvatarStack({
  names,
  max = 4,
  size = 'sm',
  className,
}: {
  names: string[];
  max?: number;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return (
    <span className={cn('inline-flex items-center -space-x-1.5', className)}>
      {shown.map((n) => (
        <Avatar key={n} name={n} size={size} />
      ))}
      {rest > 0 ? (
        <span
          className={cn(
            'inline-flex items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground ring-2 ring-card',
            SIZE[size],
          )}
        >
          +{rest}
        </span>
      ) : null}
    </span>
  );
}
