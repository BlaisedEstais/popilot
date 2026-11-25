/**
 * Jalon's back-office (admin.jalon.app): an internal tool, plain on purpose. A dark top bar with
 * the sections, a search that finds an account by name, domain or e-mail, dense tables. Where
 * POpilot enriches each request; the same API the screens use.
 */
import { cn, NotFound, TipProvider, Toaster, toast, useBrowserBridge } from '@popilot/ui';
import { Database, Search } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { apiGet } from './lib/api.ts';
import { useLive } from './lib/live.ts';
import { linkProps, useHashPath } from './lib/router.ts';
import type { Lookup } from './lib/types.ts';
import { pageWorld } from './lib/world.ts';
import { AccountPage } from './pages/Account.tsx';
import { AccountsPage } from './pages/Accounts.tsx';
import { LogsPage } from './pages/Logs.tsx';
import { NotesPage } from './pages/Notes.tsx';
import { ProspectsPage } from './pages/Prospects.tsx';
import { Loading } from './pages/parts.tsx';
import { SettingsHistoryPage } from './pages/SettingsHistory.tsx';
import { StaffPage } from './pages/Staff.tsx';
import { StatsPage } from './pages/Stats.tsx';

const NAV = [
  ['/comptes', 'Comptes'],
  ['/prospects', 'Prospects'],
  ['/notes', 'Notes CRM'],
  ['/journaux', 'Journaux'],
  ['/reglages', 'Historique des réglages'],
  ['/stats', 'Statistiques'],
  ['/equipe', 'Équipe'],
] as const;

function titleOf(path: string): string {
  if (path.startsWith('/recherche')) return 'Recherche · Back-office Jalon';
  const found = NAV.find(
    ([p]) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`),
  );
  const account = /^\/comptes\/(ACC-\d{3})/.exec(path)?.[1];
  return `${account ?? found?.[1] ?? 'Back-office'} · Back-office Jalon`;
}

/** The lookup parameter of a search: an e-mail, a domain or a name. */
function lookupParam(q: string): string {
  return q.includes('@')
    ? `email=${encodeURIComponent(q)}`
    : /\.[a-z]{2,}$/i.test(q)
      ? `domain=${encodeURIComponent(q)}`
      : `name=${encodeURIComponent(q)}`;
}

/** The sections and their sub-paths; anything else is « Page introuvable ». */
const ROUTES: [RegExp, string][] = [
  [/^\/comptes\/?(\?.*)?$/, 'accounts'],
  [/^\/comptes\/[^/?]+\/?$/, 'account'],
  [/^\/prospects(\/[^/?]+)?\/?$/, 'prospects'],
  [/^\/notes(\/[^/?]+)?\/?$/, 'notes'],
  [/^\/journaux\/?(\?.*)?$/, 'logs'],
  [/^\/reglages\/?(\?.*)?$/, 'settings'],
  [/^\/stats\/?$/, 'stats'],
  [/^\/equipe\/?$/, 'staff'],
  [/^\/recherche\/?\?.+$/, 'search'],
];

function Page({
  path,
  go,
  liveSeq,
}: {
  path: string;
  go: (p: string) => void;
  liveSeq: number;
}): ReactNode {
  const route = ROUTES.find(([re]) => re.test(path))?.[1];
  const second = path.split(/[?#]/)[0]?.split('/')[2] || null;
  switch (route) {
    case 'account':
      return <AccountPage id={second ?? ''} go={go} liveSeq={liveSeq} />;
    case 'prospects':
      return <ProspectsPage go={go} focus={second} liveSeq={liveSeq} />;
    case 'notes':
      return <NotesPage go={go} liveSeq={liveSeq} focus={second} />;
    case 'logs':
      return <LogsPage go={go} />;
    case 'settings':
      return <SettingsHistoryPage go={go} />;
    case 'stats':
      return <StatsPage go={go} />;
    case 'staff':
      return <StaffPage />;
    case 'search':
      return (
        <SearchPage
          q={new URLSearchParams(path.slice(path.indexOf('?') + 1)).get('q') ?? ''}
          go={go}
          liveSeq={liveSeq}
        />
      );
    case 'accounts':
      return <AccountsPage go={go} />;
    default:
      return (
        <NotFound
          path={path}
          description="Le back-office n’a pas de page à cette adresse."
          homeLabel="Revenir aux comptes"
          onHome={() => go('/comptes')}
        />
      );
  }
}

/**
 * `/recherche?q=…`: the account (or prospect) behind a name, a domain or a contact's e-mail, opened
 * in place (another tool links here: « Fiche client » of a mail). The address stays the search's.
 */
function SearchPage({ q, go, liveSeq }: { q: string; go: (p: string) => void; liveSeq: number }) {
  const [found, setFound] = useState<{ q: string; lookup: Lookup | null } | null>(null);
  useEffect(() => {
    let live = true;
    apiGet<Lookup>(`accounts/lookup?${lookupParam(q.trim())}`)
      .then((lookup) => live && setFound({ q, lookup }))
      .catch(() => live && setFound({ q, lookup: null }));
    return () => {
      live = false;
    };
  }, [q]);
  if (!found || found.q !== q) return <Loading />;
  const { lookup } = found;
  if (lookup?.account) return <AccountPage id={lookup.account.id} go={go} liveSeq={liveSeq} />;
  if (lookup?.prospect)
    return <ProspectsPage go={go} focus={lookup.prospect.id} liveSeq={liveSeq} />;
  return (
    <NotFound
      title="Aucun compte trouvé"
      path={q}
      description="Ni compte ni prospect pour ce nom, ce domaine ou cet e-mail."
      homeLabel="Tous les comptes"
      onHome={() => go('/comptes')}
    />
  );
}

export function BackofficeApp() {
  const [path, go] = useHashPath('/comptes');
  const [query, setQuery] = useState('');
  const [liveSeq, setLiveSeq] = useState(0);
  useBrowserBridge(path, titleOf(path), go);
  const world = pageWorld();
  useLive((m) => {
    if (m.type !== 'change') return;
    setLiveSeq(m.change.seq);
    toast(`Nouvelle note de ${m.note.authorName}`, { description: m.note.text.slice(0, 140) });
  });

  async function search(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    const param = lookupParam(q);
    try {
      const found = await apiGet<Lookup>(`accounts/lookup?${param}`);
      if (found.account) go(`/comptes/${found.account.id}`);
      else if (found.prospect) go(`/prospects/${found.prospect.id}`);
      else go(`/comptes?q=${encodeURIComponent(q)}`);
    } catch {
      go(`/comptes?q=${encodeURIComponent(q)}`);
    }
  }

  return (
    <TipProvider>
      <div className="flex h-full flex-col bg-background text-[13px]">
        <header className="shrink-0 bg-ink-900 text-white">
          <div className="flex h-11 items-center gap-4 px-4">
            <span className="inline-flex shrink-0 items-center gap-2 font-semibold">
              <span className="inline-flex size-6 items-center justify-center rounded bg-white/12">
                <Database className="size-3.5" />
              </span>
              Jalon · back-office
              <span className="rounded bg-amber-400/90 px-1.5 text-[10.5px] font-bold uppercase leading-4 text-ink-950">
                interne
              </span>
            </span>
            <form
              onSubmit={search}
              className="ml-auto flex h-7 w-full max-w-[340px] min-w-0 items-center gap-2 rounded bg-white/10 px-2"
            >
              <Search className="size-3.5 text-white/60" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Compte, domaine ou e-mail d’un contact"
                aria-label="Retrouver un compte"
                className="min-w-0 flex-1 bg-transparent text-[12.5px] text-white outline-none placeholder:text-white/50"
              />
            </form>
            <span className="hidden text-[11.5px] text-white/50 md:inline">
              Camille Martin · produit
            </span>
          </div>
          <nav
            className="flex gap-0.5 overflow-x-auto px-2 whitespace-nowrap"
            aria-label="Sections"
          >
            {NAV.map(([p, label]) => {
              const active = path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`);
              return (
                <a
                  key={p}
                  {...linkProps(go, p)}
                  className={cn(
                    'rounded-t px-3 py-1.5 text-[12.5px]',
                    active
                      ? 'bg-background font-semibold text-foreground'
                      : 'text-white/70 hover:bg-white/10 hover:text-white',
                  )}
                >
                  {label}
                </a>
              );
            })}
          </nav>
        </header>
        <main className="pp-scroll min-h-0 flex-1 overflow-y-auto">
          <Page path={path} go={go} liveSeq={liveSeq} />
          {world ? (
            <p
              className="px-5 pb-6 font-mono text-[11px] text-muted-foreground"
              data-testid="world"
            >
              Monde de démo {world.world} · {world.label} · données fictives au 27/11/2026
            </p>
          ) : null}
        </main>
      </div>
      <Toaster position="top-right" />
    </TipProvider>
  );
}
