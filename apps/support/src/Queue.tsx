/**
 * The queue: the tickets of a view, the most recently updated first. Wide (nothing open), a table
 * with the assignee, group and channel; narrow (a ticket open beside it, a third of the page), the
 * same rows as cards. A ticket that just arrived is marked « Nouveau » until it is opened.
 */

import type { LiveStatus } from '@popilot/tool-kit/client';
import {
  FilterChip,
  FreshMark,
  LivePill,
  RelativeTime,
  SearchField,
} from '@popilot/tool-kit/react';
import { Avatar, cn, EmptyState, Skeleton, tool } from '@popilot/ui';
import { Inbox, MessageSquareReply, SearchX } from 'lucide-react';
import type { Meta, TicketSummary, ViewId } from './api.ts';
import { PriorityPill, STATUS, StatusPill, ViaIcon } from './bits.tsx';

export type QuickFilter = 'awaiting' | 'hot' | null;

const ORANGE = tool('support').color;

export function Queue({
  meta,
  view,
  tickets,
  loading,
  clock,
  q,
  onQuery,
  quick,
  onQuick,
  selectedId,
  onOpen,
  fresh,
  live,
}: {
  meta: Meta | undefined;
  view: ViewId;
  tickets: TicketSummary[] | undefined;
  loading: boolean;
  clock: string;
  q: string;
  onQuery: (q: string) => void;
  quick: QuickFilter;
  onQuick: (f: QuickFilter) => void;
  selectedId: string | null;
  onOpen: (id: string) => void;
  fresh: ReadonlySet<string>;
  live: LiveStatus;
}) {
  const label = meta?.views.find((v) => v.id === view)?.label ?? 'Tickets';
  const all = tickets ?? [];
  const awaiting = all.filter((t) => t.awaitingReply).length;
  const hot = all.filter((t) => t.priority === 'urgent' || t.priority === 'high').length;
  const shown = all.filter((t) =>
    quick === 'awaiting'
      ? t.awaitingReply
      : quick === 'hot'
        ? t.priority === 'urgent' || t.priority === 'high'
        : true,
  );
  const compact = selectedId !== null;
  return (
    <div className="@container flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-background/92 px-6 pt-5 pb-3.5 backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate font-display text-[22px] font-semibold tracking-[-0.02em]">
              {label}
            </h1>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {tickets === undefined
                ? 'Chargement…'
                : `${all.length} ticket${all.length > 1 ? 's' : ''}${awaiting > 0 ? ` · ${awaiting} attend${awaiting > 1 ? 'ent' : ''} une réponse` : ''}`}
            </p>
          </div>
          <LivePill status={live} className="mt-1 shrink-0" />
        </div>
        <SearchField
          value={q}
          onChange={onQuery}
          placeholder="Rechercher un ticket, un client, un mot…"
          className="mt-3.5"
        />
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <FilterChip active={quick === null} onClick={() => onQuick(null)}>
            Tout
          </FilterChip>
          <FilterChip
            active={quick === 'awaiting'}
            count={awaiting}
            onClick={() => onQuick(quick === 'awaiting' ? null : 'awaiting')}
          >
            <MessageSquareReply aria-hidden />
            Réponse attendue
          </FilterChip>
          <FilterChip
            active={quick === 'hot'}
            count={hot}
            onClick={() => onQuick(quick === 'hot' ? null : 'hot')}
          >
            Urgents et hauts
          </FilterChip>
        </div>
      </header>

      {tickets === undefined && loading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 7 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: placeholders.
            <Skeleton key={i} className="h-[74px] w-full rounded-xl" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-8">
          <EmptyState
            icon={q !== '' ? SearchX : Inbox}
            hue="orange"
            title={q !== '' ? 'Aucun ticket ne correspond' : 'Rien dans cette vue'}
            description={
              q !== ''
                ? 'Essayez un autre mot, un nom de client ou un numéro de ticket.'
                : 'Les nouveaux tickets arrivent ici en direct, sans recharger la page.'
            }
          />
        </div>
      ) : (
        <>
          {!compact ? (
            <div className="hidden grid-cols-[minmax(0,1fr)_150px_120px_96px_84px] gap-4 border-b border-border px-6 py-2 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground @3xl:grid">
              <span>Ticket</span>
              <span>Assigné à</span>
              <span>Statut</span>
              <span>Priorité</span>
              <span className="text-right">Mis à jour</span>
            </div>
          ) : null}
          <ul className={cn('flex-1', compact ? 'space-y-1.5 p-2.5' : '')}>
            {shown.map((t) => (
              <li key={t.id}>
                <TicketRow
                  ticket={t}
                  clock={clock}
                  compact={compact}
                  selected={t.id === selectedId}
                  fresh={fresh.has(t.id)}
                  onOpen={() => onOpen(t.id)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function TicketRow({
  ticket: t,
  clock,
  compact,
  selected,
  fresh,
  onOpen,
}: {
  ticket: TicketSummary;
  clock: string;
  compact: boolean;
  selected: boolean;
  fresh: boolean;
  onOpen: () => void;
}) {
  const head = (
    <div className="flex min-w-0 items-center gap-2 text-[12px] text-muted-foreground">
      <span
        aria-hidden
        className={cn('size-2 shrink-0 rounded-full', STATUS[t.status].dot)}
        title={STATUS[t.status].label}
      />
      <span className="font-mono text-[11.5px] tracking-tight">#{t.id}</span>
      <ViaIcon via={t.via} className="size-3" />
      <span className="truncate">{t.organization.name}</span>
    </div>
  );
  const body = (
    <>
      <div
        className={cn(
          'mt-1 truncate text-[14px] leading-snug text-foreground',
          t.awaitingReply ? 'font-semibold' : 'font-medium',
        )}
      >
        {t.subject}
      </div>
      {t.last ? (
        <p className="mt-0.5 line-clamp-1 text-[12.5px] text-muted-foreground">
          <span className="text-secondary-foreground">
            {t.last.kind === 'agent' ? 'Support' : (t.requester.name ?? t.requester.email)}
          </span>
          {' : '}
          {t.last.excerpt}
        </p>
      ) : null}
    </>
  );
  if (compact)
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected || undefined}
        className={cn(
          'relative block w-full rounded-xl border px-3.5 py-3 text-left transition-[background-color,border-color,box-shadow]',
          selected
            ? 'border-[color-mix(in_oklch,var(--tool)_45%,transparent)] bg-card shadow-raised'
            : 'border-transparent hover:border-border hover:bg-card',
          fresh && !selected && 'border-success-line bg-success-soft/50',
        )}
        style={{ ['--tool' as string]: ORANGE }}
      >
        {selected ? (
          <span
            aria-hidden
            className="absolute top-3 bottom-3 left-0 w-[3px] rounded-r-full"
            style={{ backgroundColor: ORANGE }}
          />
        ) : null}
        <div className="flex items-start justify-between gap-2">
          {head}
          <RelativeTime
            at={t.updatedAt}
            now={clock}
            className="shrink-0 text-[11.5px] text-muted-foreground"
          />
        </div>
        {body}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {fresh ? <FreshMark /> : null}
          <StatusPill status={t.status} />
          {t.priority === 'urgent' || t.priority === 'high' ? (
            <PriorityPill priority={t.priority} />
          ) : null}
        </div>
      </button>
    );
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border px-6 py-3 text-left transition-colors hover:bg-card @3xl:grid-cols-[minmax(0,1fr)_150px_120px_96px_84px]',
        fresh && 'bg-success-soft/60 hover:bg-success-soft',
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {head}
          {fresh ? <FreshMark className="shrink-0" /> : null}
        </div>
        {body}
      </div>
      <div className="hidden min-w-0 items-center gap-2 @3xl:flex">
        {t.assigneeName ? (
          <>
            <Avatar name={t.assigneeName} size="xs" />
            <span className="truncate text-[12.5px] text-secondary-foreground">
              {t.assigneeName}
            </span>
          </>
        ) : (
          <span className="text-[12.5px] text-muted-foreground italic">Personne</span>
        )}
      </div>
      <div className="hidden @3xl:block">
        <StatusPill status={t.status} />
      </div>
      <div className="hidden @3xl:block">
        <PriorityPill priority={t.priority} />
      </div>
      <RelativeTime
        at={t.updatedAt}
        now={clock}
        className="text-right text-[12px] whitespace-nowrap text-muted-foreground tabular-nums"
      />
    </button>
  );
}
