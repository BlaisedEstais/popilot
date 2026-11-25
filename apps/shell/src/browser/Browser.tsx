/**
 * The fake browser of the demo (cahier V2, § 2): a Chrome-like window whose tabs are the tools
 * (POpilot, its doc, Jalon, Support, Mail, Retours clients, Back-office, Analytics), each a page
 * in its own frame, at a fake address. Tabs open, close (make-believe: a closed tool reopens from
 * the new-tab page), keep their own history (back, forward, reload), and a link of one tool can
 * open a page in another's tab (`@popilot/ui/bridge`).
 */

import {
  cn,
  Logo,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  Tip,
  TipProvider,
  Toaster,
  ToolIcon,
  toast,
} from '@popilot/ui';
import { BRIDGE, isToBrowser, parseFakeUrl } from '@popilot/ui/bridge';
import { TOOLS, type ToolId, tool, toolOfHost } from '@popilot/ui/tools';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  ChevronDown,
  EllipsisVertical,
  FlaskConical,
  Info,
  LoaderCircle,
  Lock,
  Maximize2,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  ShieldQuestion,
  Star,
  X,
} from 'lucide-react';
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import { frameSrc } from './frames.ts';
import {
  currentUrl,
  hostOf,
  initialState,
  NEW_TAB,
  reducer,
  type Tab,
  toolOfTab,
} from './state.ts';

/** A tool's favicon, 16 px, as Chrome draws a site's icon. */
export const Favicon = ToolIcon;

function tabTitle(tab: Tab): string {
  if (currentUrl(tab) === NEW_TAB) return 'Nouvel onglet';
  const tool = toolOfTab(tab);
  return tab.title ?? tool?.name ?? hostOf(currentUrl(tab));
}

/* ---------- The tab strip ---------- */

function TrafficLights() {
  const lights = [
    { color: 'bg-[#ff5f57] border-[#e0443e]', icon: X, label: 'Fermer' },
    { color: 'bg-[#febc2e] border-[#dea123]', icon: Minus, label: 'Réduire' },
    { color: 'bg-[#28c840] border-[#1aab29]', icon: Maximize2, label: 'Plein écran' },
  ];
  return (
    <div className="group/lights flex items-center gap-2 pr-3 pl-4" aria-hidden>
      {lights.map(({ color, icon: Icon, label }) => (
        <span
          key={label}
          className={cn(
            'inline-flex size-3 items-center justify-center rounded-full border-[0.5px]',
            color,
          )}
        >
          <Icon
            className="size-2 text-black/55 opacity-0 group-hover/lights:opacity-100"
            strokeWidth={3}
          />
        </span>
      ))}
    </div>
  );
}

function ChromeTab({
  tab,
  active,
  onActivate,
  onClose,
}: {
  tab: Tab;
  active: boolean;
  onActivate: () => void;
  onClose: () => void;
}) {
  const tool = toolOfTab(tab);
  const title = tabTitle(tab);
  return (
    <div
      role="tab"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      title={title}
      onMouseDown={(e) => {
        if (e.button === 0) onActivate();
      }}
      onAuxClick={(e) => {
        if (e.button === 1) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onActivate();
      }}
      className={cn('chrome-tab group/tab', active && 'chrome-tab-active')}
    >
      <span className="chrome-tab-inner">
        {tab.loading ? (
          <LoaderCircle
            className={cn(
              'size-4 shrink-0 animate-spin',
              active ? 'text-pilot-600' : 'text-white/80',
            )}
            strokeWidth={2.5}
          />
        ) : currentUrl(tab) === NEW_TAB ? (
          <span className="inline-flex size-4 shrink-0 items-center justify-center">
            <Plus className={cn('size-3.5', active ? 'text-ink-500' : 'text-white/70')} />
          </span>
        ) : (
          <Favicon tool={tool} />
        )}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <button
          type="button"
          aria-label={`Fermer l’onglet ${title}`}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className={cn(
            'chrome-tab-close inline-flex size-[18px] shrink-0 items-center justify-center rounded-full transition-colors',
            active ? 'text-ink-600 hover:bg-ink-150' : 'text-white/75 hover:bg-white/15',
          )}
        >
          <X className="size-3" strokeWidth={2.5} />
        </button>
      </span>
    </div>
  );
}

/* ---------- The toolbar ---------- */

function ToolbarButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-ink-150 disabled:text-ink-300 disabled:hover:bg-transparent [&_svg]:size-[18px]"
    >
      {children}
    </button>
  );
}

function Omnibox({ url, onSubmit }: { url: string; onSubmit: (value: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const isNew = url === NEW_TAB;
  const { host, path } = isNew ? { host: '', path: '' } : parseFakeUrl(url);
  const known = Boolean(toolOfHost(host));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    onSubmit(v);
    setEditing(false);
    input.current?.blur();
  };
  return (
    <form
      onSubmit={submit}
      className={cn(
        'group/omni flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full px-1.5 transition-[background-color,box-shadow]',
        editing
          ? 'bg-white shadow-[0_0_0_2px_var(--color-pilot-400),0_4px_14px_-6px_oklch(0.21_0.035_285/0.25)]'
          : 'bg-ink-100 hover:bg-ink-150',
      )}
    >
      <span
        className={cn(
          'inline-flex size-6 shrink-0 items-center justify-center rounded-full',
          editing || isNew ? 'text-ink-500' : 'text-ink-600 group-hover/omni:bg-ink-200',
        )}
        title={known ? 'Connexion sécurisée (démo)' : undefined}
      >
        {editing || isNew ? (
          <Search className="size-3.5" />
        ) : known ? (
          <Lock className="size-3.5" />
        ) : (
          <ShieldQuestion className="size-3.5" />
        )}
      </span>
      {editing ? (
        <input
          ref={input}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setEditing(false);
              input.current?.blur();
            }
          }}
          aria-label="Adresse"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink-900 outline-none placeholder:text-ink-400"
          placeholder="Saisir une adresse de la démo"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setValue(isNew ? '' : url);
            setEditing(true);
            requestAnimationFrame(() => input.current?.select());
          }}
          className="min-w-0 flex-1 cursor-text truncate text-left text-[13.5px] tracking-[0.005em]"
          data-testid="adresse"
          title={isNew ? undefined : url}
        >
          {isNew ? (
            <span className="text-ink-400">Rechercher ou saisir une adresse de la démo</span>
          ) : (
            <>
              <span className="text-ink-900">{host}</span>
              <span className="text-ink-500">{path === '/' ? '' : path}</span>
            </>
          )}
        </button>
      )}
      {!editing && !isNew ? (
        <span className="mr-1 inline-flex size-6 items-center justify-center rounded-full text-ink-500 hover:bg-ink-200">
          <Star className="size-4" />
        </span>
      ) : null}
    </form>
  );
}

function DemoMenu({
  onReset,
  onOpen,
  onWelcome,
}: {
  onReset: () => void | Promise<void>;
  onOpen: (url: string) => void;
  onWelcome: () => void;
}) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-pilot-200 bg-pilot-50 pr-2.5 pl-2 text-[12.5px] font-semibold text-pilot-700 transition-colors hover:bg-pilot-100 data-[state=open]:bg-pilot-100"
        >
          <FlaskConical className="size-3.5" />
          Démo
          <ChevronDown className="size-3.5 opacity-70" />
        </button>
      </MenuTrigger>
      <MenuContent className="w-72">
        <div className="px-2.5 pt-2 pb-2.5">
          <Logo size="sm" tagline />
          <p className="mt-2.5 text-[12px] leading-snug text-muted-foreground">
            Un faux navigateur : chaque onglet est un outil de la démo, avec ses données factices.
          </p>
        </div>
        <MenuSeparator />
        <MenuItem onSelect={onWelcome}>
          <Info />
          Les onglets de la démo
        </MenuItem>
        <MenuItem onSelect={onReset}>
          <RotateCcw />
          Réinitialiser la démo
        </MenuItem>
        <MenuItem onSelect={() => onOpen('docs.popilot.app/design-system')}>
          <Palette />
          Guide de style
        </MenuItem>
        <MenuItem onSelect={() => onOpen('docs.popilot.app/')}>
          <BookOpenText />
          Doc et présentation
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/* ---------- The welcome bubble ---------- */

/** Where the bubble remembers it was closed (this browser only; it reopens from « Démo »). */
const WELCOME_KEY = 'popilot.bienvenue';

/**
 * Whether to show the welcome bubble: until it is closed once. `?bienvenue=0` hides it and
 * `?bienvenue=1` shows it (scripts that take captures, the tests). Storage may be refused (a private
 * window, blocked site data): the bubble then shows, and closes for this visit only.
 */
function welcomeAtStart(): boolean {
  const asked = new URLSearchParams(window.location.search).get('bienvenue');
  if (asked === '0') return false;
  if (asked === '1') return true;
  try {
    return window.localStorage.getItem(WELCOME_KEY) !== 'fermee';
  } catch {
    return true;
  }
}

function rememberWelcomeClosed(closed: boolean) {
  try {
    if (closed) window.localStorage.setItem(WELCOME_KEY, 'fermee');
    else window.localStorage.removeItem(WELCOME_KEY);
  } catch {
    // Storage refused: the bubble stays closed for this visit only.
  }
}

/** The tabs, told in three groups (Blaise, 25/11): who is who in the demo, at a glance. */
const WELCOME_GROUPS: ReadonlyArray<{ tools: ToolId[]; text: ReactNode }> = [
  {
    tools: ['popilot', 'doc'],
    text: (
      <>
        <b className="font-semibold text-ink-900">POpilot</b>, l’agent IA au service du PO, et{' '}
        <b className="font-semibold text-ink-900">Doc</b>, la présentation
      </>
    ),
  },
  {
    tools: ['jalon', 'backoffice'],
    text: (
      <>
        <b className="font-semibold text-ink-900">Jalon</b>, le produit que gère le PO, et son{' '}
        <b className="font-semibold text-ink-900">Back-office</b>
      </>
    ),
  },
  {
    tools: ['support', 'inbox', 'feedback', 'analytics'],
    text: (
      <>
        <b className="font-semibold text-ink-900">Support, Mail, Retours, Analytics</b> : les autres
        outils du PO, eux aussi branchés sur POpilot
      </>
    ),
  },
];

/**
 * The welcome bubble, under the toolbar: short, on one line where the window allows, closed in one
 * click. It takes its own room above the page (never over a tool's buttons).
 */
function WelcomeBubble({ onClose }: { onClose: () => void }) {
  return (
    <section
      aria-label="Bienvenue dans la démo"
      data-testid="bienvenue"
      className="shrink-0 border-b border-ink-200 bg-[#fbfbfd] px-3 pt-1 pb-2"
    >
      <div className="relative flex items-center gap-x-5 gap-y-2 rounded-2xl border border-pilot-200 bg-[linear-gradient(100deg,var(--color-pilot-50),#ffffff_45%)] py-2 pr-11 pl-3 shadow-card max-lg:flex-wrap">
        <div className="flex shrink-0 items-center gap-2">
          <Logo size="sm" />
          <span className="text-[12.5px] font-medium text-ink-500 max-sm:hidden">
            Bienvenue dans la démo
          </span>
        </div>
        <ul className="flex min-w-0 flex-1 items-center gap-x-5 gap-y-1.5 max-lg:flex-col max-lg:items-start">
          {WELCOME_GROUPS.map((g) => (
            <li
              key={g.tools.join('-')}
              className="flex min-w-0 items-center gap-2 text-[12.5px] leading-snug text-ink-600"
            >
              <span className="flex shrink-0 -space-x-1">
                {g.tools.map((id) => (
                  <Favicon key={id} tool={tool(id)} size={18} className="ring-2 ring-white" />
                ))}
              </span>
              <span className="min-w-0">{g.text}</span>
            </li>
          ))}
        </ul>
        <Tip content="Fermer (elle se rouvre depuis « Démo »)" side="bottom">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la bulle d’accueil"
            className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-ink-150 hover:text-ink-800"
          >
            <X className="size-4" />
          </button>
        </Tip>
      </div>
    </section>
  );
}

/* ---------- The pages that are not a tool's ---------- */

function NewTabPage({ onOpen }: { onOpen: (url: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <div className="relative flex h-full flex-col items-center overflow-auto bg-[radial-gradient(80%_60%_at_50%_0%,var(--color-pilot-50),transparent_70%),#fbfbfd] px-6 pt-[12vh]">
      <Logo size="xl" tagline />
      <form
        className="mt-9 flex h-12 w-full max-w-xl items-center gap-3 rounded-full border border-ink-200 bg-white px-5 shadow-card focus-within:border-pilot-300 focus-within:shadow-[0_0_0_3px_var(--color-pilot-100)]"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onOpen(value.trim());
        }}
      >
        <Search className="size-4 text-ink-400" />
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Saisir une adresse de la démo : popilot.app, support.app…"
          aria-label="Adresse"
          className="min-w-0 flex-1 bg-transparent text-[14px] text-ink-900 outline-none placeholder:text-ink-400"
        />
      </form>
      <ul className="mt-10 grid w-full max-w-2xl grid-cols-4 gap-x-4 gap-y-6">
        {TOOLS.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => onOpen(`${t.host}${t.home}`)}
              className="group flex w-full flex-col items-center gap-2.5 rounded-2xl px-2 py-3 transition-colors hover:bg-ink-100/70"
            >
              <span className="inline-flex size-14 items-center justify-center rounded-full bg-white shadow-card ring-1 ring-ink-150 transition-transform group-hover:-translate-y-0.5">
                <Favicon tool={t} size={28} />
              </span>
              <span className="text-[13px] font-medium text-ink-800">{t.name}</span>
              <span className="-mt-1.5 line-clamp-2 text-center text-[11.5px] leading-snug text-ink-500">
                {t.description}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-10 pb-10 text-[12px] text-ink-400">Les outils fermés se rouvrent d’ici.</p>
    </div>
  );
}

function OutsideDemo({ url }: { url: string }) {
  return (
    <div className="flex h-full items-start justify-center overflow-auto bg-white px-8 pt-[14vh]">
      <div className="max-w-lg">
        <ShieldQuestion className="size-12 text-ink-300" strokeWidth={1.5} />
        <h1 className="mt-6 font-display text-2xl font-semibold tracking-tight text-ink-900">
          Cette adresse n’est pas dans la démo
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-ink-600">
          <span className="font-mono text-[13px] text-ink-800">{url}</span> n’existe que dans ce
          faux navigateur, qui ne sort jamais sur Internet. Les outils de la démo s’ouvrent depuis
          un nouvel onglet.
        </p>
      </div>
    </div>
  );
}

/* ---------- One frame per tab ---------- */

function TabFrame({
  tab,
  active,
  register,
  onLoaded,
}: {
  tab: Tab;
  active: boolean;
  register: (id: string, frame: HTMLIFrameElement | null) => void;
  onLoaded: () => void;
}) {
  const url = currentUrl(tab);
  const { host, path } = parseFakeUrl(url);
  // The frame's address is set once (per tool and reload); later paths go by message.
  const [src] = useState(() => frameSrc(host, path));
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    register(tab.id, ref.current);
    return () => register(tab.id, null);
  }, [register, tab.id]);
  useEffect(() => {
    ref.current?.contentWindow?.postMessage({ bridge: BRIDGE, type: 'goto', path }, '*');
  }, [path]);
  if (!src) return active ? <OutsideDemo url={url} /> : null;
  return (
    <iframe
      ref={ref}
      src={src}
      title={tabTitle(tab)}
      // « Présenter » in the doc tab asks for the full screen: a frame needs leave for it.
      allow="fullscreen"
      onLoad={onLoaded}
      className={cn('absolute inset-0 size-full border-0 bg-white', !active && 'invisible')}
    />
  );
}

/**
 * « Réinitialiser » on the demo's server: the shell's Worker puts the visitor's world back to its
 * starting state (`POST /_world/reset`, same origin; docs/v2/architecture.md). False where there is
 * no such server (the maquettes served by `vite preview`).
 */
async function resetWorld(): Promise<true | false | { refused: string }> {
  try {
    const res = await fetch('/_world/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    // Past the limit (10 a minute), the server says why: the world is left as it is.
    if (res.status === 429) {
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      return {
        refused: body?.error?.message ?? 'Trop de réinitialisations : attendez une minute.',
      };
    }
    return res.ok;
  } catch {
    return false;
  }
}

/* ---------- The window ---------- */

export function Browser({ startUrl }: { startUrl?: string }) {
  const [state, dispatch] = useReducer(reducer, startUrl, initialState);
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const [visited, setVisited] = useState<Set<string>>(() => new Set([state.activeId]));
  const [welcome, setWelcome] = useState(welcomeAtStart);
  const closeWelcome = useCallback(() => {
    setWelcome(false);
    rememberWelcomeClosed(true);
  }, []);
  const active = state.tabs.find((t) => t.id === state.activeId) ?? state.tabs[0];

  useEffect(() => {
    setVisited((v) => (v.has(state.activeId) ? v : new Set(v).add(state.activeId)));
  }, [state.activeId]);

  const register = useCallback((id: string, frame: HTMLIFrameElement | null) => {
    if (frame) frames.current.set(id, frame);
    else frames.current.delete(id);
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!isToBrowser(e.data)) return;
      const entry = [...frames.current.entries()].find(([, f]) => f.contentWindow === e.source);
      if (!entry) return;
      const [id] = entry;
      if (e.data.type === 'world-reset') {
        // POpilot's « Réinitialiser », or a page that saw a newer generation: every frame is
        // rebuilt (a new era in the keys), the tools at their home page.
        const reason = e.data.reason ?? 'reset';
        dispatch({ type: 'world-reset', from: id, reason });
        setVisited(new Set([id]));
        if (reason === 'reset')
          toast.success('Démo réinitialisée', {
            description: 'Tous les onglets reviennent à l’état d’avant le test.',
          });
        else
          toast.info('Démo réinitialisée ailleurs', {
            description:
              'La démo a été remise à zéro depuis une autre fenêtre : onglets rechargés.',
          });
      } else if (e.data.type === 'navigated') {
        dispatch({
          type: 'navigated',
          id,
          path: e.data.path,
          title: e.data.title,
          replace: e.data.replace,
        });
      } else if (toolOfHost(parseFakeUrl(e.data.url).host)) {
        dispatch({ type: 'open', url: e.data.url, mode: e.data.mode ?? 'reuse' });
      } else {
        toast.warning('Adresse hors de la démo', { description: e.data.url });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // The window's own hash is a deep link: `#support.app/jalon/tickets/48262` opens that page.
  useEffect(() => {
    const onHash = () => {
      const url = decodeURIComponent(window.location.hash.slice(1));
      if (url && toolOfHost(parseFakeUrl(url).host)) dispatch({ type: 'open', url, mode: 'reuse' });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // The active page's title is the window's.
  useEffect(() => {
    if (active) document.title = `${tabTitle(active)} · démo POpilot`;
  }, [active]);

  // The window's hash follows the active page (`#support.app/jalon/tickets/48262`): reloading
  // the demo, or copying its address, gives back that page. `replaceState` fires no `hashchange`.
  const activeUrl = active ? currentUrl(active) : NEW_TAB;
  useEffect(() => {
    const hash = activeUrl === NEW_TAB ? '' : `#${activeUrl}`;
    if (decodeURIComponent(window.location.hash) === hash) return;
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', `${pathname}${search}${hash}`);
  }, [activeUrl]);

  const go = (value: string) => {
    if (!active) return;
    const url = value.replace(/^[a-z]+:\/\//i, '');
    dispatch({ type: 'navigate', id: active.id, url });
  };

  if (!active) return null;
  const url = currentUrl(active);

  return (
    <TipProvider>
      <div className="flex h-full flex-col overflow-hidden bg-[#15142a] text-ink-900">
        {/* Tab strip */}
        <div
          className="flex h-[42px] shrink-0 items-end pt-[7px]"
          role="tablist"
          aria-label="Onglets"
        >
          <div className="flex h-full items-center self-center pb-[5px]">
            <TrafficLights />
          </div>
          <div className="flex min-w-0 flex-1 items-end">
            {state.tabs.map((t) => (
              <ChromeTab
                key={t.id}
                tab={t}
                active={t.id === active.id}
                onActivate={() => dispatch({ type: 'activate', id: t.id })}
                onClose={() => dispatch({ type: 'close', id: t.id })}
              />
            ))}
            <Tip content="Nouvel onglet" side="bottom">
              <button
                type="button"
                aria-label="Nouvel onglet"
                onClick={() => dispatch({ type: 'new-tab' })}
                className="mb-[5px] ml-1 inline-flex size-7 shrink-0 items-center justify-center self-center rounded-full text-white/80 transition-colors hover:bg-white/12"
              >
                <Plus className="size-4" />
              </button>
            </Tip>
          </div>
          <button
            type="button"
            aria-label="Rechercher dans les onglets"
            className="mr-2 mb-[5px] inline-flex size-7 shrink-0 items-center justify-center self-center rounded-full text-white/70 hover:bg-white/12"
          >
            <ChevronDown className="size-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex h-11 shrink-0 items-center gap-1 border-b border-ink-200 bg-[#fbfbfd] px-2">
          <ToolbarButton
            label="Précédente"
            disabled={active.index === 0}
            onClick={() => dispatch({ type: 'back', id: active.id })}
          >
            <ArrowLeft />
          </ToolbarButton>
          <ToolbarButton
            label="Suivante"
            disabled={active.index >= active.history.length - 1}
            onClick={() => dispatch({ type: 'forward', id: active.id })}
          >
            <ArrowRight />
          </ToolbarButton>
          <ToolbarButton
            label={active.loading ? 'Arrêter' : 'Actualiser'}
            onClick={() =>
              active.loading
                ? dispatch({ type: 'loaded', id: active.id })
                : dispatch({ type: 'reload', id: active.id })
            }
          >
            {active.loading ? <X /> : <RotateCw />}
          </ToolbarButton>
          <div className="mx-1.5 flex min-w-0 flex-1">
            <Omnibox key={`${active.id}:${url}`} url={url} onSubmit={go} />
          </div>
          <DemoMenu
            onReset={async () => {
              // The world's data, on the demo's server (the shell's Worker); then the tabs.
              const done = await resetWorld();
              if (typeof done === 'object') {
                toast.error('Réinitialisation refusée', { description: done.refused });
                return;
              }
              dispatch({ type: 'reset' });
              setVisited(new Set());
              if (done) {
                toast.success('Démo réinitialisée', {
                  description: 'Données, commentaires et validations reviennent à l’état d’avant.',
                });
              } else {
                toast.success('Onglets réinitialisés', {
                  description:
                    'Chaque outil revient à sa page d’accueil (pas de serveur de démo ici).',
                });
              }
            }}
            onOpen={(u) => dispatch({ type: 'open', url: u, mode: 'reuse' })}
            onWelcome={() => {
              setWelcome(true);
              rememberWelcomeClosed(false);
            }}
          />
          <span
            className="ml-1.5 inline-flex size-7 items-center justify-center rounded-full bg-[linear-gradient(140deg,#a78bfa,#6250d6)] text-[11px] font-semibold text-white ring-2 ring-white"
            title="Camille Martin, Product Owner chez Jalon"
          >
            CM
          </span>
          <ToolbarButton label="Personnaliser et contrôler">
            <EllipsisVertical />
          </ToolbarButton>
        </div>

        {welcome ? <WelcomeBubble onClose={closeWelcome} /> : null}

        {/* Pages */}
        <main className="relative min-h-0 flex-1 bg-white">
          {state.tabs.map((t) => {
            const isActive = t.id === active.id;
            const tUrl = currentUrl(t);
            if (tUrl === NEW_TAB) {
              return isActive ? (
                <NewTabPage
                  key={`${t.id}:new`}
                  onOpen={(u) => dispatch({ type: 'navigate', id: t.id, url: u })}
                />
              ) : null;
            }
            if (!visited.has(t.id) && !isActive) return null;
            return (
              <TabFrame
                // The era (`epoch`) makes every frame a new page after a reset; the doc holds no
                // world data and keeps its page (a deck being shown).
                key={`${t.id}:${hostOf(tUrl)}:${state.reloads[t.id] ?? 0}:${toolOfTab(t)?.id === 'doc' ? 0 : state.epoch}`}
                tab={t}
                active={isActive}
                register={register}
                onLoaded={() => dispatch({ type: 'loaded', id: t.id })}
              />
            );
          })}
        </main>
      </div>
      <Toaster />
    </TipProvider>
  );
}
