/**
 * Where the gateway sends a request (docs/v2/architecture.md § « Une adresse, une passerelle »).
 * One public address serves everything, same origin: the fake browser at `/`, the world's own API
 * at `/_world/…`, and each app under `/<app>/…`, passed to the app's Worker with the mount removed
 * (an app answers at `/`, `/api/…`, `/ws`, `/mcp`, whatever its mount). Pure: tested in Node.
 */
import { APPS, type AppId, isAppId } from './apps.ts';
import { INTERNAL_HEADER_PREFIX } from './world.ts';

/** What the gateway does with a request. */
export type Route =
  /** The fake browser itself (its page and its files). */
  | { readonly kind: 'shell'; readonly path: string }
  /** The world's own API (`/_world`, `/_world/reset`…). */
  | { readonly kind: 'world'; readonly path: string }
  /** An app without its trailing slash: redirected to its mount. */
  | { readonly kind: 'redirect'; readonly location: string }
  /** A request for an app: `path` is what the app sees, query string included. */
  | {
      readonly kind: 'app';
      readonly app: AppId;
      readonly path: string;
      /** Whether the app needs the world for it (pages, API, WebSocket, MCP; not hashed files). */
      readonly needsWorld: boolean;
    }
  /** A path no one serves from outside (an app's `/internal/…`). */
  | { readonly kind: 'not-found' };

/** Paths of an app that only other Workers may call, never a browser. */
const INTERNAL_PREFIX = '/internal/';

/** A file that does not depend on the world: built assets, fonts, images, icons. */
const STATIC_FILE =
  /^\/(?:assets\/|fonts\/|favicon|robots\.txt$)|\.(?:js|mjs|css|map|woff2?|png|svg|ico|webp|jpg|jpeg|gif|txt)$/i;

/** Routes a URL (its path and query only). */
export function routeRequest(url: URL): Route {
  const { pathname, search } = url;
  if (pathname === '/_world' || pathname.startsWith('/_world/'))
    return { kind: 'world', path: pathname };
  const match = /^\/([a-z]+)(\/.*)?$/.exec(pathname);
  const first = match?.[1];
  if (first !== undefined && isAppId(first)) {
    const rest = match?.[2];
    if (rest === undefined) return { kind: 'redirect', location: `${APPS[first].mount}${search}` };
    if (rest.startsWith(INTERNAL_PREFIX) || rest === '/internal') return { kind: 'not-found' };
    return {
      kind: 'app',
      app: first,
      path: `${rest}${search}`,
      needsWorld: !STATIC_FILE.test(rest),
    };
  }
  return { kind: 'shell', path: pathname };
}

/**
 * The headers of a request as an app receives them: everything the browser sent, except the
 * headers only the gateway may set (`x-popilot-…`) and the world cookie (the gateway passes the
 * world it checked, never the raw cookie); then the gateway's own. An app's own cookies go through
 * (each app scopes them to its mount: `Path=/popilot/`).
 */
export function forwardedHeaders(
  incoming: Headers,
  own: Record<string, string>,
  worldCookieName: string,
): Headers {
  const out = new Headers();
  for (const [name, value] of incoming) {
    const lower = name.toLowerCase();
    if (lower.startsWith(INTERNAL_HEADER_PREFIX)) continue;
    if (lower === 'cookie') {
      const kept = withoutCookie(value, worldCookieName);
      if (kept !== '') out.set('cookie', kept);
      continue;
    }
    out.append(name, value);
  }
  for (const [name, value] of Object.entries(own)) out.set(name, value);
  return out;
}

/** A `Cookie` header without one of its cookies. */
export function withoutCookie(header: string, name: string): string {
  return header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '' && part.split('=', 1)[0]?.trim() !== name)
    .join('; ');
}

/**
 * The URL an app receives: the gateway's own origin, then the path without the mount. Never
 * `new URL(path, origin)`: a path such as `//other.example/x` would change the host, and an app
 * comparing `Origin` with its URL would then take another site for itself.
 */
export function appRequestUrl(origin: string, path: string): URL {
  return new URL(`${origin}${path}`);
}

/** Reads one cookie of a `Cookie` header. */
export function readCookie(header: string | null, name: string): string | null {
  if (header === null) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return null;
}

/** A `Set-Cookie` value for the world cookie: HttpOnly, Secure, SameSite=Lax, whole site. */
export function worldCookie(name: string, value: string, maxAgeDays: number): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeDays * 86_400}; HttpOnly; Secure; SameSite=Lax`;
}
