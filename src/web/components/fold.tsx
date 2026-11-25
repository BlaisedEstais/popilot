/**
 * A folded part of a screen: a summary line that says what is inside, the detail one click away
 * (a native `<details>`: keyboard, screen readers and the find of the browser work without code).
 * The screens show first what changes a decision and fold the rest here, never hide it.
 */
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Fold({
  summary,
  children,
  open,
  testId,
  className,
  size = 'xs',
}: {
  summary: ReactNode;
  children: ReactNode;
  /** Open at first (a correction of the PO, for instance, stays in sight). */
  open?: boolean;
  testId?: string;
  className?: string;
  /** `xs` for a line inside a card, `sm` for a section of a detail panel. */
  size?: 'xs' | 'sm';
}) {
  return (
    <details className={cn('group', className)} open={open} data-testid={testId}>
      <summary
        className={cn(
          'flex cursor-pointer list-none items-start gap-1 select-none [&::-webkit-details-marker]:hidden',
          size === 'xs'
            ? 'text-xs font-medium text-muted-foreground hover:text-foreground'
            : 'text-sm font-semibold hover:text-primary',
        )}
      >
        <ChevronRight
          className={cn(
            'shrink-0 transition-transform group-open:rotate-90',
            size === 'xs' ? 'mt-px size-3.5' : 'mt-0.5 size-4',
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1">{summary}</span>
      </summary>
      <div className={size === 'xs' ? 'mt-2 pl-4.5' : 'mt-3 space-y-3'}>{children}</div>
    </details>
  );
}
