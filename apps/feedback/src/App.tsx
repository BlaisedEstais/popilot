/**
 * Jalon's customer-feedback tool (`retours.app` in the fake browser), all-in-one: in-app comments,
 * NPS answers, form answers and public mentions. The sources, campaigns and forms in the sidebar;
 * the overview; a list with its filters, and a feedback open beside it (a third, two thirds, the
 * side peek of `@popilot/ui`). Routes (in the hash, as the fake browser sets them):
 *
 *   /jalon                               the overview
 *   /jalon/retours                       every source          …/<id> opens one (c-1088)
 *   /jalon/in-app, /jalon/reseaux        one source            …/<id>
 *   /jalon/nps, /jalon/nps/<campaign>    the NPS answers       …/<id>
 *   /jalon/formulaires[/<form>]          the form answers      …/<id>
 *   /jalon/commentaires/<id>, /jalon/mentions/<id>   the addresses POpilot cites (`sourceUrl`),
 *                                        shown as /jalon/in-app and /jalon/reseaux
 *   anything else                        « Page introuvable » (never a blank page)
 *
 * Live: the tool's channel says each change; what shows reloads, and what just arrived is marked
 * « Nouveau » with a toast.
 */
import {
  type LiveEvent,
  segments,
  useHashPath,
  useLive,
  useResource,
} from '@popilot/tool-kit/client';
import { ToolBrand, useFresh, ViewerCard } from '@popilot/tool-kit/react';
import {
  AppShell,
  Button,
  Mono,
  NotFound,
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
  toast,
  useBrowserBridge,
} from '@popilot/ui';
import {
  Archive,
  ArchiveRestore,
  ClipboardList,
  Gauge,
  Inbox,
  LayoutDashboard,
  type LucideIcon,
} from 'lucide-react';
import { type MouseEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  getItem,
  getItems,
  getMeta,
  getOverview,
  type ItemDetail,
  type Kind,
  type ListQuery,
  type Meta,
  patchStatus,
} from './api.ts';
import { authorName, Select, SOURCES, SourceBadge } from './bits.tsx';
import { FeedbackList, type ListFilters } from './FeedbackList.tsx';
import { Composer, ItemBody } from './ItemPanel.tsx';
import { Overview } from './Overview.tsx';

type Section = 'overview' | 'retours' | 'in-app' | 'nps' | 'formulaires' | 'reseaux';

const SECTION_KIND: Record<Section, Kind | null> = {
  overview: null,
  retours: null,
  'in-app': 'comment',
  nps: 'nps',
  formulaires: 'form',
  reseaux: 'mention',
};

const ITEM_ID = /^(c-\d{4}|nps-\d{4}|rep-\d{3}|men-\d{3})$/;

interface Place {
  section: Section;
  campaign: string | null;
  form: string | null;
  itemId: string | null;
  /** The list's path, without the open feedback. */
  listPath: string;
  /** False for an address this tool does not have. */
  known: boolean;
}

/** Other names of a list, in the addresses other tools write (`sourceUrl` of POpilot). */
const SECTION_ALIASES: Record<string, Section> = { commentaires: 'in-app', mentions: 'reseaux' };

function parse(path: string): Place {
  const parts = segments(path);
  let itemId: string | null = null;
  if (parts.length > 1 && ITEM_ID.test(parts.at(-1) ?? '')) itemId = parts.pop() ?? null;
  const raw = parts[1] ?? 'overview';
  const asked = SECTION_ALIASES[raw] ?? raw;
  let known = parts[0] === 'jalon' && asked in SECTION_KIND && parts.length <= 3;
  let section = (known ? asked : 'overview') as Section;
  if (section === 'overview' && itemId) section = 'retours';
  const sub = parts[2] ?? null;
  const campaign = section === 'nps' && sub?.startsWith('NPS-') ? sub : null;
  const form = section === 'formulaires' && sub?.startsWith('FRM-') ? sub : null;
  if (sub !== null && campaign === null && form === null) known = false;
  const listPath =
    section === 'overview'
      ? '/jalon'
      : `/jalon/${section}${campaign ? `/${campaign}` : ''}${form ? `/${form}` : ''}`;
  return { section, campaign, form, itemId: known ? itemId : null, listPath, known };
}

const DESCRIPTIONS: Record<Exclude<Section, 'overview'>, string> = {
  retours: 'toutes sources',
  'in-app': 'bouton « Votre avis » de l’appli web et mobile',
  nps: 'enquêtes NPS envoyées chaque mois',
  formulaires: 'formulaires de l’appli (idées, résiliation, nouveau Gantt)',
  reseaux: 'réseaux sociaux, forum et sites d’avis',
};

function titleOf(place: Place, meta: Meta | undefined): string {
  if (place.campaign) return meta?.campaigns.find((c) => c.id === place.campaign)?.name ?? 'NPS';
  if (place.form) return meta?.forms.find((f) => f.id === place.form)?.name ?? 'Formulaire';
  switch (place.section) {
    case 'retours':
    case 'overview':
      return 'Tous les retours';
    case 'in-app':
      return 'Commentaires in-app';
    case 'nps':
      return 'Réponses NPS';
    case 'formulaires':
      return 'Formulaires';
    case 'reseaux':
      return 'Réseaux et avis';
  }
}

const NO_FILTERS: ListFilters = { kind: null, tone: null, status: 'active', account: '', q: '' };

export function App() {
  const [path, navigate] = useHashPath('/jalon');
  const place = parse(path);
  const [filters, setFilters] = useState<ListFilters>(NO_FILTERS);
  const [detail, setDetail] = useState<ItemDetail | undefined>(undefined);
  const { fresh, mark, seen } = useFresh();

  const query: ListQuery = {
    source: SECTION_KIND[place.section] ?? filters.kind ?? undefined,
    campaign: place.campaign ?? undefined,
    form: place.form ?? undefined,
    score: filters.tone ?? undefined,
    status: filters.status,
    account: filters.account || undefined,
    q: filters.q || undefined,
  };
  const queryKey = JSON.stringify(query);
  const meta = useResource(getMeta, []);
  const overview = useResource(
    () => (place.section === 'overview' ? getOverview() : Promise.resolve(undefined)),
    [place.section],
  );
  const list = useResource(
    () => (place.section === 'overview' ? Promise.resolve(undefined) : getItems(query)),
    [place.section, queryKey],
  );
  const item = useResource(
    () => (place.itemId ? getItem(place.itemId) : Promise.resolve(undefined)),
    [place.itemId],
  );
  // The feedback of the address, never the one shown before it (a 404 keeps the last data).
  const shown =
    item.data && !item.error && item.data.summary.id === place.itemId ? item.data : undefined;
  useEffect(() => setDetail(shown), [shown]);
  useEffect(() => {
    if (place.itemId) seen(place.itemId);
  }, [place.itemId, seen]);

  const title =
    detail && place.itemId
      ? `${SOURCES[detail.kind].label} · ${detail.summary.account?.name ?? authorName(detail.summary)}`
      : place.section === 'overview'
        ? 'Retours clients · Jalon'
        : `${titleOf(place, meta.data)} · Retours clients`;
  useBrowserBridge(path, title, navigate);

  const open = useCallback(
    (id: string | null) => {
      const base = place.section === 'overview' ? '/jalon/retours' : place.listPath;
      navigate(id ? `${base}/${id}` : base);
    },
    [navigate, place.section, place.listPath],
  );

  const onEvent = useCallback(
    (event: LiveEvent) => {
      if (event.type !== 'change') return;
      const { change } = event;
      meta.reload();
      overview.reload();
      list.reload();
      if (change.id === place.itemId) item.reload();
      // Nothing is created from this page: every new feedback comes from outside (a customer, the
      // widget of Jalon, a live test), so each one is flagged.
      if (change.op === 'created') {
        mark(change.id);
        toast(change.summary.split(' · ')[0] ?? 'Nouveau retour', {
          description: change.summary.split(' · ').slice(1).join(' · '),
          action: { label: 'Ouvrir', onClick: () => navigate(`/jalon/retours/${change.id}`) },
        });
      }
    },
    [meta, overview, list, item, place.itemId, mark, navigate],
  );
  const live = useLive(import.meta.env.BASE_URL, onEvent);

  const onChanged = (d: ItemDetail) => {
    setDetail(d);
    list.reload();
    meta.reload();
  };

  const toggleArchive = async () => {
    if (!detail) return;
    const next = detail.status === 'archived' ? 'read' : 'archived';
    try {
      onChanged(await patchStatus(detail.summary.id, next));
      toast.success(next === 'archived' ? 'Retour archivé' : 'Retour sorti des archives');
    } catch (e) {
      toast.error('Rien n’a changé', { description: e instanceof Error ? e.message : '' });
    }
  };

  const go = (p: string) => {
    setFilters((f) => ({ ...f, kind: null }));
    navigate(p);
  };
  const clock = list.data?.clock ?? meta.data?.clock ?? '2026-11-27T10:58:30+01:00';
  const s = detail?.summary;
  return (
    <TipProvider>
      <AppShell
        className="max-md:grid-cols-[minmax(0,1fr)]"
        sidebar={<FeedbackSidebar meta={meta.data} place={place} go={go} />}
      >
        <MobileBar meta={meta.data} place={place} go={go} />
        {!place.known ? (
          <NotFound
            path={path}
            description="Retours clients n’a pas de page à cette adresse."
            homeLabel="Revenir à la vue d’ensemble"
            onHome={() => go('/jalon')}
          />
        ) : place.section === 'overview' ? (
          <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
            <Overview data={overview.data} live={live} onOpen={(id) => open(id)} onList={go} />
          </div>
        ) : (
          <SidePeek depth={place.itemId ? 1 : 0} onEscape={() => open(null)}>
            <SidePeekPane>
              <FeedbackList
                title={titleOf(place, meta.data)}
                description={DESCRIPTIONS[place.section]}
                sourceLocked={SECTION_KIND[place.section] !== null}
                meta={meta.data}
                items={list.data?.items}
                loading={list.loading}
                clock={clock}
                filters={filters}
                onFilters={setFilters}
                selectedId={place.itemId}
                onOpen={(id) => open(id)}
                fresh={fresh}
                live={live}
              />
            </SidePeekPane>
            <SidePeekPanel
              level={1}
              open={place.itemId !== null}
              eyebrow={
                <span className="flex items-center gap-2 normal-case tracking-normal">
                  {detail ? <SourceBadge kind={detail.kind} /> : null}
                  <Mono className="text-[11.5px]">{place.itemId}</Mono>
                </span>
              }
              title={
                s
                  ? (s.title ?? s.account?.name ?? authorName(s))
                  : item.error
                    ? 'Retour introuvable'
                    : 'Chargement…'
              }
              subtitle={
                s ? (
                  <span>
                    {authorName(s)} · {s.where}
                  </span>
                ) : (
                  item.error?.message
                )
              }
              actions={
                detail ? (
                  <Button variant="ghost" size="sm" onClick={() => void toggleArchive()}>
                    {detail.status === 'archived' ? (
                      <ArchiveRestore aria-hidden />
                    ) : (
                      <Archive aria-hidden />
                    )}
                    {detail.status === 'archived' ? 'Désarchiver' : 'Archiver'}
                  </Button>
                ) : null
              }
              onClose={() => open(null)}
              footer={detail ? <Composer detail={detail} onSent={onChanged} /> : null}
            >
              {item.error && !detail ? (
                <NotFound
                  compact
                  title={`Retour ${place.itemId} introuvable`}
                  description="Aucun retour de ce numéro dans Retours clients."
                  homeLabel="Revenir à la liste"
                  onHome={() => open(null)}
                />
              ) : (
                <ItemBody detail={detail} />
              )}
            </SidePeekPanel>
          </SidePeek>
        )}
      </AppShell>
      <Toaster />
    </TipProvider>
  );
}

/** The sidebar's short names of the campaigns and forms. */
const SHORT: Record<string, string> = {
  'FRM-IDEE': 'Proposer une idée',
  'FRM-RESILIATION': 'Résiliation',
  'FRM-GANTT-V2': 'Avis sur le nouveau Gantt',
};

function shortName(id: string, name: string): string {
  return SHORT[id] ?? name.replace(/^Enquête /, '');
}

function Label({ text, dot }: { text: string; dot: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate">{text}</span>
      {dot ? <span title="À lire" className="size-1.5 shrink-0 rounded-full bg-info" /> : null}
    </span>
  );
}

function FeedbackSidebar({
  meta,
  place,
  go,
}: {
  meta: Meta | undefined;
  place: Place;
  go: (path: string) => void;
}) {
  const link = (p: string) => ({
    href: `#${p}`,
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      go(p);
    },
  });
  const isList = (section: Section) =>
    place.section === section && place.campaign === null && place.form === null;
  const item = (section: Section, icon: LucideIcon, text: string, kind: Kind | 'all') => {
    const c = meta?.counts[kind];
    return (
      <SidebarItem
        key={section}
        icon={icon}
        label={<Label text={text} dot={(c?.new ?? 0) > 0} />}
        active={isList(section)}
        count={c?.total}
        {...link(`/jalon/${section}`)}
      />
    );
  };
  return (
    <Sidebar className="max-md:hidden">
      <SidebarHeader>
        <ToolBrand toolId="feedback" product="Retours clients" workspace="Jalon · retours.app" />
      </SidebarHeader>
      <SidebarNav>
        <SidebarSection>
          <SidebarItem
            icon={LayoutDashboard}
            label="Vue d’ensemble"
            active={place.section === 'overview'}
            {...link('/jalon')}
          />
          {item('retours', Inbox, 'Tous les retours', 'all')}
        </SidebarSection>
        <SidebarSection title="Sources">
          {item('in-app', SOURCES.comment.icon, 'In-app', 'comment')}
          {item('nps', SOURCES.nps.icon, 'NPS', 'nps')}
          {item('formulaires', SOURCES.form.icon, 'Formulaires', 'form')}
          {item('reseaux', SOURCES.mention.icon, 'Réseaux et avis', 'mention')}
        </SidebarSection>
        {meta ? (
          <SidebarSection title="Campagnes NPS">
            {[...meta.campaigns].reverse().map((c) => (
              <SidebarItem
                key={c.id}
                icon={Gauge}
                label={<Label text={shortName(c.id, c.name)} dot={c.new > 0} />}
                active={place.campaign === c.id}
                count={c.total}
                {...link(`/jalon/nps/${c.id}`)}
              />
            ))}
          </SidebarSection>
        ) : null}
        {meta ? (
          <SidebarSection title="Formulaires">
            {meta.forms.map((f) => (
              <SidebarItem
                key={f.id}
                icon={ClipboardList}
                label={<Label text={shortName(f.id, f.name)} dot={f.new > 0} />}
                active={place.form === f.id}
                count={f.total}
                {...link(`/jalon/formulaires/${f.id}`)}
              />
            ))}
          </SidebarSection>
        ) : null}
      </SidebarNav>
      <SidebarFooter>
        <ViewerCard name="Camille Martin" subtitle="Product Owner" />
      </SidebarFooter>
    </Sidebar>
  );
}

/** Under 768 px the sidebar steps aside: the brand and a menu of the sections. */
function MobileBar({
  meta,
  place,
  go,
}: {
  meta: Meta | undefined;
  place: Place;
  go: (path: string) => void;
}): ReactNode {
  const value = place.listPath;
  return (
    <div className="flex items-center gap-3 border-b border-border bg-sidebar px-4 py-2.5 md:hidden">
      <ToolBrand toolId="feedback" product="Retours clients" workspace="Jalon" />
      <Select
        value={value}
        onChange={(e) => go(e.target.value)}
        aria-label="Section"
        className="ml-auto max-w-[170px]"
      >
        <option value="/jalon">Vue d’ensemble</option>
        <option value="/jalon/retours">Tous les retours</option>
        <option value="/jalon/in-app">Commentaires in-app</option>
        <option value="/jalon/nps">NPS</option>
        <option value="/jalon/formulaires">Formulaires</option>
        <option value="/jalon/reseaux">Réseaux et avis</option>
        {meta?.campaigns.map((c) => (
          <option key={c.id} value={`/jalon/nps/${c.id}`}>
            {c.name}
          </option>
        ))}
        {meta?.forms.map((f) => (
          <option key={f.id} value={`/jalon/formulaires/${f.id}`}>
            {f.name}
          </option>
        ))}
      </Select>
    </div>
  );
}
