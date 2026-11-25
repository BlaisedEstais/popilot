import { migrate } from '@popilot/platform/sql';
import { jalon } from '@popilot/world-data/jalon';
import { describe, expect, it } from 'vitest';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import { addDays, nextWorkingDay, statusOn, weekday } from '../src/dates.ts';
import { buildPlanning } from '../src/planning.ts';
import {
  columnForStatus,
  JalonError,
  JalonStore,
  MIGRATIONS,
  statusForColumn,
} from '../src/store.ts';
import {
  progressSummary,
  projectSummaries,
  searchTasks,
  slippageAlerts,
  splitSuggestions,
} from '../src/views.ts';

function store() {
  const sql = memorySql();
  migrate(sql, MIGRATIONS);
  const s = new JalonStore(sql, jalon);
  s.ensureSeeded();
  return { sql, s };
}

describe('dates', () => {
  it('knows the weekdays and skips weekends', () => {
    expect(weekday('2026-11-27')).toBe(4); // a Friday
    expect(nextWorkingDay('2026-11-28')).toBe('2026-11-30');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(statusOn('2026-11-23', '2026-11-27')).toBe('in_progress');
    expect(statusOn('2026-11-02', '2026-11-20')).toBe('done');
  });
});

describe('the planning of each project', () => {
  it('holds exactly the project’s task count, with unique ids and parents that exist', () => {
    const tasks = jalon.tasks;
    for (const project of jalon.projects.filter((p) => tasks.some((t) => t.projectId === p.id))) {
      const planning = buildPlanning(project, tasks);
      expect(planning.taskCount, project.name).toBe(project.taskCount);
      const ids = new Set(planning.tasks.map((t) => t.id));
      expect(ids.size).toBe(planning.tasks.length);
      for (const t of planning.tasks) {
        if (t.parentId) expect(ids.has(t.parentId), `${t.id} → ${t.parentId}`).toBe(true);
        for (const d of t.dependencies) expect(ids.has(d), `${t.id} dépend de ${d}`).toBe(true);
        expect(t.endDate >= t.startDate, `${t.id} ${t.startDate} ${t.endDate}`).toBe(true);
      }
    }
  });

  it('gives « Les Hauts de Vèze » its 1 240 tasks: homes, levels and weekly meetings', () => {
    const project = jalon.projects.find((p) => p.id === '9101');
    if (!project) throw new Error('9101');
    const planning = buildPlanning(project, jalon.tasks);
    expect(planning.taskCount).toBe(1240);
    expect(planning.tasks.filter((t) => t.editable)).toHaveLength(20);
    expect(planning.tasks.some((t) => t.title === 'Logement A-07 · Cloisons')).toBe(true);
    expect(planning.tasks.some((t) => t.title === 'Bâtiment B, R+2 · Plancher haut')).toBe(true);
    const meetings = planning.tasks.filter((t) => t.title.startsWith('Réunion de chantier n°'));
    expect(meetings.length).toBeGreaterThan(40);
    expect(meetings.filter((t) => t.title === 'Réunion de chantier n° 38')).toHaveLength(1);
    expect(planning.linkCount).toBeGreaterThan(800);
    expect(planning.lots).toEqual([
      'Gros œuvre',
      'Clos et couvert',
      'Second œuvre',
      'Administratif',
    ]);
  });

  it('is the same in every world (deterministic)', () => {
    const project = jalon.projects[0];
    if (!project) throw new Error('project');
    expect(JSON.stringify(buildPlanning(project, jalon.tasks))).toBe(
      JSON.stringify(buildPlanning(project, jalon.tasks)),
    );
  });
});

describe('the tasks of a world', () => {
  it('are seeded once, in one statement, in the order of the state « avant »', () => {
    const { sql, s } = store();
    s.ensureSeeded();
    expect(s.tasks()).toHaveLength(jalon.tasks.length);
    expect(s.tasks('9103').map((t) => t.id)).toEqual(
      jalon.tasks.filter((t) => t.projectId === '9103').map((t) => t.id),
    );
    expect(sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM changes').one().n).toBe(0);
  });

  it('move on the Kanban: column and status follow, the feed has the change', () => {
    const { s } = store();
    const result = s.updateTask('9103-006', { kanbanColumn: 'En pose' });
    expect(result.task.status).toBe('in_progress');
    expect(result.changes[0]?.summary).toContain('colonne « En pose »');
    expect(result.changes[0]?.at).toBe('2026-11-27T10:59:30+01:00');
    expect(s.task('9103-006')?.kanbanColumn).toBe('En pose');
    const done = s.updateTask('9103-006', { status: 'done' });
    expect(done.task.kanbanColumn).toBe('Fait');
    const feed = s.changes(0);
    expect(feed.changes.map((c) => c.id)).toEqual(['9103-006', '9103-006']);
    expect(feed.changes.map((c) => [c.op, c.actor])).toEqual([
      ['updated', 'po'],
      ['updated', 'po'],
    ]);
    expect(feed.next).toBe(2);
    expect(s.updateTask('9103-006', { status: 'todo' }, 'mcp').changes[0]?.actor).toBe('mcp');
  });

  it('dragged on the Gantt: what depends on it is pushed down the chain', () => {
    const { s } = store();
    // Démolition partielle (9102-003, until 11/12) → Fondations (9102-004, from 04/01) → Clos et couvert.
    const result = s.updateTask('9102-003', { startDate: '2026-11-23', endDate: '2027-01-15' });
    const ids = result.pushed.map((t) => t.id);
    expect(ids).toContain('9102-004');
    const fondations = s.task('9102-004');
    expect(fondations?.startDate).toBe('2027-01-18');
    expect(fondations?.endDate).toBe('2027-02-19');
    expect(s.task('9102-006')?.startDate).toBe('2027-02-22');
    expect(s.task('9102-007')?.startDate).toBe('2027-06-30'); // the milestone still fits
    expect(result.changes.length).toBe(1 + result.pushed.length);
  });

  it('refuses what Jalon refuses, in French', () => {
    const { s } = store();
    expect(() => s.updateTask('9101-d0001', { status: 'done' })).toThrow(JalonError);
    expect(() => s.updateTask('9103-006', { kanbanColumn: 'Nulle part' })).toThrow(/n’existe pas/);
    expect(() =>
      s.updateTask('9101-008', { startDate: '2026-11-13', endDate: '2026-11-20' }),
    ).toThrow(/jalon/);
    expect(() =>
      s.updateTask('9101-011', { startDate: '2027-02-01', endDate: '2027-01-01' }),
    ).toThrow(/précéder/);
    expect(s.updateTask('9103-006', { status: 'todo' }).changes).toHaveLength(0);
  });
});

describe('Kanban columns', () => {
  it('map to statuses both ways', () => {
    const cols = ['À faire', 'En cours', 'En attente', 'Fait'];
    expect(statusForColumn('Fait', cols)).toBe('done');
    expect(statusForColumn('En attente', cols)).toBe('blocked');
    expect(columnForStatus('blocked', 'À faire', cols)).toBe('En attente');
    expect(columnForStatus('in_progress', 'À faire', cols)).toBe('En cours');
  });
});

describe('views', () => {
  it('sum the projects and find tasks, accents ignored', () => {
    const summaries = projectSummaries(jalon, jalon.tasks);
    const heights = summaries.find((p) => p.id === '9101');
    expect(heights?.blockedTasks).toBe(1);
    expect(heights?.nextMilestone?.title).toBe('Bâtiment A hors d’air');
    expect(searchTasks(jalon.tasks, { q: 'electricite batiment' }).map((t) => t.id)).toEqual([
      '9101-013',
    ]);
  });

  it('compute the AI features by rule', () => {
    const summary = progressSummary(jalon, jalon.tasks, '9101');
    expect(summary?.lines.join(' ')).toContain('Commande des menuiseries du bâtiment B');
    const alerts = slippageAlerts(jalon, jalon.tasks);
    expect(alerts.some((a) => a.causes.some((c) => c.id === '9101-015'))).toBe(true);
    expect(
      splitSuggestions({ id: '9101-009', title: 'Menuiseries extérieures du bâtiment A' }).steps[1],
    ).toContain('commande');
  });
});
