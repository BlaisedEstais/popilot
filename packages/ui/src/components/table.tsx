import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/**
 * Tables: a sticky head in small caps-like grey, rows a hairline apart, a soft hover, numbers on
 * the right in tabular figures. Wrap in `TableFrame` for the card around it.
 */
export function TableFrame({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'pp-scroll relative w-full overflow-auto rounded-2xl border border-border bg-card shadow-card',
        className,
      )}
      {...props}
    />
  );
}

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <table
      className={cn('w-full caption-bottom border-collapse text-[13px]', className)}
      {...props}
    />
  );
}

export function THead({ className, ...props }: ComponentProps<'thead'>) {
  return (
    <thead
      className={cn(
        'sticky top-0 z-10 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85',
        className,
      )}
      {...props}
    />
  );
}

export function TBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

export function Tr({
  className,
  selected = false,
  ...props
}: ComponentProps<'tr'> & { selected?: boolean }) {
  return (
    <tr
      data-selected={selected || undefined}
      className={cn(
        'border-b border-border transition-colors hover:bg-ink-50 data-selected:bg-agent-soft dark:hover:bg-white/[0.03]',
        className,
      )}
      {...props}
    />
  );
}

/** A header cell; `sort` shows where the column's order stands. */
export function Th({
  className,
  numeric = false,
  sort,
  children,
  ...props
}: ComponentProps<'th'> & { numeric?: boolean; sort?: 'asc' | 'desc' | 'none' }) {
  const SortIcon = sort === 'asc' ? ArrowUp : sort === 'desc' ? ArrowDown : ChevronsUpDown;
  return (
    <th
      className={cn(
        'h-10 whitespace-nowrap border-b border-border px-3.5 text-left align-middle text-[11.5px] font-semibold uppercase tracking-[0.04em] text-muted-foreground first:pl-5 last:pr-5',
        numeric && 'text-right',
        className,
      )}
      aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : undefined}
      {...props}
    >
      <span className={cn('inline-flex items-center gap-1', numeric && 'flex-row-reverse')}>
        {children}
        {sort ? (
          <SortIcon
            aria-hidden
            className={cn('size-3', sort === 'none' ? 'opacity-40' : 'text-foreground')}
          />
        ) : null}
      </span>
    </th>
  );
}

export function Td({
  className,
  numeric = false,
  ...props
}: ComponentProps<'td'> & { numeric?: boolean }) {
  return (
    <td
      className={cn(
        'h-12 px-3.5 align-middle first:pl-5 last:pr-5',
        numeric && 'text-right tabular-nums',
        className,
      )}
      {...props}
    />
  );
}
