/**
 * The demo's short address, `https://popilot.pages.dev` (docs/v2/architecture.md § 14): a Cloudflare
 * Pages project named `popilot` whose only code is this file (advanced mode, `_worker.js`). It hands
 * every request, as it is, to the gateway (Worker `popilot`) through a service binding: same URL,
 * same headers, same body. The gateway thus sees `popilot.pages.dev` as its own origin, so the world
 * cookie (host-only), the same-origin checks, the security headers, the WebSockets and the MCP token
 * work there exactly as on `popilot.btdestais-615.workers.dev`, which keeps working too.
 *
 * Self-contained on purpose (no import, only types to strip, only the default export: a Worker's
 * named exports are its entrypoints): `scripts/v2/deploy.ts` strips
 * the types into `apps/shell/pages/dist/_worker.js` and deploys that folder with `wrangler pages
 * deploy`.
 */

/** The address the demo gives; a deployment's own address (`<hash>.popilot.pages.dev`) leads there. */
const CANONICAL_HOST = 'popilot.pages.dev';

export interface PagesProxyEnv {
  /** The gateway, Worker `popilot` (`apps/shell/pages/wrangler.jsonc`, `services`). */
  readonly GATEWAY: { fetch(request: Request): Promise<Response> };
}

/**
 * A deployment's own address (`3f2a1b.popilot.pages.dev`, made by Pages at each upload) sends to
 * the canonical one, so that a visitor never has a world on two origins; anything else (the
 * canonical address, `localhost` under `wrangler pages dev`) is passed on.
 */
function canonicalRedirect(url: URL): string | null {
  if (url.hostname === CANONICAL_HOST || !url.hostname.endsWith(`.${CANONICAL_HOST}`)) return null;
  return `https://${CANONICAL_HOST}${url.pathname}${url.search}`;
}

export default {
  async fetch(request: Request, env: PagesProxyEnv): Promise<Response> {
    const location = canonicalRedirect(new URL(request.url));
    if (location !== null) return new Response(null, { status: 308, headers: { location } });
    // The request itself, not a copy: a copy could lose the WebSocket upgrade or the body's stream.
    return env.GATEWAY.fetch(request);
  },
};
