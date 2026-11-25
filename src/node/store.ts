/**
 * The V1's state as JSON files in `data/runtime/<collection>.json` (`pnpm dev`, `pnpm start`, the
 * scripts and the e2e tests), on the shared logic of `@popilot/core/store.ts`. Written
 * atomically; `reset()` archives the files (`data/runtime/archives/<date>/`) and seeds again.
 */
import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  BaseStore,
  COLLECTIONS,
  type CollectionName,
  SEEDABLE,
  StoreError,
} from '@popilot/core/store.ts';
import { isNotFound, readJsonFile, writeJsonAtomic } from './fs.ts';

/** Options of the file store. */
export interface JsonFileStoreOptions {
  /** State directory (`data/runtime`). */
  runtimeDir: string;
  /** Demo dataset (`data/demo`). */
  demoDir: string;
  /** Dataset used when the demo is missing (`tests/fixtures/demo`). */
  fallbackDemoDir: string;
  /** Clock. */
  clock?: () => Date;
}

/** The state as JSON files in `data/runtime/<collection>.json`. */
export class JsonFileStore extends BaseStore {
  private readonly options: JsonFileStoreOptions;

  constructor(options: JsonFileStoreOptions) {
    super(options.clock ?? (() => new Date()));
    this.options = options;
  }

  private fileOf(name: CollectionName): string {
    return path.join(this.options.runtimeDir, `${name}.json`);
  }

  protected readRaw(name: CollectionName): Promise<unknown> {
    return readJsonFile(this.fileOf(name));
  }

  protected writeRaw(name: CollectionName, value: unknown): Promise<void> {
    return writeJsonAtomic(this.fileOf(name), value);
  }

  protected async loadSeed() {
    const fromDir = async (dir: string) => {
      const workspace = await readJsonFile(path.join(dir, 'workspace.json'));
      if (workspace === undefined) return undefined;
      const values: Partial<Record<CollectionName, unknown>> = { workspace };
      for (const name of SEEDABLE) {
        const value = await readJsonFile(path.join(dir, 'etat', `${name}.json`));
        if (value !== undefined) values[name] = value;
      }
      return values;
    };
    const demo = await fromDir(this.options.demoDir);
    if (demo) return { source: 'demo' as const, values: demo };
    const fixture = await fromDir(this.options.fallbackDemoDir);
    if (fixture) return { source: 'fixture' as const, values: fixture };
    throw new StoreError(
      `Aucun jeu de données : ni ${path.join(this.options.demoDir, 'workspace.json')} ni ${path.join(this.options.fallbackDemoDir, 'workspace.json')}.`,
    );
  }

  protected async demoAvailable(): Promise<boolean> {
    return (await readJsonFile(path.join(this.options.demoDir, 'workspace.json'))) !== undefined;
  }

  protected async archive(): Promise<void> {
    const dir = this.options.runtimeDir;
    let files: string[];
    try {
      files = await readdir(dir);
    } catch (error) {
      if (isNotFound(error)) return;
      throw error;
    }
    const names = new Set(Object.keys(COLLECTIONS).map((n) => `${n}.json`));
    const state = files.filter((f) => names.has(f));
    if (state.length === 0) return;
    const target = path.join(dir, 'archives', this.clock().toISOString().replaceAll(':', '-'));
    await mkdir(target, { recursive: true });
    for (const file of state) {
      await cp(path.join(dir, file), path.join(target, file));
    }
    // Once copied, the files are removed, the meta file last: a crash in the middle leaves a
    // state without meta, which is simply seeded again at the next start.
    for (const file of state.filter((f) => f !== 'meta.json'))
      await rm(path.join(dir, file), { force: true });
    await rm(path.join(dir, 'meta.json'), { force: true });
  }
}
