/**
 * The V1's model layer (`@popilot/ai`, the same code, so the same fingerprints and the same
 * recordings) wired for POpilot's Worker (docs/v2/architecture.md § 9 and § 10):
 *
 * - recordings read from the Worker's static files (`_replay/<task>/<fingerprint>.json`, copied at
 *   build time from `data/replay`, never served to a browser), kept in memory once read;
 * - the ledger of the world in its Durable Object (`ledger` table), the monthly spending of the
 *   OpenAI backup and the pause of Anthropic after a 402 in the global `CostGuard`;
 * - before each paid call, a reservation at the guard (`reserve`, then `settle` or `cancel`).
 */
import { type AiClient, createAiClient } from '@popilot/ai/client.ts';
import { RETRY } from '@popilot/ai/config.ts';
import type { Ledger } from '@popilot/ai/ledger.ts';
import { createLimiter } from '@popilot/ai/limiter.ts';
import type { ProviderModels, SpendGuard } from '@popilot/ai/model.ts';
import { type AiState, INITIAL_AI_STATE, type ProviderState } from '@popilot/ai/provider-state.ts';
import { type Cassette, type Cassettes, parseCassette } from '@popilot/ai/replay.ts';
import type { LlmMode } from '@popilot/core/api.ts';
import {
  type AiProvider,
  type LedgerEntry,
  LedgerEntrySchema,
  utcMonth,
} from '@popilot/core/ledger.ts';
import type { Sql } from '@popilot/platform/sql';

/** Reads one of the Worker's private static files (`_replay/…`), or null when it is missing. */
export type PrivateFiles = (path: string) => Promise<string | null>;

/** What the AI layer asks of the cost guard (`CostGuard`, by RPC). */
export interface GuardApi {
  reserve(request: {
    task: string;
    world: string | null;
    estimateUsd: number;
    provider?: string;
    model?: string;
  }): Promise<
    | { ok: true; id: string }
    | { ok: false; reason: string; status: { day: { capUsd: number }; week: { capUsd: number } } }
  >;
  settle(id: string, usd: number, meta: { provider?: string; model?: string }): Promise<unknown>;
  cancel(id: string): Promise<unknown>;
  providerMonthUsd(provider: string, month: string): Promise<number>;
  anthropicPausedUntil(): Promise<string | null>;
  pauseAnthropic(reason: string): Promise<string>;
  resumeAnthropic(): Promise<void>;
}

/** Recordings kept in memory once read, for the whole isolate (they never change once deployed). */
const MEMO_LIMIT = 300;
const memo = new Map<string, Cassette | null>();

/** The recordings among the Worker's static files; a new one (record mode) goes to `onSave`. */
export class AssetCassettes implements Cassettes {
  private readonly files: PrivateFiles;
  private readonly onSave: ((cassette: Cassette) => Promise<void>) | null;
  private index: Promise<Record<string, number>> | null = null;

  constructor(files: PrivateFiles, onSave: ((cassette: Cassette) => Promise<void>) | null = null) {
    this.files = files;
    this.onSave = onSave;
  }

  async load(task: string, fp: string): Promise<Cassette | undefined> {
    const path = `_replay/${task}/${fp}.json`;
    if (memo.has(path)) return memo.get(path) ?? undefined;
    const text = await this.files(path);
    const cassette = text === null ? null : parseCassette(JSON.parse(text), path);
    if (memo.size >= MEMO_LIMIT) memo.delete(memo.keys().next().value as string);
    memo.set(path, cassette);
    return cassette ?? undefined;
  }

  async save(cassette: Cassette): Promise<void> {
    if (this.onSave === null)
      throw new Error('Enregistrement impossible ici : seul le mode « record » local enregistre.');
    await this.onSave(cassette);
  }

  async count(task: string): Promise<number> {
    this.index ??= this.files('_replay/index.json').then((t) =>
      t === null ? {} : (JSON.parse(t) as Record<string, number>),
    );
    return (await this.index)[task] ?? 0;
  }
}

/** Tables of the world's ledger and of the local recordings (a migration step of `AgentWorld`). */
export const LEDGER_TABLES = `CREATE TABLE ledger (
     id TEXT PRIMARY KEY,
     at TEXT NOT NULL,
     json TEXT NOT NULL
   ) WITHOUT ROWID;
   CREATE TABLE recordings (
     task TEXT NOT NULL,
     fingerprint TEXT NOT NULL,
     json TEXT NOT NULL,
     PRIMARY KEY (task, fingerprint)
   ) WITHOUT ROWID;`;

/** The ledger of one world (every call made in it, replayed ones included, for its screens). */
export class WorldLedger implements Ledger {
  private readonly sql: Sql;
  private readonly guard: () => GuardApi;
  private readonly worldNow: (() => string) | null;

  /** `worldNow`: the world's clock, stamped on each entry (`worldAt`) for the Coûts page. */
  constructor(sql: Sql, guard: () => GuardApi, worldNow: (() => string) | null = null) {
    this.sql = sql;
    this.guard = guard;
    this.worldNow = worldNow;
  }

  async append(entry: LedgerEntry): Promise<void> {
    const valid = LedgerEntrySchema.parse(
      this.worldNow !== null && entry.worldAt === undefined
        ? { ...entry, worldAt: this.worldNow() }
        : entry,
    );
    this.sql.exec(
      'INSERT INTO ledger (id, at, json) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING',
      valid.id,
      valid.at,
      JSON.stringify(valid),
    );
  }

  async readAll(): Promise<LedgerEntry[]> {
    const rows = this.sql
      .exec<{ json: string }>('SELECT json FROM ledger ORDER BY at, id')
      .toArray();
    return JSON.parse(`[${rows.map((r) => r.json).join(',')}]`) as LedgerEntry[];
  }

  /** The month of a provider for the whole demo (the OpenAI backup's cap is global). */
  async monthUsd(provider: AiProvider, now: Date): Promise<number> {
    return this.guard().providerMonthUsd(provider, utcMonth(now));
  }
}

/** The state of the providers, global to the demo, in the cost guard. */
export class GuardProviderState implements ProviderState {
  private readonly guard: () => GuardApi;

  constructor(guard: () => GuardApi) {
    this.guard = guard;
  }

  async get(): Promise<AiState> {
    const until = await this.guard().anthropicPausedUntil();
    return until === null
      ? INITIAL_AI_STATE
      : { version: 1, anthropic: { pausedUntil: until, pausedAt: null, reason: null } };
  }

  anthropicPausedUntil(): Promise<string | null> {
    return this.guard().anthropicPausedUntil();
  }

  async pauseAnthropic(_now: Date, reason: string): Promise<void> {
    await this.guard().pauseAnthropic(reason);
  }

  resumeAnthropic(): Promise<void> {
    return this.guard().resumeAnthropic();
  }
}

const usd = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} $`;

/** The guard as the AI layer's spending guard, for one world. */
export function guardSpend(guard: () => GuardApi, world: string | null): SpendGuard {
  return {
    async reserve({ task, provider, model, estimateUsd }) {
      const answer = await guard().reserve({ task, world, estimateUsd, provider, model });
      if (answer.ok) return { ok: true, id: answer.id };
      const cap =
        answer.reason === 'week_cap'
          ? `le plafond de la semaine (${usd(answer.status.week.capUsd)})`
          : `le plafond du jour (${usd(answer.status.day.capUsd)})`;
      return {
        ok: false,
        message: `La démo a atteint ${cap} d’appels réels au modèle : elle rejoue les réponses enregistrées jusqu’à la fin de la période.`,
      };
    },
    async settle(id, amount, meta) {
      await guard().settle(id, amount, meta);
    },
    async cancel(id) {
      await guard().cancel(id);
    },
  };
}

/** What the Worker's model layer is built from. */
export interface WorkerAiOptions {
  readonly mode: LlmMode;
  readonly cassettes: Cassettes;
  readonly ledger: Ledger;
  readonly state: ProviderState;
  readonly providers: ProviderModels;
  readonly spend: SpendGuard;
  readonly openaiMonthlyCapUsd: number;
  readonly log?: (line: string) => void;
}

/** What a visitor is told after a replay miss: the access code, never a « Hybride » switch. */
export const POPILOT_REPLAY_HINT =
  'saisissez le code d’accès (Réglages › Code d’accès) pour que POpilot interroge le modèle, dans les plafonds de la démo';

/** The model layer of a world on the Worker. */
export function createWorkerAi(options: WorkerAiOptions): AiClient {
  const client = createAiClient({
    mode: options.mode,
    cassettes: options.cassettes,
    ledger: options.ledger,
    state: options.state,
    providers: options.providers,
    // One world, one step at a time (docs/v2/architecture.md § 6): two calls at most together.
    limiter: createLimiter(2),
    openaiMonthlyCapUsd: options.openaiMonthlyCapUsd,
    retry: RETRY,
    clock: () => new Date(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    random: Math.random,
    newId: () => crypto.randomUUID(),
    log: options.log ?? ((line) => console.warn(line)),
    spend: options.spend,
    // POpilot has no « Hybride » switch: the access code is the way to real calls (💣 2).
    replayMissHint: POPILOT_REPLAY_HINT,
  });
  return client;
}
