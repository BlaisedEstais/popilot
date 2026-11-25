/**
 * `AgentWorld`, POpilot's Durable Object for one world at one generation (named
 * `worldObjectName(ref)`). It holds:
 *
 * - the V1's state (`SqlStore`: the Store's collections in SQL, seeded at the first access of a
 *   generation from the V1 demo state) and the V1's API on it (`V1Host`, `/api/…`);
 * - the long tasks (`DurableRunner`: runs and steps in SQL, one model call per alarm) and the
 *   world's numbered journal, sent on the dashboard's real-time channel (WebSocket kept by the
 *   Hibernation API: the object sleeps between messages, so an open dashboard costs no duration);
 * - a visit counter (the foundation's), and the forgetting of the world after 30 days unvisited.
 *
 * One alarm serves both the tasks (as soon as one waits for its turn) and the forgetting (30 days
 * after the last visit, kept in `meta`).
 */

import { DurableObject } from 'cloudflare:workers';
import { createMcpHandler, type McpHttpHandler } from '@modelcontextprotocol/server';
import type { AiClient } from '@popilot/ai/client.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import type { LlmMode } from '@popilot/core/api.ts';
import type { LedgerEntry } from '@popilot/core/ledger.ts';
import { capsFromVars } from '@popilot/platform/costs';
import { migrate } from '@popilot/platform/sql';
import { WORLD_TTL_DAYS, type WorldRef } from '@popilot/platform/world';
import { AssetCassettes, type GuardApi, LEDGER_TABLES, type PrivateFiles } from './ai/worker-ai.ts';
import { COST_GUARD_NAME } from './cost-guard.ts';
import type { Env } from './env.ts';
import { defineTasks, type OrchestrationDeps, Orchestrator } from './orchestration/engine.ts';
import { Events, pipelineOf } from './orchestration/events.ts';
import { createPopilotMcpServer } from './orchestration/mcp.ts';
import { requesterTick } from './orchestration/requester.ts';
import { handleV2 } from './orchestration/routes.ts';
import { SIM_TABLES, SimTools } from './orchestration/sim-tools.ts';
import type { FeedTool } from './orchestration/sources.ts';
import { PopilotStore } from './orchestration/store.ts';
import {
  httpBackoffice,
  httpFeedback,
  httpInbox,
  httpSupport,
  ToolHttp,
  type Tools,
} from './orchestration/tools.ts';
import { JOURNAL_TABLE, Journal, type JournalEntry } from './runs/journal.ts';
import { DurableRunner, RUN_TABLES, TaskRegistry } from './runs/runner.ts';
import { COLLECTION_TABLES } from './store/sql-collections.ts';
import { V1Host } from './v1-host.ts';

const TTL_MS = WORLD_TTL_DAYS * 86_400_000;

/** Header the Worker sets for its object: the mode of the model calls of this request. */
export const MODE_HEADER = 'x-popilot-llm-mode';
/** Header the Worker sets for its object: until when the visitor's access code holds (ISO), or empty. */
export const ACCESS_HEADER = 'x-popilot-access';
/** Header the Worker sets for its object: the public address of the MCP (for the tutorial). */
export const MCP_URL_HEADER = 'x-popilot-mcp-url';

/** The hourly check of the feeds, while the world was visited in the last day. */
const HOUR_MS = 3_600_000;
const ACTIVE_MS = 24 * HOUR_MS;

const MIGRATIONS: readonly string[] = [
  `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);`,
  // 23/11/2026, portage: the V1's Store, the long tasks, the journal, the world's ledger.
  `${COLLECTION_TABLES}
   ${RUN_TABLES}
   ${JOURNAL_TABLE}
   ${LEDGER_TABLES}`,
  // 23/11/2026, orchestration: the fakes of the tools not deployed yet (the V2 model itself lives
  // in the collections' tables, under `v2.*`).
  SIM_TABLES,
];

/** What the dashboard hears on its channel (one JSON object a message). */
export type ChannelMessage =
  | {
      type: 'hello';
      world: string;
      generation: number;
      visits: number;
      listeners: number;
      journal: number;
      /** The journal's last number (the contract's `hello.seq`). */
      seq: number;
    }
  | { type: 'visit'; visits: number }
  | { type: 'pong'; at: string }
  | { type: 'journal'; entry: JournalEntry }
  | { type: 'journal.since'; entries: JournalEntry[]; last: number }
  | { type: 'run'; view: unknown };

/** The Worker's private static files (`_replay/…`, `_v1/…`), through its assets binding. */
export function privateFiles(env: Env): PrivateFiles {
  return async (path) => {
    if (!env.ASSETS) return null;
    const res = await env.ASSETS.fetch(new Request(`https://assets.local/${path}`));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Fichier statique ${path} : ${res.status}`);
    return res.text();
  };
}

export class AgentWorld extends DurableObject<Env> {
  private readonly journal: Journal;
  private readonly runner: DurableRunner<OrchestrationDeps>;
  private readonly orch: Orchestrator;
  private readonly popilot: PopilotStore;
  private readonly sim: SimTools;
  private v1: V1Host | null = null;
  private mcpHandler: McpHttpHandler | null = null;
  private toolsPromise: Promise<Tools> | null = null;
  /** What the cockpit says it is doing (kept in memory: a restart forgets the line, not the work). */
  private current: { label: string; detail: string; runId: string | null } | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    migrate(ctx.storage.sql, MIGRATIONS);
    this.journal = new Journal(ctx.storage.sql, {
      onEntry: (entry) => {
        const pipeline = pipelineOf(entry);
        if (pipeline) this.current = pipeline.current;
        this.broadcast({ type: 'journal', entry });
      },
    });
    this.popilot = new PopilotStore(ctx.storage.sql);
    this.sim = new SimTools(ctx.storage.sql);
    const registry = new TaskRegistry<OrchestrationDeps>();
    defineTasks(registry);
    this.runner = new DurableRunner<OrchestrationDeps>({
      sql: ctx.storage.sql,
      journal: this.journal,
      scheduleSoon: () => this.scheduleSoon(),
      broadcast: (message) => this.broadcast(message as ChannelMessage),
      registry,
      deps: () => ({ orch: this.orch }),
    });
    const events = new Events(this.journal);
    this.orch = new Orchestrator({
      store: this.popilot,
      events,
      tools: () => this.tools(),
      ai: () => this.aiForTasks(),
      startTask: (kind, input) => this.runner.startTask(kind, input),
      now: () => Date.now(),
    });
  }

  private meta(key: string): string | null {
    return (
      this.ctx.storage.sql
        .exec<{ value: string }>('SELECT value FROM meta WHERE key = ?', key)
        .toArray()[0]?.value ?? null
    );
  }

  private setMeta(key: string, value: string): void {
    this.ctx.storage.sql.exec(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      key,
      value,
    );
  }

  private remember(ref: WorldRef): void {
    if (this.meta('world') !== null) return;
    this.setMeta('world', ref.world);
    this.setMeta('generation', String(ref.generation));
    this.setMeta('created_at', new Date().toISOString());
  }

  private worldRef(): WorldRef {
    return {
      world: this.meta('world') ?? 'inconnu',
      generation: Number(this.meta('generation') ?? 0),
    };
  }

  private guard(): GuardApi {
    return this.env.COST_GUARD.get(
      this.env.COST_GUARD.idFromName(COST_GUARD_NAME),
    ) as unknown as GuardApi;
  }

  /** The V1 of this world, made at its first use. */
  private host(): V1Host {
    if (this.v1 === null) {
      const files = privateFiles(this.env);
      this.v1 = new V1Host({
        sql: this.ctx.storage.sql,
        world: this.meta('world') ?? 'inconnu',
        files,
        runner: this.runner as unknown as DurableRunner,
        guard: () => this.guard(),
        providers: createProviderModels({
          anthropic: this.env.ANTHROPIC_API_KEY,
          openai: this.env.OPENAI_API_KEY,
        }),
        cassettes: new AssetCassettes(files, (cassette) => this.keepRecording(cassette)),
        openaiMonthlyCapUsd: Number(this.env.OPENAI_MONTHLY_CAP_USD ?? 30),
        meta: { get: (key) => this.meta(key), set: (key, value) => this.setMeta(key, value) },
        worldNow: () => this.orch.worldNow(),
      });
    }
    return this.v1;
  }

  /** The model layer of the orchestration's tasks: the world's mode (the last page's). */
  private aiForTasks(): AiClient {
    return this.host().aiFor(this.popilot.state().mode as LlmMode);
  }

  /**
   * The tools, by their API (service bindings), or their fakes when a tool does not serve its feed
   * yet (not deployed): probed once per world and generation, kept in the state.
   */
  private tools(): Promise<Tools> {
    this.toolsPromise ??= (async () => {
      const ref = this.worldRef();
      const http = {
        support: new ToolHttp(this.env.SUPPORT, ref, 'support'),
        inbox: new ToolHttp(this.env.INBOX, ref, 'inbox'),
        feedback: new ToolHttp(this.env.FEEDBACK, ref, 'feedback'),
        backoffice: new ToolHttp(this.env.BACKOFFICE, ref, 'backoffice'),
      };
      let modes = this.popilot.state().toolModes;
      if (modes === null) {
        const forced = this.env.TOOLS_MODE === 'sim';
        const entries = await Promise.all(
          (Object.keys(http) as FeedTool[]).map(
            async (tool) => [tool, !forced && (await http[tool].probe()) ? 'http' : 'sim'] as const,
          ),
        );
        const found = Object.fromEntries(entries) as Record<FeedTool, 'http' | 'sim'>;
        this.popilot.update((s) => {
          s.toolModes = found;
        });
        modes = found;
      }
      return {
        support: modes.support === 'http' ? httpSupport(http.support) : this.sim.support(),
        inbox: modes.inbox === 'http' ? httpInbox(http.inbox) : this.sim.inbox(),
        feedback: modes.feedback === 'http' ? httpFeedback(http.feedback) : this.sim.feedback(),
        backoffice:
          modes.backoffice === 'http' ? httpBackoffice(http.backoffice) : this.sim.backoffice(),
        modes,
      };
    })();
    this.toolsPromise.catch(() => {
      this.toolsPromise = null;
    });
    return this.toolsPromise;
  }

  /** A recording made in `record` mode (local only): kept until `scripts/v2/recordings-pull.ts`. */
  private async keepRecording(cassette: { task: string; fingerprint: string }): Promise<void> {
    if (this.env.ALLOW_RECORD !== '1') throw new Error('Enregistrement réservé au poste local.');
    this.ctx.storage.sql.exec(
      'INSERT INTO recordings (task, fingerprint, json) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
      cassette.task,
      cassette.fingerprint,
      JSON.stringify(cassette),
    );
  }

  private visits(): number {
    return (
      this.ctx.storage.sql
        .exec<{ value: number }>("SELECT value FROM counters WHERE name = 'visits'")
        .toArray()[0]?.value ?? 0
    );
  }

  private broadcast(message: ChannelMessage): void {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return;
    const text = JSON.stringify(message);
    for (const socket of sockets) {
      try {
        socket.send(text);
      } catch {
        // A socket closing meanwhile: the others still get it.
      }
    }
  }

  // ---------- the alarm: tasks, the requester, the hourly check, forgetting ----------

  /** Pushes back the forgetting of the world (30 days after now). */
  private async touch(): Promise<void> {
    this.setMeta('forget_at', String(Date.now() + TTL_MS));
    this.setMeta('active_at', String(Date.now()));
    await this.schedule();
  }

  private scheduleSoon(): void {
    this.ctx.storage.setAlarm(Date.now()).catch((error: unknown) => {
      console.error('agent world alarm', error instanceof Error ? error.message : String(error));
    });
  }

  /**
   * The next alarm: now if a task waits; else the requester's next arrival, the hourly check of
   * the feeds (while the world was visited in the last day), the forgetting.
   */
  private async schedule(): Promise<void> {
    if (this.runner.hasWork()) {
      await this.ctx.storage.setAlarm(Date.now());
      return;
    }
    const times = [Number(this.meta('forget_at') ?? Date.now() + TTL_MS)];
    const test = this.popilot.state().liveTest;
    if (test?.state === 'running' && test.nextAt > 0) times.push(test.nextAt);
    const active = Number(this.meta('active_at') ?? 0);
    if (Date.now() - active < ACTIVE_MS) {
      const hourly = Number(this.meta('hourly_at') ?? 0);
      times.push(hourly > Date.now() ? hourly : Date.now() + HOUR_MS);
    }
    await this.ctx.storage.setAlarm(Math.max(Date.now(), Math.min(...times)));
  }

  override async alarm(): Promise<void> {
    const forget = Number(this.meta('forget_at') ?? Number.POSITIVE_INFINITY);
    if (forget <= Date.now() && !this.runner.hasWork()) {
      // Unvisited for WORLD_TTL_DAYS: the world is forgotten, then the tables are made again,
      // empty, for whoever comes next.
      await this.ctx.storage.deleteAll();
      migrate(this.ctx.storage.sql, MIGRATIONS);
      return;
    }
    try {
      // The requester first; its failure (a tool down) never stops the tasks of the world.
      await requesterTick(this.orch).catch((error: unknown) => {
        console.error('requester', error instanceof Error ? error.message : String(error));
      });
      await this.runner.tick();
      // The hourly check: every feed read again (a signal may have been lost), then the schedule.
      // (the first one an hour after the world's creation: the dashboard reads every feed anyway).
      const hourly = Number(this.meta('hourly_at') ?? 0);
      if (hourly === 0) this.setMeta('hourly_at', String(Date.now() + HOUR_MS));
      else if (
        hourly <= Date.now() &&
        Date.now() - Number(this.meta('active_at') ?? 0) < ACTIVE_MS
      ) {
        this.setMeta('hourly_at', String(Date.now() + HOUR_MS));
        await this.orch.pullAll(true).catch(() => 0);
        await this.orch.checkBatch('schedule').catch(() => null);
      }
      this.runner.flush();
    } finally {
      await this.schedule();
    }
  }

  // ---------- RPC of the Worker ----------

  /** A visit of POpilot's page in this world: counted, and told to the open dashboards. */
  async visit(ref: WorldRef): Promise<{ visits: number; createdAt: string | null }> {
    this.remember(ref);
    this.ctx.storage.sql.exec(
      "INSERT INTO counters (name, value) VALUES ('visits', 1) ON CONFLICT (name) DO UPDATE SET value = value + 1",
    );
    await this.touch();
    const visits = this.visits();
    this.broadcast({ type: 'visit', visits });
    return { visits, createdAt: this.meta('created_at') };
  }

  /** The object's facts (for `/api/world`). */
  async info(): Promise<{
    visits: number;
    createdAt: string | null;
    listeners: number;
    journal: number;
  }> {
    return {
      visits: this.visits(),
      createdAt: this.meta('created_at'),
      listeners: this.ctx.getWebSockets().length,
      journal: this.journal.last(),
    };
  }

  /** The journal after a number (a dashboard that lost its connection). */
  async journalSince(seq: number): Promise<{ entries: JournalEntry[]; last: number }> {
    return { entries: this.journal.since(seq), last: this.journal.last() };
  }

  /** The steps of a run (its model calls, with cost and duration). */
  async runSteps(runId: string) {
    return this.runner.steps(runId);
  }

  /** The recordings made locally in `record` mode (then removed). */
  async takeRecordings(): Promise<string[]> {
    if (this.env.ALLOW_RECORD !== '1') return [];
    const rows = this.ctx.storage.sql
      .exec<{ json: string }>('SELECT json FROM recordings')
      .toArray();
    this.ctx.storage.sql.exec('DELETE FROM recordings');
    return rows.map((r) => r.json);
  }

  // ---------- requests ----------

  private ledgerEntries(): LedgerEntry[] {
    const rows = this.ctx.storage.sql
      .exec<{ json: string }>('SELECT json FROM ledger ORDER BY at, id')
      .toArray();
    return JSON.parse(`[${rows.map((r) => r.json).join(',')}]`) as LedgerEntry[];
  }

  /** The world's MCP: the V2 copilot's reading tools and the orchestration's (§ 12, cahier § 7). */
  private async mcp(request: Request): Promise<Response> {
    if (this.mcpHandler === null) {
      const host = this.host();
      const version = await host.version();
      this.mcpHandler = createMcpHandler(() => createPopilotMcpServer(version, this.orch), {
        legacy: 'stateless',
      });
    }
    const response = await this.mcpHandler.fetch(request);
    this.runner.flush();
    await this.schedule();
    return response;
  }

  /** The figures of the dashboard that are not the orchestration's. */
  private async dashboardExtras(mode: LlmMode) {
    const status = await (
      this.guard() as unknown as {
        status(): Promise<{
          day: { spentUsd: number; capUsd: number };
          week: { spentUsd: number; capUsd: number };
          mode: 'live' | 'replay';
        }>;
      }
    ).status();
    return {
      seq: this.journal.last(),
      costs: {
        dayUsd: status.day.spentUsd,
        dayCapUsd: status.day.capUsd,
        weekUsd: status.week.spentUsd,
        weekCapUsd: status.week.capUsd,
      },
      ledger: this.ledgerEntries(),
      mode: (status.mode === 'replay' || mode === 'replay'
        ? 'replay'
        : mode === 'hybrid'
          ? 'hybrid'
          : 'live') as 'replay' | 'hybrid' | 'live',
    };
  }

  override async fetch(request: Request): Promise<Response> {
    const world = request.headers.get('x-popilot-world') ?? '';
    const generation = Number(request.headers.get('x-popilot-generation'));
    this.remember({ world, generation });
    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket')
      return this.channel(world, generation);
    if (this.meta('forget_at') === null) await this.touch();
    const url = new URL(request.url);
    if (/^\/mcp(?:[/?]|$)/.test(url.pathname)) return this.mcp(request);
    const mode = (request.headers.get(MODE_HEADER) ?? 'replay') as LlmMode;
    if (url.pathname.startsWith('/api/')) {
      // The tasks of the world call the model in the mode of the last page that asked (a visitor
      // with the access code), never from a signal of the gateway (it carries no mode).
      if (request.headers.has(MODE_HEADER) && this.popilot.state().mode !== mode)
        this.popilot.update((s) => {
          s.mode = mode;
        });
      this.setMeta('active_at', String(Date.now()));
    }
    const accessUntil = request.headers.get(ACCESS_HEADER) ?? '';
    const v2 = await handleV2(request, {
      o: this.orch,
      access: { granted: accessUntil !== '', expiresAt: accessUntil === '' ? null : accessUntil },
      mcpUrl: request.headers.get(MCP_URL_HEADER) ?? 'https://popilot.pages.dev/popilot/mcp',
      caps: capsFromVars(this.env),
      current: () => this.current,
      wake: () => this.scheduleSoon(),
      extras: () => this.dashboardExtras(mode),
      ai: () => this.host().aiFor(mode),
    });
    if (v2) {
      this.runner.flush();
      await this.schedule();
      return v2;
    }
    const app = await this.host().app(mode);
    const response = await app.fetch(request);
    // The tasks a request started wait for the alarm; the views they changed are saved now.
    this.runner.flush();
    return response;
  }

  /** The dashboard's channel: a WebSocket upgrade, accepted for hibernation. */
  private channel(world: string, generation: number): Response {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.send(
      JSON.stringify({
        type: 'hello',
        world,
        generation,
        visits: this.visits(),
        listeners: this.ctx.getWebSockets().length,
        journal: this.journal.last(),
        seq: this.journal.last(),
      } satisfies ChannelMessage),
    );
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > 1000) return;
    let parsed: { type?: unknown; seq?: unknown };
    try {
      parsed = JSON.parse(message) as { type?: unknown; seq?: unknown };
    } catch {
      return;
    }
    if (parsed.type === 'ping')
      socket.send(
        JSON.stringify({ type: 'pong', at: new Date().toISOString() } satisfies ChannelMessage),
      );
    if (parsed.type === 'since' && typeof parsed.seq === 'number' && parsed.seq >= 0) {
      socket.send(
        JSON.stringify({
          type: 'journal.since',
          entries: this.journal.since(parsed.seq),
          last: this.journal.last(),
        } satisfies ChannelMessage),
      );
      // The dashboard (re)connects: every feed is read again (a signal may have been lost).
      await this.orch.pullAll().catch(() => 0);
      this.runner.flush();
      await this.schedule();
    }
  }

  override async webSocketClose(socket: WebSocket, code: number): Promise<void> {
    try {
      // 1005, 1006 and 1015 are reserved: a browser that left without a code gets a plain 1000.
      socket.close([1005, 1006, 1015].includes(code) ? 1000 : code, 'Fermé');
    } catch {
      // Already closed.
    }
  }
}
