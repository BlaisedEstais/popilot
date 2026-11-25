/**
 * POpilot's orchestration under Node, as `AgentWorld` runs it, for the tests, the evals and the
 * recording of the scenarios (`scripts/v2/orchestration-record.ts`): the world's SQL on Node's
 * SQLite (the same tables), the runner and its task registry, the tools' fakes (`SimTools`), and the
 * model layer given by the caller (replayed from `data/replay`, scripted, or real in `record`). The
 * alarm is rung by hand until nothing waits: the same steps in the same order as on the Worker,
 * hence the same requests to the model (the same fingerprints).
 */
import type { AiClient } from '@popilot/ai/client.ts';
import { migrate, type Sql } from '@popilot/platform/sql';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import { LEDGER_TABLES } from '../src/ai/worker-ai.ts';
import { defineTasks, type OrchestrationDeps, Orchestrator } from '../src/orchestration/engine.ts';
import { Events } from '../src/orchestration/events.ts';
import { requesterTick, startLiveTest } from '../src/orchestration/requester.ts';
import { SIM_TABLES, SimTools } from '../src/orchestration/sim-tools.ts';
import { PopilotStore } from '../src/orchestration/store.ts';
import type { Tools } from '../src/orchestration/tools.ts';
import { JOURNAL_TABLE, Journal, type JournalEntry } from '../src/runs/journal.ts';
import { DurableRunner, RUN_TABLES, TaskRegistry } from '../src/runs/runner.ts';
import { COLLECTION_TABLES } from '../src/store/sql-collections.ts';

/** A world of POpilot under Node. */
export interface TestWorld {
  readonly sql: Sql & { close(): void };
  readonly o: Orchestrator;
  readonly runner: DurableRunner<OrchestrationDeps>;
  readonly sim: SimTools;
  readonly entries: JournalEntry[];
  /** Rings the alarm (requester, then one step per running task) until nothing waits. */
  settle(max?: number): Promise<number>;
  /** Plays a scenario fast, then everything until « À valider ». */
  play(scenarioId: string): Promise<void>;
  /** Moves the real clock (ms). */
  advance(ms: number): void;
}

/** A world with the tables of `AgentWorld`, its runner, its orchestration and the tools' fakes. */
export function testWorld(
  ai: AiClient,
  options: { tools?: (sim: SimTools) => Tools } = {},
): TestWorld {
  const sql = memorySql();
  migrate(sql, [
    `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
     CREATE TABLE counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);`,
    `${COLLECTION_TABLES} ${RUN_TABLES} ${JOURNAL_TABLE} ${LEDGER_TABLES}`,
    SIM_TABLES,
  ]);
  let now = Date.parse('2026-11-27T10:00:00Z');
  const entries: JournalEntry[] = [];
  const journal = new Journal(sql, { onEntry: (e) => entries.push(e), now: () => new Date(now) });
  const sim = new SimTools(sql);
  const tools: Tools = options.tools?.(sim) ?? {
    support: sim.support(),
    inbox: sim.inbox(),
    feedback: sim.feedback(),
    backoffice: sim.backoffice(),
    modes: { support: 'sim', inbox: 'sim', feedback: 'sim', backoffice: 'sim' },
  };
  const registry = new TaskRegistry<OrchestrationDeps>();
  defineTasks(registry);
  let id = 0;
  let o: Orchestrator;
  const runner = new DurableRunner<OrchestrationDeps>({
    sql,
    journal,
    scheduleSoon: () => undefined,
    broadcast: () => undefined,
    registry,
    deps: () => ({ orch: o }),
    now: () => new Date(now),
    newId: () => `run-${++id}`,
  });
  const store = new PopilotStore(sql, () => now);
  o = new Orchestrator({
    store,
    events: new Events(journal),
    tools: async () => tools,
    ai: () => ai,
    startTask: (kind, input) => runner.startTask(kind, input),
    now: () => now,
  });
  const settle = async (max = 400) => {
    let n = 0;
    for (; n < max; n++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const next = await requesterTick(o);
      if (!runner.hasWork()) {
        if (next === null) break;
        now = Math.max(now, next);
        continue;
      }
      await runner.tick();
      now += 1_000;
    }
    return n;
  };
  return {
    sql,
    o,
    runner,
    sim,
    entries,
    settle,
    advance: (ms) => {
      now += ms;
    },
    play: async (scenarioId) => {
      await startLiveTest(o, scenarioId, { access: false, speed: 1_000 });
      await settle();
    },
  };
}
