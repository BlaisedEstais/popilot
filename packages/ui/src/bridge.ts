/**
 * How the fake browser (apps/shell) and the apps in its tabs talk. Each tool is its own document
 * in an iframe (cahier V2, § 2: each tool has its own code), so they speak by `postMessage`:
 *
 *   app → browser  `navigated`  the app's page changed (an in-app link): the address bar and the
 *                               tab's title follow, and the tab's history grows. The first word of
 *                               a freshly loaded app says `replace`: where it landed replaces the
 *                               address asked (« jalon.app/ » → « jalon.app/projets »), so that
 *                               « Précédente » never comes back to a page that sends you forward.
 *   app → browser  `open`       open a fake URL of the demo (« support.app/jalon/tickets/48262 »):
 *                               in the tab already on that tool (`reuse`, the default) or a new one.
 *   app → browser  `world-reset` the visitor's world was just put back to its state « avant » (the
 *                               « Réinitialiser » of POpilot, `reason: 'reset'`), or an app saw a
 *                               newer generation than its page's (`reason: 'generation'`: reset
 *                               elsewhere, another window): every tab is rebuilt as a new page, the
 *                               tools back to their home page, so that none shows the data of before
 *                               nor listens to the old generation (bug of 25/11, see below).
 *   browser → app  `goto`       show this path (back, forward, the address bar).
 *
 * Each side checks who speaks: the browser only listens to its own frames, an app only to its
 * parent. Nothing sensitive goes through (paths and titles of a fake demo).
 */

export const BRIDGE = 'popilot-bridge' as const;

export type ToBrowser =
  | { bridge: typeof BRIDGE; type: 'navigated'; path: string; title?: string; replace?: boolean }
  | { bridge: typeof BRIDGE; type: 'open'; url: string; mode?: 'reuse' | 'new' }
  | { bridge: typeof BRIDGE; type: 'world-reset'; reason?: 'reset' | 'generation' };

export type ToApp = { bridge: typeof BRIDGE; type: 'goto'; path: string };

type Without<T> = T extends unknown ? Omit<T, 'bridge'> : never;

export function isToBrowser(data: unknown): data is ToBrowser {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { bridge?: unknown }).bridge === BRIDGE &&
    ((data as { type?: unknown }).type === 'navigated' ||
      (data as { type?: unknown }).type === 'open' ||
      (data as { type?: unknown }).type === 'world-reset')
  );
}

export function isToApp(data: unknown): data is ToApp {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { bridge?: unknown }).bridge === BRIDGE &&
    (data as { type?: unknown }).type === 'goto' &&
    typeof (data as { path?: unknown }).path === 'string'
  );
}

/** Whether this page runs in a tab of the fake browser. */
export function inBrowser(): boolean {
  try {
    return typeof window !== 'undefined' && window.parent !== window;
  } catch {
    return false;
  }
}

function post(message: Without<ToBrowser>): boolean {
  if (!inBrowser()) return false;
  window.parent.postMessage({ bridge: BRIDGE, ...message }, '*');
  return true;
}

/**
 * Tells the browser where the app now is (path and title of the page). `replace`: the app has just
 * loaded, its path replaces the tab's current address instead of adding an entry.
 */
export function reportLocation(path: string, title?: string, replace = false): boolean {
  return post(
    replace ? { type: 'navigated', path, title, replace } : { type: 'navigated', path, title },
  );
}

/**
 * Opens a fake URL of the demo in the browser: « support.app/jalon/tickets/48262 ». Returns false
 * outside the browser (a page opened on its own), where nothing happens.
 */
export function openInBrowser(url: string, mode: 'reuse' | 'new' = 'reuse'): boolean {
  return post({ type: 'open', url, mode });
}

/**
 * Tells the browser that the world was reset (POpilot's « Réinitialiser »), or that this page saw a
 * newer generation (`'generation'`): every tab is rebuilt. Returns false outside the browser, where
 * the page reloads itself.
 */
export function reportWorldReset(reason: 'reset' | 'generation' = 'reset'): boolean {
  return post({ type: 'world-reset', reason });
}

/**
 * The world's generation, as the gateway gives it on every answer of an app (header
 * `x-popilot-generation`, apps/shell/worker) and as POpilot's live channel says it (`hello`).
 * « Réinitialiser » raises it: a page loaded before shows the world of before and listens to the
 * old generation's channel (the bug of 25/11: after « Démo › Réinitialiser la démo », POpilot's
 * frame stayed at « 1 sur 6 »). The first generation a page sees is its own; a newer one means the
 * world was reset elsewhere: the page has the browser rebuild every tab (or reloads itself outside
 * the browser), once.
 */
export const GENERATION_HEADER = 'x-popilot-generation';

let pageGeneration: number | null = null;
let recalibrating = false;

/** Notes a generation seen by this page (an answer, a channel's hello); acts on a newer one. */
export function noticeGeneration(value: number | string | null | undefined): void {
  const generation = typeof value === 'string' ? Number(value) : value;
  if (typeof generation !== 'number' || !Number.isSafeInteger(generation) || generation < 1) return;
  if (pageGeneration === null) {
    pageGeneration = generation;
    return;
  }
  if (generation <= pageGeneration || recalibrating) return;
  recalibrating = true;
  if (!reportWorldReset('generation') && typeof window !== 'undefined') window.location.reload();
}

let watching = false;

/**
 * Watches the generation on every answer the page fetches (its own API, behind the gateway): one
 * wrapper around `fetch`, installed once per page. The answer itself is untouched.
 */
export function watchGeneration(): void {
  if (watching || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  watching = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await original(input, init);
    try {
      noticeGeneration(res.headers.get(GENERATION_HEADER));
    } catch {
      // An opaque answer has no headers to read.
    }
    return res;
  };
}

/** Listens to the browser's `goto` (back, forward, address bar); returns the unsubscribe. */
export function onGoto(handler: (path: string) => void): () => void {
  const listen = (e: MessageEvent) => {
    if (e.source !== window.parent) return;
    if (isToApp(e.data)) handler(e.data.path);
  };
  window.addEventListener('message', listen);
  return () => window.removeEventListener('message', listen);
}

/** Splits a fake URL into its host and path: « support.app/jalon/t/1 » → host, « /jalon/t/1 ». */
export function parseFakeUrl(url: string): { host: string; path: string } {
  const clean = url.trim().replace(/^[a-z]+:\/\//i, '');
  const slash = clean.indexOf('/');
  const host = (slash < 0 ? clean : clean.slice(0, slash)).toLowerCase();
  const path = slash < 0 ? '/' : clean.slice(slash) || '/';
  return { host, path };
}
