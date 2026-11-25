/**
 * The model layer of the V1 on Node: its files in `data/runtime` (ledger, provider state) and in
 * `data/replay` (recordings), and the client built from the configuration. The layer itself
 * (`@popilot/ai`) is shared with POpilot's Worker, which gives it a Durable Object and static files
 * instead (docs/v2/architecture.md § « Le portage de la V1 »). Moved out of `src/ai` on 23/11/2026.
 */
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { type AiClient, createAiClient } from '@popilot/ai/client.ts';
import { RETRY } from '@popilot/ai/config.ts';
import type { Ledger } from '@popilot/ai/ledger.ts';
import { createLimiter } from '@popilot/ai/limiter.ts';
import type { ProviderModels } from '@popilot/ai/model.ts';
import {
  type AiState,
  AiStateSchema,
  BaseProviderState,
  INITIAL_AI_STATE,
} from '@popilot/ai/provider-state.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import {
  type Cassette,
  CassetteSchema,
  type Cassettes,
  parseCassette,
} from '@popilot/ai/replay.ts';
import {
  type AiProvider,
  type LedgerEntry,
  LedgerEntrySchema,
  summarizeLedger,
  utcMonth,
} from '@popilot/core/ledger.ts';
import type { AppConfig } from './env.ts';
import { isNotFound, readJsonFile, writeJsonAtomic } from './fs.ts';

/**
 * The ledger file (`data/runtime/ledger.jsonl`): one JSON line per provider call, appended, never
 * rewritten. `pnpm reset` keeps it (it is the history of real spending, and the OpenAI monthly cap
 * is computed from it). Appends are serialized within the process.
 */
export class FileLedger implements Ledger {
  readonly file: string;
  private queue: Promise<void> = Promise.resolve();

  constructor(file: string) {
    this.file = file;
  }

  append(entry: LedgerEntry): Promise<void> {
    const line = `${JSON.stringify(LedgerEntrySchema.parse(entry))}\n`;
    const write = async () => {
      await mkdir(path.dirname(this.file), { recursive: true });
      await appendFile(this.file, line, 'utf8');
    };
    this.queue = this.queue.then(write, write);
    return this.queue;
  }

  async readAll(): Promise<LedgerEntry[]> {
    await this.queue.catch(() => undefined);
    let text: string;
    try {
      text = await readFile(this.file, 'utf8');
    } catch (error) {
      if (isNotFound(error)) return [];
      throw error;
    }
    const entries: LedgerEntry[] = [];
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue;
      try {
        const parsed = LedgerEntrySchema.safeParse(JSON.parse(line));
        if (parsed.success) entries.push(parsed.data);
      } catch {
        // A torn line (crash in the middle of a write) is skipped, not fatal.
      }
    }
    return entries;
  }

  async monthUsd(provider: AiProvider, now: Date): Promise<number> {
    const entries = await this.readAll();
    const month = utcMonth(now);
    return summarizeLedger(
      entries.filter((e) => utcMonth(new Date(e.at)) === month),
      now,
    ).monthUsd[provider];
  }
}

/** The provider state in `data/runtime/ai-state.json`, written atomically. */
export class FileProviderState extends BaseProviderState {
  readonly file: string;

  constructor(file: string) {
    super();
    this.file = file;
  }

  protected async load(): Promise<AiState> {
    const raw = await readJsonFile(this.file);
    if (raw === undefined) return INITIAL_AI_STATE;
    const parsed = AiStateSchema.safeParse(raw);
    // A damaged file must not block the calls: it is read as « no pause ».
    return parsed.success ? parsed.data : INITIAL_AI_STATE;
  }

  protected async save(state: AiState): Promise<void> {
    await writeJsonAtomic(this.file, AiStateSchema.parse(state));
  }
}

/** The recordings on disk: `<dir>/<task>/<fingerprint>.json`. */
export class CassetteStore implements Cassettes {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  /** File of a recording. */
  fileOf(task: string, fp: string): string {
    return path.join(this.dir, task, `${fp}.json`);
  }

  async load(task: string, fp: string): Promise<Cassette | undefined> {
    const raw = await readJsonFile(this.fileOf(task, fp));
    if (raw === undefined) return undefined;
    return parseCassette(raw, this.fileOf(task, fp));
  }

  async save(cassette: Cassette): Promise<void> {
    await writeJsonAtomic(
      this.fileOf(cassette.task, cassette.fingerprint),
      CassetteSchema.parse(cassette),
    );
  }

  async count(task: string): Promise<number> {
    try {
      return (await readdir(path.join(this.dir, task))).filter((f) => f.endsWith('.json')).length;
    } catch (error) {
      if (isNotFound(error)) return 0;
      throw error;
    }
  }
}

/** Creates the model layer of the app from its configuration (real providers, files in `data/runtime`). */
export function createAiClientFromConfig(config: AppConfig, providers?: ProviderModels): AiClient {
  return createAiClient({
    mode: config.llmMode,
    cassettes: new CassetteStore(config.replayDir),
    ledger: new FileLedger(path.join(config.runtimeDir, 'ledger.jsonl')),
    state: new FileProviderState(path.join(config.runtimeDir, 'ai-state.json')),
    providers:
      providers ??
      createProviderModels({ anthropic: config.anthropicApiKey, openai: config.openaiApiKey }),
    limiter: createLimiter(config.llmConcurrency),
    openaiMonthlyCapUsd: config.openaiMonthlyCapUsd,
    retry: RETRY,
    clock: () => new Date(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    random: Math.random,
    newId: () => randomUUID(),
    log: (line) => console.warn(line),
  });
}
