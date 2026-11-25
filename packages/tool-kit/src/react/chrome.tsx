/**
 * The pieces every source tool's screen shares: its brand at the top of the sidebar, the live
 * pill, the PO's card at the bottom, a search field, filter chips, relative dates on the demo's
 * clock, a body of text with its line breaks, and the « arrived just now » mark.
 */
import { Avatar, cn, formatDay, formatTime, type ToolId, tool } from '@popilot/ui';
import { Search, X } from 'lucide-react';
import { type ComponentProps, type ReactNode, useCallback, useState } from 'react';
import { worldLabel } from '../client/api.ts';
import type { LiveStatus } from '../client/live.ts';

/** The tool's name and favicon, and the workspace it shows (« Jalon · support.app »). */
export function ToolBrand({
  toolId,
  product,
  workspace,
}: {
  toolId: ToolId;
  /** The product's own name (« Support », « Mail », « Retours clients »). */
  product?: string;
  workspace: ReactNode;
}) {
  const t = tool(toolId);
  const Icon = t.icon;
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-[11px] shadow-[inset_0_1px_0_oklch(1_0_0/0.25),0_4px_10px_-4px_var(--tool-color)]"
        style={{ backgroundColor: t.color, color: t.glyph, ['--tool-color' as string]: t.color }}
      >
        <Icon className="size-[19px]" strokeWidth={2.25} />
      </span>
      <div className="min-w-0 leading-tight">
        <div className="truncate font-display text-[17px] font-semibold tracking-[-0.02em]">
          {product ?? t.name}
        </div>
        <div className="truncate text-[12px] text-muted-foreground">{workspace}</div>
      </div>
    </div>
  );
}

/** « En direct » while the live channel is open. */
export function LivePill({ status, className }: { status: LiveStatus; className?: string }) {
  const label =
    status === 'live' ? 'En direct' : status === 'connecting' ? 'Connexion…' : 'Reconnexion…';
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[11.5px] font-medium',
        status === 'live'
          ? 'border-success-line bg-success-soft text-success-ink'
          : 'border-border bg-muted text-muted-foreground',
        className,
      )}
      title={status === 'live' ? 'Les nouveautés arrivent ici sans recharger' : undefined}
    >
      <span
        aria-hidden
        className={cn(
          'size-1.5 rounded-full',
          status === 'live' ? 'animate-live-dot bg-success text-success' : 'bg-ink-400',
        )}
      />
      {label}
    </span>
  );
}

/** The PO at the bottom of the sidebar, and the world the page shows. */
export function ViewerCard({ name, subtitle }: { name: string; subtitle: string }) {
  const world = worldLabel();
  return (
    <div className="flex items-center gap-2.5 px-1">
      <Avatar name={name} size="md" />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[13px] font-semibold text-foreground">{name}</div>
        <div className="truncate text-[11.5px] text-muted-foreground" title={world ?? undefined}>
          {subtitle}
        </div>
      </div>
    </div>
  );
}

/** A search field with its icon and a clear button. */
export function SearchField({
  value,
  onChange,
  placeholder = 'Rechercher',
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        'flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5 shadow-xs focus-within:border-border-strong focus-within:ring-2 focus-within:ring-pilot-400/25',
        className,
      )}
    >
      <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      {value !== '' ? (
        <button
          type="button"
          onClick={() => onChange('')}
          className="rounded p-0.5 text-muted-foreground hover:text-foreground"
          aria-label="Effacer"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </label>
  );
}

/** A filter that is on or off (« Non lus », « Promoteurs »), with an optional count. */
export function FilterChip({
  active,
  count,
  className,
  children,
  ...props
}: ComponentProps<'button'> & { active: boolean; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12.5px] font-medium transition-colors [&_svg]:size-3.5',
        active
          ? 'border-ink-900 bg-ink-900 text-white dark:border-white dark:bg-white dark:text-ink-900'
          : 'border-border bg-card text-secondary-foreground hover:border-border-strong hover:text-foreground',
        className,
      )}
      {...props}
    >
      {children}
      {count !== undefined ? (
        <span
          className={cn(
            'tabular-nums text-[11px]',
            active ? 'text-white/75 dark:text-ink-600' : 'text-muted-foreground',
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

/**
 * A date said relative to the tool's clock (the demo's « now », never the real time): « à
 * l'instant », « il y a 12 min », « hier 16:40 », « 3 oct. ».
 */
export function relativeDate(at: string, now: string): string {
  const diff = (Date.parse(now) - Date.parse(at)) / 1000;
  if (diff < 60) return 'à l’instant';
  if (diff < 3600) return `il y a ${Math.round(diff / 60)} min`;
  const sameDay = formatDay(at) === formatDay(now);
  if (sameDay) return formatTime(at);
  if (diff < 2 * 86_400) return `hier ${formatTime(at)}`;
  return formatDay(at);
}

export function RelativeTime({
  at,
  now,
  className,
}: {
  at: string;
  now: string;
  className?: string;
}) {
  return (
    <time dateTime={at} title={`${formatDay(at)} à ${formatTime(at)}`} className={className}>
      {relativeDate(at, now)}
    </time>
  );
}

/** A text with its paragraphs and line breaks (a mail, a ticket's message), nothing interpreted. */
export function TextBody({ text, className }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className={cn('space-y-2.5 text-[14px] leading-relaxed', className)}>
      {paragraphs.map((p, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs of a fixed text.
        <p key={i} className="whitespace-pre-line break-words">
          {p}
        </p>
      ))}
    </div>
  );
}

/**
 * What arrived live and was not opened yet: `mark` when the live channel brings it, `seen` when
 * the PO opens it. Shown as a « Nouveau » mark and a soft flash.
 */
export function useFresh(): {
  fresh: ReadonlySet<string>;
  mark: (id: string) => void;
  seen: (id: string) => void;
} {
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const mark = useCallback((id: string) => setFresh((s) => new Set(s).add(id)), []);
  const seen = useCallback(
    (id: string) =>
      setFresh((s) => {
        if (!s.has(id)) return s;
        const next = new Set(s);
        next.delete(id);
        return next;
      }),
    [],
  );
  return { fresh, mark, seen };
}

/** The « just arrived » mark. */
export function FreshMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1 rounded-md bg-success px-1.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-white shadow-[0_2px_8px_-2px_var(--success)]',
        className,
      )}
    >
      <span aria-hidden className="size-1.5 animate-live-dot rounded-full bg-white text-white" />
      Nouveau
    </span>
  );
}
