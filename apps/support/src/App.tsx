/**
 * The help desk of Jalon (`support.app` in the fake browser): the views of the queue in the
 * sidebar, the queue, a ticket open beside it (a third, two thirds, the side peek of the UI). Routes
 * (in the hash, as the fake browser sets them):
 *
 *   /jalon/tickets                 the default view (unsolved tickets)
 *   /jalon/tickets?vue=nouveaux    another view
 *   /jalon/tickets/48262           a ticket open beside its view
 *   anything else                  « Page introuvable » (never a blank page)
 *
 * Live: the help desk's channel says each change; the queue and the open ticket reload, and a
 * ticket that just arrived is marked « Nouveau » with a toast.
 */
import {
  type LiveEvent,
  queryOf,
  segments,
  useHashPath,
  useLive,
  useResource,
} from '@popilot/tool-kit/client';
import { ToolBrand, useFresh, ViewerCard } from '@popilot/tool-kit/react';
import {
  AppShell,
  Button,
  formatPercent,
  Mono,
  NotFound,
  plural,
  Sidebar,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarNav,
  SidebarSection,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  TipProvider,
  Toaster,
  ToolIcon,
  toast,
  tool,
  useBrowserBridge,
} from '@popilot/ui';
import {
  CheckCheck,
  CircleDashed,
  Inbox,
  Layers,
  type LucideIcon,
  PauseCircle,
  Sparkle,
  Star,
  UserX,
} from 'lucide-react';
import { type MouseEvent, useCallback, useEffect, useState } from 'react';
import {
  getMeta,
  getTicket,
  getTickets,
  type Meta,
  type TicketDetail,
  type ViewId,
} from './api.ts';
import { StatusPill, VIA } from './bits.tsx';
import { Queue, type QuickFilter } from './Queue.tsx';
import { Composer, TicketBody } from './TicketPanel.tsx';

const VIEW_ICONS: Record<ViewId, LucideIcon> = {
  'a-traiter': Inbox,
  'non-assignes': UserX,
  nouveaux: Sparkle,
  'en-attente': PauseCircle,
  satisfaction: Star,
  resolus: CheckCheck,
  tous: Layers,
};

const DEFAULT_VIEW: ViewId = 'a-traiter';

/** Where the hash says we are; `known: false` for an address the help desk does not have. */
function parse(path: string): { view: ViewId; ticketId: string | null; known: boolean } {
  const parts = segments(path);
  const [desk, section, id] = parts;
  const view = (queryOf(path).get('vue') as ViewId | null) ?? DEFAULT_VIEW;
  const known =
    desk === 'jalon' &&
    section === 'tickets' &&
    parts.length <= 3 &&
    (id === undefined || /^\d{1,9}$/.test(id));
  return {
    view: view in VIEW_ICONS ? view : DEFAULT_VIEW,
    ticketId: known && id ? id : null,
    known,
  };
}

function pathOf(view: ViewId, ticketId: string | null): string {
  const base = ticketId ? `/jalon/tickets/${ticketId}` : '/jalon/tickets';
  return view === DEFAULT_VIEW ? base : `${base}?vue=${view}`;
}

export function App() {
  const [path, navigate] = useHashPath('/jalon/tickets');
  const { view, ticketId, known } = parse(path);
  const [q, setQ] = useState('');
  const [quick, setQuick] = useState<QuickFilter>(null);
  const [detail, setDetail] = useState<TicketDetail | undefined>(undefined);
  const { fresh, mark, seen } = useFresh();

  const meta = useResource(getMeta, []);
  const list = useResource(() => getTickets(view, q), [view, q]);
  const ticket = useResource(
    () => (ticketId ? getTicket(ticketId) : Promise.resolve(undefined)),
    [ticketId],
  );
  // The ticket of the address, never the one shown before it (a 404 keeps the last data).
  const shown =
    ticket.data && !ticket.error && ticket.data.ticket.id === ticketId ? ticket.data : undefined;
  useEffect(() => setDetail(shown), [shown]);
  useEffect(() => {
    if (ticketId) seen(ticketId);
  }, [ticketId, seen]);

  const title = detail && ticketId ? `#${ticketId} · ${detail.ticket.subject}` : 'Support · Jalon';
  useBrowserBridge(path, title, navigate);

  const open = useCallback((id: string | null) => navigate(pathOf(view, id)), [navigate, view]);

  const onEvent = useCallback(
    (event: LiveEvent) => {
      if (event.type !== 'change') return;
      const { change } = event;
      meta.reload();
      list.reload();
      if (change.type === 'ticket' && change.id === ticketId) ticket.reload();
      if (change.op === 'created') {
        mark(change.id);
        toast('Nouveau ticket', {
          description: change.summary.replace(/^Nouveau ticket /, ''),
          action: { label: 'Ouvrir', onClick: () => open(change.id) },
        });
      } else if (change.op === 'message' && change.id !== ticketId) {
        mark(change.id);
        toast(change.summary);
      }
    },
    [meta, list, ticket, ticketId, mark, open],
  );
  const live = useLive(import.meta.env.BASE_URL, onEvent);

  const onChanged = (d: TicketDetail) => {
    setDetail(d);
    list.reload();
    meta.reload();
  };

  const clock = list.data?.clock ?? meta.data?.clock ?? '2026-11-27T10:58:30+01:00';
  const t = detail?.ticket;
  return (
    <TipProvider>
      <AppShell
        className="max-md:grid-cols-1"
        sidebar={
          <SupportSidebar
            meta={meta.data}
            view={view}
            onView={(v) => {
              setQuick(null);
              navigate(pathOf(v, null));
            }}
            onAwaiting={() => {
              setQuick('awaiting');
              navigate(pathOf('a-traiter', null));
            }}
          />
        }
      >
        {known ? null : (
          <NotFound
            path={path}
            description="Le centre d’aide n’a pas de page à cette adresse."
            homeLabel="Revenir aux tickets"
            onHome={() => navigate(pathOf(DEFAULT_VIEW, null))}
          />
        )}
        {known ? (
          <SidePeek depth={ticketId ? 1 : 0} onEscape={() => open(null)}>
            <SidePeekPane>
              <MobileViews
                meta={meta.data}
                view={view}
                onView={(v) => {
                  setQuick(null);
                  navigate(pathOf(v, null));
                }}
              />
              <Queue
                meta={meta.data}
                view={view}
                tickets={list.data?.tickets}
                loading={list.loading}
                clock={clock}
                q={q}
                onQuery={setQ}
                quick={quick}
                onQuick={setQuick}
                selectedId={ticketId}
                onOpen={(id) => open(id)}
                fresh={fresh}
                live={live}
              />
            </SidePeekPane>
            <SidePeekPanel
              level={1}
              open={ticketId !== null}
              eyebrow={
                <span className="flex items-center gap-2 normal-case tracking-normal">
                  <Mono className="text-[11.5px]">#{ticketId}</Mono>
                  {t ? <span className="font-medium">{VIA[t.via].label}</span> : null}
                </span>
              }
              title={t?.subject ?? (ticket.error ? 'Ticket introuvable' : 'Chargement…')}
              subtitle={
                t ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusPill status={t.status} />
                    <span>
                      {t.requester.name ?? t.requester.email} · {t.organization.name}
                    </span>
                  </span>
                ) : (
                  ticket.error?.message
                )
              }
              onClose={() => open(null)}
              footer={
                detail ? <Composer detail={detail} meta={meta.data} onSent={onChanged} /> : null
              }
            >
              {ticket.error && !detail ? (
                <NotFound
                  compact
                  title={`Ticket #${ticketId} introuvable`}
                  description="Aucun ticket de ce numéro dans le centre d’aide de Jalon."
                  homeLabel="Revenir à la file"
                  onHome={() => open(null)}
                />
              ) : (
                <TicketBody
                  detail={detail}
                  meta={meta.data}
                  onOpen={(id) => open(id)}
                  onChanged={onChanged}
                />
              )}
            </SidePeekPanel>
          </SidePeek>
        ) : null}
      </AppShell>
      <Toaster />
    </TipProvider>
  );
}

/** On a phone, the sidebar is hidden: a select picks the view. */
function MobileViews({
  meta,
  view,
  onView,
}: {
  meta: Meta | undefined;
  view: ViewId;
  onView: (v: ViewId) => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-4 py-2 md:hidden">
      <ToolIcon tool={tool('support')} size={18} />
      <select
        aria-label="Vue"
        value={view}
        onChange={(e) => onView(e.target.value as ViewId)}
        className="h-8 flex-1 rounded-lg border border-border bg-card px-2 text-[13px]"
      >
        {meta?.views.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label} ({v.count})
          </option>
        ))}
      </select>
    </div>
  );
}

function SupportSidebar({
  meta,
  view,
  onView,
  onAwaiting,
}: {
  meta: Meta | undefined;
  view: ViewId;
  onView: (v: ViewId) => void;
  onAwaiting: () => void;
}) {
  const link = (v: ViewId) => ({
    href: `#${pathOf(v, null)}`,
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      onView(v);
    },
  });
  const views = meta?.views ?? [];
  const main = views.filter(
    (v) => v.id !== 'tous' && v.id !== 'resolus' && v.id !== 'satisfaction',
  );
  const rest = views.filter(
    (v) => v.id === 'tous' || v.id === 'resolus' || v.id === 'satisfaction',
  );
  const rated = (meta?.satisfaction.good ?? 0) + (meta?.satisfaction.bad ?? 0);
  return (
    <Sidebar className="max-md:hidden">
      <SidebarHeader>
        <ToolBrand toolId="support" workspace="Jalon · support.app" />
        <Button
          variant="secondary"
          size="sm"
          className="mt-4 w-full justify-start text-muted-foreground"
          onClick={onAwaiting}
        >
          <CircleDashed aria-hidden />
          {meta
            ? `${meta.awaitingReply} réponse${meta.awaitingReply > 1 ? 's' : ''} attendue${meta.awaitingReply > 1 ? 's' : ''}`
            : 'Chargement…'}
        </Button>
      </SidebarHeader>
      <SidebarNav>
        <SidebarSection title="Vues">
          {main.map((v) => (
            <SidebarItem
              key={v.id}
              icon={VIEW_ICONS[v.id]}
              label={v.label}
              active={view === v.id}
              count={v.count}
              countTone={v.id === 'nouveaux' && v.count > 0 ? 'agent' : 'neutral'}
              {...link(v.id)}
            />
          ))}
        </SidebarSection>
        <SidebarSection title="Archives">
          {rest.map((v) => (
            <SidebarItem
              key={v.id}
              icon={VIEW_ICONS[v.id]}
              label={v.label}
              active={view === v.id}
              count={v.count}
              {...link(v.id)}
            />
          ))}
        </SidebarSection>
        {meta ? (
          <SidebarSection title="Équipe">
            <ul className="space-y-1 px-2.5 text-[12.5px] text-secondary-foreground">
              {meta.groups.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{g.name}</span>
                  <span className="text-muted-foreground">
                    {plural(meta.agents.filter((a) => a.groupIds.includes(g.id)).length, 'agent')}
                  </span>
                </li>
              ))}
            </ul>
          </SidebarSection>
        ) : null}
      </SidebarNav>
      <SidebarFooter>
        {meta && rated > 0 ? (
          <div className="rounded-xl border border-border bg-card p-3 shadow-xs">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] font-medium text-muted-foreground">Satisfaction</span>
              <span className="font-display text-[20px] font-semibold tracking-tight">
                {formatPercent(meta.satisfaction.good / rated)}
              </span>
            </div>
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-danger-soft">
              <div
                className="bg-success"
                style={{ width: `${(meta.satisfaction.good / rated) * 100}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11.5px] text-muted-foreground">
              {meta.satisfaction.good} satisfaits, {meta.satisfaction.bad} insatisfaits sur {rated}{' '}
              notes
            </p>
          </div>
        ) : null}
        <ViewerCard name="Camille Martin" subtitle="Product Owner · siège agent" />
      </SidebarFooter>
    </Sidebar>
  );
}
