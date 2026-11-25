/**
 * A project's planning, as the Gantt shows it: the tasks of `@popilot/world-data/jalon` (a sample of
 * each project: 20 of the 1 240 tasks of « Les Hauts de Vèze »), and the details they summarise,
 * made here so that the planning holds exactly the project's `taskCount`. The details are written
 * by rule, not drawn at random: same project, same tasks, same dates, in every world. They are read
 * only (only the sample's tasks are stored and can move); their dates follow their parent's, so a
 * summary task moved on the Gantt carries its details with it.
 *
 * « Les Hauts de Vèze » (two buildings of 24 homes, ground floor and four storeys) gets the
 * building site's real breakdown: structural work level by level, then each trade home by home,
 * the common parts and the weekly site meetings. The other projects get their phases split in
 * steps. This is the planning of more than 1 000 tasks that Gantt v2 renders too slowly (the
 * incident of the demo, `status-banner.json`).
 */
import type { Jalon } from '@popilot/world-data/jalon';
import { addDays, daysBetween, nextWorkingDay, statusOn, TODAY } from './dates.ts';

type Task = Jalon['tasks'][number];
type Project = Jalon['projects'][number];

/** A row of the Gantt. */
export interface PlanningTask {
  readonly id: string;
  /** The summary task it details, or null for a task of the project's own list. */
  readonly parentId: string | null;
  /** Its lot (the Kanban swimlane), or null. */
  readonly lot: string | null;
  readonly title: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly status: Task['status'];
  readonly assigneeId: string | null;
  readonly milestone: boolean;
  /** Finish-to-start predecessors (the only links Jalon has). */
  readonly dependencies: string[];
  /** A stored task (it can move); the details are read only. */
  readonly editable: boolean;
  /** How many details it summarises. */
  readonly childCount: number;
}

/** What the Gantt of a project gets. */
export interface Planning {
  readonly projectId: string;
  readonly name: string;
  readonly taskCount: number;
  readonly linkCount: number;
  readonly startDate: string;
  readonly endDate: string;
  /** The lots in their order (empty for a project without swimlanes). */
  readonly lots: string[];
  readonly tasks: PlanningTask[];
}

interface Draft {
  id: string;
  parentId: string | null;
  lot: string | null;
  title: string;
  startDate: string;
  endDate: string;
  status: Task['status'];
  assigneeId: string | null;
  milestone: boolean;
  dependencies: string[];
  editable: boolean;
}

function fromTask(t: Task): Draft {
  return {
    id: t.id,
    parentId: null,
    lot: t.swimlane,
    title: t.title,
    startDate: t.startDate,
    endDate: t.endDate,
    status: t.status,
    assigneeId: t.assigneeId,
    milestone: t.milestone,
    dependencies: t.dependencies.map((d) => d.taskId),
    editable: true,
  };
}

/** Makes the ids of a project's details: `9101-d0001`… */
function idMaker(projectId: string) {
  let n = 0;
  return () => `${projectId}-d${String(++n).padStart(4, '0')}`;
}

function detail(
  id: string,
  parent: Pick<Draft, 'id' | 'lot' | 'assigneeId'>,
  title: string,
  start: string,
  end: string,
  dependencies: string[] = [],
  milestone = false,
): Draft {
  const startDate = nextWorkingDay(start);
  const endDate = end < startDate ? startDate : end;
  return {
    id,
    parentId: parent.id,
    lot: parent.lot,
    title,
    startDate,
    endDate,
    status: statusOn(startDate, endDate),
    assigneeId: parent.assigneeId,
    milestone,
    dependencies,
    editable: false,
  };
}

const LEVELS = ['RDC', 'R+1', 'R+2', 'R+3', 'R+4'] as const;
/** Homes per level of a building of 24: 4 on the ground floor, 5 above. */
const HOMES_PER_LEVEL = [4, 5, 5, 5, 5] as const;

function homes(building: 'A' | 'B'): string[] {
  const out: string[] = [];
  let n = 0;
  HOMES_PER_LEVEL.forEach((count) => {
    for (let i = 0; i < count; i++) out.push(`${building}-${String(++n).padStart(2, '0')}`);
  });
  return out;
}

/**
 * The steps of a trade, home after home, inside the parent's window: the homes start one after
 * the other (spread over 60 % of the window, as crews move up the building), each step of a home
 * follows the previous one (finish-to-start).
 */
function perHome(
  next: () => string,
  parent: Draft,
  building: 'A' | 'B',
  steps: readonly string[],
): Draft[] {
  const span = Math.max(steps.length, daysBetween(parent.startDate, parent.endDate));
  const list = homes(building);
  const stepLen = Math.max(1, Math.round((span * 0.4) / steps.length));
  const out: Draft[] = [];
  list.forEach((home, k) => {
    const base = addDays(parent.startDate, Math.round((k * span * 0.6) / (list.length - 1)));
    let previous: string | null = null;
    steps.forEach((step, j) => {
      const start = addDays(base, j * stepLen);
      const end = addDays(start, stepLen - 1);
      const clampedEnd = earlier(end, parent.endDate);
      const d = detail(
        next(),
        parent,
        `Logement ${home} · ${step}`,
        earlier(start, parent.endDate),
        clampedEnd,
        previous === null ? [] : [previous],
      );
      out.push(d);
      previous = d.id;
    });
  });
  return out;
}

/** Level by level inside the parent's window, the steps of each level one after the other. */
function perLevel(
  next: () => string,
  parent: Draft,
  building: 'A' | 'B',
  steps: readonly string[],
  levels: readonly string[] = LEVELS,
): Draft[] {
  const span = Math.max(
    levels.length * steps.length,
    daysBetween(parent.startDate, parent.endDate),
  );
  const slice = span / levels.length;
  const stepLen = Math.max(1, Math.floor(slice / steps.length));
  const out: Draft[] = [];
  let previous: string | null = null;
  levels.forEach((level, i) => {
    steps.forEach((step, j) => {
      const start = addDays(parent.startDate, Math.round(i * slice) + j * stepLen);
      const end = addDays(start, stepLen - 1);
      const d = detail(
        next(),
        parent,
        `Bâtiment ${building}, ${level} · ${step}`,
        start,
        earlier(end, parent.endDate),
        previous === null ? [] : [previous],
      );
      out.push(d);
      previous = d.id;
    });
  });
  return out;
}

/** A summary task the sample does not hold (building B's second works, the common parts). */
function summary(
  next: () => string,
  lot: string,
  title: string,
  startDate: string,
  endDate: string,
  assigneeId: string | null,
  dependencies: string[] = [],
  milestone = false,
): Draft {
  return {
    id: next(),
    parentId: null,
    lot,
    title,
    startDate,
    endDate,
    status: statusOn(startDate, endDate),
    assigneeId,
    milestone,
    dependencies,
    editable: false,
  };
}

/** « Les Hauts de Vèze » in full: 1 240 tasks. */
function heights(project: Project, sample: Draft[]): Draft[] {
  const next = idMaker(project.id);
  const byId = new Map(sample.map((t) => [t.id, t]));
  const get = (id: string) => byId.get(id);
  const out: Draft[] = [];
  const add = (list: Draft[]) => out.push(...list);
  const STRUCTURE = [
    'Voiles et poteaux',
    'Plancher haut',
    'Réservations et fourreaux',
    'Escalier et paliers',
  ];
  const WINDOWS = ['Fenêtres et portes-fenêtres', 'Porte palière'];
  const PARTITIONS = ['Cloisons', 'Doublages', 'Bandes et joints'];
  const PLUMBING = [
    'Réseaux d’eau',
    'Évacuations',
    'Radiateurs',
    'Ventilation (VMC)',
    'Appareils sanitaires',
  ];
  const ELECTRICITY = [
    'Gaines et boîtiers',
    'Tirage des câbles',
    'Tableau électrique',
    'Appareillage',
    'Contrôle Consuel',
  ];
  const FINISHES = ['Enduits', 'Peinture', 'Faïence', 'Sols souples', 'Plinthes et finitions'];
  const HANDOVER = ['Opérations préalables à la réception', 'Nettoyage de fin de chantier'];
  const ROOF = [
    'Charpente, travée 1',
    'Charpente, travée 2',
    'Charpente, travée 3',
    'Charpente, travée 4',
    'Couverture, pan nord',
    'Couverture, pan sud',
    'Zinguerie et descentes',
    'Étanchéité des édicules',
  ];

  // Building A: every parent is in the sample.
  const a = (id: string) => get(`${project.id}-${id}`);
  const structureA = a('005');
  if (structureA) add(perLevel(next, structureA, 'A', STRUCTURE));
  const windowsA = a('009');
  if (windowsA) add(perHome(next, windowsA, 'A', WINDOWS));
  const partitionsA = a('011');
  if (partitionsA) add(perHome(next, partitionsA, 'A', PARTITIONS));
  const plumbingA = a('012');
  if (plumbingA) add(perHome(next, plumbingA, 'A', PLUMBING));
  const electricityA = a('013');
  if (electricityA) add(perHome(next, electricityA, 'A', ELECTRICITY));
  const finishesA = a('018');
  if (finishesA) add(perHome(next, finishesA, 'A', FINISHES));
  const handoverA = a('019');
  if (handoverA) add(perHome(next, handoverA, 'A', HANDOVER));

  // Building B: structure and roof are in the sample, the rest is summarised here.
  const structureB = a('006');
  if (structureB) add(perLevel(next, structureB, 'B', STRUCTURE));
  const roofB = a('014');
  if (roofB) {
    const span = daysBetween(roofB.startDate, roofB.endDate);
    const len = Math.max(1, Math.floor(span / ROOF.length));
    let previous: string | null = null;
    ROOF.forEach((step, i) => {
      const start = addDays(roofB.startDate, i * len);
      const d = detail(
        next(),
        roofB,
        `Bâtiment B · ${step}`,
        start,
        addDays(start, len - 1),
        previous === null ? [] : [previous],
      );
      out.push(d);
      previous = d.id;
    });
  }
  const who = structureB?.assigneeId ?? null;
  const ordered = (title: string, lot: string, start: string, end: string, deps: string[] = []) => {
    const s = summary(next, lot, title, start, end, who, deps);
    out.push(s);
    return s;
  };
  const orderB = a('015');
  const windowsB = ordered(
    'Menuiseries extérieures du bâtiment B',
    'Clos et couvert',
    '2027-02-01',
    '2027-03-05',
    [...(roofB ? [roofB.id] : []), ...(orderB ? [orderB.id] : [])],
  );
  add(perHome(next, windowsB, 'B', WINDOWS));
  const airtightB = summary(
    next,
    'Clos et couvert',
    'Bâtiment B hors d’air',
    '2027-03-05',
    '2027-03-05',
    who,
    [windowsB.id],
    true,
  );
  out.push(airtightB);
  const partitionsB = ordered(
    'Cloisons et doublages du bâtiment B',
    'Second œuvre',
    '2027-03-08',
    '2027-04-30',
    [airtightB.id],
  );
  add(perHome(next, partitionsB, 'B', PARTITIONS));
  const plumbingB = ordered(
    'Plomberie et chauffage du bâtiment B',
    'Second œuvre',
    '2027-03-15',
    '2027-05-21',
    [airtightB.id],
  );
  add(perHome(next, plumbingB, 'B', PLUMBING));
  const electricityB = ordered(
    'Électricité du bâtiment B',
    'Second œuvre',
    '2027-03-15',
    '2027-05-28',
    [airtightB.id],
  );
  add(perHome(next, electricityB, 'B', ELECTRICITY));
  const finishesB = ordered(
    'Peinture et sols du bâtiment B',
    'Second œuvre',
    '2027-05-03',
    '2027-07-16',
    [partitionsB.id],
  );
  add(perHome(next, finishesB, 'B', FINISHES));
  const handoverB = ordered(
    'Opérations préalables à la réception du bâtiment B',
    'Second œuvre',
    '2027-08-30',
    '2027-09-10',
    [finishesB.id],
  );
  add(perHome(next, handoverB, 'B', HANDOVER));
  out.push(
    summary(
      next,
      'Second œuvre',
      'Réception des logements du bâtiment B',
      '2027-09-17',
      '2027-09-17',
      who,
      [handoverB.id],
      true,
    ),
  );

  // The common parts of each building, level by level.
  const COMMON = ['Peinture des paliers', 'Éclairage des paliers', 'Sols des paliers'];
  const commonA = ordered(
    'Parties communes du bâtiment A',
    'Second œuvre',
    '2027-04-19',
    '2027-06-04',
  );
  add(perLevel(next, commonA, 'A', COMMON));
  const commonB = ordered(
    'Parties communes du bâtiment B',
    'Second œuvre',
    '2027-06-21',
    '2027-08-27',
    [finishesB.id],
  );
  add(perLevel(next, commonB, 'B', COMMON));

  // The weekly site meetings fill the rest: n° 38 is in the sample (3 December), every Thursday.
  const meeting = a('016');
  const sampleCount = sample.length;
  const missing = project.taskCount - sampleCount - out.length;
  if (meeting && missing > 0) {
    const first = addDays(meeting.startDate, -37 * 7);
    const parent = summary(
      next,
      meeting.lot ?? 'Administratif',
      'Réunions de chantier (toutes les semaines)',
      first,
      addDays(first, missing * 7),
      meeting.assigneeId,
    );
    out.push(parent);
    let number = 0;
    for (let k = 0; out.length < project.taskCount - sampleCount; k++) {
      number++;
      if (number === 38) number++;
      const date = addDays(first, (number - 1) * 7);
      out.push(detail(next(), parent, `Réunion de chantier n° ${number}`, date, date));
      if (k > 500) break;
    }
  }
  return out;
}

/** The earlier of two calendar dates (strings: `Math.min` does not apply). */
function earlier(a: string, b: string): string {
  return a < b ? a : b;
}

const PHASES = ['Préparation', 'Réalisation', 'Contrôle', 'Reprises', 'Validation'] as const;

/** Any other project: its longer tasks split in steps, in proportion to their length. */
function phases(project: Project, sample: Draft[]): Draft[] {
  const next = idMaker(project.id);
  const missing = project.taskCount - sample.length;
  const parents = sample.filter((t) => !t.milestone && daysBetween(t.startDate, t.endDate) >= 2);
  if (missing <= 0 || parents.length === 0) return [];
  const weights = parents.map((t) => daysBetween(t.startDate, t.endDate) + 1);
  const total = weights.reduce((s, w) => s + w, 0);
  const counts = weights.map((w) => Math.max(1, Math.floor((w * missing) / total)));
  // Rounding: the remainder goes to the longest tasks first.
  let left = missing - counts.reduce((s, c) => s + c, 0);
  const order = weights.map((w, i) => [w, i] as const).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--)
    counts[order[k]?.[1] ?? 0] = (counts[order[k]?.[1] ?? 0] ?? 0) + 1;
  for (let k = order.length - 1; left < 0; k = (k - 1 + order.length) % order.length) {
    const i = order[k]?.[1] ?? 0;
    if ((counts[i] ?? 0) > 1) {
      counts[i] = (counts[i] ?? 0) - 1;
      left++;
    }
  }
  const out: Draft[] = [];
  parents.forEach((parent, i) => {
    const n = counts[i] ?? 0;
    const span = daysBetween(parent.startDate, parent.endDate) + 1;
    let previous: string | null = null;
    for (let j = 0; j < n; j++) {
      const start = addDays(parent.startDate, Math.floor((j * span) / n));
      const end = addDays(
        parent.startDate,
        Math.max(Math.floor(((j + 1) * span) / n) - 1, Math.floor((j * span) / n)),
      );
      const phase = PHASES[Math.min(PHASES.length - 1, Math.floor((j * PHASES.length) / n))];
      const step = n > PHASES.length ? ` (${j + 1}/${n})` : '';
      const d = detail(
        next(),
        parent,
        `${phase} · ${parent.title}${step}`,
        start,
        earlier(end, parent.endDate),
        previous === null ? [] : [previous],
      );
      out.push(d);
      previous = d.id;
    }
  });
  return out;
}

/** The planning of a project, from its stored tasks (the sample, as moved in this world). */
export function buildPlanning(project: Project, tasks: readonly Task[]): Planning {
  const sample = tasks
    .filter((t) => t.projectId === project.id)
    .map(fromTask)
    .sort((x, y) =>
      x.startDate < y.startDate ? -1 : x.startDate > y.startDate ? 1 : x.id < y.id ? -1 : 1,
    );
  const details = project.id === '9101' ? heights(project, sample) : phases(project, sample);
  const all = [...sample, ...details];
  const children = new Map<string, number>();
  for (const t of all)
    if (t.parentId) children.set(t.parentId, (children.get(t.parentId) ?? 0) + 1);
  const lots = project.kanban.swimlanes.length > 0 ? [...project.kanban.swimlanes] : [];
  let start = project.startDate;
  let end = project.endDate;
  let links = 0;
  for (const t of all) {
    if (t.startDate < start) start = t.startDate;
    if (t.endDate > end) end = t.endDate;
    links += t.dependencies.length;
  }
  return {
    projectId: project.id,
    name: project.name,
    taskCount: all.length,
    linkCount: links,
    startDate: start,
    endDate: end,
    lots,
    tasks: all.map((t) => ({ ...t, childCount: children.get(t.id) ?? 0 })),
  };
}

/**
 * The same planning, kept for the next reads in this isolate: a planning depends only on its
 * project and on the dates and statuses of its stored tasks, so a key of those is enough. It
 * saves the Worker's CPU (10 ms per request on the free plan) on the Gantt and on Jalon IA's
 * alerts, which read every project's planning. At most 32 kept, the oldest dropped first.
 */
const CACHE = new Map<string, { planning: Planning; json?: string }>();

function cached(project: Project, tasks: readonly Task[]) {
  const own = tasks.filter((t) => t.projectId === project.id);
  const key = `${project.id}|${own.map((t) => `${t.id}:${t.startDate}:${t.endDate}:${t.status}:${t.assigneeId ?? ''}`).join(',')}`;
  let entry = CACHE.get(key);
  if (!entry) {
    entry = { planning: buildPlanning(project, own) };
    CACHE.set(key, entry);
    if (CACHE.size > 32) CACHE.delete(CACHE.keys().next().value as string);
  }
  return entry;
}

export function planningOf(project: Project, tasks: readonly Task[]): Planning {
  return cached(project, tasks).planning;
}

/** The planning as JSON text, kept too (the largest answer of the API: about 300 kB). */
export function planningJsonOf(project: Project, tasks: readonly Task[]): string {
  const entry = cached(project, tasks);
  entry.json ??= JSON.stringify(entry.planning);
  return entry.json;
}

/** Today, for the Gantt's line (the demo's day). */
export const PLANNING_TODAY = TODAY;
