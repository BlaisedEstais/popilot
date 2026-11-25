/**
 * What changes in Jalon during the demo: the tasks of the demo organisation (a card moved on the
 * Kanban, a bar dragged on the Gantt, a task reassigned). They are copied into the world's SQLite
 * at its first use, in one statement (docs/v2/architecture.md § 5: 52 rows); everything else
 * (projects, members, settings, time, workload) stays in memory, read from `@popilot/world-data`.
 * Each write adds its line to the change feed in the same transaction.
 *
 * Moving a task on the Gantt moves what depends on it, as Gantt v2 does (« glisser-déposer des
 * barres avec recalcul des dépendances », release notes of 17/11): a successor that would start
 * before its predecessor ends is pushed to the next working day, its length kept, and so on down
 * the chain. Written on the `Sql` interface: the Durable Object runs it, the tests run it on Node.
 */
import type { Sql } from '@popilot/platform/sql';
import { type Actor, type Change, Feed, TOOL_BASE_MIGRATION } from '@popilot/tool-kit/store';
import { demoTime } from '@popilot/worker-kit/clock';
import type { Jalon } from '@popilot/world-data/jalon';
import { addDays, daysBetween, frenchDate, workingDayAfter } from './dates.ts';

export type Task = Jalon['tasks'][number];
export type TaskStatus = Task['status'];

/** The migrations of Jalon's world (a step is never edited once deployed: add one). */
export const MIGRATIONS: readonly string[] = [
  // The tables of every tool (key/value, change feed), shared with the source tools (`@popilot/tool-kit`).
  TOOL_BASE_MIGRATION,
  'CREATE TABLE tasks (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, position INTEGER NOT NULL, json TEXT NOT NULL)',
];

/** A refusal of the API, in French, with its HTTP status. */
export class JalonError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** What a task change may set. */
export interface TaskPatch {
  readonly status?: TaskStatus;
  readonly kanbanColumn?: string;
  readonly startDate?: string;
  readonly endDate?: string;
  readonly assigneeId?: string | null;
}

/** The result of a change: the task, and the tasks its move pushed. */
export interface TaskUpdate {
  readonly task: Task;
  readonly pushed: Task[];
  readonly changes: Change[];
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'à faire',
  in_progress: 'en cours',
  blocked: 'bloquée',
  done: 'terminée',
};

/** The status a Kanban column means (the last column is done, the first is to do). */
export function statusForColumn(column: string, columns: readonly string[]): TaskStatus {
  if (column === columns[columns.length - 1]) return 'done';
  if (column === columns[0]) return 'todo';
  if (/attente/i.test(column)) return 'blocked';
  return 'in_progress';
}

/** The column a status goes to when only the status is set. */
export function columnForStatus(
  status: TaskStatus,
  current: string,
  columns: readonly string[],
): string {
  if (statusForColumn(current, columns) === status) return current;
  if (status === 'done') return columns[columns.length - 1] ?? current;
  if (status === 'todo') return columns[0] ?? current;
  if (status === 'blocked') return columns.find((c) => /attente/i.test(c)) ?? current;
  return columns.find((c) => statusForColumn(c, columns) === 'in_progress') ?? current;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Jalon's tasks in a world, on its SQL. */
export class JalonStore {
  private readonly sql: Sql;
  private readonly seed: Jalon;
  private readonly feed: Feed;
  constructor(sql: Sql, seed: Jalon) {
    this.sql = sql;
    this.seed = seed;
    this.feed = new Feed(sql);
  }

  /** Copies the state « avant » at the first use of the world (one statement); no-op after. */
  ensureSeeded(): void {
    const done = this.sql
      .exec<{ value: string }>("SELECT value FROM meta WHERE key = 'seeded'")
      .toArray()[0];
    if (done) return;
    this.sql.exec(
      `INSERT INTO tasks (id, project_id, position, json)
       SELECT json_extract(value, '$.id'), json_extract(value, '$.projectId'), key, value FROM json_each(?)`,
      JSON.stringify(this.seed.tasks),
    );
    this.sql.exec(
      "INSERT INTO meta (key, value) VALUES ('seeded', ?)",
      String(this.seed.tasks.length),
    );
  }

  /** The tasks, in the order of the state « avant » (one project's when `projectId` is given). */
  tasks(projectId?: string): Task[] {
    const rows =
      projectId === undefined
        ? this.sql.exec<{ json: string }>('SELECT json FROM tasks ORDER BY position').toArray()
        : this.sql
            .exec<{ json: string }>(
              'SELECT json FROM tasks WHERE project_id = ? ORDER BY position',
              projectId,
            )
            .toArray();
    return rows.map((r) => JSON.parse(r.json) as Task);
  }

  task(id: string): Task | null {
    const row = this.sql
      .exec<{ json: string }>('SELECT json FROM tasks WHERE id = ?', id)
      .toArray()[0];
    return row ? (JSON.parse(row.json) as Task) : null;
  }

  private save(task: Task): void {
    this.sql.exec('UPDATE tasks SET json = ? WHERE id = ?', JSON.stringify(task), task.id);
  }

  private record(task: Task, summary: string, actor: Actor): Change {
    return this.feed.record({
      at: demoTime(this.feed.head() + 1),
      type: 'task',
      id: task.id,
      op: 'updated',
      actor,
      summary,
    });
  }

  /** Changes a task (status, column, dates, assignee) and pushes what depends on it. */
  updateTask(id: string, patch: TaskPatch, actor: Actor = 'po'): TaskUpdate {
    const before = this.task(id);
    if (before === null)
      throw new JalonError(
        404,
        'not_found',
        `Aucune tâche « ${id} » (les tâches de détail du planning sont en lecture seule).`,
      );
    const project = this.seed.projects.find((p) => p.id === before.projectId);
    if (!project) throw new JalonError(404, 'not_found', `Projet ${before.projectId} introuvable.`);
    const columns = project.kanban.columns;
    let next: Task = { ...before };
    const notes: string[] = [];

    if (patch.kanbanColumn !== undefined) {
      if (!columns.includes(patch.kanbanColumn))
        throw new JalonError(
          400,
          'invalid',
          `La colonne « ${patch.kanbanColumn} » n’existe pas dans ce projet (${columns.join(', ')}).`,
        );
      next.kanbanColumn = patch.kanbanColumn;
      next.status = patch.status ?? statusForColumn(patch.kanbanColumn, columns);
    } else if (patch.status !== undefined && patch.status !== before.status) {
      next.status = patch.status;
      next.kanbanColumn = columnForStatus(patch.status, before.kanbanColumn, columns);
    }
    if (next.kanbanColumn !== before.kanbanColumn) notes.push(`colonne « ${next.kanbanColumn} »`);
    if (next.status !== before.status) notes.push(STATUS_LABEL[next.status]);

    if (patch.assigneeId !== undefined) {
      if (patch.assigneeId !== null && !this.seed.members.some((m) => m.id === patch.assigneeId))
        throw new JalonError(400, 'invalid', `Aucun membre « ${patch.assigneeId} ».`);
      next.assigneeId = patch.assigneeId;
      if (next.assigneeId !== before.assigneeId) {
        const name = this.seed.members.find((m) => m.id === next.assigneeId)?.name ?? 'personne';
        notes.push(`assignée à ${name}`);
      }
    }

    if (patch.startDate !== undefined || patch.endDate !== undefined) {
      const startDate = patch.startDate ?? before.startDate;
      const endDate =
        patch.endDate ??
        (patch.startDate !== undefined
          ? addDays(patch.startDate, daysBetween(before.startDate, before.endDate))
          : before.endDate);
      if (!DATE.test(startDate) || !DATE.test(endDate))
        throw new JalonError(400, 'invalid', 'Dates attendues au format AAAA-MM-JJ.');
      if (endDate < startDate)
        throw new JalonError(400, 'invalid', 'La fin ne peut pas précéder le début.');
      if (before.milestone && startDate !== endDate)
        throw new JalonError(400, 'invalid', 'Un jalon tient en un seul jour.');
      next = { ...next, startDate, endDate };
      if (startDate !== before.startDate || endDate !== before.endDate)
        notes.push(`du ${frenchDate(startDate)} au ${frenchDate(endDate)}`);
    }

    if (notes.length === 0) return { task: before, pushed: [], changes: [] };
    this.save(next);
    const changes = [this.record(next, `${next.title} : ${notes.join(', ')}`, actor)];
    const pushed = this.pushSuccessors(next, changes, actor);
    return { task: next, pushed, changes };
  }

  /** Pushes the finish-to-start successors that would now start too early, down the chain. */
  private pushSuccessors(moved: Task, changes: Change[], actor: Actor): Task[] {
    const pushed: Task[] = [];
    const queue: Task[] = [moved];
    const all = this.tasks(moved.projectId);
    const current = new Map(all.map((t) => [t.id, t]));
    current.set(moved.id, moved);
    let guard = 0;
    while (queue.length > 0 && guard++ < 500) {
      const pred = queue.shift() as Task;
      for (const succ of current.values()) {
        if (!succ.dependencies.some((d) => d.taskId === pred.id)) continue;
        // A milestone may fall on its predecessor's last day; a task starts the working day after.
        const earliest = succ.milestone ? pred.endDate : workingDayAfter(pred.endDate);
        if (succ.startDate >= earliest) continue;
        const length = daysBetween(succ.startDate, succ.endDate);
        const startDate = earliest;
        const shifted: Task = { ...succ, startDate, endDate: addDays(startDate, length) };
        this.save(shifted);
        current.set(shifted.id, shifted);
        changes.push(
          this.record(
            shifted,
            `${shifted.title} : décalée au ${frenchDate(shifted.startDate)} (dépend de « ${pred.title} »)`,
            actor,
          ),
        );
        pushed.push(shifted);
        queue.push(shifted);
      }
    }
    return pushed;
  }

  changes(since: number, limit?: number) {
    return this.feed.since(since, limit);
  }
}

/** Status labels, for the screens and the MCP. */
export { STATUS_LABEL };
