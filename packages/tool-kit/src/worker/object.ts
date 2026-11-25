/**
 * A source tool's Durable Object and Worker (docs/v2/architecture.md § 5): one object per world and
 * generation (`worldObjectName`), SQLite storage, seeded from `@popilot/world-data` at its first
 * access, forgotten 30 days after its last write. The object answers the tool's API, its change
 * feed, its live channel (WebSocket, Hibernation API) and its MCP; after each write it tells the
 * open pages what changed. The Worker in front serves the page and the built files, `/api/health`,
 * and passes the rest to the object of the request's world.
 */
import { DurableObject } from 'cloudflare:workers';
import { createMcpHandler, type McpHttpHandler } from '@modelcontextprotocol/server';
import { APPS, type AppId } from '@popilot/platform/apps';
import { migrate } from '@popilot/platform/sql';
import {
  readWorldHeaders,
  WORLD_TTL_DAYS,
  type WorldRef,
  worldObjectName,
} from '@popilot/platform/world';
import { seedOnce, type ToolBase, toolBase } from '../store/base.ts';
import type { Change } from '../store/feed.ts';
import { CHANGED_HEADER, json, notFound, problem, type Router, servePage } from './http.ts';
import { buildMcpServer, type McpDefinition } from './mcp.ts';

const TTL_MS = WORLD_TTL_DAYS * 86_400_000;

/** What a tool says about itself to its object. */
export interface ToolSpec {
  /** Its migrations, base tables included (`toolMigrations`). */
  readonly migrations: readonly string[];
  /** Copies the state « avant » (called once, in a transaction, on a new object). */
  seed(): void;
  /** Its API (`/api/…`), the feed included. */
  readonly router: Router;
  readonly mcp: McpDefinition;
  /** What a page hears first on the live channel (counts, clock). */
  hello(): Record<string, unknown>;
}

/** What the live channel carries (one JSON object a message). */
export type LiveMessage =
  | ({ type: 'hello'; head: number; clock: string } & Record<string, unknown>)
  | { type: 'change'; change: Change }
  | { type: 'pong' };

/**
 * The Durable Object of a source tool. A subclass gives its spec, built on the base:
 *
 *   export class SupportDesk extends ToolObject<Env> {
 *     constructor(ctx: DurableObjectState, env: Env) {
 *       super(ctx, env, (base) => supportSpec(new SupportStore(base)));
 *     }
 *   }
 */
export class ToolObject<E> extends DurableObject<E> {
  readonly #base: ToolBase;
  readonly #spec: ToolSpec;
  #mcp: McpHttpHandler | null = null;

  constructor(ctx: DurableObjectState, env: E, make: (base: ToolBase) => ToolSpec) {
    super(ctx, env);
    const storage = ctx.storage;
    this.#base = toolBase(storage.sql, <T>(fn: () => T): T => storage.transactionSync(fn));
    this.#spec = make(this.#base);
    ctx.blockConcurrencyWhile(async () => {
      migrate(storage.sql, this.#spec.migrations);
      if (seedOnce(this.#base, () => this.#spec.seed())) await this.#keepAlive();
    });
  }

  async #keepAlive(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + TTL_MS);
  }

  #broadcast(message: LiveMessage): void {
    const text = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(text);
      } catch {
        // A socket closing meanwhile: the others still get it.
      }
    }
  }

  /** After a write: tells the open pages each new change, and pushes the forgetting back. */
  async #afterWrite(before: number): Promise<boolean> {
    const page = this.#base.feed.since(before, 500);
    if (page.changes.length === 0) return false;
    for (const change of page.changes) this.#broadcast({ type: 'change', change });
    await this.#keepAlive();
    return true;
  }

  #mcpHandler(): McpHttpHandler {
    this.#mcp ??= createMcpHandler(() => buildMcpServer(this.#spec.mcp), {
      legacy: 'stateless',
      responseMode: 'json',
      onerror: (error) => console.error('mcp', error.message),
    });
    return this.#mcp;
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/ws') return this.#accept(request);
    const before = this.#base.feed.head();
    if (url.pathname === '/mcp') {
      const response = await this.#mcpHandler().fetch(request);
      const changed = await this.#afterWrite(before);
      const out = new Response(response.body, response);
      out.headers.set(CHANGED_HEADER, changed ? '1' : '0');
      return out;
    }
    const response = await this.#spec.router.handle(request, url);
    if (request.method !== 'GET' && request.method !== 'HEAD') await this.#afterWrite(before);
    return response;
  }

  #accept(request: Request): Response {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket')
      return problem(426, 'websocket', 'WebSocket attendu.');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.send(
      JSON.stringify({
        type: 'hello',
        head: this.#base.feed.head(),
        clock: this.#base.clock.now(),
        listeners: this.ctx.getWebSockets().length,
        ...this.#spec.hello(),
      } satisfies LiveMessage),
    );
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > 1000) return;
    try {
      if ((JSON.parse(message) as { type?: unknown }).type === 'ping')
        socket.send(JSON.stringify({ type: 'pong' } satisfies LiveMessage));
    } catch {
      // Not JSON: ignored.
    }
  }

  override async webSocketClose(socket: WebSocket, code: number): Promise<void> {
    try {
      socket.close([1005, 1006, 1015].includes(code) ? 1000 : code, 'Fermé');
    } catch {
      // Already closed.
    }
  }

  override async alarm(): Promise<void> {
    // No write for WORLD_TTL_DAYS: the world is forgotten. The tables are made again and seeded,
    // for whoever comes next (a world that comes back after a month starts from « avant »).
    await this.ctx.storage.deleteAll();
    migrate(this.ctx.storage.sql, this.#spec.migrations);
    seedOnce(this.#base, () => this.#spec.seed());
  }
}

/** The bindings a source tool's Worker needs. */
export interface ToolEnv {
  /** Its front, built by Vite (`apps/<app>/dist`). */
  readonly ASSETS: Fetcher;
  /** Its object, one per world and generation. */
  readonly DB: DurableObjectNamespace;
}

/** A built file (no world needed): what Vite writes under `assets/`, the fonts, the icons. */
const STATIC = /^\/(?:assets\/|favicon)/;

/**
 * The Worker of a source tool: `/api/health` (POpilot checks it in the world it asks), the built
 * files, the page, and everything else (API, feed, live channel, MCP) to the world's object.
 */
export function toolWorker(app: AppId): ExportedHandler<ToolEnv> {
  const info = APPS[app];
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const path = url.pathname;
      const ref: WorldRef | null = readWorldHeaders(request.headers);
      if (path === '/api/health')
        return json({
          ok: true,
          app,
          worker: info.worker,
          world: ref !== null,
          generation: ref?.generation ?? null,
        });
      if (STATIC.test(path)) return env.ASSETS.fetch(request);
      if (ref === null)
        return problem(
          401,
          'no_world',
          'Aucun monde : cet outil ne répond qu’à travers la démo (sa passerelle).',
        );
      if (path === '/' || path === '/index.html') {
        if (request.method !== 'GET' && request.method !== 'HEAD')
          return problem(405, 'method', 'Méthode non prise en charge.');
        return servePage(request, env.ASSETS, ref);
      }
      if (path.startsWith('/api/') || path === '/ws' || path === '/mcp') {
        const stub = env.DB.get(env.DB.idFromName(worldObjectName(ref)));
        return stub.fetch(request);
      }
      return notFound();
    },
  };
}
