/**
 * POpilot's maquette: its sidebar and its screens (dashboard, « À valider », a ticket), on the
 * fake data of `data.ts`. A design maquette, not the product: the next chantiers build the real
 * screens with these components and the agents' data.
 */
import {
  AppShell,
  Avatar,
  BudgetMeter,
  EmptyState,
  Logo,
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
import { tool } from '@popilot/ui/tools';
import {
  ChevronsUpDown,
  Gauge,
  Inbox,
  Layers,
  ListChecks,
  MessageSquareText,
  Scale,
  Settings,
  SquareKanban,
} from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { useHashPath } from '../router.ts';
import { AValider } from './AValider.tsx';
import { Dashboard } from './Dashboard.tsx';
import { TicketPage } from './Ticket.tsx';

const NAV = [
  {
    section: 'Pilotage',
    items: [
      { path: '/tableau-de-bord', label: 'Tableau de bord', icon: Gauge, live: true },
      { path: '/a-valider', label: 'À valider', icon: ListChecks, count: 17, agent: true },
      { path: '/nouveaux-retours', label: 'Nouveaux retours', icon: Inbox, count: 6 },
    ],
  },
  {
    section: 'Comprendre',
    items: [
      { path: '/demandes', label: 'Demandes', icon: MessageSquareText, count: 112 },
      { path: '/groupes', label: 'Groupes', icon: Layers, count: 22 },
    ],
  },
  { section: 'Arbitrer', items: [{ path: '/priorisation', label: 'Priorisation', icon: Scale }] },
  {
    section: 'Formaliser',
    items: [{ path: '/tickets/JAL-160', label: 'Tickets', icon: SquareKanban, count: 29 }],
  },
];

const TITLES: Record<string, string> = {
  '/tableau-de-bord': 'Tableau de bord',
  '/a-valider': 'À valider',
  '/tickets': 'JAL-160 · Grands plannings Gantt',
};

function titleOf(path: string): string {
  const key = Object.keys(TITLES).find((k) => path === k || path.startsWith(`${k}/`));
  return `${key ? TITLES[key] : 'POpilot'} · POpilot`;
}

function isActive(itemPath: string, path: string): boolean {
  const root = `/${itemPath.split('/')[1] ?? ''}`;
  return path === itemPath || path.startsWith(`${root}/`) || path === root;
}

function PopilotSidebar({ path, go }: { path: string; go: (p: string) => void }) {
  const jalon = tool('jalon');
  const JalonIcon = jalon.icon;
  const link = (p: string) => ({
    href: `#${p}`,
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      go(p);
    },
  });
  return (
    <Sidebar>
      <SidebarHeader>
        <Logo size="md" />
        <button
          type="button"
          className="mt-4 flex w-full items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-xs transition-colors hover:bg-accent"
        >
          <span
            className="inline-flex size-7 items-center justify-center rounded-lg"
            style={{ backgroundColor: jalon.color, color: jalon.glyph }}
          >
            <JalonIcon className="size-4" strokeWidth={2.25} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-foreground">Jalon</span>
            <span className="block truncate text-[11.5px] text-muted-foreground">
              Produit · 1 060 comptes
            </span>
          </span>
          <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
        </button>
      </SidebarHeader>
      <SidebarNav>
        {NAV.map((group) => (
          <SidebarSection key={group.section} title={group.section}>
            {group.items.map((item) => (
              <SidebarItem
                key={item.path}
                icon={item.icon}
                label={item.label}
                active={isActive(item.path, path)}
                count={'count' in item ? item.count : undefined}
                countTone={'agent' in item && item.agent ? 'agent' : 'neutral'}
                live={'live' in item && item.live}
                {...link(item.path)}
              />
            ))}
          </SidebarSection>
        ))}
        <SidebarSection>
          <SidebarItem
            icon={Settings}
            label="Réglages"
            active={path.startsWith('/reglages')}
            {...link('/reglages')}
          />
        </SidebarSection>
      </SidebarNav>
      <SidebarFooter>
        <div className="relative overflow-hidden rounded-xl bg-ink-950 p-3 text-white shadow-card">
          <div
            aria-hidden
            className="absolute -top-10 -right-8 size-28 rounded-full bg-pilot-500/35 blur-2xl"
          />
          <div className="relative flex items-center gap-2">
            <span className="size-2 animate-live-dot rounded-full bg-[#3ddc97] text-[#3ddc97]" />
            <span className="text-[12.5px] font-semibold">Pilote automatique</span>
            <span className="ml-auto rounded-md bg-white/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-white/85">
              Actif
            </span>
          </div>
          <p className="relative mt-1.5 text-[11.5px] leading-snug text-white/65">
            Chaque retour est lu à son arrivée. Prochaine passe groupée à 15:00.
          </p>
          <BudgetMeter
            spent={0.42}
            limit={20}
            className="relative mt-2.5 [&_.text-muted-foreground]:text-white/55"
          />
        </div>
        <div className="flex items-center gap-2.5 px-1">
          <Avatar name="Camille Martin" size="md" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13px] font-semibold text-foreground">Camille Martin</div>
            <div className="truncate text-[11.5px] text-muted-foreground">Product Owner</div>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

export function PopilotApp() {
  const [path, go] = useHashPath('/tableau-de-bord');
  useBrowserBridge(path, titleOf(path), go);
  let page: ReactNode;
  if (path.startsWith('/tableau-de-bord')) page = <Dashboard go={go} />;
  else if (path.startsWith('/a-valider')) page = <AValider path={path} go={go} />;
  else if (path.startsWith('/tickets')) page = <TicketPage go={go} />;
  else
    page = (
      <div className="flex flex-1 items-center justify-center">
        <EmptyState
          icon={Layers}
          hue="pilot"
          title="Écran à venir"
          description="Cette maquette montre le tableau de bord, « À valider » et un ticket. Les autres écrans arrivent avec les chantiers suivants."
        />
      </div>
    );
  return (
    <TipProvider>
      <AppShell sidebar={<PopilotSidebar path={path} go={go} />}>{page}</AppShell>
      <Toaster />
    </TipProvider>
  );
}
