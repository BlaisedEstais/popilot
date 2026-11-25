/**
 * The shell's Worker (`popilot`), the demo's only public address: the gateway in front of every app
 * and the fake browser (docs/v2/architecture.md § « Une adresse, une passerelle »).
 *
 * - `/` : the fake browser; the first visit makes the visitor's world (cookie `popilot_world`).
 * - `/_world`, `/_world/reset` : the world, and « Réinitialiser ».
 * - `/<app>/…` : passed to the app's Worker (service binding) without the mount, with the world
 *   checked here and given in `x-popilot-world` / `x-popilot-generation`; whatever the browser sent
 *   under those names is dropped. The answer carries the generation back (`x-popilot-generation`),
 *   so that a page loaded before a reset knows it is out of date. After a write that succeeded on a tool, POpilot gets a signal
 *   (`nudge.ts`), once the answer is gone.
 */
import { APPS, type AppId } from '@popilot/platform/apps';
import {
  appRequestUrl,
  forwardedHeaders,
  readCookie,
  routeRequest,
  worldCookie,
} from '@popilot/platform/gateway';
import {
  html,
  isSameOrigin,
  json,
  newNonce,
  problem,
  securityHeaders,
} from '@popilot/platform/worker';
import {
  GENERATION_HEADER,
  isMcpPath,
  isWorldId,
  MOUNT_HEADER,
  newWorldId,
  parseMcpToken,
  shortWorldId,
  WORLD_COOKIE,
  WORLD_HEADER,
  WORLD_TTL_DAYS,
  type WorldRef,
} from '@popilot/platform/world';
import type { Env } from './env.ts';
import { minimalBrowser } from './minimal-browser.ts';
import { scheduleNudge } from './nudge.ts';
import { resetLimitMessage, type WorldInfo } from './world-registry.ts';

export { World } from './world.ts';

function appBinding(env: Env, app: AppId): Fetcher {
  const bindings: Record<AppId, Fetcher> = {
    popilot: env.POPILOT,
    jalon: env.JALON,
    support: env.SUPPORT,
    inbox: env.INBOX,
    feedback: env.FEEDBACK,
    backoffice: env.BACKOFFICE,
    analytics: env.ANALYTICS,
  };
  return bindings[app];
}

/** A page load (a new world may be made for it), as opposed to a script's call. */
function isNavigation(request: Request): boolean {
  const mode = request.headers.get('sec-fetch-mode');
  if (mode !== null) return mode === 'navigate';
  return request.method === 'GET' && (request.headers.get('accept') ?? '').includes('text/html');
}

interface ResolvedWorld {
  readonly info: WorldInfo;
  /** Set when the world was just made: the cookie to give the browser. */
  readonly setCookie: string | null;
}

/** Too many new worlds from one address within a minute. */
class TooManyWorlds extends Error {}

function worldStub(env: Env, world: string) {
  return env.WORLD.get(env.WORLD.idFromName(world));
}

/** The visitor's world from the cookie, checked; a new one when allowed and needed. */
async function resolveWorld(
  request: Request,
  env: Env,
  create: boolean,
): Promise<ResolvedWorld | null> {
  const fromCookie = readCookie(request.headers.get('cookie'), WORLD_COOKIE);
  if (isWorldId(fromCookie)) {
    const info = await worldStub(env, fromCookie).open(null);
    if (info !== null) return { info, setCookie: null };
  }
  if (!create) return null;
  // New worlds are rate-limited per address: a script making worlds in a loop would otherwise use
  // up the free plan's Durable Object writes for everyone.
  if (env.WORLD_LIMIT !== undefined) {
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const { success } = await env.WORLD_LIMIT.limit({ key });
    if (!success) throw new TooManyWorlds();
  }
  const world = newWorldId();
  const info = await worldStub(env, world).open(world);
  if (info === null) throw new Error('The new world was not made.');
  return { info, setCookie: worldCookie(WORLD_COOKIE, world, WORLD_TTL_DAYS) };
}

/** What a page may know of its world (the full id stays in the HttpOnly cookie). */
function publicWorld(info: WorldInfo) {
  return {
    world: shortWorldId(info.world),
    generation: info.generation,
    createdAt: info.createdAt,
    resets: info.resets,
  };
}

const NO_WORLD = () =>
  problem(
    401,
    'no_world',
    'Aucun monde pour cette requête : ouvrez d’abord la démo, sa page d’accueil en crée un.',
  );

/** 429 for « Réinitialiser » past its limit, with the wait in words and in `Retry-After`. */
function tooManyResets(retryAfterSec: number): Response {
  const res = problem(429, 'too_many_resets', resetLimitMessage(retryAfterSec));
  res.headers.set('retry-after', String(retryAfterSec));
  return res;
}

async function worldApi(request: Request, env: Env, path: string): Promise<Response> {
  if (path === '/_world') {
    if (request.method !== 'GET') return problem(405, 'method', 'Méthode non prise en charge.');
    const resolved = await resolveWorld(request, env, false);
    return resolved === null ? NO_WORLD() : json(publicWorld(resolved.info));
  }
  if (path === '/_world/reset') {
    if (request.method !== 'POST') return problem(405, 'method', 'Méthode non prise en charge.');
    if (!isSameOrigin(request))
      return problem(
        403,
        'cross_site',
        'Réinitialisation refusée : elle doit venir de la démo elle-même.',
      );
    const id = readCookie(request.headers.get('cookie'), WORLD_COOKIE);
    if (!isWorldId(id)) return NO_WORLD();
    // Each reset makes every app seed a new generation: a script looping resets would use up the
    // plan's Durable Object writes for everyone (jury review of 24/11, 🔥 13).
    if (env.RESET_LIMIT !== undefined) {
      const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
      const { success } = await env.RESET_LIMIT.limit({ key });
      if (!success)
        return problem(
          429,
          'too_many_resets',
          'Trop de réinitialisations à la suite : attendez une minute avant de recommencer.',
        );
    }
    // Then the exact count, per world, in its own object (seconde revue du 25/11: the binding above
    // is approximate, 13 resets in a row all passed).
    const result = await worldStub(env, id).reset();
    if (result === null) return NO_WORLD();
    if ('limited' in result) return tooManyResets(result.retryAfterSec);
    return json(publicWorld(result));
  }
  if (path === '/_world/mcp-token') return mcpToken(request, env);
  return problem(404, 'not_found', 'Rien à cette adresse.');
}

/**
 * The security headers of the fake browser's page (built by Vite, no inline script): the platform's,
 * with the toasts' inline `<style>` and Vite's inlined font subsets (`data:`) allowed.
 */
function shellPageHeaders(origin: string): Record<string, string> {
  const headers = securityHeaders(undefined, origin);
  headers['content-security-policy'] = (headers['content-security-policy'] ?? '')
    .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
    .replace("font-src 'self'", "font-src 'self' data:");
  return headers;
}

/**
 * `/_world/mcp-token` (docs/v2/architecture.md § 12): the token that plugs the PO's Claude Code
 * into this world's MCP (`/popilot/mcp`, and each tool's `/<app>/mcp`). `GET`: whether there is one
 * (never the token); `POST`: a new one, shown once (the previous one stops working); `DELETE`:
 * revoked. From the demo's own pages only.
 */
async function mcpToken(request: Request, env: Env): Promise<Response> {
  if (!['GET', 'POST', 'DELETE'].includes(request.method))
    return problem(405, 'method', 'Méthode non prise en charge.');
  if (request.method !== 'GET' && !isSameOrigin(request))
    return problem(403, 'cross_site', 'Refusé : le jeton se gère depuis la démo elle-même.');
  const id = readCookie(request.headers.get('cookie'), WORLD_COOKIE);
  if (!isWorldId(id)) return NO_WORLD();
  const world = worldStub(env, id);
  if (request.method === 'GET') return json({ token: await world.mcpTokenInfo() });
  if (request.method === 'DELETE') {
    await world.revokeMcpToken();
    return json({ token: null });
  }
  const made = await world.newMcpToken();
  if (made === null) return NO_WORLD();
  const origin = new URL(request.url).origin;
  return json({
    token: made.token,
    createdAt: made.createdAt,
    url: `${origin}${APPS.popilot.mount}mcp`,
    command: `claude mcp add --transport http popilot ${origin}${APPS.popilot.mount}mcp --header "Authorization: Bearer ${made.token}"`,
  });
}

async function shell(request: Request, env: Env, path: string): Promise<Response> {
  if (path === '/healthz') return json({ ok: true, worker: 'popilot' });
  if (path === '/robots.txt')
    return new Response('User-agent: *\nDisallow: /\n', {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'max-age=3600' },
    });
  if (path === '/' || path === '/index.html') {
    // Each page load renews the cookie, so that a world lives 30 days after its last visit.
    const resolved = await resolveWorld(request, env, true);
    if (resolved === null) return NO_WORLD();
    const cookie = worldCookie(WORLD_COOKIE, resolved.info.world, WORLD_TTL_DAYS);
    if (env.ASSETS !== undefined) {
      const page = await env.ASSETS.fetch(new Request(new URL('/', request.url), request));
      const out = new Response(page.body, page);
      for (const [k, v] of Object.entries(shellPageHeaders(new URL(request.url).origin)))
        out.headers.set(k, v);
      out.headers.append('set-cookie', cookie);
      out.headers.set('cache-control', 'no-store');
      return out;
    }
    const nonce = newNonce();
    return html(minimalBrowser(resolved.info, nonce), nonce, { headers: { 'set-cookie': cookie } });
  }
  if (env.ASSETS !== undefined) return env.ASSETS.fetch(request);
  if (path === '/favicon.ico') return new Response(null, { status: 204 });
  return problem(404, 'not_found', 'Rien à cette adresse.');
}

async function toApp(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  url: URL,
  route: { app: AppId; path: string; needsWorld: boolean },
): Promise<Response> {
  const app = APPS[route.app];
  const own: Record<string, string> = { [MOUNT_HEADER]: app.mount };
  let setCookie: string | null = null;
  let world: WorldRef | null = null;
  let headers = request.headers;
  // An MCP client (the PO's Claude Code) has no cookie: its token names and proves its world. The
  // token goes no further than here.
  const token = isMcpPath(route.path) ? parseMcpToken(request.headers.get('authorization')) : null;
  if (token !== null) {
    const info = await worldStub(env, token.world).checkMcpToken(token.secret);
    if (info === null)
      return problem(
        401,
        'bad_token',
        'Jeton du MCP inconnu ou révoqué : créez-en un dans POpilot.',
      );
    world = { world: info.world, generation: info.generation };
    own[WORLD_HEADER] = info.world;
    own[GENERATION_HEADER] = String(info.generation);
    headers = new Headers(request.headers);
    headers.delete('authorization');
  } else if (route.needsWorld) {
    const resolved = await resolveWorld(request, env, isNavigation(request));
    if (resolved === null) return NO_WORLD();
    world = { world: resolved.info.world, generation: resolved.info.generation };
    own[WORLD_HEADER] = resolved.info.world;
    own[GENERATION_HEADER] = String(resolved.info.generation);
    setCookie = resolved.setCookie;
  }
  const forwarded = new Request(appRequestUrl(url.origin, route.path), {
    method: request.method,
    headers: forwardedHeaders(headers, own, WORLD_COOKIE),
    body: request.method === 'GET' || request.method === 'HEAD' ? null : request.body,
    redirect: 'manual',
  });
  const response = await appBinding(env, route.app).fetch(forwarded);
  // A write that succeeded on a tool wakes POpilot, after the answer (never awaited here).
  if (world !== null)
    scheduleNudge(ctx, env.POPILOT, world, route.app, request.method, route.path, response);
  // A WebSocket's answer (101) goes back as it is: copying it would lose the socket.
  if (response.status === 101) return response;
  const out = new Response(response.body, response);
  if (setCookie !== null) out.headers.append('set-cookie', setCookie);
  // The world's generation on every answer: a page loaded before a reset sees a newer one and
  // has the fake browser rebuild its tabs (`noticeGeneration`, `@popilot/ui/bridge`; bug of 25/11).
  if (world !== null) out.headers.set(GENERATION_HEADER, String(world.generation));
  return out;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const route = routeRequest(url);
    try {
      switch (route.kind) {
        case 'redirect':
          return new Response(null, { status: 308, headers: { location: route.location } });
        case 'not-found':
          return problem(404, 'not_found', 'Rien à cette adresse.');
        case 'world':
          return await worldApi(request, env, route.path);
        case 'shell':
          return await shell(request, env, route.path);
        case 'app':
          return await toApp(request, env, ctx, url, route);
      }
    } catch (error) {
      if (error instanceof TooManyWorlds)
        return problem(
          429,
          'too_many_worlds',
          'Trop de nouveaux mondes depuis cette adresse : réessayez dans une minute.',
        );
      console.error('gateway', route.kind, error instanceof Error ? error.message : String(error));
      return problem(502, 'gateway', 'La démo n’a pas pu répondre. Réessayez dans un instant.');
    }
  },
} satisfies ExportedHandler<Env>;
