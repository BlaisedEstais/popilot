/**
 * A tool's front-end, served by its own Worker (docs/v2/architecture.md § 5): Vite builds it into
 * `apps/<app>/dist` with `base: '/<app>/'`, the Worker's `assets` binding holds it, and the Worker
 * runs first (`run_worker_first`) so that the page itself is served in the visitor's world:
 *
 * - `/` (and `/index.html`): the built `index.html`, with the world written in it as a JSON data
 *   block (`<script type="application/json" id="popilot-world">`: not run, the page reads it), and
 *   the demo's security headers;
 * - any other file (`/assets/…`, fonts): straight from the assets, without the world.
 *
 * Security: scripts only from the site (and the nonce); styles from the site and inline (the toasts
 * and the menus of the design system add `<style>` elements and inline styles at run time: a nonce
 * cannot follow them, and an inline style runs no code).
 */
import { escapeHtml, securityHeaders } from '@popilot/platform/worker';
import { shortWorldId, type WorldRef } from '@popilot/platform/world';

/** What the page learns about its world (the full id stays with the gateway's HttpOnly cookie). */
export interface PageWorld {
  readonly app: string;
  /** Short form of the world id (`w4k2…x7q`), to tell two worlds apart on screen. */
  readonly world: string;
  readonly generation: number;
  /** Where the app is mounted at the gateway (`/jalon/`). */
  readonly mount: string;
  /** « génération 2 », for the footers of the screens. */
  readonly label: string;
}

/** The headers of a tool's page: the demo's, with inline styles allowed. */
export function frontHeaders(nonce: string, origin: string): Record<string, string> {
  const headers = securityHeaders(nonce, origin);
  const csp = headers['content-security-policy'] ?? '';
  headers['content-security-policy'] = csp.replace(
    /style-src [^;]*/,
    "style-src 'self' 'unsafe-inline'",
  );
  return headers;
}

/** The world's data block, written before `</head>`. */
export function worldBlock(info: PageWorld): string {
  // JSON in HTML: `<` escaped so that no text can close the script element.
  const data = JSON.stringify(info).replaceAll('<', '\\u003c');
  return `<script type="application/json" id="popilot-world">${data}</script>`;
}

function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/=+$/, '');
}

/** The page shown when the front was not built (`wrangler dev` before `vite build`). */
function notBuilt(app: string, info: PageWorld): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(app)}</title></head>
<body style="font:15px system-ui;padding:40px;color:#171628;background:#f9f9fc">
<h1 style="font-size:20px">Le front de « ${escapeHtml(app)} » n’est pas construit</h1>
<p>Construire : <code>scripts/lourd.sh pnpm --filter @popilot/${escapeHtml(app)} build</code>, puis recharger.</p>
<p>Monde ${escapeHtml(info.world)} · ${escapeHtml(info.label)}</p>
</body></html>`;
}

/**
 * Serves the front: the page with its world for `/`, the built files otherwise. `assets` is the
 * Worker's `ASSETS` binding (absent when the front was not bound).
 */
export async function serveFront(
  request: Request,
  assets: Fetcher | undefined,
  options: { app: string; ref: WorldRef | null; mount: string },
): Promise<Response> {
  const url = new URL(request.url);
  const isPage = url.pathname === '/' || url.pathname === '/index.html';
  if (!isPage) {
    if (assets === undefined) return new Response('Introuvable.', { status: 404 });
    return assets.fetch(request);
  }
  if (options.ref === null)
    return new Response('Aucun monde : ouvrez la démo par sa page d’accueil.', { status: 401 });
  const info: PageWorld = {
    app: options.app,
    world: shortWorldId(options.ref.world),
    generation: options.ref.generation,
    mount: options.mount,
    label: `génération ${options.ref.generation}`,
  };
  const nonce = newNonce();
  let body: string;
  const page =
    assets === undefined ? null : await assets.fetch(new Request(new URL('/', request.url)));
  if (page?.ok) {
    const text = await page.text();
    body = text.includes('</head>')
      ? text.replace('</head>', `${worldBlock(info)}</head>`)
      : `${worldBlock(info)}${text}`;
  } else body = notBuilt(options.app, info);
  const headers = new Headers(frontHeaders(nonce, url.origin));
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
}
