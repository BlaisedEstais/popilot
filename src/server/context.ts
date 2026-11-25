/**
 * Wires the server: configuration, state and model layer. Shared by `pnpm start` (`main.ts`),
 * `pnpm dev` (`dev.ts`, through the Vite plugin) and the scripts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { AiClient } from '@popilot/ai/client.ts';
import type { DatasetSource } from '@popilot/api/routes/comprendre.ts';
import { demoClock, latestDateOn } from '@popilot/core/demo-clock.ts';
import { COLLECTIONS, type Store } from '@popilot/core/store.ts';
import { createAiClientFromConfig } from '../node/ai.ts';
import { datasetSource } from '../node/dataset.ts';
import { type AppConfig, readConfig } from '../node/env.ts';
import { JsonFileStore } from '../node/store.ts';

/** Everything the server holds. */
export interface AppContext {
  /** Configuration. */
  config: AppConfig;
  /** App state. */
  store: Store;
  /** Model layer. */
  ai: AiClient;
  /** App version. */
  version: string;
  /**
   * Clock of the app: the clock of the demo (`demoClock`, the day of the demo from 8 a.m.), the
   * one `pnpm demo:enregistrer` dates the demo state with. Photos, analyses, stories, courrier
   * and briefs are dated with it.
   */
  clock: () => Date;
  /** Real time, for the ledger (real money: cost of the day, month of spending). */
  realClock: () => Date;
  /** The dataset's files, read from `data/demo` (or the small test dataset). */
  datasetFiles: DatasetSource;
}

/** Version of the app, from package.json. */
export function appVersion(root: string = process.cwd()): string {
  try {
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      version?: string;
    };
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

/**
 * The day of the demo, from the dataset the state is seeded from (`workspace.json` of the demo,
 * else of the small test dataset): the Store copies its workspace from the same file.
 */
export function demoTodayOf(config: Pick<AppConfig, 'demoDir' | 'fallbackDemoDir'>): string {
  for (const dir of [config.demoDir, config.fallbackDemoDir]) {
    let workspace: { demoToday?: unknown } | undefined;
    try {
      workspace = JSON.parse(readFileSync(path.join(dir, 'workspace.json'), 'utf8'));
    } catch {
      continue; // absent or unreadable: the next dataset (the Store says what is wrong).
    }
    if (typeof workspace?.demoToday === 'string') return workspace.demoToday;
  }
  throw new Error(
    `Jour de la démo introuvable : ni ${path.join(config.demoDir, 'workspace.json')} ni ${path.join(config.fallbackDemoDir, 'workspace.json')}.`,
  );
}

/** The JSON texts of the files of a directory (none when it is missing). */
function jsonTexts(dir: string, names?: ReadonlySet<string>): string[] {
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.json') && (!names || names.has(f)));
  } catch {
    return [];
  }
  return files.flatMap((f) => {
    try {
      return [readFileSync(path.join(dir, f), 'utf8')];
    } catch {
      return [];
    }
  });
}

/**
 * The clock of the demo for the server: the day of the demo, started after the latest date its
 * state already holds on that day (the state of the server, and the demo state « Revenir au
 * matin » goes back to), so that it never dates anything before what the script recorded, even
 * after a restart.
 */
export function serverDemoClock(
  config: Pick<AppConfig, 'demoDir' | 'fallbackDemoDir' | 'runtimeDir'>,
  now?: () => number,
): () => Date {
  const demoToday = demoTodayOf(config);
  const collections = new Set(Object.keys(COLLECTIONS).map((name) => `${name}.json`));
  const notBefore = latestDateOn(demoToday, [
    ...jsonTexts(config.runtimeDir, collections),
    ...jsonTexts(path.join(config.demoDir, 'etat')),
  ]);
  return demoClock(demoToday, { notBefore, ...(now ? { now } : {}) });
}

/**
 * Builds the context from the configuration (by default, the environment). `now` is the real time
 * the clock of the demo runs with (tests).
 */
export function createAppContext(
  config: AppConfig = readConfig(),
  options: { now?: () => number } = {},
): AppContext {
  return {
    config,
    store: new JsonFileStore({
      runtimeDir: config.runtimeDir,
      demoDir: config.demoDir,
      fallbackDemoDir: config.fallbackDemoDir,
    }),
    ai: createAiClientFromConfig(config),
    version: appVersion(),
    clock: serverDemoClock(config, options.now),
    realClock: () => new Date(),
    datasetFiles: datasetSource(config),
  };
}
