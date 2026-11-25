/**
 * POpilot's app: its sidebar (Pilotage, with « À valider », the PO's own work, set apart; then the
 * three blocks of the subject in one section; Réglages pinned at the bottom with the autopilot's
 * card), its screens, the live channel, and its place in the fake browser (`useBrowserBridge`: the
 * address bar and the tab's title follow the page). The path lives in the hash. The sidebar folds
 * to its icons in one click, and by itself while a side panel is open (Blaise, 25/11).
 */
import {
  AppShell,
  Avatar,
  BudgetMeter,
  cn,
  formatTime,
  Logo,
  LogoMark,
  NotFound,
  Sidebar,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarNav,
  SidebarSection,
  SidebarToggle,
  TipProvider,
  Toaster,
  tool,
  useBrowserBridge,
  useSidebarFold,
} from '@popilot/ui';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  ChevronsUpDown,
  Coins,
  Gauge,
  Inbox,
  ListChecks,
  Menu,
  MessageSquareText,
  Scale,
  Settings,
  SquareKanban,
  X,
} from 'lucide-react';
import { type MouseEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import { keys, useApi } from './api.ts';
import { LiveProvider, useDashboard, useLive } from './live.tsx';
import { NavContext } from './nav.ts';
import { segments, useHashPath } from './router.ts';
import { AValider } from './screens/AValider.tsx';
import { Copilote } from './screens/Copilote.tsx';
import { Couts } from './screens/Couts.tsx';
import { Dashboard } from './screens/Dashboard.tsx';
import { Demandes } from './screens/Demandes.tsx';
import { NouveauxRetours } from './screens/NouveauxRetours.tsx';
import { Priorisation } from './screens/Priorisation.tsx';
import { Reglages } from './screens/Reglages.tsx';
import { TicketPage, Tickets } from './screens/Tickets.tsx';

const TITLES: Record<string, string> = {
  'tableau-de-bord': 'Tableau de bord',
  'a-valider': 'À valider',
  'nouveaux-retours': 'Nouveaux retours',
  demandes: 'Demandes',
  priorisation: 'Priorisation',
  tickets: 'Tickets',
  copilote: 'Copilote',
  reglages: 'Réglages',
  couts: 'Coûts',
};

function titleOf(path: string): string {
  const [first, second] = segments(path);
  const base =
    first === 'demandes' && second === 'groupes' ? 'Groupes' : (TITLES[first ?? ''] ?? 'POpilot');
  const sub = first === 'tickets' && second ? `${second} · ` : '';
  return `${sub}${base} · POpilot`;
}

function useCounts() {
  const api = useApi();
  const dashboard = useDashboard();
  const arrivals = useQuery({ queryKey: keys.arrivals, queryFn: () => api.arrivals() });
  const requests = useQuery({ queryKey: keys.requests, queryFn: () => api.requests() });
  const tickets = useQuery({ queryKey: keys.tickets, queryFn: () => api.tickets() });
  return {
    review: dashboard.data?.review.pending,
    arrivals: arrivals.data?.items.filter((a) => a.isNew).length,
    requests: requests.data?.items.length,
    tickets: tickets.data?.items.length,
  };
}

interface NavItem {
  path: string;
  label: string;
  icon: typeof Gauge;
  count?: number;
  agent?: boolean;
  live?: boolean;
  /** A word under the label: the block of the subject, or « Votre travail ». */
  hint?: string;
  /** The PO's own work, set apart. */
  emphasis?: boolean;
}

/**
 * The navigation (Blaise, 25/11): Pilotage first, where « À valider » is the PO's work (the rest
 * is for information: the agent keeps it up to date); then the three blocks of the subject in one
 * section, each page saying its block (Comprendre, Arbitrer, Formaliser: the subject names them).
 * « Groupes » is a view of « Demandes »; Réglages is pinned at the bottom.
 */
function navOf(counts: ReturnType<typeof useCounts>): { section: string; items: NavItem[] }[] {
  return [
    {
      section: 'Pilotage',
      items: [
        { path: '/tableau-de-bord', label: 'Tableau de bord', icon: Gauge, live: true },
        {
          path: '/a-valider',
          label: 'À valider',
          icon: ListChecks,
          count: counts.review,
          agent: true,
          hint: 'Votre travail',
          emphasis: true,
        },
        {
          path: '/nouveaux-retours',
          label: 'Nouveaux retours',
          icon: Inbox,
          count: counts.arrivals,
        },
        { path: '/copilote', label: 'Copilote', icon: Bot },
        { path: '/couts', label: 'Coûts', icon: Coins },
      ],
    },
    {
      section: 'Comprendre · Arbitrer · Formaliser',
      items: [
        {
          path: '/demandes',
          label: 'Demandes',
          icon: MessageSquareText,
          count: counts.requests,
          hint: 'Comprendre',
        },
        { path: '/priorisation', label: 'Priorisation', icon: Scale, hint: 'Arbitrer' },
        {
          path: '/tickets',
          label: 'Tickets',
          icon: SquareKanban,
          count: counts.tickets,
          hint: 'Formaliser',
        },
      ],
    },
  ];
}

function isActive(itemPath: string, path: string): boolean {
  return segments(itemPath)[0] === segments(path)[0];
}

/**
 * The sidebar on a short screen (25/11: at 1440 × 900, « Copilote » was half hidden by the
 * autopilot's card; at 1280 × 720, « Priorisation » and « Tickets » too). The heights are the
 * frame's (the fake browser's bar takes 86 px): under 940 px the card keeps one line and the PO's
 * line goes; under 800 px the product's card goes and the entries tighten. Lower still, the
 * navigation scrolls on its own. Since Blaise's feedback (25/11) there are two sections instead
 * of five, and Réglages sits in the footer.
 */
const SHORT_ITEM = '[@media(max-height:800px)]:h-8';

function AutopilotCard({ collapsed = false }: { collapsed?: boolean }) {
  const dashboard = useDashboard();
  const { channel } = useLive();
  const d = dashboard.data;
  const test = d?.liveTest;
  const running = test && (test.state === 'running' || test.state === 'consolidating');
  const status =
    channel !== 'open'
      ? 'Connexion au temps réel…'
      : running
        ? `Test en direct : ${test.processed} sur ${test.size} lus`
        : !d
          ? 'Temps réel branché ; le tableau de bord attend son API.'
          : d.triggers.perItem
            ? 'Chaque retour est lu à son arrivée.'
            : 'Lecture groupée seulement.';
  const next = d?.triggers.nextScheduledAt
    ? ` Prochaine passe groupée lundi à ${formatTime(d.triggers.nextScheduledAt)}.`
    : '';
  const dot = (
    <span
      className={cn(
        'size-2 shrink-0 rounded-full',
        channel === 'open'
          ? 'animate-live-dot bg-[#3ddc97] text-[#3ddc97]'
          : 'bg-amber-400 text-amber-400',
      )}
    />
  );
  if (collapsed)
    return (
      <div
        className="mx-auto flex size-10 items-center justify-center rounded-xl bg-ink-950 shadow-card"
        title={`Pilote automatique · ${running ? 'En vol' : 'Actif'} · ${status}`}
        data-testid="autopilot-folded"
      >
        {dot}
      </div>
    );
  return (
    <div className="relative overflow-hidden rounded-xl bg-ink-950 p-3 text-white shadow-card">
      <div
        aria-hidden
        className="absolute -top-10 -right-8 size-28 rounded-full bg-pilot-500/35 blur-2xl"
      />
      <div className="relative flex items-center gap-2">
        {dot}
        <span className="text-[12.5px] font-semibold">Pilote automatique</span>
        <span className="ml-auto rounded-md bg-white/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-white/85">
          {running ? 'En vol' : 'Actif'}
        </span>
      </div>
      <p
        className="relative mt-1.5 text-[11.5px] leading-snug text-white/65 [@media(max-height:940px)]:hidden"
        data-testid="autopilot"
      >
        {status}
        {running ? '' : next}
      </p>
      {d ? (
        <BudgetMeter
          spent={d.costs.dayUsd}
          limit={d.costs.dayCapUsd}
          className="relative mt-2.5 [@media(max-height:940px)]:hidden [&_.text-muted-foreground]:text-white/55"
        />
      ) : null}
    </div>
  );
}

function PopilotSidebar({
  path,
  go,
  className,
  onNavigate,
  collapsed = false,
  onToggle,
}: {
  path: string;
  go: (p: string) => void;
  className?: string;
  onNavigate?: () => void;
  collapsed?: boolean;
  /** Folds or unfolds the sidebar (none on a phone, where it comes over the page). */
  onToggle?: () => void;
}) {
  const counts = useCounts();
  const nav = useMemo(() => navOf(counts), [counts]);
  const jalon = tool('jalon');
  const JalonIcon = jalon.icon;
  const link = (p: string) => ({
    href: `#${p}`,
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      go(p);
      onNavigate?.();
    },
  });
  return (
    <Sidebar className={className} collapsed={collapsed}>
      <SidebarHeader className={cn(collapsed && 'px-3')}>
        <div className={cn('flex items-center gap-2', collapsed && 'flex-col')}>
          {collapsed ? <LogoMark size={30} /> : <Logo size="md" />}
          {onToggle ? (
            <SidebarToggle
              collapsed={collapsed}
              onToggle={onToggle}
              className={cn(!collapsed && 'ml-auto')}
            />
          ) : null}
        </div>
        {collapsed ? null : (
          <div className="mt-4 flex w-full items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-xs [@media(max-height:800px)]:hidden">
            <span
              className="inline-flex size-7 items-center justify-center rounded-lg"
              style={{ backgroundColor: jalon.color, color: jalon.glyph }}
            >
              <JalonIcon className="size-4" strokeWidth={2.25} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-foreground">
                Jalon
              </span>
              {/* The same words as the Back-office and Analytics (vague 3, 🔥 4): the 53 accounts
                  it follows (52 active, 1 deleted) out of Jalon's whole base. */}
              <span className="block text-[11.5px] leading-snug text-muted-foreground">
                Produit · 53 comptes suivis sur 1 060
              </span>
            </span>
            <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
          </div>
        )}
      </SidebarHeader>
      <SidebarNav className="[@media(max-height:800px)]:space-y-2.5">
        {nav.map((group) => (
          <SidebarSection
            key={group.section}
            // In plain case: « Comprendre · Arbitrer · Formaliser » holds on one line.
            title={
              <span className="text-[11.5px] font-semibold tracking-normal normal-case">
                {group.section}
              </span>
            }
          >
            {group.items.map((item) => (
              <SidebarItem
                key={item.path}
                icon={item.icon}
                label={item.label}
                hint={item.hint}
                emphasis={item.emphasis}
                active={isActive(item.path, path)}
                count={item.count || undefined}
                countTone={item.agent ? 'agent' : 'neutral'}
                live={item.live}
                className={item.hint ? undefined : SHORT_ITEM}
                data-testid={item.emphasis ? 'nav-a-valider' : undefined}
                {...link(item.path)}
              />
            ))}
          </SidebarSection>
        ))}
      </SidebarNav>
      <SidebarFooter className={cn(collapsed && 'px-3')}>
        <ul>
          <SidebarItem
            icon={Settings}
            label="Réglages"
            active={isActive('/reglages', path)}
            className={SHORT_ITEM}
            {...link('/reglages')}
          />
        </ul>
        <AutopilotCard collapsed={collapsed} />
        {collapsed ? null : (
          <div className="flex items-center gap-2.5 px-1 [@media(max-height:940px)]:hidden">
            <Avatar name="Camille Martin" size="md" />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[13px] font-semibold text-foreground">
                Camille Martin
              </div>
              <div className="truncate text-[11.5px] text-muted-foreground">Product Owner</div>
            </div>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

/** A side panel is open beside a list (one level or two): the sidebar folds by itself. */
function hasSidePanel(path: string): boolean {
  const [first, second, third] = segments(path);
  switch (first) {
    case 'a-valider':
    case 'nouveaux-retours':
    case 'priorisation':
      return Boolean(second);
    case 'demandes':
      return second === 'groupes' ? Boolean(third) : Boolean(second);
    default:
      return false;
  }
}

/** On a phone: the brand and a menu button; the sidebar comes over the page. */
function MobileBar({ onMenu }: { onMenu: () => void }) {
  return (
    <div className="flex items-center gap-3 border-b border-border bg-sidebar px-4 py-2.5 md:hidden">
      <Logo size="sm" />
      <button
        type="button"
        onClick={onMenu}
        className="ml-auto inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-foreground"
        aria-label="Ouvrir le menu"
      >
        <Menu className="size-4.5" />
      </button>
    </div>
  );
}

function Screen({ path, go }: { path: string; go: (p: string) => void }): ReactNode {
  const [first, second, third] = segments(path);
  switch (first) {
    case 'a-valider':
      return <AValider groupId={second} itemId={third} />;
    case 'nouveaux-retours':
      return <NouveauxRetours selected={second} />;
    case 'demandes':
      // Two views of one page (Blaise, 25/11): the requests, and their groups (`/demandes/groupes`).
      return second === 'groupes' ? (
        <Demandes view="groupes" selected={third} path={path} />
      ) : (
        <Demandes view="demandes" selected={second} path={path} />
      );
    case 'priorisation':
      return <Priorisation selected={second} path={path} />;
    case 'tickets':
      return second ? <TicketPage id={second} /> : <Tickets path={path} />;
    case 'copilote':
      return <Copilote />;
    case 'reglages':
      return <Reglages />;
    case 'couts':
      return <Couts />;
    case 'tableau-de-bord':
    case undefined:
      return <Dashboard go={go} />;
    default:
      return (
        <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
          <NotFound
            path={path}
            description="POpilot n’a pas d’écran à cette adresse."
            homeLabel="Revenir au tableau de bord"
            onHome={() => go('/tableau-de-bord')}
          />
        </div>
      );
  }
}

export function App() {
  const [path, go, redirected] = useHashPath('/tableau-de-bord');
  const [menu, setMenu] = useState(false);
  const fold = useSidebarFold(hasSidePanel(path));
  useBrowserBridge(path, titleOf(path), go, redirected);
  useEffect(() => {
    document.title = titleOf(path);
  }, [path]);
  const nav = useMemo(() => ({ path, go }), [path, go]);
  return (
    <NavContext.Provider value={nav}>
      <LiveProvider>
        <TipProvider>
          <AppShell
            className="max-md:grid-cols-[minmax(0,1fr)]"
            sidebar={
              <PopilotSidebar
                path={path}
                go={go}
                className="hidden md:flex"
                collapsed={fold.collapsed}
                onToggle={fold.toggle}
              />
            }
          >
            <MobileBar onMenu={() => setMenu(true)} />
            <Screen path={path} go={go} />
          </AppShell>
          {menu ? (
            <div className="fixed inset-0 z-50 flex md:hidden">
              <PopilotSidebar
                path={path}
                go={go}
                className="h-full shadow-pop"
                onNavigate={() => setMenu(false)}
              />
              <button
                type="button"
                className="flex-1 bg-ink-950/40"
                aria-label="Fermer le menu"
                onClick={() => setMenu(false)}
              >
                <X className="mt-4 ml-auto mr-4 size-6 text-white" />
              </button>
            </div>
          ) : null}
          {/* Above the action bar of the side panels (« Valider », « Refusé · Reprendre »): a
              toast once covered « Reprendre » for twelve seconds after a refusal (25/11). With a
              side panel open, on the left, over the list, beside the sidebar: the two toasts of a
              refusal hid the bottom of the element's panel (25/11, micro-corrections). */}
          <Toaster
            bottom={104}
            position={hasSidePanel(path) ? 'bottom-left' : 'bottom-right'}
            left={hasSidePanel(path) ? (fold.collapsed ? 64 : 248) + 16 : 20}
          />
        </TipProvider>
      </LiveProvider>
    </NavContext.Provider>
  );
}
