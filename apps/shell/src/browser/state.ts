/**
 * The state of the fake browser: its tabs, each with its own history of fake URLs
 * (« popilot.app/a-valider »), and the active one. A pure reducer: the frames are told what to
 * show by the component (`Browser.tsx`), from this state.
 */
import { parseFakeUrl } from '@popilot/ui/bridge';
import { TOOLS, toolOfHost } from '@popilot/ui/tools';

export const NEW_TAB = 'nouvel-onglet';

export interface Tab {
  id: string;
  history: string[];
  index: number;
  /** The page's title, as the app reported it. */
  title?: string;
  loading: boolean;
}

export interface BrowserState {
  tabs: Tab[];
  activeId: string;
  /** Bumped by « reload »: the frame of that tab is rebuilt. */
  reloads: Record<string, number>;
  /**
   * The world's era as the browser knows it: bumped by each reset (« Démo › Réinitialiser la
   * démo », POpilot's « Réinitialiser », a page that saw a newer generation). It is part of every
   * frame's key, so each frame is a new page afterwards. Before (bug of 25/11), the menu's reset
   * rebuilt the state with `reloads` at zero: a tab never reloaded kept the same key, so its old
   * page stayed, with the data of before and its live channel on the old generation (POpilot's
   * cockpit stuck at « 1 sur 6 » on the next test).
   */
  epoch: number;
  nextId: number;
}

export type Action =
  | { type: 'activate'; id: string }
  | { type: 'close'; id: string }
  | { type: 'new-tab' }
  | { type: 'open'; url: string; mode: 'reuse' | 'new' }
  | { type: 'navigate'; id: string; url: string }
  | { type: 'navigated'; id: string; path: string; title?: string; replace?: boolean }
  | { type: 'back'; id: string }
  | { type: 'forward'; id: string }
  | { type: 'reload'; id: string }
  | { type: 'loaded'; id: string }
  /**
   * The world was reset from a tab (POpilot's « Réinitialiser », `reset`: that tab keeps its page),
   * or a tab saw a newer generation (`generation`): every frame rebuilt, the tools at their home.
   */
  | { type: 'world-reset'; from: string; reason: 'reset' | 'generation' }
  /** « Démo › Réinitialiser la démo »: the demo's opening again, every frame a new page. */
  | { type: 'reset' };

export function currentUrl(tab: Tab): string {
  return tab.history[tab.index] ?? NEW_TAB;
}

export function hostOf(url: string): string {
  return url === NEW_TAB ? '' : parseFakeUrl(url).host;
}

/** The demo's opening: one tab per tool, POpilot first and active (or the URL asked for). */
export function initialState(startUrl?: string): BrowserState {
  const tabs: Tab[] = TOOLS.map((t, i) => ({
    id: `t${i + 1}`,
    history: [`${t.host}${t.home}`],
    index: 0,
    loading: i === 0,
  }));
  let activeId = tabs[0]?.id ?? 't1';
  if (startUrl) {
    const { host } = parseFakeUrl(startUrl);
    const i = TOOLS.findIndex((t) => t.host === host);
    const tab = tabs[i];
    if (tab) {
      tab.history = [startUrl];
      activeId = tab.id;
    }
  }
  for (const tab of tabs) tab.loading = tab.id === activeId;
  return { tabs, activeId, reloads: {}, epoch: 0, nextId: tabs.length + 1 };
}

function updateTab(state: BrowserState, id: string, fn: (t: Tab) => Tab): BrowserState {
  return { ...state, tabs: state.tabs.map((t) => (t.id === id ? fn(t) : t)) };
}

function push(tab: Tab, url: string, title?: string): Tab {
  const sameHost = hostOf(currentUrl(tab)) === hostOf(url);
  return {
    ...tab,
    history: [...tab.history.slice(0, tab.index + 1), url],
    index: tab.index + 1,
    title: sameHost ? (title ?? tab.title) : title,
    loading: !sameHost,
  };
}

export function reducer(state: BrowserState, action: Action): BrowserState {
  switch (action.type) {
    case 'activate':
      return { ...state, activeId: action.id };
    case 'new-tab': {
      const id = `t${state.nextId}`;
      const tab: Tab = { id, history: [NEW_TAB], index: 0, loading: false };
      return { ...state, tabs: [...state.tabs, tab], activeId: id, nextId: state.nextId + 1 };
    }
    case 'close': {
      const i = state.tabs.findIndex((t) => t.id === action.id);
      if (i < 0) return state;
      const tabs = state.tabs.filter((t) => t.id !== action.id);
      if (tabs.length === 0) {
        // The last tab closed: a new tab, never an empty window (closing is only make-believe).
        const id = `t${state.nextId}`;
        return {
          ...state,
          tabs: [{ id, history: [NEW_TAB], index: 0, loading: false }],
          activeId: id,
          nextId: state.nextId + 1,
        };
      }
      const activeId =
        state.activeId === action.id
          ? (tabs[Math.min(i, tabs.length - 1)]?.id ?? tabs[0]?.id ?? '')
          : state.activeId;
      return { ...state, tabs, activeId };
    }
    case 'open': {
      const { host } = parseFakeUrl(action.url);
      if (action.mode === 'reuse') {
        const existing = state.tabs.find((t) => hostOf(currentUrl(t)) === host);
        if (existing) {
          const next = currentUrl(existing) === action.url ? existing : push(existing, action.url);
          return { ...updateTab(state, existing.id, () => next), activeId: existing.id };
        }
      }
      const id = `t${state.nextId}`;
      const tab: Tab = { id, history: [action.url], index: 0, loading: true };
      return { ...state, tabs: [...state.tabs, tab], activeId: id, nextId: state.nextId + 1 };
    }
    case 'navigate':
      return updateTab(state, action.id, (t) =>
        currentUrl(t) === action.url ? t : push(t, action.url),
      );
    case 'navigated':
      return updateTab(state, action.id, (t) => {
        const url = `${hostOf(currentUrl(t))}${action.path}`;
        if (currentUrl(t) === url) return { ...t, title: action.title ?? t.title, loading: false };
        if (action.replace) {
          // The app just loaded and landed elsewhere (its home for « jalon.app/ »): that address
          // replaces the one asked, so « Précédente » does not lead back to a page that redirects.
          const history = [...t.history];
          history[t.index] = url;
          return { ...t, history, title: action.title ?? t.title, loading: false };
        }
        // An in-app link: a new entry, on the same tool.
        return { ...push(t, url, action.title), loading: false };
      });
    case 'back':
      return updateTab(state, action.id, (t) =>
        t.index > 0
          ? {
              ...t,
              index: t.index - 1,
              loading: hostOf(t.history[t.index - 1] ?? '') !== hostOf(currentUrl(t)),
            }
          : t,
      );
    case 'forward':
      return updateTab(state, action.id, (t) =>
        t.index < t.history.length - 1
          ? {
              ...t,
              index: t.index + 1,
              loading: hostOf(t.history[t.index + 1] ?? '') !== hostOf(currentUrl(t)),
            }
          : t,
      );
    case 'reload':
      return {
        ...updateTab(state, action.id, (t) => ({ ...t, loading: currentUrl(t) !== NEW_TAB })),
        reloads: { ...state.reloads, [action.id]: (state.reloads[action.id] ?? 0) + 1 },
      };
    case 'loaded':
      return updateTab(state, action.id, (t) => ({ ...t, loading: false }));
    case 'reset':
      // The demo's opening (POpilot's dashboard first), in a new era: no frame of before stays.
      return { ...initialState(), epoch: state.epoch + 1 };
    case 'world-reset': {
      const tabs = state.tabs.map((t) => {
        const tool = toolOfTab(t);
        // The doc holds no world data; the tab that reset keeps its page (it is rebuilt too).
        if (!tool || tool.id === 'doc') return t;
        if (t.id === action.from && action.reason === 'reset') {
          return { ...t, loading: t.id === state.activeId };
        }
        return {
          ...t,
          history: [`${tool.host}${tool.home}`],
          index: 0,
          title: undefined,
          loading: t.id === state.activeId,
        };
      });
      return { ...state, tabs, epoch: state.epoch + 1 };
    }
  }
}

/** The tool of a tab's current page, if it is one of the demo's. */
export function toolOfTab(tab: Tab) {
  return toolOfHost(hostOf(currentUrl(tab)));
}
