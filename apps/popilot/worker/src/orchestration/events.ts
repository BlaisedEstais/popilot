/**
 * The dashboard's live journal (contract `@popilot/popilot-api`, `live.ts`): each event of the
 * orchestration is an entry of the world's numbered journal (`runs/journal.ts`), typed
 * `popilot.<event>` (`popilot.run`, `popilot.test`…) with the event's fields as data
 * (`encodeEvent`), so it has a number (`seq`) shared with the runner's entries (`run.*`). `AgentWorld`
 * sends every entry on `/ws` (`{ type: 'journal', entry }`), and `GET /api/journal?since=` gives
 * them back after a cut. Events carry whole objects (a run, the live test, the pipeline).
 */
import {
  EVENT_PREFIX,
  type LiveEvent,
  type Run,
  type Step,
  type StepKind,
  type StepStatus,
} from '@popilot/popilot-api';
import type { Journal, JournalEntry } from '../runs/journal.ts';

/** An event of the orchestration, without its number and date (the journal gives them). */
export type EventBody = LiveEvent extends infer E
  ? E extends { seq: number; at: string; type: infer T }
    ? T extends 'task'
      ? never
      : Omit<E, 'seq' | 'at'>
    : never
  : never;

/** The data of a `popilot.pipeline` entry (the cockpit's current line), or undefined. */
export function pipelineOf(
  entry: JournalEntry,
): { current: { label: string; detail: string; runId: string | null } | null } | undefined {
  if (entry.type !== `${EVENT_PREFIX}pipeline`) return undefined;
  return entry.data as { current: { label: string; detail: string; runId: string | null } | null };
}

/** Writes the orchestration's events in the world's journal. */
export class Events {
  private readonly journal: Journal;
  /** The world's clock (the orchestrator's): each event carries it as `worldAt` (🔥 1, m6). */
  worldNow: (() => string) | null = null;

  constructor(journal: Journal) {
    this.journal = journal;
  }

  emit(body: EventBody): void {
    const { type, ...data } = body as { type: string } & Record<string, unknown>;
    const runId = type === 'run' ? ((data.run as { id?: string } | undefined)?.id ?? null) : null;
    const worldAt = this.worldNow?.();
    this.journal.append(`${EVENT_PREFIX}${type}`, runId, worldAt ? { ...data, worldAt } : data);
  }

  /** The journal's entries after `seq` (every type), and its last number. */
  since(seq: number): { entries: JournalEntry[]; last: number } {
    return { entries: this.journal.since(seq), last: this.journal.last() };
  }
}

/** A step of a run, pending. */
export function pendingStep(id: string, kind: StepKind, label: string): Step {
  return {
    id,
    kind,
    label,
    status: 'pending',
    model: null,
    startedAt: null,
    durationMs: null,
    costUsd: null,
    replayed: false,
    original: null,
    detail: null,
    input: null,
    output: null,
    log: [],
  };
}

/** « Haiku », « Sonnet », « Opus », from a model id. */
export function modelLabel(model: string): string {
  if (model.includes('haiku')) return 'Haiku';
  if (model.includes('sonnet')) return 'Sonnet';
  if (model.includes('opus')) return 'Opus';
  return model;
}

/** Changes a step of a run (and the run's totals). */
export function setStep(
  run: Run,
  id: string,
  patch: Partial<Omit<Step, 'id' | 'kind'>> & { status: StepStatus },
): Run {
  const steps = run.steps.map((s) => (s.id === id ? { ...s, ...patch } : s));
  const durationMs = steps.reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
  const costUsd = Math.round(steps.reduce((sum, s) => sum + (s.costUsd ?? 0), 0) * 1e6) / 1e6;
  // The replayed steps at their original price and duration; code steps count their own time.
  const replayed = steps.filter((s) => s.original);
  const original =
    replayed.length > 0
      ? {
          usd:
            Math.round(
              steps.reduce((sum, s) => sum + (s.original?.usd ?? s.costUsd ?? 0), 0) * 1e6,
            ) / 1e6,
          ms: steps.reduce((sum, s) => sum + (s.original?.ms ?? s.durationMs ?? 0), 0),
        }
      : null;
  return { ...run, steps, durationMs, costUsd, original };
}
