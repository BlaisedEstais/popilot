/**
 * The « Doc et présentation » tab: an app of its own (no POpilot sidebar), served at
 * `/popilot/docs/`. A sidebar of pages, a home page (POpilot in three sentences, the demo in three
 * gestures, the deck, the docs), the repository's docs rendered in POpilot's identity, the guide
 * « Brancher Claude Code », and the deck of the restitution (`deck/`: the reader in the tab, and
 * the slide alone or the speaker's view in windows of their own). The path lives in the hash, as
 * in the app (`#/architecture/12-le-mcp…`, `#/presentation/7`), and the fake browser's address bar
 * follows it (`useBrowserBridge`).
 */
import {
  AppShell,
  Badge,
  Button,
  Card,
  cn,
  EmptyState,
  IconChip,
  Logo,
  ShellLink,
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
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCheck,
  Clock,
  FileText,
  Maximize,
  Menu,
  PlayCircle,
  Presentation,
  RadioTower,
  SearchX,
  X,
} from 'lucide-react';
import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { segments, useHashPath } from '../router.ts';
import { ClaudeCodeGuide } from './ClaudeCode.tsx';
import { DECK, DeckReader, DeckWindow, deckPath, ScaledSlide, viewOf } from './deck/Deck.tsx';
import { formatSeconds } from './deck/kit.tsx';
import { MAIN_SECONDS, SLIDES } from './deck/slides.ts';
import { type DocPage, HOME, PAGES, pageOf, readingMinutes, SECTIONS } from './pages.ts';
import { type RenderedDoc, renderDoc } from './render.ts';

function titleOf(path: string): string {
  const [first] = segments(path);
  if (first === DECK) return 'Présentation · Doc POpilot';
  const page = pageOf(first);
  return page && page !== HOME ? `${page.label} · Doc POpilot` : 'Doc et présentation · POpilot';
}

function linkProps(to: string, go: (p: string) => void, after?: () => void) {
  return {
    href: `#${to}`,
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      go(to);
      after?.();
    },
  };
}

function DocsSidebar({
  path,
  go,
  className,
  onNavigate,
}: {
  path: string;
  go: (p: string) => void;
  className?: string;
  onNavigate?: () => void;
}) {
  const [first = ''] = segments(path);
  return (
    <Sidebar className={className}>
      <SidebarHeader>
        <Logo size="md" />
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-ink-100 px-2 py-1 text-[11.5px] font-semibold text-secondary-foreground dark:bg-white/8">
          <BookOpen className="size-3.5" aria-hidden />
          Doc et présentation
        </div>
      </SidebarHeader>
      <SidebarNav>
        {SECTIONS.map((section) => (
          <SidebarSection key={section} title={section}>
            {[HOME, ...PAGES]
              .filter((p) => p.section === section)
              .map((p) => (
                <SidebarItem
                  key={p.slug || 'home'}
                  icon={p.icon}
                  label={p.label}
                  active={first === p.slug}
                  {...linkProps(`/${p.slug}`, go, onNavigate)}
                />
              ))}
          </SidebarSection>
        ))}
        <SidebarSection title="Présentation">
          <SidebarItem
            icon={Presentation}
            label={
              <span className="flex items-center gap-1.5">
                Le deck
                <Badge tone="neutral" size="sm">
                  {formatSeconds(MAIN_SECONDS)}
                </Badge>
              </span>
            }
            active={first === DECK}
            {...linkProps(deckPath(1), go, onNavigate)}
          />
        </SidebarSection>
      </SidebarNav>
      <SidebarFooter>
        <ShellLink
          url="popilot.app/tableau-de-bord"
          className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-[13px] font-semibold text-foreground no-underline shadow-xs hover:border-border-strong"
        >
          <span className="flex-1">Ouvrir POpilot</span>
        </ShellLink>
        <p className="px-1 font-mono text-[10.5px] leading-snug text-muted-foreground">
          Your backlog on autopilot.
        </p>
      </SidebarFooter>
    </Sidebar>
  );
}

function MobileBar({ onMenu }: { onMenu: () => void }) {
  return (
    <div className="flex items-center gap-3 border-b border-border bg-sidebar px-4 py-2.5 md:hidden">
      <Logo size="sm" />
      <span className="text-[12px] font-semibold text-muted-foreground">Doc</span>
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

/** The deck on the home page: its first slide, its length, and the ways in. */
function DeckTeaser({ go }: { go: (p: string) => void }) {
  return (
    <Card
      className="grid gap-5 overflow-hidden p-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:p-5"
      data-testid="deck-card"
    >
      <a
        {...linkProps(deckPath(1), go)}
        className="group/deck relative block aspect-video overflow-hidden rounded-xl border border-border bg-ink-950 shadow-card"
      >
        <span className="sr-only">Ouvrir la présentation</span>
        <ScaledSlide index={0} className="pointer-events-none absolute inset-0" />
        <span className="absolute inset-0 bg-ink-950/0 transition-colors group-hover/deck:bg-ink-950/10" />
      </a>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-2">
          <IconChip icon={Presentation} hue="pilot" size="sm" />
          <h3 className="font-display text-[18px] font-semibold tracking-[-0.015em]">
            La restitution
          </h3>
          <Badge tone="outline" size="sm" icon={Clock}>
            {formatSeconds(MAIN_SECONDS)}, puis les questions
          </Badge>
        </div>
        <p className="mt-2 text-[14px] leading-relaxed text-secondary-foreground">
          Le deck de la présentation à Thiga : la démo et son plan C en captures, l’architecture, la
          démarche (ce qui a été délégué à l’IA, ce qui a été vérifié), les limites, puis une
          réserve pour les questions. {SLIDES.length} diapositives, avec les notes de l’orateur.
        </p>
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          <Button variant="secondary" onClick={() => go(deckPath(1))}>
            Lire le deck
            <ArrowRight />
          </Button>
          <Button variant="ghost" onClick={() => go(deckPath(1))}>
            <Maximize />
            Présenter
          </Button>
        </div>
      </div>
    </Card>
  );
}

const GESTURES: {
  icon: typeof PlayCircle;
  title: string;
  text: ReactNode;
  url: string;
  cta: string;
}[] = [
  {
    icon: PlayCircle,
    title: 'Lancer un test en direct',
    text: 'Dans POpilot, le bouton du tableau de bord : six retours arrivent en une minute, et chaque étape s’affiche.',
    url: 'popilot.app/tableau-de-bord',
    cta: 'Ouvrir le tableau de bord',
  },
  {
    icon: RadioTower,
    title: 'Les voir arriver',
    text: 'Dans les onglets Support, Mail et Retours clients : les retours y tombent comme ceux de vrais clients.',
    url: 'support.app/jalon/tickets',
    cta: 'Ouvrir le support',
  },
  {
    icon: CheckCheck,
    title: 'Valider',
    text: 'Dans « À valider » : l’avant / après de chaque ticket, les brouillons de réponse ; valider, commenter. Puis « Réinitialiser ».',
    url: 'popilot.app/a-valider',
    cta: 'Ouvrir « À valider »',
  },
];

function Gestures() {
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {GESTURES.map((g, i) => (
        <li
          key={g.title}
          className="flex flex-col rounded-2xl border border-border bg-card p-4 shadow-card"
        >
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-agent-line font-display text-[13px] font-semibold text-agent-ink">
              {i + 1}
            </span>
            <span className="font-display text-[15.5px] font-semibold tracking-[-0.01em]">
              {g.title}
            </span>
          </div>
          <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-secondary-foreground">
            {g.text}
          </p>
          <ShellLink
            url={g.url}
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-agent-ink no-underline hover:underline"
          >
            {g.cta}
          </ShellLink>
        </li>
      ))}
    </ol>
  );
}

function PageCard({ page, go }: { page: DocPage; go: (p: string) => void }) {
  const minutes = page.source ? readingMinutes(page.source.text) : 3;
  return (
    <a
      {...linkProps(`/${page.slug}`, go)}
      className="group/card flex flex-col rounded-2xl border border-border bg-card p-4 shadow-card transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-px hover:border-border-strong hover:shadow-raised"
    >
      <div className="flex items-center gap-2.5">
        <IconChip icon={page.icon} hue={page.slug === 'claude-code' ? 'pilot' : 'ink'} size="sm" />
        <span className="font-display text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">
          {page.label}
        </span>
        <ArrowRight
          className="ml-auto size-4 text-muted-foreground transition-transform group-hover/card:translate-x-0.5"
          aria-hidden
        />
      </div>
      <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-secondary-foreground">
        <span className="font-medium text-foreground">{page.section} · </span>
        {page.summary}
      </p>
      <div className="mt-3 flex items-center gap-2 text-[11.5px] text-muted-foreground">
        <Clock className="size-3" aria-hidden />
        {minutes} min
        {page.source ? (
          <span className="truncate font-mono text-[10.5px]">· {page.source.path}</span>
        ) : null}
      </div>
    </a>
  );
}

function Home({ go }: { go: (p: string) => void }) {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 px-4 pt-6 pb-14 md:px-8 md:pt-8">
      <Card variant="cockpit" className="overflow-hidden" data-testid="docs-hero">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_100%_0%,oklch(0.635_0.228_355/0.34),transparent_60%),radial-gradient(40%_70%_at_0%_100%,oklch(0.55_0.2_285/0.25),transparent_60%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(180deg,black,transparent_85%)]"
        />
        <div className="relative px-5 py-7 md:px-9 md:py-9">
          <Logo size="lg" tagline inverse />
          <h1 className="mt-6 max-w-2xl font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] md:text-[36px]">
            L’agent du Product Owner, des retours clients jusqu’aux tickets.
          </h1>
          <div className="mt-4 max-w-2xl space-y-2.5 text-[15px] leading-relaxed text-white/75">
            <p>
              POpilot lit chaque retour qui arrive dans le support, les mails, les retours clients
              et le back-office, en tire les demandes mot pour mot et les enrichit du contexte du
              client (plan, ARR, AM, usage).
            </p>
            <p>
              Il les regroupe, écrit et met à jour les tickets (user story, critères, découpage V1 /
              V2, coût Claude estimé) et repriorise le backlog : en temps réel pour ce qui coûte
              peu, par le Claude Code du PO pour le gros du travail.
            </p>
            <p>
              Le PO garde la main : il valide dans « À valider » les mises à jour groupées, avec
              leur avant / après expliqué, et les brouillons de réponse aux clients ; rien ne part
              sans lui.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Button variant="primary" onClick={() => go(deckPath(1))}>
              <Presentation />
              Voir la présentation
            </Button>
            <Button
              variant="ghost"
              className="text-white/85 ring-1 ring-white/20 hover:bg-white/10 hover:text-white"
              onClick={() => go('/demarche')}
            >
              Lire la démarche
            </Button>
            <Button
              variant="ghost"
              className="text-white/85 ring-1 ring-white/20 hover:bg-white/10 hover:text-white"
              onClick={() => go('/claude-code')}
            >
              Brancher Claude Code
            </Button>
          </div>
          <p className="mt-6 text-[12.5px] text-white/50">
            La démo suit Jalon, une startup française de gestion de projet (jalon.app), et sa PO,
            Camille Martin. Tout y est fictif ; rien ne part pour de vrai.
          </p>
        </div>
      </Card>

      <section>
        <h2 className="mb-3 font-display text-[18px] font-semibold tracking-[-0.015em]">
          La démo, en trois gestes
        </h2>
        <Gestures />
      </section>

      <section>
        <h2 className="mb-3 font-display text-[18px] font-semibold tracking-[-0.015em]">
          La présentation
        </h2>
        <DeckTeaser go={go} />
      </section>

      {SECTIONS.map((section) => {
        const pages = PAGES.filter((p) => p.section === section);
        return pages.length ? (
          <section key={section}>
            <h2 className="mb-3 font-display text-[18px] font-semibold tracking-[-0.015em]">
              {section === 'Commencer' ? 'Pour commencer' : section}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pages.map((p) => (
                <PageCard key={p.slug} page={p} go={go} />
              ))}
            </div>
          </section>
        ) : null;
      })}
    </div>
  );
}

function Toc({ doc, slug, go }: { doc: RenderedDoc; slug: string; go: (p: string) => void }) {
  const items = doc.headings.filter((h) => h.depth === 2);
  if (items.length < 2) return null;
  return (
    <nav className="sticky top-6 hidden max-h-[calc(100vh-3rem)] w-56 shrink-0 overflow-y-auto pp-scroll xl:block">
      <div className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        Sur cette page
      </div>
      <ul className="space-y-0.5 border-l border-border">
        {items.map((h) => (
          <li key={h.id}>
            <a
              {...linkProps(`/${slug}/${h.id}`, go, () =>
                document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth' }),
              )}
              className="-ml-px block border-l border-transparent py-1 pl-3 text-[12.5px] leading-snug text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Neighbours({ page, go }: { page: DocPage; go: (p: string) => void }) {
  const i = PAGES.indexOf(page);
  const prev = i > 0 ? PAGES[i - 1] : HOME;
  const next = PAGES[i + 1];
  const card = (p: DocPage, dir: 'prev' | 'next') => (
    <a
      {...linkProps(`/${p.slug}`, go)}
      className={cn(
        'flex flex-1 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-xs transition-colors hover:border-border-strong',
        dir === 'next' && 'justify-end text-right',
      )}
    >
      {dir === 'prev' ? <ArrowLeft className="size-4 text-muted-foreground" aria-hidden /> : null}
      <span>
        <span className="block text-[11.5px] text-muted-foreground">
          {dir === 'prev' ? 'Précédent' : 'Suivant'}
        </span>
        <span className="block text-[14px] font-semibold text-foreground">{p.label}</span>
      </span>
      {dir === 'next' ? <ArrowRight className="size-4 text-muted-foreground" aria-hidden /> : null}
    </a>
  );
  return (
    <div className="mt-12 flex flex-col gap-3 sm:flex-row">
      {prev ? card(prev, 'prev') : null}
      {next ? card(next, 'next') : null}
    </div>
  );
}

function PageHead({ page, title, minutes }: { page: DocPage; title: string; minutes: number }) {
  const Icon = page.icon;
  return (
    <header className="mb-8">
      <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        {page.section}
      </div>
      <h1 className="mt-2 font-display text-[28px] leading-tight font-semibold tracking-[-0.03em] md:text-[34px]">
        {title}
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
        <Badge tone="outline" size="sm" icon={Clock}>
          {minutes} min de lecture
        </Badge>
        {page.source ? (
          <Badge tone="outline" size="sm" icon={FileText}>
            <span className="font-mono">{page.source.path}</span>
          </Badge>
        ) : null}
      </div>
    </header>
  );
}

/** The in-tab links of rendered Markdown navigate without reloading. */
function useInTabLinks(go: (p: string) => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onClick = (e: globalThis.MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest('a');
      const href = a?.getAttribute('href') ?? '';
      if (!href.startsWith('#/')) return;
      e.preventDefault();
      go(href.slice(1));
    };
    el.addEventListener('click', onClick);
    return () => el.removeEventListener('click', onClick);
  }, [go]);
  return ref;
}

/** A rendered Markdown page. */
function MarkdownPage({ page, go }: { page: DocPage; go: (p: string) => void }) {
  const doc = useMemo(() => renderDoc(page), [page]);
  const ref = useInTabLinks(go);
  return (
    <div className="mx-auto flex w-full max-w-6xl gap-10 px-4 pt-6 pb-14 md:px-8 md:pt-10">
      <article className="min-w-0 max-w-3xl flex-1">
        <PageHead page={page} title={doc.title} minutes={readingMinutes(page.source?.text ?? '')} />
        <div
          ref={ref}
          className="pp-prose pp-doc"
          data-testid="doc-content"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: the repository's own Markdown, read at build time
          dangerouslySetInnerHTML={{ __html: doc.html }}
        />
        <Neighbours page={page} go={go} />
      </article>
      <Toc doc={doc} slug={page.slug} go={go} />
    </div>
  );
}

function GuidePage({ page, go }: { page: DocPage; go: (p: string) => void }) {
  const extra = useMemo(() => (page.extra ? renderDoc(page, 'extra') : null), [page]);
  const ref = useInTabLinks(go);
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-14 md:px-8 md:pt-10">
      <PageHead page={page} title="Brancher votre Claude Code sur POpilot" minutes={4} />
      <ClaudeCodeGuide />
      {extra && page.extra ? (
        <section className="mt-12" data-testid="guide-extra">
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-8">
            <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em]">
              Le MCP en détail
            </h2>
            <Badge tone="outline" size="sm" icon={FileText}>
              <span className="font-mono">{page.extra.path}</span>
            </Badge>
          </div>
          <div
            ref={ref}
            className="pp-prose pp-doc mt-4"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: the repository's own Markdown, read at build time
            dangerouslySetInnerHTML={{ __html: extra.html }}
          />
        </section>
      ) : null}
      <Neighbours page={page} go={go} />
    </div>
  );
}

function Screen({ path, go }: { path: string; go: (p: string) => void }): ReactNode {
  const [first] = segments(path);
  if (first === DECK) return <DeckReader path={path} go={go} />;
  const page = pageOf(first);
  if (!page)
    return (
      <EmptyState
        icon={SearchX}
        title="Cette page n’existe pas"
        description="Elle a peut-être changé de nom. Les pages de la doc sont dans la barre de gauche."
        action={
          <Button variant="secondary" onClick={() => go('/')}>
            Revenir à l’accueil
          </Button>
        }
      />
    );
  if (page === HOME) return <Home go={go} />;
  if (page.source) return <MarkdownPage page={page} go={go} />;
  return <GuidePage page={page} go={go} />;
}

export function DocsApp() {
  const [path, go] = useHashPath('/');
  const [menu, setMenu] = useState(false);
  const scroller = useRef<HTMLElement>(null);
  const title = titleOf(path);
  const [first, second] = segments(path);
  const deckView = first === DECK ? viewOf(path) : null;
  useBrowserBridge(path, title, go);
  useEffect(() => {
    document.title = title;
  }, [title]);
  // A new page starts at its top; a heading in the path is brought into view. Moving from slide
  // to slide stays where the reader is (the deck is one page).
  const place = first === DECK ? DECK : `${first ?? ''}/${second ?? ''}`;
  useEffect(() => {
    const [, anchor] = place.split('/');
    const target = anchor ? document.getElementById(anchor) : null;
    if (target) target.scrollIntoView();
    else scroller.current?.scrollTo({ top: 0 });
  }, [place]);
  if (deckView) return <DeckWindow path={path} go={go} view={deckView} />;
  return (
    <TipProvider>
      <AppShell sidebar={<DocsSidebar path={path} go={go} className="hidden md:flex" />}>
        <MobileBar onMenu={() => setMenu(true)} />
        <main ref={scroller} className="pp-scroll min-h-0 flex-1 overflow-y-auto">
          <Screen path={path} go={go} />
        </main>
      </AppShell>
      {menu ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <DocsSidebar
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
            <X className="mt-4 mr-4 ml-auto size-6 text-white" />
          </button>
        </div>
      ) : null}
      <Toaster />
    </TipProvider>
  );
}
