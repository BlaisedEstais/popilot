/**
 * Jalon, the startup's project management SaaS, as Camille (PO, administrator of the demo
 * organisation) sees it: the sidebar (home, planning, workload, time, reports, Jalon IA, the
 * projects, release notes, settings, administration), the incident banner of Gantt v2, the
 * « Votre avis » widget, and the page of the hash path.
 */
import {
  AppShell,
  Avatar,
  Kbd,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  NotFound,
  PlanBadge,
  Sidebar,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarNav,
  SidebarSection,
  Skeleton,
  TipProvider,
  Toaster,
  useBrowserBridge,
} from '@popilot/ui';
import {
  BarChart3,
  CalendarRange,
  Check,
  ChevronsUpDown,
  Clock3,
  Gauge,
  Home,
  Megaphone,
  Milestone,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { FeedbackWidget } from './components/FeedbackWidget.tsx';
import { IncidentBanner } from './components/IncidentBanner.tsx';
import { useApi } from './lib/api.ts';
import { PERSONAS, type Persona } from './lib/feedback.ts';
import { projectColor } from './lib/labels.ts';
import { linkProps, useHashPath } from './lib/router.ts';
import { useSessionUser } from './lib/session.ts';
import type { Bootstrap } from './lib/types.ts';
import { MobileNav } from './MobileNav.tsx';
import { AdminPage } from './pages/Admin.tsx';
import { AiPage } from './pages/Ai.tsx';
import { HomePage } from './pages/Home.tsx';
import { PortfolioPage } from './pages/Portfolio.tsx';
import { ProjectPage } from './pages/Project.tsx';
import { ReleasesPage } from './pages/Releases.tsx';
import { ReportsPage } from './pages/Reports.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { TimePage } from './pages/Time.tsx';
import { WorkloadPage } from './pages/Workload.tsx';

/** The app's data and its router, for every page. */
interface JalonContext {
  readonly data: Bootstrap;
  readonly reload: () => void;
  readonly path: string;
  readonly go: (path: string) => void;
  /** The customer signed in for the demo; null: Camille, the organisation's administrator. */
  readonly user: Persona | null;
  readonly signInAs: (key: string | null) => void;
}

const Ctx = createContext<JalonContext | null>(null);

export function useJalon(): JalonContext {
  const value = useContext(Ctx);
  if (!value) throw new Error('useJalon outside the app');
  return value;
}

/** Jalon's mark: the milestone glyph on its green, and the name. */
export function JalonLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative inline-flex size-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-pilot-400 to-pilot-700 text-white shadow-[0_1px_0_0_oklch(1_0_0/0.25)_inset,0_6px_14px_-6px_var(--color-pilot-600)]">
        <Milestone className="size-[18px]" strokeWidth={2.4} />
      </span>
      {compact ? null : (
        <span className="font-display text-[21px] font-semibold tracking-[-0.03em] text-foreground">
          Jalon
        </span>
      )}
    </span>
  );
}

const TITLES: [RegExp, string][] = [
  [/^\/projets\/\d+/, 'Projet'],
  [/^\/projets/, 'Accueil'],
  [/^\/planning/, 'Planning des projets'],
  [/^\/charge/, 'Charge'],
  [/^\/temps/, 'Temps passés'],
  [/^\/rapports/, 'Rapports'],
  [/^\/ia/, 'Jalon IA'],
  [/^\/nouveautes/, 'Nouveautés'],
  [/^\/reglages/, 'Réglages'],
  [/^\/admin/, 'Administration'],
];

function titleOf(path: string, data: Bootstrap | null): string {
  const project = /^\/projets\/(\d+)/.exec(path)?.[1];
  const name = project ? data?.projects.find((p) => p.id === project)?.name : undefined;
  const found = TITLES.find(([re]) => re.test(path))?.[1] ?? 'Jalon';
  return `${name ?? found} · Jalon`;
}

/**
 * The session's user, at the foot of the sidebar: Camille by default; the menu signs in as one of
 * the demo's customers (the « Votre avis » widget writes as that user).
 */
function SessionUser({ data }: { data: Bootstrap }) {
  const { user, signInAs } = useJalon();
  const me = data.members.find((m) => m.id === 'USR-002');
  const name = user?.name ?? me?.name ?? 'Camille Martin';
  const role = user ? `${user.role} · ${user.accountName}` : 'Administratrice';
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          data-testid="session-user"
          className="flex w-full items-center gap-2.5 rounded-xl px-1 py-1 text-left transition-colors hover:bg-accent"
        >
          <Avatar name={name} size="md" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-semibold text-foreground">{name}</span>
            <span className="block truncate text-[11.5px] text-muted-foreground">{role}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </MenuTrigger>
      <MenuContent align="start" side="top" className="w-72">
        <MenuLabel>Démo · se connecter en tant que</MenuLabel>
        <MenuItem onSelect={() => signInAs(null)}>
          <Avatar name={me?.name ?? 'Camille Martin'} size="sm" />
          <span className="min-w-0 flex-1 truncate">
            {me?.name ?? 'Camille Martin'}
            <span className="text-muted-foreground"> · Administratrice</span>
          </span>
          {user === null ? <Check /> : null}
        </MenuItem>
        <MenuSeparator />
        <MenuLabel>Clients de Jalon</MenuLabel>
        {PERSONAS.map((p) => (
          <MenuItem key={p.key} onSelect={() => signInAs(p.key)} className="h-auto py-1.5">
            <Avatar name={p.name} size="sm" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate">{p.name}</span>
              <span className="block truncate text-[11.5px] text-muted-foreground">
                {p.accountName}
              </span>
            </span>
            <PlanBadge plan={p.plan} />
            {user?.key === p.key ? <Check /> : null}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

function JalonSidebar({
  data,
  path,
  go,
}: {
  data: Bootstrap;
  path: string;
  go: (p: string) => void;
}) {
  const active = data.projects.filter((p) => p.status === 'active');
  const is = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
  return (
    <Sidebar>
      <SidebarHeader>
        <JalonLogo />
        <button
          type="button"
          className="mt-4 flex w-full items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-xs transition-colors hover:bg-accent"
        >
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-ink-900 font-display text-[12px] font-semibold text-white">
            BE
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-foreground">
              {data.organization.name.replace(' - ', ' · ')}
            </span>
            <span className="block truncate text-[11.5px] text-muted-foreground">
              Enterprise · {data.organization.seats} sièges
            </span>
          </span>
          <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
        </button>
        <div className="mt-3 flex h-9 items-center gap-2 rounded-lg bg-muted px-2.5 text-[13px] text-muted-foreground">
          <Search className="size-4" aria-hidden />
          <span className="flex-1">Rechercher une tâche</span>
          <Kbd>⌘K</Kbd>
        </div>
      </SidebarHeader>
      <SidebarNav>
        <SidebarSection>
          <SidebarItem
            icon={Home}
            label="Accueil"
            active={path === '/projets'}
            {...linkProps(go, '/projets')}
          />
          <SidebarItem
            icon={CalendarRange}
            label="Planning"
            active={is('/planning')}
            {...linkProps(go, '/planning')}
          />
          <SidebarItem
            icon={Gauge}
            label="Charge"
            active={is('/charge')}
            {...linkProps(go, '/charge')}
          />
          <SidebarItem
            icon={Clock3}
            label="Temps passés"
            active={is('/temps')}
            {...linkProps(go, '/temps')}
          />
          <SidebarItem
            icon={BarChart3}
            label="Rapports"
            active={is('/rapports')}
            {...linkProps(go, '/rapports')}
          />
          <SidebarItem
            icon={Sparkles}
            label={
              <span className="inline-flex items-center gap-1.5">
                Jalon IA
                <span className="rounded-md bg-violet-50 px-1.5 text-[10.5px] font-semibold leading-[18px] text-violet-700 ring-1 ring-violet-200 ring-inset">
                  bêta
                </span>
              </span>
            }
            active={is('/ia')}
            {...linkProps(go, '/ia')}
          />
        </SidebarSection>
        <SidebarSection title="Projets">
          {active.map((p) => (
            <li key={p.id}>
              <a
                {...linkProps(go, `/projets/${p.id}/${p.mainView}`)}
                aria-current={path.startsWith(`/projets/${p.id}`) ? 'page' : undefined}
                className={`group flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors ${
                  path.startsWith(`/projets/${p.id}`)
                    ? 'bg-sidebar-active font-medium text-foreground'
                    : 'text-sidebar-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-[4px]"
                  style={{ backgroundColor: projectColor(p.id) }}
                />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {p.blockedTasks > 0 ? (
                  <span className="size-1.5 rounded-full bg-danger" title="Une tâche bloquée" />
                ) : null}
              </a>
            </li>
          ))}
        </SidebarSection>
        <SidebarSection title="Organisation">
          <SidebarItem
            icon={Megaphone}
            label="Nouveautés"
            active={is('/nouveautes')}
            count={data.whatsNew.length}
            {...linkProps(go, '/nouveautes')}
          />
          <SidebarItem
            icon={Settings}
            label="Réglages"
            active={is('/reglages')}
            {...linkProps(go, '/reglages')}
          />
          <SidebarItem
            icon={ShieldCheck}
            label="Administration"
            active={is('/admin')}
            {...linkProps(go, '/admin/membres')}
          />
        </SidebarSection>
      </SidebarNav>
      <SidebarFooter>
        <SessionUser data={data} />
      </SidebarFooter>
    </Sidebar>
  );
}

function Loading() {
  return (
    <div className="grid h-full grid-cols-[248px_1fr]">
      <div className="space-y-3 border-r border-border bg-sidebar p-4">
        <JalonLogo />
        <Skeleton className="mt-4 h-12" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-8" />
        ))}
      </div>
      <div className="space-y-4 p-8">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-3 gap-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
    </div>
  );
}

/** A large planning's Gantt shows the banner itself, always (it is the incident's page). */
function showsOwnBanner(path: string, data: Bootstrap): boolean {
  const m = /^\/projets\/(\d+)(?:\/(\w+))?/.exec(path);
  const project = m ? data.projects.find((p) => p.id === m[1]) : undefined;
  if (!project || project.taskCount <= 1000) return false;
  return (m?.[2] ?? project.mainView) === 'gantt';
}

/**
 * The page of a path. Jalon's own addresses, plus the older ones its customers' feedback still
 * cites (`/parametres/integrations` is now Administration › Intégrations); anything else is
 * « Page introuvable ».
 */
function Page({ path }: { path: string }): ReactNode {
  const { go } = useJalon();
  const clean = path.split(/[?#]/)[0]?.replace(/(.)\/$/, '$1') ?? '';
  const project = /^\/projets\/(\d+)(?:\/(gantt|kanban|liste))?$/.exec(clean);
  if (project) return <ProjectPage projectId={project[1] as string} view={project[2] ?? null} />;
  const task = /^\/projets\/(\d+)\/gantt\/([\w-]+)$/.exec(clean);
  if (task)
    return <ProjectPage projectId={task[1] as string} view="gantt" taskId={task[2] ?? null} />;
  const is = (prefix: string) => clean === prefix || clean.startsWith(`${prefix}/`);
  if (clean === '/projets') return <HomePage />;
  if (clean === '/planning') return <PortfolioPage />;
  if (is('/charge')) return <WorkloadPage />;
  if (is('/temps')) return <TimePage />;
  if (is('/rapports')) return <ReportsPage />;
  if (is('/ia')) return <AiPage />;
  if (clean === '/nouveautes') return <ReleasesPage />;
  if (clean === '/reglages' || clean === '/parametres' || clean === '/parametres/notifications')
    return <SettingsPage />;
  if (is('/admin') || /^\/parametres\/(integrations|api)$/.test(clean)) return <AdminPage />;
  return (
    <NotFound
      path={path}
      description="Jalon n’a pas de page à cette adresse dans l’organisation de démo."
      homeLabel="Revenir aux projets"
      onHome={() => go('/projets')}
    />
  );
}

export function JalonApp() {
  const [path, go] = useHashPath('/projets');
  const { data, error, reload } = useApi<Bootstrap>('bootstrap');
  const [user, signInAs] = useSessionUser();
  useBrowserBridge(path, titleOf(path, data), go);
  const value = useMemo(
    () => (data ? { data, reload, path, go, user, signInAs } : null),
    [data, reload, path, go, user, signInAs],
  );
  if (error && !data)
    return (
      <div className="flex h-full items-center justify-center p-10 text-[14px] text-danger-ink">
        Jalon n’a pas pu charger l’organisation : {error}
      </div>
    );
  if (!value) return <Loading />;
  return (
    <Ctx.Provider value={value}>
      <TipProvider>
        <AppShell
          sidebar={
            <div className="hidden h-full md:block">
              <JalonSidebar data={value.data} path={path} go={go} />
            </div>
          }
        >
          <MobileNav
            brand={<JalonLogo />}
            sidebar={<JalonSidebar data={value.data} path={path} go={go} />}
            path={path}
          />
          {showsOwnBanner(path, value.data) ? null : (
            <IncidentBanner banner={value.data.statusBanner} />
          )}
          <div className="relative flex min-h-0 flex-1 flex-col">
            <Page path={path} />
          </div>
        </AppShell>
        <FeedbackWidget page={path} />
        <Toaster />
      </TipProvider>
    </Ctx.Provider>
  );
}
