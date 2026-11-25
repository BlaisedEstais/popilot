/**
 * The list of threads of a folder, a label or a shared mailbox, the most recent first. Wide
 * (nothing open), one line per thread like a mailbox; narrow (a thread open beside it), cards.
 * Unread in bold with a blue dot; a mail that just arrived is marked « Nouveau » until opened.
 */
import type { LiveStatus } from '@popilot/tool-kit/client';
import {
  FilterChip,
  FreshMark,
  LivePill,
  RelativeTime,
  SearchField,
} from '@popilot/tool-kit/react';
import { AgentBadge, Avatar, Badge, cn, EmptyState, Skeleton } from '@popilot/ui';
import { Forward, MailOpen, Paperclip, PenLine, SearchX, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ThreadSummary } from './api.ts';
import { BLUE, ListChip, shortName, who } from './bits.tsx';

export type Quick = 'unread' | 'forwards' | 'drafts' | null;

export function ThreadList({
  title,
  subtitle,
  threads,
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
  title: string;
  subtitle?: string;
  threads: ThreadSummary[] | undefined;
  loading: boolean;
  clock: string;
  q: string;
  onQuery: (q: string) => void;
  quick: Quick;
  onQuick: (q: Quick) => void;
  selectedId: string | null;
  onOpen: (id: string) => void;
  fresh: ReadonlySet<string>;
  live: LiveStatus;
}) {
  const all = threads ?? [];
  const unread = all.filter((t) => t.unread).length;
  const forwards = all.filter((t) => t.forward).length;
  const withDrafts = all.filter((t) => t.drafts > 0).length;
  const shown = all.filter((t) =>
    quick === 'unread'
      ? t.unread
      : quick === 'forwards'
        ? t.forward
        : quick === 'drafts'
          ? t.drafts > 0
          : true,
  );
  const narrow = useNarrow();
  const compact = selectedId !== null || narrow;
  return (
    <div className="@container flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-background/92 px-6 pt-5 pb-3.5 backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate font-display text-[22px] font-semibold tracking-[-0.02em]">
              {title}
            </h1>
            <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
              {threads === undefined
                ? 'Chargement…'
                : `${all.length} fil${all.length > 1 ? 's' : ''}${unread > 0 ? ` · ${unread} non lu${unread > 1 ? 's' : ''}` : ''}${subtitle ? ` · ${subtitle}` : ''}`}
            </p>
          </div>
          <LivePill status={live} className="mt-1 shrink-0" />
        </div>
        <SearchField
          value={q}
          onChange={onQuery}
          placeholder="Rechercher un mail, un expéditeur, un mot…"
          className="mt-3.5"
        />
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <FilterChip active={quick === null} onClick={() => onQuick(null)}>
            Tout
          </FilterChip>
          <FilterChip
            active={quick === 'unread'}
            count={unread}
            onClick={() => onQuick(quick === 'unread' ? null : 'unread')}
          >
            Non lus
          </FilterChip>
          <FilterChip
            active={quick === 'forwards'}
            count={forwards}
            onClick={() => onQuick(quick === 'forwards' ? null : 'forwards')}
          >
            <Forward aria-hidden />
            Transferts
          </FilterChip>
          {withDrafts > 0 ? (
            <FilterChip
              active={quick === 'drafts'}
              count={withDrafts}
              onClick={() => onQuick(quick === 'drafts' ? null : 'drafts')}
            >
              <PenLine aria-hidden />
              Avec brouillon
            </FilterChip>
          ) : null}
        </div>
      </header>

      {threads === undefined && loading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 8 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: placeholders.
            <Skeleton key={i} className="h-[66px] w-full rounded-xl" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-8">
          <EmptyState
            icon={q !== '' ? SearchX : MailOpen}
            hue="blue"
            title={q !== '' ? 'Aucun mail ne correspond' : 'Rien ici pour l’instant'}
            description={
              q !== ''
                ? 'Essayez un autre mot, un expéditeur ou un objet. La recherche lit aussi les originaux joints.'
                : 'Les nouveaux mails arrivent ici en direct, sans recharger la page.'
            }
          />
        </div>
      ) : (
        <ul className={cn('flex-1', compact ? 'space-y-1.5 p-2.5' : '')}>
          {shown.map((t) => (
            <li key={t.id}>
              <ThreadRow
                thread={t}
                clock={clock}
                compact={compact}
                selected={t.id === selectedId}
                fresh={fresh.has(t.id)}
                onOpen={() => onOpen(t.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A phone's width: the rows become cards, as beside an open thread. */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches,
  );
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const on = () => setNarrow(media.matches);
    media.addEventListener('change', on);
    return () => media.removeEventListener('change', on);
  }, []);
  return narrow;
}

function senders(t: ThreadSummary): string {
  const names = t.participants.map((p, i) =>
    i === 0 && t.participants.length === 1 ? who(p) : shortName(p),
  );
  return names.join(', ');
}

function Marks({ t }: { t: ThreadSummary }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
      {t.forward ? (
        <Forward aria-label="Transfert avec l’original joint" className="size-3.5" />
      ) : null}
      {t.hasFile ? <Paperclip aria-label="Pièce jointe" className="size-3.5" /> : null}
      {t.starred ? (
        <Star aria-label="Suivi" className="size-3.5 fill-warning text-warning" />
      ) : null}
    </span>
  );
}

function ThreadRow({
  thread: t,
  clock,
  compact,
  selected,
  fresh,
  onOpen,
}: {
  thread: ThreadSummary;
  clock: string;
  compact: boolean;
  selected: boolean;
  fresh: boolean;
  onOpen: () => void;
}) {
  const sender =
    t.participants.find((p) => p.email !== 'camille.martin@jalon.example') ?? t.participants[0];
  const avatarName = t.standaloneDraft ? 'Camille Martin' : (sender?.name ?? sender?.email ?? '?');
  const draftMark =
    t.drafts > 0 ? (
      t.popilotDraft ? (
        <AgentBadge size="sm">Brouillon de POpilot</AgentBadge>
      ) : (
        <Badge tone="warning" size="sm" icon={PenLine}>
          Brouillon
        </Badge>
      )
    ) : null;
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
        style={{ ['--tool' as string]: BLUE }}
      >
        {selected ? (
          <span
            aria-hidden
            className="absolute top-3 bottom-3 left-0 w-[3px] rounded-r-full"
            style={{ backgroundColor: BLUE }}
          />
        ) : null}
        <div className="flex items-center gap-2">
          {t.unread ? (
            <span
              role="img"
              aria-label="Non lu"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: BLUE }}
            />
          ) : null}
          <span
            className={cn(
              'min-w-0 flex-1 truncate text-[13px]',
              t.unread ? 'font-semibold text-foreground' : 'text-secondary-foreground',
            )}
          >
            {t.standaloneDraft ? 'Brouillon' : senders(t)}
            {t.count > 1 ? <span className="ml-1 text-muted-foreground">{t.count}</span> : null}
          </span>
          <Marks t={t} />
          <RelativeTime
            at={t.last.at}
            now={clock}
            className="shrink-0 text-[11.5px] text-muted-foreground"
          />
        </div>
        <div
          className={cn(
            'mt-1 truncate text-[13.5px] leading-snug',
            t.unread ? 'font-semibold text-foreground' : 'font-medium text-foreground',
          )}
        >
          {t.subject}
        </div>
        <p className="mt-0.5 line-clamp-1 text-[12.5px] text-muted-foreground">{t.last.excerpt}</p>
        {fresh || t.listAddress || draftMark ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {fresh ? <FreshMark /> : null}
            {t.listAddress ? <ListChip address={t.listAddress} readOnly={t.readOnly} /> : null}
            {draftMark}
          </div>
        ) : null}
      </button>
    );
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 border-b border-border px-6 py-3 text-left transition-colors hover:bg-card @3xl:grid-cols-[auto_200px_minmax(0,1fr)_auto]',
        t.unread ? 'bg-card/70' : '',
        fresh && 'bg-success-soft/60 hover:bg-success-soft',
      )}
    >
      <span className="relative">
        <Avatar name={avatarName} size="md" />
        {t.unread ? (
          <span
            role="img"
            aria-label="Non lu"
            className="absolute -top-0.5 -left-0.5 size-2.5 rounded-full ring-2 ring-background"
            style={{ backgroundColor: BLUE }}
          />
        ) : null}
      </span>
      <span
        className={cn(
          'hidden truncate text-[13.5px] @3xl:block',
          t.unread ? 'font-semibold text-foreground' : 'text-secondary-foreground',
        )}
      >
        {t.standaloneDraft ? 'Brouillon' : senders(t)}
        {t.count > 1 ? (
          <span className="ml-1 font-normal text-muted-foreground">{t.count}</span>
        ) : null}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[12.5px] text-secondary-foreground @3xl:hidden">
          {senders(t)}
        </span>
        <span className="flex min-w-0 items-center gap-2">
          {fresh ? <FreshMark className="shrink-0" /> : null}
          {t.listAddress ? (
            <ListChip address={t.listAddress} readOnly={t.readOnly} className="shrink-0" />
          ) : null}
          {draftMark}
          <span className="min-w-0 truncate text-[13.5px]">
            <span className={cn(t.unread ? 'font-semibold' : 'font-medium', 'text-foreground')}>
              {t.subject}
            </span>
            <span className="text-muted-foreground"> — {t.last.excerpt}</span>
          </span>
        </span>
      </span>
      <span className="flex items-center gap-3">
        <Marks t={t} />
        <RelativeTime
          at={t.last.at}
          now={clock}
          className={cn(
            'w-[72px] text-right text-[12px] whitespace-nowrap tabular-nums',
            t.unread ? 'font-semibold text-foreground' : 'text-muted-foreground',
          )}
        />
      </span>
    </button>
  );
}
