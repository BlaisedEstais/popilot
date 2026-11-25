/**
 * The V1's API (`@popilot/api`, its Hono routes, unchanged) inside `AgentWorld`, for one world and
 * generation (docs/v2/architecture.md § 9): on `SqlStore`, with the durable runner for its long
 * tasks, the model layer of the Worker (replay, or hybrid with the access code), the clock of the
 * demo kept in the object (it never goes back, even after a restart), and the dataset read from
 * the Worker's static files. One Hono app per mode of the calls, made once per object.
 */

import type { AiClient } from '@popilot/ai/client.ts';
import { AiError } from '@popilot/ai/errors.ts';
import type { ProviderModels } from '@popilot/ai/model.ts';
import type { Cassettes } from '@popilot/ai/replay.ts';
import { createApp } from '@popilot/api/app.ts';
import { setJobRunner } from '@popilot/api/jobs.ts';
import { createMcpHttpHandler } from '@popilot/api/mcp/http.ts';
import type { DatasetSource } from '@popilot/api/routes/comprendre.ts';
import { loadToolIndex } from '@popilot/api/tools/index.ts';
import type { LlmMode } from '@popilot/core/api.ts';
import { demoClock } from '@popilot/core/demo-clock.ts';
import type { CollectionName } from '@popilot/core/store.ts';
import type { DatasetFiles } from '@popilot/ingest/dataset.ts';
import type { Sql } from '@popilot/platform/sql';
import type { Hono } from 'hono';
import {
  createWorkerAi,
  type GuardApi,
  GuardProviderState,
  guardSpend,
  type PrivateFiles,
  WorldLedger,
} from './ai/worker-ai.ts';
import type { DurableRunner } from './runs/runner.ts';
import { type SeedTexts, SqlStore } from './store/sql-store.ts';

/** `_v1/meta.json`, written at build time. */
export interface V1Meta {
  readonly version: string;
  readonly demoToday: string;
  readonly notBefore: number | null;
  readonly seeded: CollectionName[];
}

/** What the V1 needs from its Durable Object. */
export interface V1HostOptions {
  readonly sql: Sql;
  readonly world: string;
  readonly files: PrivateFiles;
  readonly runner: DurableRunner;
  readonly guard: () => GuardApi;
  readonly providers: ProviderModels;
  readonly cassettes: Cassettes;
  readonly openaiMonthlyCapUsd: number;
  /** A value kept in the object (`meta` table), for the clock. */
  readonly meta: { get(key: string): string | null; set(key: string, value: string): void };
  /** The world's clock of POpilot (its ledger stamps each call with it, for the Coûts page). */
  readonly worldNow?: () => string;
}

/** Reads a private static file as JSON (throws when it is missing: a build without its files). */
async function fileJson<T>(files: PrivateFiles, path: string): Promise<T> {
  const text = await files(path);
  if (text === null)
    throw new Error(
      `Fichier de la démo absent : ${path} (lancer node scripts/v2/popilot-assets.ts).`,
    );
  return JSON.parse(text) as T;
}

/** The V1 of one world. */
export class V1Host {
  readonly store: SqlStore;
  private readonly options: V1HostOptions;
  private readonly apps = new Map<LlmMode, Hono>();
  private readonly ledger: WorldLedger;
  private clockPromise: Promise<() => Date> | null = null;
  private mcpHandler: ReturnType<typeof createMcpHttpHandler> | null = null;

  constructor(options: V1HostOptions) {
    this.options = options;
    this.ledger = new WorldLedger(options.sql, options.guard, options.worldNow ?? null);
    this.store = new SqlStore(options.sql, {
      seed: () => this.seed(),
      clock: () => new Date(),
    });
    setJobRunner(this.store, options.runner);
  }

  private async meta(): Promise<V1Meta> {
    return fileJson<V1Meta>(this.options.files, '_v1/meta.json');
  }

  private async seed(): Promise<SeedTexts> {
    const meta = await this.meta();
    const files = this.options.files;
    const read = async (name: string) => {
      const text = await files(`_v1/seed/${name}.json`);
      if (text === null) throw new Error(`État de démo absent : _v1/seed/${name}.json`);
      return text;
    };
    const collections: Partial<Record<CollectionName, string>> = {};
    for (const name of meta.seeded) collections[name] = await read(name);
    return { source: 'demo', workspace: await read('workspace'), collections };
  }

  /**
   * The clock of the demo for this object: the demo's day from 8 a.m. (or after the latest date of
   * its state), then the real time; where it started is kept, so a restart never takes it back.
   */
  clock(): Promise<() => Date> {
    this.clockPromise ??= (async () => {
      const kept = this.options.meta.get('clock');
      let start: number;
      let origin: number;
      if (kept !== null) {
        [start, origin] = JSON.parse(kept) as [number, number];
      } else {
        const meta = await this.meta();
        origin = Date.now();
        start = demoClock(meta.demoToday, {
          notBefore: meta.notBefore,
          now: () => origin,
        })().getTime();
        this.options.meta.set('clock', JSON.stringify([start, origin]));
      }
      return () => new Date(start + (Date.now() - origin));
    })();
    return this.clockPromise;
  }

  private datasetFiles(): DatasetSource {
    return async (source) => {
      if (source !== 'demo')
        throw new Error('Seul le jeu de démo est servi en ligne (pas le petit jeu des tests).');
      return fileJson<DatasetFiles>(this.options.files, '_v1/dataset-demo.json');
    };
  }

  /** The version of the demo (its static files). */
  async version(): Promise<string> {
    return (await this.meta()).version;
  }

  private readonly ais = new Map<LlmMode, AiClient>();

  /** The model layer of a mode, made once (the orchestration's tasks use it, one call per step). */
  aiFor(mode: LlmMode): AiClient {
    let ai = this.ais.get(mode);
    if (!ai) {
      ai = this.ai(mode);
      this.ais.set(mode, ai);
    }
    return ai;
  }

  /** The model layer of a mode, paced by the runner inside a task. */
  private ai(mode: LlmMode): AiClient {
    const o = this.options;
    const ai = o.runner.gatedAi(
      createWorkerAi({
        mode,
        cassettes: o.cassettes,
        ledger: this.ledger,
        state: new GuardProviderState(o.guard),
        providers: o.providers,
        spend: guardSpend(o.guard, o.world),
        openaiMonthlyCapUsd: o.openaiMonthlyCapUsd,
      }),
    );
    // Online, the mode follows the access code and the guard, never the page.
    ai.setMode = () => {
      throw new AiError(
        'config',
        'Sur la démo en ligne, le mode des appels suit le code d’accès : sans lui, les réponses sont rejouées ; avec lui, un appel sans réponse enregistrée part au modèle.',
        { task: 'réglages' },
      );
    };
    return ai;
  }

  /** The Hono app of a mode. */
  async app(mode: LlmMode): Promise<Hono> {
    let app = this.apps.get(mode);
    if (!app) {
      const meta = await this.meta();
      app = createApp({
        store: this.store,
        ai: this.ai(mode),
        version: meta.version,
        clock: await this.clock(),
        realClock: () => new Date(),
        datasetFiles: this.datasetFiles(),
      });
      this.apps.set(mode, app);
    }
    return app;
  }

  /**
   * The world's MCP (`/popilot/mcp`, docs/v2/architecture.md § 12): the V1's tools, the same ones
   * as the copilot's and as its local MCP (`pnpm mcp`), reading this world's state at each call
   * and never writing. Streamable HTTP, stateless (`createMcpHandler`: 2026 clients, and the
   * 2025 ones through its stateless fallback); the JSON schemas checked by the SDK's validator
   * for Workers (its `workerd` build, no code generation).
   */
  async mcp(request: Request): Promise<Response> {
    if (this.mcpHandler === null) {
      const { version } = await this.meta();
      this.mcpHandler = createMcpHttpHandler(() => loadToolIndex(this.store), version);
    }
    return this.mcpHandler.fetch(request);
  }
}
