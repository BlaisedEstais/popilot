/**
 * The list of feedback: a source (or all of them), filters (source, tone, new, archived, account),
 * a search, and the feedback as cards, newest first. Wide (nothing open), two columns of cards;
 * narrow (a feedback open beside it), one. What just arrived is marked « Nouveau » until opened.
 */
import type { LiveStatus } from '@popilot/tool-kit/client';
import {
  FilterChip,
  FreshMark,
  LivePill,
  RelativeTime,
  SearchField,
} from '@popilot/tool-kit/react';
import { Avatar, cn, EmptyState, PlanBadge, Skeleton, tool } from '@popilot/ui';
import { Archive, Inbox, MessageCircleReply, SearchX, Sparkle } from 'lucide-react';
import type { FeedbackStatus, FeedbackSummary, Kind, Meta, Tone } from './api.ts';
import { authorName, ScoreMark, Select, SOURCES, SourceBadge, TONE_LABELS } from './bits.tsx';

const VIOLET = tool('feedback').color;

export interface ListFilters {
  kind: Kind | null;
  tone: Tone | null;
  status: FeedbackStatus | 'active';
  account: string;
  q: string;
}

export function FeedbackList({
  title,
  description,
  sourceLocked,
  meta,
  items,
  loading,
  clock,
  filters,
  onFilters,
  selectedId,
  onOpen,
  fresh,
  live,
}: {
  title: string;
  description: string;
  /** The page is one source's: no source chips. */
  sourceLocked: boolean;
  meta: Meta | undefined;
  items: FeedbackSummary[] | undefined;
  loading: boolean;
  clock: string;
  filters: ListFilters;
  onFilters: (f: ListFilters) => void;
  selectedId: string | null;
  onOpen: (id: string) => void;
  fresh: ReadonlySet<string>;
  live: LiveStatus;
}) {
  const set = (patch: Partial<ListFilters>) => onFilters({ ...filters, ...patch });
  const all = items ?? [];
  const compact = selectedId !== null;
  const newCount = all.filter((s) => s.status === 'new').length;
  return (
    <div className="@container flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-background/92 px-6 pt-5 pb-3.5 backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate font-display text-[22px] font-semibold tracking-[-0.02em]">
              {title}
            </h1>
            <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
              {items === undefined
                ? 'Chargement…'
                : `${all.length} retour${all.length > 1 ? 's' : ''}${newCount > 0 ? ` · ${newCount} à lire` : ''} · ${description}`}
            </p>
          </div>
          <LivePill status={live} className="mt-1 shrink-0" />
        </div>
        <SearchField
          value={filters.q}
          onChange={(q) => set({ q })}
          placeholder="Rechercher un mot, un client, une page…"
          className="mt-3.5"
        />
        <div
          className={cn(
            'mt-2.5 flex items-center gap-1.5',
            compact ? 'pp-scroll -mx-6 overflow-x-auto px-6 pb-1' : 'flex-wrap',
          )}
        >
          {!sourceLocked && !compact ? (
            <>
              <FilterChip active={filters.kind === null} onClick={() => set({ kind: null })}>
                Toutes sources
              </FilterChip>
              {(Object.keys(SOURCES) as Kind[]).map((k) => {
                const Icon = SOURCES[k].icon;
                return (
                  <FilterChip
                    key={k}
                    active={filters.kind === k}
                    count={meta?.counts[k].total}
                    onClick={() => set({ kind: filters.kind === k ? null : k })}
                  >
                    <Icon aria-hidden />
                    {SOURCES[k].label}
                  </FilterChip>
                );
              })}
              <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
            </>
          ) : null}
          {(['negative', 'neutral', 'positive'] as Tone[]).map((t) => (
            <FilterChip
              key={t}
              active={filters.tone === t}
              onClick={() => set({ tone: filters.tone === t ? null : t })}
            >
              <span
                aria-hidden
                className={cn(
                  'size-2 rounded-full',
                  t === 'negative' ? 'bg-danger' : t === 'neutral' ? 'bg-warning' : 'bg-success',
                )}
              />
              {TONE_LABELS[t]}
            </FilterChip>
          ))}
          <FilterChip
            active={filters.status === 'new'}
            onClick={() => set({ status: filters.status === 'new' ? 'active' : 'new' })}
          >
            <Sparkle aria-hidden />À lire
          </FilterChip>
          <FilterChip
            active={filters.status === 'archived'}
            onClick={() => set({ status: filters.status === 'archived' ? 'active' : 'archived' })}
          >
            <Archive aria-hidden />
            Archivés
          </FilterChip>
          {meta ? (
            <Select
              value={filters.account}
              onChange={(e) => set({ account: e.target.value })}
              aria-label="Compte"
              className="max-w-[220px] shrink-0"
            >
              <option value="">Tous les comptes</option>
              {meta.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.count})
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      </header>

      {items === undefined && loading ? (
        <div className="grid grid-cols-1 gap-2.5 p-4 @3xl:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: placeholders.
            <Skeleton key={i} className="h-[132px] w-full rounded-2xl" />
          ))}
        </div>
      ) : all.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-8">
          <EmptyState
            icon={filters.q !== '' ? SearchX : filters.status === 'archived' ? Archive : Inbox}
            hue="violet"
            title={
              filters.q !== ''
                ? 'Aucun retour ne correspond'
                : filters.status === 'archived'
                  ? 'Rien d’archivé ici'
                  : 'Aucun retour avec ces filtres'
            }
            description={
              filters.q !== ''
                ? 'Essayez un autre mot, un nom de client ou une page de Jalon.'
                : 'Les nouveaux retours arrivent ici en direct, sans recharger la page.'
            }
          />
        </div>
      ) : (
        <ul
          className={cn(
            'grid grid-cols-1 content-start gap-2.5 p-4',
            compact ? 'p-2.5' : '@3xl:grid-cols-2',
          )}
        >
          {all.map((s) => (
            <li key={s.id}>
              <FeedbackCard
                summary={s}
                clock={clock}
                selected={s.id === selectedId}
                fresh={fresh.has(s.id)}
                onOpen={() => onOpen(s.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FeedbackCard({
  summary: s,
  clock,
  selected,
  fresh,
  onOpen,
}: {
  summary: FeedbackSummary;
  clock: string;
  selected: boolean;
  fresh: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={selected || undefined}
      className={cn(
        'relative flex h-full w-full flex-col rounded-2xl border bg-card px-4 py-3.5 text-left shadow-xs transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-px hover:border-border-strong hover:shadow-raised',
        selected && 'border-[color-mix(in_oklch,var(--tool)_50%,transparent)] shadow-raised',
        fresh && !selected && 'border-success-line bg-success-soft/40',
        s.status === 'archived' && 'opacity-70',
      )}
      style={{ ['--tool' as string]: VIOLET }}
    >
      {selected ? (
        <span
          aria-hidden
          className="absolute top-3.5 bottom-3.5 left-0 w-[3px] rounded-r-full"
          style={{ backgroundColor: VIOLET }}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <SourceBadge kind={s.kind} />
        <ScoreMark summary={s} />
        {fresh ? <FreshMark /> : s.status === 'new' ? <NewDot /> : null}
        <RelativeTime
          at={s.at}
          now={clock}
          className="ml-auto shrink-0 text-[11.5px] whitespace-nowrap text-muted-foreground"
        />
      </div>
      {s.title ? (
        <div className="mt-2 truncate text-[14px] font-semibold text-foreground">{s.title}</div>
      ) : null}
      <p
        className={cn(
          'line-clamp-3 text-[13.5px] leading-snug text-foreground/90',
          s.title ? 'mt-0.5' : 'mt-2',
          s.status === 'new' && 'font-medium text-foreground',
        )}
      >
        « {s.text} »
      </p>
      <div className="mt-auto flex min-w-0 items-center gap-2 pt-3 text-[12px] text-muted-foreground">
        <Avatar name={authorName(s)} size="xs" />
        <span className="min-w-0 truncate font-medium text-secondary-foreground">
          {authorName(s)}
        </span>
        {s.account ? (
          <>
            <span aria-hidden>·</span>
            <span className="min-w-0 truncate">{s.account.name}</span>
            <PlanBadge plan={s.account.plan} />
          </>
        ) : (
          <>
            <span aria-hidden>·</span>
            <span className="min-w-0 truncate">{s.where}</span>
          </>
        )}
        {s.replyCount > 0 ? (
          <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11.5px]">
            <MessageCircleReply className="size-3.5" aria-hidden />
            {s.replyCount}
          </span>
        ) : null}
      </div>
    </button>
  );
}

function NewDot() {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-info-ink">
      <span aria-hidden className="size-1.5 rounded-full bg-info" />À lire
    </span>
  );
}
