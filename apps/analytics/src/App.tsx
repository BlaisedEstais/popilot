/**
 * Jalon's product analytics (analytics.app): who uses which feature, week after week; the product
 * metrics; the funnels; a simple retention; one account's usage. Read only, on the whole base.
 */
import {
  AppShell,
  NotFound,
  Sidebar,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarNav,
  SidebarSection,
  TipProvider,
  Toaster,
  useBrowserBridge,
} from '@popilot/ui';
import {
  Activity,
  ChartColumn,
  ChevronsUpDown,
  Filter,
  Gauge,
  LayoutDashboard,
  Repeat,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { linkProps, useHashPath } from './lib/router.ts';
import { MobileNav } from './MobileNav.tsx';
import { AccountsPage } from './pages/Accounts.tsx';
import { FeaturePage } from './pages/Feature.tsx';
import { FunnelsPage } from './pages/Funnels.tsx';
import { MetricsPage } from './pages/Metrics.tsx';
import { OverviewPage } from './pages/Overview.tsx';
import { RetentionPage } from './pages/Retention.tsx';
import { UsagePage } from './pages/Usage.tsx';

const NAV = [
  { path: '/jalon/apercu', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { path: '/jalon/usage', label: 'Usage par fonction', icon: Activity },
  { path: '/jalon/indicateurs', label: 'Indicateurs', icon: Gauge },
  { path: '/jalon/entonnoirs', label: 'Entonnoirs', icon: Filter },
  { path: '/jalon/retention', label: 'Rétention', icon: Repeat },
  { path: '/jalon/comptes', label: 'Comptes', icon: Users },
];

function titleOf(path: string): string {
  const found = NAV.find((n) => path === n.path || path.startsWith(`${n.path}/`));
  return `${found?.label ?? 'Analytics'} · Analytics`;
}

function Page({ path, go }: { path: string; go: (p: string) => void }): ReactNode {
  const clean = path.split(/[?#]/)[0]?.replace(/\/$/, '') ?? '';
  const feature = /^\/jalon\/usage\/([a-z0-9-]+)$/.exec(clean)?.[1];
  if (feature) return <FeaturePage featureKey={feature} go={go} />;
  if (clean === '/jalon/apercu') return <OverviewPage go={go} />;
  if (clean === '/jalon/indicateurs') return <MetricsPage />;
  if (clean === '/jalon/entonnoirs') return <FunnelsPage />;
  if (clean === '/jalon/retention') return <RetentionPage />;
  if (/^\/jalon\/comptes(\/[^/]+)?$/.test(clean)) return <AccountsPage path={clean} go={go} />;
  if (clean === '/jalon/usage' || clean === '/jalon' || clean === '') return <UsagePage go={go} />;
  return (
    <NotFound
      path={path}
      description="L’outil d’analytics n’a pas de page à cette adresse."
      homeLabel="Revenir à l’usage par fonction"
      onHome={() => go('/jalon/usage')}
    />
  );
}

export function AnalyticsApp() {
  const [path, go] = useHashPath('/jalon/usage');
  useBrowserBridge(path, titleOf(path), go);
  const brand = (
    <span className="inline-flex items-center gap-2.5">
      <span className="inline-flex size-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-pilot-300 to-pilot-500 text-ink-950 shadow-xs">
        <ChartColumn className="size-[18px]" strokeWidth={2.4} />
      </span>
      <span className="font-display text-[20px] font-semibold tracking-[-0.03em]">Analytics</span>
    </span>
  );
  const sidebar = (
    <Sidebar>
      <SidebarHeader>
        <span className="inline-flex items-center gap-2.5">
          <span className="inline-flex size-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-pilot-300 to-pilot-500 text-ink-950 shadow-xs">
            <ChartColumn className="size-[18px]" strokeWidth={2.4} />
          </span>
          <span className="font-display text-[20px] font-semibold tracking-[-0.03em]">
            Analytics
          </span>
        </span>
        <button
          type="button"
          className="mt-4 flex w-full items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-xs hover:bg-accent"
        >
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-[#1baf7a] text-[12px] font-semibold text-white">
            J
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">Jalon · production</span>
            <span className="block truncate text-[11.5px] text-muted-foreground">
              toute la base · 1 060 comptes
            </span>
          </span>
          <ChevronsUpDown className="size-4 text-muted-foreground" />
        </button>
      </SidebarHeader>
      <SidebarNav>
        <SidebarSection title="Produit">
          {NAV.map((n) => (
            <SidebarItem
              key={n.path}
              icon={n.icon}
              label={n.label}
              active={path === n.path || path.startsWith(`${n.path}/`)}
              {...linkProps(go, n.path)}
            />
          ))}
        </SidebarSection>
      </SidebarNav>
      <SidebarFooter>
        <p className="px-1 text-[11.5px] leading-snug text-muted-foreground">
          Données au vendredi 27/11 à 9 h. La semaine en cours est partielle.
        </p>
      </SidebarFooter>
    </Sidebar>
  );
  return (
    <TipProvider>
      <AppShell sidebar={<div className="hidden h-full md:block">{sidebar}</div>}>
        <MobileNav brand={brand} sidebar={sidebar} path={path} />
        <Page path={path} go={go} />
      </AppShell>
      <Toaster />
    </TipProvider>
  );
}
