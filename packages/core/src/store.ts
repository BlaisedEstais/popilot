/**
 * The app state, behind one interface (`Store`): JSON files for the V1 (`JsonFileStore`,
 * `src/node/store.ts`), the SQLite of a Durable Object for the V2 (`SqlStore`,
 * `apps/popilot/worker`), memory for the tests (`MemoryStore`, here). The state is a set of named
 * collections, every one validated by its zod schema on read and on write, and updated one at a
 * time (`update`). Pure: no Node, no Workers (moved from `src/server/store.ts` on 23/11/2026).
 * The first access seeds the state from the demo dataset (`data/demo/workspace.json`, plus any
 * pre-analyzed collection in `data/demo/etat/<collection>.json`), or from the small dataset of
 * `tests/fixtures/demo/` when `data/demo` is missing. `reset()` archives the state
 * (`data/runtime/archives/<date>/`) and seeds it again; the ledger and the provider state are kept.
 */
import { z } from 'zod';
import type { StoreInfo } from './api.ts';
import { BriefListSchema } from './brief/schema.ts';
import { IsoDateTimeSchema } from './common.ts';
import { ComprendreStateSchema, initialComprendreState } from './comprendre.ts';
import { CourrierStateSchema, initialCourrierState } from './courrier.ts';
import { FeedbackAnalysisSchema, FeedbackSchema } from './feedback.ts';
import { NeedSchema } from './need.ts';
import { CRITERIA, PrioritizationStateSchema } from './prioritization.ts';
import { UserStorySchema } from './story.ts';
import { WorkspaceSchema } from './workspace.ts';

/** Metadata of the state. */
export const StoreMetaSchema = z.object({
  /** Format version of the state. */
  version: z.literal(1),
  /** When the state was seeded. */
  seededAt: IsoDateTimeSchema,
  /** Dataset it was seeded from. */
  seedSource: z.enum(['demo', 'fixture']),
  /** Last visit of the PO (for « since your last visit » in the brief), or null. */
  lastVisitAt: IsoDateTimeSchema.nullable(),
});

/** The collections of the state: schema and value before the first write. */
export const COLLECTIONS = {
  /** The company context (seeded from `workspace.json`). */
  workspace: { schema: WorkspaceSchema, initial: null },
  /** Normalized feedbacks. */
  feedbacks: { schema: z.array(FeedbackSchema), initial: () => [] },
  /** Their analyses. */
  analyses: { schema: z.array(FeedbackAnalysisSchema), initial: () => [] },
  /** Needs. */
  needs: { schema: z.array(NeedSchema), initial: () => [] },
  /** Bloc « Comprendre » : why each request is in its need, merge proposals. */
  comprendre: { schema: ComprendreStateSchema, initial: initialComprendreState },
  /** Prioritization (items, weights, snapshots). */
  prioritization: {
    schema: PrioritizationStateSchema,
    initial: () => ({
      items: [],
      weights: Object.fromEntries(CRITERIA.map((c) => [c, 1])) as Record<
        (typeof CRITERIA)[number],
        number
      >,
      presetId: null,
      snapshots: [],
    }),
  },
  /** User stories. */
  stories: { schema: z.array(UserStorySchema), initial: () => [] },
  /** « Le courrier du jour » : its runs (the live arrivals of the demo). */
  courrier: { schema: CourrierStateSchema, initial: initialCourrierState },
  /**
   * The briefs of the day written so far (oldest first, 20 at most, keyed by their facts): kept
   * across a restart, and the demo state holds the brief of its morning.
   */
  briefs: { schema: BriefListSchema, initial: () => [] },
  /** Metadata. */
  meta: { schema: StoreMetaSchema, initial: null },
} as const;

/** Name of a collection. */
export type CollectionName = keyof typeof COLLECTIONS;
/** Value of a collection. */
export type CollectionValue<K extends CollectionName> = z.infer<(typeof COLLECTIONS)[K]['schema']>;

/** Collections a dataset may pre-fill (`data/demo/etat/<name>.json`). */
export const SEEDABLE: readonly CollectionName[] = [
  'feedbacks',
  'analyses',
  'needs',
  'comprendre',
  'prioritization',
  'stories',
  'briefs',
];

/** The app state. */
export interface Store {
  /** A collection (its initial value when it was never written). */
  get<K extends CollectionName>(name: K): Promise<CollectionValue<K>>;
  /** Replaces a collection (validated first). */
  set<K extends CollectionName>(name: K, value: CollectionValue<K>): Promise<void>;
  /** Reads, changes and writes a collection, one change at a time. */
  update<K extends CollectionName>(
    name: K,
    change: (current: CollectionValue<K>) => CollectionValue<K> | Promise<CollectionValue<K>>,
  ): Promise<CollectionValue<K>>;
  /** Where the state comes from. */
  info(): Promise<StoreInfo>;
  /** Archives the state and seeds it again (ledger kept). */
  reset(): Promise<StoreInfo>;
}

/** An error of the state (invalid data, missing dataset), with a French message. */
export class StoreError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StoreError';
  }
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join('.') || '(racine)'} : ${i.message}`)
    .join(' ; ');
}

/** Validates a collection value; throws a `StoreError` that says what is wrong. */
export function validateCollection<K extends CollectionName>(
  name: K,
  value: unknown,
  where: string,
): CollectionValue<K> {
  const parsed = COLLECTIONS[name].schema.safeParse(value);
  if (!parsed.success)
    throw new StoreError(`Données invalides (${name}, ${where}) : ${describeIssues(parsed.error)}`);
  return parsed.data as CollectionValue<K>;
}

/** Shared logic of the stores: lazy seeding, validation, one update at a time per collection. */
export abstract class BaseStore implements Store {
  protected readonly clock: () => Date;
  private ready: Promise<void> | undefined;
  private readonly locks = new Map<CollectionName, Promise<unknown>>();

  constructor(clock: () => Date) {
    this.clock = clock;
  }

  protected abstract readRaw(name: CollectionName): Promise<unknown>;
  protected abstract writeRaw(name: CollectionName, value: unknown): Promise<void>;
  /** Loads the dataset used to seed: the workspace and the pre-analyzed collections. */
  protected abstract loadSeed(): Promise<{
    source: 'demo' | 'fixture';
    values: Partial<Record<CollectionName, unknown>>;
  }>;
  /** Moves the current state aside (the file store archives it). */
  protected abstract archive(): Promise<void>;
  /** True when the demo dataset is there (to leave the small test dataset once it arrives). */
  protected abstract demoAvailable(): Promise<boolean>;

  private ensureReady(): Promise<void> {
    this.ready ??= this.seedIfNeeded().catch((error: unknown) => {
      this.ready = undefined;
      throw error;
    });
    return this.ready;
  }

  private async seedIfNeeded(): Promise<void> {
    const meta = await this.readRaw('meta');
    if (meta === undefined) {
      await this.seed();
      return;
    }
    // A state seeded from the small test dataset is thrown away (archived) once `data/demo` exists.
    const seededFromFixture = (meta as { seedSource?: unknown }).seedSource === 'fixture';
    if (seededFromFixture && (await this.demoAvailable())) {
      await this.archive();
      await this.seed();
    }
  }

  private async seed(): Promise<void> {
    const { source, values } = await this.loadSeed();
    const workspace = validateCollection('workspace', values.workspace, `jeu ${source}`);
    await this.writeRaw('workspace', workspace);
    for (const name of SEEDABLE) {
      if (values[name] !== undefined)
        await this.writeRaw(name, validateCollection(name, values[name], `jeu ${source}`));
    }
    const meta: CollectionValue<'meta'> = {
      version: 1,
      seededAt: this.clock().toISOString(),
      seedSource: source,
      lastVisitAt: null,
    };
    await this.writeRaw('meta', meta);
  }

  async get<K extends CollectionName>(name: K): Promise<CollectionValue<K>> {
    await this.ensureReady();
    const raw = await this.readRaw(name);
    if (raw === undefined) {
      const { initial } = COLLECTIONS[name];
      if (initial === null) throw new StoreError(`Collection absente : ${name}`);
      return initial() as CollectionValue<K>;
    }
    return validateCollection(name, raw, 'lecture');
  }

  async set<K extends CollectionName>(name: K, value: CollectionValue<K>): Promise<void> {
    await this.ensureReady();
    await this.writeRaw(name, validateCollection(name, value, 'écriture'));
  }

  update<K extends CollectionName>(
    name: K,
    change: (current: CollectionValue<K>) => CollectionValue<K> | Promise<CollectionValue<K>>,
  ): Promise<CollectionValue<K>> {
    const previous = this.locks.get(name) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(async () => {
        const updated = await change(await this.get(name));
        await this.set(name, updated);
        return updated;
      });
    this.locks.set(name, next);
    return next;
  }

  async info(): Promise<StoreInfo> {
    await this.ensureReady();
    const meta = validateCollection('meta', await this.readRaw('meta'), 'lecture');
    const workspace = await this.get('workspace');
    return {
      initialized: true,
      seedSource: meta.seedSource,
      seededAt: meta.seededAt,
      demoToday: workspace.demoToday,
    };
  }

  async reset(): Promise<StoreInfo> {
    await Promise.allSettled(this.locks.values());
    await this.archive();
    this.ready = undefined;
    await this.ensureReady();
    return this.info();
  }
}

/** The state in memory, seeded from given values (tests of the blocks). */
export class MemoryStore extends BaseStore {
  private readonly data = new Map<CollectionName, unknown>();
  private readonly seedValues: Partial<Record<CollectionName, unknown>>;

  constructor(
    seed: Partial<Record<CollectionName, unknown>>,
    clock: () => Date = () => new Date(),
  ) {
    super(clock);
    this.seedValues = seed;
  }

  protected async readRaw(name: CollectionName): Promise<unknown> {
    const value = this.data.get(name);
    return value === undefined ? undefined : structuredClone(value);
  }

  protected async writeRaw(name: CollectionName, value: unknown): Promise<void> {
    this.data.set(name, structuredClone(value));
  }

  protected async loadSeed() {
    return { source: 'fixture' as const, values: this.seedValues };
  }

  protected async archive(): Promise<void> {
    this.data.clear();
  }

  protected async demoAvailable(): Promise<boolean> {
    return false;
  }
}
