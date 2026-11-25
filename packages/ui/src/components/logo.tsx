import { Navigation2 } from 'lucide-react';
import { cn } from '../lib/cn.ts';

/**
 * The POpilot mark: lucide's « navigation-2 » arrowhead, filled white and tilted toward the top
 * right (a heading held by the autopilot), on a cyan squircle lit from the top left. HTML and
 * CSS only, no drawn SVG: the glyph is lucide's, the rest is a box.
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[30%]',
        'bg-[linear-gradient(140deg,var(--color-pilot-400)_0%,var(--color-pilot-600)_52%,var(--color-pilot-800)_100%)]',
        'shadow-[inset_0_1px_0_0_oklch(1_0_0/0.35),inset_0_-1px_0_0_oklch(0_0_0/0.15),0_4px_12px_-4px_oklch(0.53_0.091_212/0.6)]',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-[linear-gradient(180deg,oklch(1_0_0/0.18),transparent)]" />
      <Navigation2
        className="relative rotate-45 fill-white text-white drop-shadow-[0_1px_1px_oklch(0.24_0.043_212/0.45)]"
        strokeWidth={1.5}
        style={{
          width: size * 0.5,
          height: size * 0.5,
          marginLeft: size * -0.02,
          marginTop: size * 0.02,
        }}
      />
    </span>
  );
}

const SIZES = {
  sm: { mark: 22, text: 'text-[15px]', tag: 'text-[10px]' },
  md: { mark: 30, text: 'text-[19px]', tag: 'text-[10.5px]' },
  lg: { mark: 44, text: 'text-[28px]', tag: 'text-xs' },
  xl: { mark: 64, text: 'text-[44px]', tag: 'text-sm' },
} as const;

/**
 * The logotype: the mark and « POpilot », « PO » in the agent's cyan (the Product Owner, at the controls)
 * and « pilot » in ink; with `tagline`, the signature under it: « Your backlog on autopilot. »
 */
export function Logo({
  size = 'md',
  tagline = false,
  inverse = false,
  className,
}: {
  size?: keyof typeof SIZES;
  tagline?: boolean;
  /** On a dark background. */
  inverse?: boolean;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={s.mark} />
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            'font-display font-bold leading-none tracking-[-0.035em]',
            s.text,
            inverse ? 'text-white' : 'text-foreground',
          )}
        >
          <span className={inverse ? 'text-pilot-300' : 'text-pilot-600 dark:text-pilot-400'}>
            PO
          </span>
          pilot
        </span>
        {tagline ? (
          <span
            className={cn(
              'mt-1 font-mono leading-none tracking-[-0.01em]',
              s.tag,
              inverse ? 'text-white/60' : 'text-muted-foreground',
            )}
          >
            Your backlog on autopilot.
          </span>
        ) : null}
      </span>
    </span>
  );
}
