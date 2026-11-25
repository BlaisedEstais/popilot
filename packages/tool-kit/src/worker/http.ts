/**
 * HTTP for a source tool's Worker and Durable Object: a small router, who wrote (the actor), JSON
 * bodies checked with zod, errors in French, and the app's page (the front built by Vite, served
 * from the Worker's static files with the visitor's world written on it).
 */
import { json, problem, securityHeaders } from '@popilot/platform/worker';
import { shortWorldId, type WorldRef } from '@popilot/platform/world';
import type { z } from 'zod';
import type { Actor } from '../store/feed.ts';

/**
 * Header set by another Worker to say who writes (`outside` for the requester of a live test,
 * `popilot` for a reply POpilot sends after the PO validated it). The gateway removes every
 * `x-popilot-…` header a browser sends, so only a Worker can set it.
 */
export const ACTOR_HEADER = 'x-popilot-actor';
/**
 * Header of a tool's answer to a write through its MCP: `0` when the call changed nothing (a
 * read), so that the gateway does not wake POpilot for it.
 */
export const CHANGED_HEADER = 'x-popilot-changed';

/** Who makes a request: a Worker says it; the MCP is the PO's Claude Code; else the PO's browser. */
export function actorOf(request: Request, path: string): Actor {
  const said = request.headers.get(ACTOR_HEADER);
  if (said === 'outside' || said === 'popilot' || said === 'system') return said;
  if (path === '/mcp') return 'mcp';
  return 'po';
}

/** The largest JSON body a tool reads (a whole ticket with its conversation fits well under it). */
const MAX_BODY = 256 * 1024;

/** A JSON body checked against a schema, or the error answer to send back. */
export async function readJson<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<{ ok: true; value: z.infer<S> } | { ok: false; response: Response }> {
  const length = Number(request.headers.get('content-length') ?? '0');
  if (length > MAX_BODY)
    return { ok: false, response: problem(413, 'too_large', 'Requête trop volumineuse.') };
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY)
      return { ok: false, response: problem(413, 'too_large', 'Requête trop volumineuse.') };
    raw = text === '' ? {} : JSON.parse(text);
  } catch {
    return { ok: false, response: problem(400, 'invalid_json', 'Le corps n’est pas du JSON.') };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, response: invalid(parsed.error) };
  return { ok: true, value: parsed.data };
}

/** A zod error as a French 400. */
export function invalid(error: z.ZodError): Response {
  const first = error.issues.slice(0, 3).map((issue) => {
    const where = issue.path.length > 0 ? issue.path.join('.') : 'corps';
    return `${where} : ${issue.message}`;
  });
  return problem(400, 'invalid', `Requête invalide (${first.join(' ; ')}).`);
}

export const notFound = (what = 'Rien à cette adresse.') => problem(404, 'not_found', what);
export const methodNotAllowed = () => problem(405, 'method', 'Méthode non prise en charge.');

export { json, problem };

// --- Router ---------------------------------------------------------------------------------

export type Params = Readonly<Record<string, string>>;

export interface RouteContext {
  readonly request: Request;
  readonly url: URL;
  readonly params: Params;
  readonly actor: Actor;
}

type Handler = (ctx: RouteContext) => Response | Promise<Response>;

interface Route {
  readonly method: string;
  readonly parts: readonly string[];
  readonly handler: Handler;
}

/**
 * Routes by method and path (`/api/tickets/:id/messages`). A path that matches with another
 * method answers 405, an unknown one 404.
 */
export class Router {
  readonly #routes: Route[] = [];

  on(method: string, pattern: string, handler: Handler): this {
    this.#routes.push({ method, parts: pattern.split('/').filter(Boolean), handler });
    return this;
  }

  get(pattern: string, handler: Handler): this {
    return this.on('GET', pattern, handler);
  }

  post(pattern: string, handler: Handler): this {
    return this.on('POST', pattern, handler);
  }

  patch(pattern: string, handler: Handler): this {
    return this.on('PATCH', pattern, handler);
  }

  put(pattern: string, handler: Handler): this {
    return this.on('PUT', pattern, handler);
  }

  delete(pattern: string, handler: Handler): this {
    return this.on('DELETE', pattern, handler);
  }

  async handle(request: Request, url: URL): Promise<Response> {
    const parts = url.pathname.split('/').filter(Boolean).map(safeDecode);
    let pathMatched = false;
    for (const route of this.#routes) {
      const params = match(route.parts, parts);
      if (params === null) continue;
      pathMatched = true;
      const method = request.method === 'HEAD' ? 'GET' : request.method;
      if (route.method !== method) continue;
      return route.handler({ request, url, params, actor: actorOf(request, url.pathname) });
    }
    return pathMatched ? methodNotAllowed() : notFound();
  }
}

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function match(pattern: readonly string[], parts: readonly string[]): Params | null {
  if (pattern.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    const p = pattern[i] as string;
    const v = parts[i] as string;
    if (p.startsWith(':')) params[p.slice(1)] = v;
    else if (p !== v) return null;
  }
  return params;
}

// --- The app's page -------------------------------------------------------------------------

/**
 * The security headers of an app's page: the platform's, with inline styles allowed (the toasts
 * inject a `<style>` element) and fonts from `data:` (Vite inlines the smallest font subsets);
 * scripts stay `'self'` only, no inline script.
 */
export function pageHeaders(origin: string): Record<string, string> {
  const headers = securityHeaders(undefined, origin);
  headers['content-security-policy'] = (headers['content-security-policy'] ?? '')
    .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
    .replace("font-src 'self'", "font-src 'self' data:");
  return headers;
}

/**
 * The app's page: `index.html` of its front (built by Vite into `apps/<app>/dist`), with the
 * visitor's world on `<html>` (short id and generation: what the « bientôt » pages showed, so the
 * foundation's smoke test still sees « génération N »), never cached.
 */
export async function servePage(
  request: Request,
  assets: Fetcher,
  ref: WorldRef | null,
): Promise<Response> {
  const url = new URL(request.url);
  const page = await assets.fetch(new Request(new URL('/', url), { method: 'GET' }));
  if (!page.ok) return problem(502, 'no_front', 'La page de l’outil n’a pas été construite.');
  let html = await page.text();
  if (ref !== null) {
    const label = `${shortWorldId(ref.world)} · génération ${ref.generation}`;
    html = html.replace(
      /<html([^>]*)>/,
      `<html$1 data-world="${shortWorldId(ref.world)}" data-generation="${ref.generation}" data-world-label="${label}">`,
    );
  }
  const headers = new Headers(pageHeaders(url.origin));
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers });
}
