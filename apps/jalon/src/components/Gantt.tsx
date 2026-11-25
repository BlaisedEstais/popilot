/**
 * Jalon's Gantt (« Gantt v2 »): the project's lots, its tasks and their details, on a timeline by
 * days, weeks or months; bars colored by lot, filled as far as the work went, blocked tasks
 * striped red, milestones as diamonds, finish-to-start links drawn between visible bars, the
 * demo's day as a red line. Large plannings stay fluid: only the rows on screen are drawn. A
 * stored task can be dragged: Jalon moves it and pushes what depends on it (the Worker does,
 * `PATCH /api/tasks/:id`). A click opens the task beside the planning.
 */
import {
  Avatar,
  Badge,
  Button,
  cn,
  Progress,
  Tabs,
  TabsList,
  TabsTrigger,
  Tip,
  toast,
} from '@popilot/ui';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleCheck,
  Diamond,
  FileDown,
  GitBranch,
  Link2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { apiGet, apiSend } from '../lib/api.ts';
import {
  addDays,
  daysBetween,
  lotColor,
  memberById,
  projectColor,
  STATUS,
  shortDate,
} from '../lib/labels.ts';
import type { Member, Planning, PlanningTask, SplitSuggestions, TaskUpdate } from '../lib/types.ts';

type Zoom = 'jours' | 'semaines' | 'mois';
const DAY_WIDTH: Record<Zoom, number> = { jours: 28, semaines: 7, mois: 2.2 };
const ROW = 36;
const HEADER = 56;
/** The task column: 420 px, 210 px on a narrow screen. */
const LEFT_WIDE = 420;
const LEFT_NARROW = 210;
const OVERSCAN = 8;

type Row =
  | {
      kind: 'lot';
      key: string;
      lot: string;
      color: string;
      count: number;
      start: string;
      end: string;
    }
  | { kind: 'task'; key: string; task: PlanningTask; depth: number; color: string };

const MONTHS = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const MONTH_SHORT = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });

/** The earlier and the later of two calendar dates (strings: `Math.min` does not apply). */
function minDate(a: string, b: string): string {
  return a < b ? a : b;
}
function maxDate(a: string, b: string): string {
  return a > b ? a : b;
}

function utc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** « 27/11 »: the planning's dates column, compact (the scale above gives the year, the drawer the full date). */
function numericDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${d}/${m}`;
}

/** Monday of a date's week. */
function monday(date: string): string {
  const wd = (utc(date).getUTCDay() + 6) % 7;
  return addDays(date, -wd);
}

/** ISO week number. */
function isoWeek(date: string): number {
  const d = utc(date);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return (
    1 +
    Math.round(
      ((d.getTime() - firstThursday.getTime()) / 86_400_000 -
        3 +
        ((firstThursday.getUTCDay() + 6) % 7)) /
        7,
    )
  );
}

/** How far a task went on the demo's day (0 to 1). */
function progressOf(t: PlanningTask, today: string): number {
  if (t.status === 'done') return 1;
  if (t.status === 'todo' || today < t.startDate) return 0;
  const span = daysBetween(t.startDate, t.endDate) + 1;
  return Math.min(0.95, Math.max(0.05, (daysBetween(t.startDate, today) + 0.5) / span));
}

function buildRows(planning: Planning, expanded: Set<string>): Row[] {
  const children = new Map<string, PlanningTask[]>();
  const top: PlanningTask[] = [];
  for (const t of planning.tasks) {
    if (t.parentId) {
      const list = children.get(t.parentId) ?? [];
      list.push(t);
      children.set(t.parentId, list);
    } else top.push(t);
  }
  const byStart = (a: PlanningTask, b: PlanningTask) =>
    a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : a.id < b.id ? -1 : 1;
  top.sort(byStart);
  for (const list of children.values()) list.sort(byStart);
  const rows: Row[] = [];
  const pushTask = (t: PlanningTask, depth: number, color: string) => {
    rows.push({ kind: 'task', key: t.id, task: t, depth, color });
    if (t.childCount > 0 && expanded.has(t.id))
      for (const c of children.get(t.id) ?? [])
        rows.push({ kind: 'task', key: c.id, task: c, depth: depth + 1, color });
  };
  if (planning.lots.length === 0) {
    for (const t of top) pushTask(t, 0, projectColor(planning.projectId));
    return rows;
  }
  const lots = [
    ...planning.lots,
    ...new Set(top.map((t) => t.lot ?? '').filter((l) => l !== '' && !planning.lots.includes(l))),
  ];
  for (const lot of lots) {
    const own = top.filter((t) => t.lot === lot);
    if (own.length === 0) continue;
    const color = lotColor(planning.lots, lot);
    const count = own.reduce((s, t) => s + 1 + t.childCount, 0);
    const start = own.reduce((m, t) => minDate(t.startDate, m), own[0]?.startDate ?? '');
    const end = own.reduce((m, t) => maxDate(t.endDate, m), own[0]?.endDate ?? '');
    rows.push({ kind: 'lot', key: `lot:${lot}`, lot, color, count, start, end });
    if (expanded.has(`lot:${lot}`)) for (const t of own) pushTask(t, 1, color);
  }
  const loose = top.filter((t) => t.lot === null);
  for (const t of loose) pushTask(t, 0, '#5b6478');
  return rows;
}

function TimelineHeader({
  start,
  days,
  dw,
  zoom,
  today,
}: {
  start: string;
  days: number;
  dw: number;
  zoom: Zoom;
  today: string;
}) {
  const top: { key: string; x: number; w: number; label: string }[] = [];
  const bottom: { key: string; x: number; w: number; label: string; weekend?: boolean }[] = [];
  const end = addDays(start, days);
  // Months (top row in « jours » and « semaines »; bottom row in « mois », with the years on top).
  let cursor = `${start.slice(0, 7)}-01`;
  while (cursor < end) {
    const next = `${addDays(cursor, 32).slice(0, 7)}-01`;
    const from = maxDate(cursor, start);
    const to = minDate(next, end);
    const x = daysBetween(start, from) * dw;
    const w = daysBetween(from, to) * dw;
    if (zoom === 'mois')
      bottom.push({ key: cursor, x, w, label: MONTH_SHORT.format(utc(cursor)).replace('.', '') });
    else top.push({ key: cursor, x, w, label: MONTHS.format(utc(cursor)) });
    cursor = next;
  }
  if (zoom === 'mois') {
    let year = Number(start.slice(0, 4));
    while (`${year}-01-01` < end) {
      const from = maxDate(`${year}-01-01`, start);
      const to = minDate(`${year + 1}-01-01`, end);
      top.push({
        key: String(year),
        x: daysBetween(start, from) * dw,
        w: daysBetween(from, to) * dw,
        label: String(year),
      });
      year++;
    }
  } else if (zoom === 'semaines') {
    for (let d = 0; d < days; d += 7) {
      const date = addDays(start, d);
      bottom.push({
        key: date,
        x: d * dw,
        w: 7 * dw,
        label: `S${isoWeek(date)}`,
      });
    }
  } else {
    for (let d = 0; d < days; d++) {
      const date = addDays(start, d);
      const wd = (utc(date).getUTCDay() + 6) % 7;
      bottom.push({
        key: date,
        x: d * dw,
        w: dw,
        label: String(Number(date.slice(8, 10))),
        weekend: wd >= 5,
      });
    }
  }
  const todayX = daysBetween(start, today) * dw + dw / 2;
  return (
    <div className="relative h-full border-b border-border bg-card" style={{ width: days * dw }}>
      <div className="absolute inset-x-0 top-0 h-7 border-b border-border">
        {top.map((m) => (
          <div
            key={m.key}
            className="absolute top-0 flex h-7 items-center border-l border-border px-2 text-[12px] font-semibold capitalize text-foreground"
            style={{ left: m.x, width: m.w }}
          >
            <span className="truncate">{m.label}</span>
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 top-7 h-[27px]">
        {bottom.map((b) => (
          <div
            key={b.key}
            className={cn(
              'absolute top-0 flex h-[27px] items-center border-l border-border/70 text-[11px] text-muted-foreground tabular-nums',
              zoom === 'jours' ? 'justify-center' : 'px-1.5',
              b.weekend && 'bg-ink-50 text-ink-400',
            )}
            style={{ left: b.x, width: b.w }}
          >
            <span className="truncate">{b.label}</span>
          </div>
        ))}
      </div>
      <div className="absolute top-0 bottom-0 z-[1]" style={{ left: todayX }}>
        <span className="absolute top-[32px] -translate-x-1/2 rounded-full bg-[var(--jalon-today)] px-1.5 py-px text-[10.5px] font-semibold whitespace-nowrap text-white shadow-xs">
          {shortDate(today)}
        </span>
      </div>
    </div>
  );
}

function TaskDrawer({
  task,
  planning,
  members,
  onClose,
  onMoved,
  today,
}: {
  task: PlanningTask;
  planning: Planning;
  members: readonly Member[];
  onClose: () => void;
  onMoved: () => void;
  today: string;
}) {
  const [split, setSplit] = useState<SplitSuggestions | null>(null);
  const [kept, setKept] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const byId = useMemo(() => new Map(planning.tasks.map((t) => [t.id, t])), [planning]);
  const preds = task.dependencies.map((id) => byId.get(id)).filter((t): t is PlanningTask => !!t);
  const succs = planning.tasks.filter((t) => t.dependencies.includes(task.id));
  const parent = task.parentId ? byId.get(task.parentId) : undefined;
  const who = memberById(members, task.assigneeId);
  const status = STATUS[task.status];
  const days = daysBetween(task.startDate, task.endDate) + 1;
  async function markDone() {
    setBusy(true);
    try {
      await apiSend<TaskUpdate>('PATCH', `tasks/${task.id}`, { status: 'done' });
      toast.success('Tâche terminée', { description: task.title });
      onMoved();
    } catch (e) {
      toast.error('Rien n’a changé', { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }
  async function suggest() {
    setBusy(true);
    try {
      const s = await apiGet<SplitSuggestions>(`ai/split?task=${encodeURIComponent(task.id)}`);
      setSplit(s);
      setKept(new Set(s.steps.map((_, i) => i)));
    } catch (e) {
      toast.error('Jalon IA n’a pas répondu', {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside
      data-testid="task-drawer"
      className="absolute inset-y-0 right-0 z-30 flex w-[400px] max-w-full animate-peek-in flex-col border-l border-border bg-card shadow-pop"
    >
      <header className="flex items-start gap-3 border-b border-border px-5 pt-4 pb-3.5">
        <span
          className="mt-1 size-3 shrink-0 rounded-[4px]"
          style={{ backgroundColor: lotColor(planning.lots, task.lot) }}
        />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11.5px] text-muted-foreground">
            {task.id} · {task.lot ?? 'Sans lot'}
          </p>
          <h2 className="font-display text-[17px] leading-snug font-semibold tracking-[-0.01em]">
            {task.title}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Fermer"
          onClick={onClose}
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="size-[18px]" />
        </button>
      </header>
      <div className="pp-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={status.tone}>{status.label}</Badge>
          {task.milestone ? (
            <Badge tone="violet" icon={Diamond}>
              Jalon
            </Badge>
          ) : null}
          {task.editable ? null : <Badge tone="outline">Tâche de détail</Badge>}
        </div>
        <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt className="text-muted-foreground">Dates</dt>
          <dd>
            {shortDate(task.startDate)} → {shortDate(task.endDate)}{' '}
            <span className="text-muted-foreground">
              ({days} jour{days > 1 ? 's' : ''})
            </span>
          </dd>
          <dt className="text-muted-foreground">Responsable</dt>
          <dd className="flex items-center gap-2">
            {who ? (
              <>
                <Avatar name={who.name} size="xs" /> {who.name}
              </>
            ) : (
              <span className="text-muted-foreground">personne</span>
            )}
          </dd>
          <dt className="text-muted-foreground">Avancement</dt>
          <dd className="flex items-center gap-2">
            <Progress
              value={Math.round(progressOf(task, today) * 100)}
              tone="success"
              className="w-28"
            />
            <span className="tabular-nums">{Math.round(progressOf(task, today) * 100)} %</span>
          </dd>
          {parent ? (
            <>
              <dt className="text-muted-foreground">Fait partie de</dt>
              <dd>{parent.title}</dd>
            </>
          ) : null}
          {task.childCount > 0 ? (
            <>
              <dt className="text-muted-foreground">Détail</dt>
              <dd>{task.childCount.toLocaleString('fr-FR')} tâches</dd>
            </>
          ) : null}
        </dl>
        {preds.length + succs.length > 0 ? (
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
              <Link2 className="size-3.5" /> Liens fin-début
            </h3>
            <ul className="space-y-1.5 text-[13px]">
              {preds.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-[11.5px] text-muted-foreground">Après</span>
                  <span className="min-w-0 flex-1 truncate">{p.title}</span>
                  <span className="text-[12px] text-muted-foreground">{shortDate(p.endDate)}</span>
                </li>
              ))}
              {succs.slice(0, 6).map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-[11.5px] text-muted-foreground">Avant</span>
                  <span className="min-w-0 flex-1 truncate">{s.title}</span>
                  <span className="text-[12px] text-muted-foreground">
                    {shortDate(s.startDate)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-violet-600" />
            <h3 className="text-[13px] font-semibold text-violet-800">
              Jalon IA · découper en sous-tâches
            </h3>
            <Badge tone="violet" size="sm">
              bêta
            </Badge>
          </div>
          {split ? (
            <>
              <ul className="mt-3 space-y-1.5">
                {split.steps.map((step, i) => (
                  <li key={step}>
                    <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                      <input
                        type="checkbox"
                        checked={kept.has(i)}
                        onChange={() => {
                          const next = new Set(kept);
                          if (next.has(i)) next.delete(i);
                          else next.add(i);
                          setKept(next);
                        }}
                        className="accent-violet-600"
                      />
                      {step}
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[12px] text-violet-800/80">{split.note}</p>
            </>
          ) : (
            <p className="mt-1.5 text-[12.5px] text-violet-900/75">
              Une liste d’étapes à garder ou retirer, proposée à partir du titre.
            </p>
          )}
          <Button
            size="sm"
            variant="secondary"
            className="mt-3"
            onClick={() => void suggest()}
            loading={busy && !split}
            disabled={split !== null}
          >
            <Sparkles />
            {split
              ? `${kept.size} sous-tâche${kept.size > 1 ? 's' : ''} retenue${kept.size > 1 ? 's' : ''}`
              : 'Proposer des sous-tâches'}
          </Button>
        </section>
      </div>
      {task.editable && task.status !== 'done' ? (
        <footer className="border-t border-border px-5 pt-3.5 pb-[68px]">
          <Button
            variant="primary"
            className="w-full"
            onClick={() => void markDone()}
            loading={busy && split !== null}
          >
            <CircleCheck />
            Marquer comme terminée
          </Button>
        </footer>
      ) : null}
    </aside>
  );
}

export function Gantt({
  planning,
  members,
  today,
  onMoved,
  selectedId,
  onSelect,
}: {
  planning: Planning;
  members: readonly Member[];
  today: string;
  onMoved: () => void;
  /** The task open beside the chart, when the address says it (`/projets/9101/gantt/9101-003`). */
  selectedId?: string | null;
  /** A task opened or closed: the page's address follows. */
  onSelect?: (id: string | null) => void;
}) {
  const [zoom, setZoom] = useState<Zoom>(planning.taskCount > 400 ? 'semaines' : 'jours');
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(planning.lots.map((l) => `lot:${l}`)),
  );
  const [localSelected, setLocalSelected] = useState<string | null>(null);
  const selected = selectedId !== undefined ? selectedId : localSelected;
  const setSelected = onSelect ?? setLocalSelected;
  const [drag, setDrag] = useState<{ id: string; x0: number; days: number; moved: boolean } | null>(
    null,
  );
  const [pending, setPending] = useState<{ id: string; days: number } | null>(null);
  const [view, setView] = useState({ top: 0, height: 800, width: 1200 });
  const scroller = useRef<HTMLDivElement>(null);
  const dw = DAY_WIDTH[zoom];
  const narrow = view.width < 700;
  const LEFT = narrow ? LEFT_NARROW : LEFT_WIDE;

  const start = useMemo(() => monday(addDays(planning.startDate, -14)), [planning.startDate]);
  const days = useMemo(
    () => daysBetween(start, addDays(planning.endDate, 42)),
    [start, planning.endDate],
  );
  const rows = useMemo(() => buildRows(planning, expanded), [planning, expanded]);
  const index = useMemo(() => new Map(rows.map((r, i) => [r.key, i])), [rows]);
  const byId = useMemo(() => new Map(planning.tasks.map((t) => [t.id, t])), [planning]);
  const width = days * dw;
  const todayX = daysBetween(start, today) * dw + dw / 2;

  const scrollToToday = useCallback(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = Math.max(0, todayX - (el.clientWidth - LEFT) * 0.3);
  }, [todayX, LEFT]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on a zoom change, center on today again.
  useEffect(() => {
    scrollToToday();
  }, [zoom]);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () =>
      setView({ top: el.scrollTop, height: el.clientHeight, width: el.clientWidth });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const first = Math.max(0, Math.floor(view.top / ROW) - OVERSCAN);
  const last = Math.min(rows.length, Math.ceil((view.top + view.height) / ROW) + OVERSCAN);
  const visible = rows.slice(first, last);

  const toggle = (key: string) => {
    const next = new Set(expanded);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setExpanded(next);
  };
  const allOpen = planning.tasks.filter((t) => t.childCount > 0).every((t) => expanded.has(t.id));

  async function commitMove(task: PlanningTask, shift: number) {
    setPending({ id: task.id, days: shift });
    try {
      const result = await apiSend<TaskUpdate>('PATCH', `tasks/${task.id}`, {
        startDate: addDays(task.startDate, shift),
        endDate: addDays(task.endDate, shift),
      });
      toast.success(
        `« ${task.title} » déplacée de ${shift > 0 ? '+' : ''}${shift} jour${Math.abs(shift) > 1 ? 's' : ''}`,
        {
          description:
            result.pushed.length > 0
              ? `${result.pushed.length} tâche${result.pushed.length > 1 ? 's' : ''} qui en dépend${result.pushed.length > 1 ? 'ent' : ''} décalée${result.pushed.length > 1 ? 's' : ''} : ${result.pushed.map((t) => t.title).join(', ')}.`
              : 'Aucune tâche liée à décaler.',
        },
      );
      onMoved();
    } catch (e) {
      toast.error('Déplacement refusé', {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setPending(null);
    }
  }

  function onBarDown(e: ReactPointerEvent, task: PlanningTask) {
    if (!task.editable || e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: task.id, x0: e.clientX, days: 0, moved: false });
  }
  function onBarMove(e: ReactPointerEvent) {
    if (!drag) return;
    const dx = e.clientX - drag.x0;
    setDrag({ ...drag, days: Math.round(dx / dw), moved: drag.moved || Math.abs(dx) > 3 });
  }
  function onBarUp(task: PlanningTask) {
    if (!drag) {
      setSelected(task.id);
      return;
    }
    const { days: shift, moved } = drag;
    setDrag(null);
    if (!moved) setSelected(task.id);
    else if (shift !== 0) void commitMove(task, shift);
  }

  const shiftOf = (id: string) =>
    drag?.id === id ? drag.days : pending?.id === id ? pending.days : 0;
  const selectedTask = selected ? byId.get(selected) : undefined;

  // The links between visible rows: from the end of the predecessor to the start of the successor.
  const links: { key: string; d: string; late: boolean }[] = [];
  for (const row of visible) {
    if (row.kind !== 'task') continue;
    const t = row.task;
    const yi = index.get(t.id);
    if (yi === undefined) continue;
    for (const depId of t.dependencies) {
      const pi = index.get(depId);
      const pred = byId.get(depId);
      if (pi === undefined || !pred) continue;
      const x1 =
        (daysBetween(start, pred.endDate) + 1 + shiftOf(pred.id)) * dw -
        (pred.milestone ? dw / 2 : 0);
      const y1 = pi * ROW + ROW / 2;
      const x2 =
        (daysBetween(start, t.startDate) + shiftOf(t.id)) * dw + (t.milestone ? dw / 2 - 7 : 0);
      const y2 = yi * ROW + ROW / 2;
      const mid = Math.max(x1 + 6, Math.min(x2 - 6, x1 + 10));
      const d =
        x2 - 6 >= x1 + 6
          ? `M${x1},${y1} H${mid} V${y2} H${x2 - 2}`
          : `M${x1},${y1} h8 V${(y1 + y2) / 2} H${x2 - 10} V${y2} H${x2 - 2}`;
      links.push({ key: `${depId}>${t.id}`, d, late: x2 < x1 });
    }
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-testid="gantt">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-card px-6 py-2.5">
        <Tabs value={zoom} onValueChange={(v) => setZoom(v as Zoom)}>
          <TabsList>
            <TabsTrigger value="jours">Jours</TabsTrigger>
            <TabsTrigger value="semaines">Semaines</TabsTrigger>
            <TabsTrigger value="mois">Mois</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button variant="secondary" size="sm" onClick={scrollToToday}>
          <CalendarDays />
          Aujourd’hui
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const next = new Set(expanded);
            for (const t of planning.tasks)
              if (t.childCount > 0) allOpen ? next.delete(t.id) : next.add(t.id);
            for (const l of planning.lots) next.add(`lot:${l}`);
            setExpanded(next);
          }}
        >
          {allOpen ? <ChevronsDownUp /> : <ChevronsUpDown />}
          {allOpen ? 'Replier le détail' : 'Déplier le détail'}
        </Button>
        <span
          className="ml-1 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground"
          data-testid="gantt-stats"
        >
          <GitBranch className="size-3.5" />
          <span className="font-semibold text-foreground tabular-nums">
            {planning.taskCount.toLocaleString('fr-FR')}
          </span>{' '}
          tâches ·{' '}
          <span className="tabular-nums">{planning.linkCount.toLocaleString('fr-FR')}</span> liens ·{' '}
          {rows.length.toLocaleString('fr-FR')} lignes affichées
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="mr-2 hidden items-center gap-3 text-[11.5px] text-muted-foreground 2xl:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-sm bg-ink-400" />
              terminé
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-sm border border-ink-300 bg-ink-100" />à faire
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="gantt-bar-blocked h-2 w-4 rounded-sm bg-danger" />
              bloqué
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Diamond className="size-3 fill-ink-700 text-ink-700" />
              jalon
            </span>
          </span>
          <Tip content="Pas d’export PDF du planning pour l’instant : impression du navigateur seulement.">
            <span>
              <Button variant="ghost" size="sm" disabled>
                <FileDown />
                PDF
              </Button>
            </span>
          </Tip>
          <Button variant="ghost" size="sm" onClick={() => window.print()}>
            <Printer />
            Imprimer
          </Button>
        </div>
      </div>
      <div
        ref={scroller}
        className="pp-scroll relative min-h-0 flex-1 overflow-auto bg-card"
        onScroll={(e) =>
          setView({
            top: e.currentTarget.scrollTop,
            height: e.currentTarget.clientHeight,
            width: e.currentTarget.clientWidth,
          })
        }
      >
        <div
          className="relative"
          style={{ width: LEFT + width, height: HEADER + rows.length * ROW }}
        >
          {/* Header: the task column's title and the timeline's scale, kept at the top. */}
          <div className="sticky top-0 z-20 flex" style={{ height: HEADER, width: LEFT + width }}>
            <div
              className="sticky left-0 z-10 flex h-full shrink-0 items-end border-r border-b border-border bg-card px-4 pb-2 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-muted-foreground"
              style={{ width: LEFT }}
            >
              <span className="flex-1">Tâche</span>
              {narrow ? null : <span className="w-[104px] text-right">Dates</span>}
            </div>
            <TimelineHeader start={start} days={days} dw={dw} zoom={zoom} today={today} />
          </div>
          {/* The timeline's grid: week lines, weekends shaded (days zoom), month lines, today. */}
          <div
            aria-hidden
            className="absolute"
            style={{
              left: LEFT,
              top: HEADER,
              width,
              height: rows.length * ROW,
              backgroundImage:
                zoom === 'mois'
                  ? 'none'
                  : `linear-gradient(to right, transparent ${5 * dw}px, oklch(0.96 0.006 285 / ${zoom === 'jours' ? 1 : 0.6}) ${5 * dw}px), linear-gradient(to right, var(--color-ink-150) 1px, transparent 1px)`,
              backgroundSize: zoom === 'mois' ? undefined : `${7 * dw}px 100%, ${7 * dw}px 100%`,
            }}
          />
          <div
            aria-hidden
            className="absolute z-[5] w-[2px] bg-[var(--jalon-today)]/80"
            style={{ left: LEFT + todayX - 1, top: HEADER, height: rows.length * ROW }}
          />
          {/* The links, under the bars. */}
          <svg
            aria-hidden
            className="pointer-events-none absolute z-[6] overflow-visible"
            style={{ left: LEFT, top: HEADER, width, height: rows.length * ROW }}
          >
            <defs>
              <marker
                id="gantt-arrow"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M0,0 L8,4 L0,8 z" fill="var(--color-ink-400)" />
              </marker>
            </defs>
            {links.map((l) => (
              <path
                key={l.key}
                d={l.d}
                fill="none"
                stroke="var(--color-ink-300)"
                strokeWidth={1.25}
                markerEnd="url(#gantt-arrow)"
              />
            ))}
          </svg>
          {/* The rows on screen only. */}
          {visible.map((row, i) => {
            const y = HEADER + (first + i) * ROW;
            if (row.kind === 'lot') {
              const x = daysBetween(start, row.start) * dw;
              const w = (daysBetween(row.start, row.end) + 1) * dw;
              const open = expanded.has(row.key);
              return (
                <div
                  key={row.key}
                  className="absolute left-0 flex border-b border-border bg-ink-25"
                  style={{ top: y, height: ROW, width: LEFT + width }}
                >
                  <button
                    type="button"
                    onClick={() => toggle(row.key)}
                    className="sticky left-0 z-10 flex h-full shrink-0 items-center gap-2 border-r border-border bg-ink-25 px-3 text-left hover:bg-ink-50"
                    style={{ width: LEFT }}
                    aria-expanded={open}
                  >
                    {open ? (
                      <ChevronDown className="size-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="size-4 text-muted-foreground" />
                    )}
                    <span
                      className="size-2.5 rounded-[3px]"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="flex-1 truncate text-[13px] font-semibold">{row.lot}</span>
                    <span className="rounded-full bg-ink-100 px-2 text-[11px] font-semibold leading-5 text-secondary-foreground tabular-nums">
                      {row.count.toLocaleString('fr-FR')}
                    </span>
                  </button>
                  <div className="relative flex-1">
                    <div
                      className="absolute top-[15px] h-[6px] rounded-full opacity-35"
                      style={{ left: x, width: w, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              );
            }
            const t = row.task;
            const shift = shiftOf(t.id);
            const x = (daysBetween(start, t.startDate) + shift) * dw;
            const w = Math.max(dw, (daysBetween(t.startDate, t.endDate) + 1) * dw);
            const done = t.status === 'done';
            const blocked = t.status === 'blocked';
            const progress = progressOf(t, today);
            const summary = t.childCount > 0;
            const open = expanded.has(t.id);
            const who = memberById(members, t.assigneeId);
            const isSel = selected === t.id;
            const labelInside = !t.milestone && w > Math.min(260, t.title.length * 6.6 + 24);
            return (
              <div
                key={row.key}
                data-task={t.id}
                className={cn(
                  'group absolute left-0 flex border-b border-border/70',
                  isSel && 'bg-pilot-50/60',
                )}
                style={{ top: y, height: ROW, width: LEFT + width }}
              >
                <div
                  className={cn(
                    'sticky left-0 z-10 flex h-full shrink-0 items-center gap-1.5 border-r border-border pr-3 text-[13px]',
                    isSel ? 'bg-pilot-50' : 'bg-card group-hover:bg-ink-25',
                  )}
                  style={{ width: LEFT, paddingLeft: 10 + row.depth * 18 }}
                >
                  {summary ? (
                    <button
                      type="button"
                      aria-label={open ? 'Replier' : 'Déplier'}
                      aria-expanded={open}
                      onClick={() => toggle(t.id)}
                      className="inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-accent"
                    >
                      {open ? (
                        <ChevronDown className="size-3.5" />
                      ) : (
                        <ChevronRight className="size-3.5" />
                      )}
                    </button>
                  ) : (
                    <span className="inline-flex size-5 items-center justify-center">
                      {t.milestone ? (
                        <Diamond className="size-3 fill-ink-700 text-ink-700" />
                      ) : (
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: row.color, opacity: done ? 1 : 0.55 }}
                        />
                      )}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelected(t.id)}
                    className={cn(
                      'min-w-0 flex-1 truncate text-left hover:underline',
                      summary && 'font-semibold',
                      done && !summary && 'text-muted-foreground',
                      row.depth >= 2 && 'text-[12.5px]',
                    )}
                    title={t.title}
                  >
                    {t.title}
                  </button>
                  {summary ? (
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {t.childCount}
                    </span>
                  ) : null}
                  {blocked ? (
                    <Badge tone="danger" size="sm">
                      Bloquée
                    </Badge>
                  ) : null}
                  {who && row.depth < 2 && !narrow ? <Avatar name={who.name} size="xs" /> : null}
                  {narrow ? null : (
                    <span className="w-[104px] shrink-0 text-right font-mono text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                      {numericDate(t.startDate)}
                      {t.milestone ? '' : ` → ${numericDate(t.endDate)}`}
                    </span>
                  )}
                </div>
                <div className="relative flex-1">
                  {t.milestone ? (
                    <button
                      type="button"
                      aria-label={`${t.title}, ${shortDate(t.endDate)}`}
                      onPointerDown={(e) => onBarDown(e, t)}
                      onPointerMove={onBarMove}
                      onPointerUp={() => onBarUp(t)}
                      className={cn(
                        'absolute top-1/2 z-[7] size-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] shadow-xs ring-2 ring-card',
                        t.editable && 'cursor-grab active:cursor-grabbing',
                        done ? 'bg-ink-700' : 'bg-pilot-600',
                      )}
                      style={{ left: x + dw / 2 }}
                    />
                  ) : summary ? (
                    <button
                      type="button"
                      aria-label={t.title}
                      onPointerDown={(e) => onBarDown(e, t)}
                      onPointerMove={onBarMove}
                      onPointerUp={() => onBarUp(t)}
                      className={cn(
                        'absolute top-[11px] z-[7] h-[14px]',
                        t.editable && 'cursor-grab active:cursor-grabbing',
                      )}
                      style={{ left: x, width: w }}
                    >
                      <span className="absolute inset-x-0 top-0 h-[8px] rounded-t-[3px] bg-ink-700/85" />
                      <span
                        className="absolute top-0 left-0 h-[8px] rounded-tl-[3px]"
                        style={{ width: `${progress * 100}%`, backgroundColor: row.color }}
                      />
                      <span className="absolute top-0 left-0 h-[13px] w-[5px] rounded-b-[2px] bg-ink-700" />
                      <span className="absolute top-0 right-0 h-[13px] w-[5px] rounded-b-[2px] bg-ink-700" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={t.title}
                      onPointerDown={(e) => onBarDown(e, t)}
                      onPointerMove={onBarMove}
                      onPointerUp={() => onBarUp(t)}
                      className={cn(
                        'absolute top-[7px] z-[7] h-[22px] overflow-hidden rounded-[6px] text-left text-[11.5px] font-medium shadow-[0_1px_2px_oklch(0.21_0.035_285/0.12)] transition-shadow hover:shadow-raised',
                        t.editable && 'cursor-grab active:cursor-grabbing',
                        isSel && 'ring-2 ring-pilot-500 ring-offset-1',
                        drag?.id === t.id && 'shadow-pop',
                      )}
                      style={{
                        left: x,
                        width: w,
                        backgroundColor: blocked
                          ? 'var(--danger)'
                          : done
                            ? row.color
                            : `color-mix(in oklch, ${row.color} 22%, white)`,
                        border:
                          done || blocked
                            ? 'none'
                            : `1px solid color-mix(in oklch, ${row.color} 55%, white)`,
                      }}
                    >
                      {!done && !blocked && progress > 0 ? (
                        <span
                          className="absolute inset-y-0 left-0"
                          style={{ width: `${progress * 100}%`, backgroundColor: row.color }}
                        />
                      ) : null}
                      {blocked ? <span className="gantt-bar-blocked absolute inset-0" /> : null}
                      {labelInside ? (
                        <span
                          className={cn(
                            'relative z-[1] block truncate px-2 leading-[22px]',
                            done || blocked || progress > 0.5 ? 'text-white' : 'text-ink-800',
                          )}
                        >
                          {t.title}
                        </span>
                      ) : null}
                    </button>
                  )}
                  {!labelInside && !t.milestone && w < 200 && row.depth < 3 ? (
                    <span
                      className="pointer-events-none absolute top-[9px] z-[7] truncate text-[11.5px] text-secondary-foreground"
                      style={{ left: x + w + 6, maxWidth: 260 }}
                    >
                      {t.title}
                    </span>
                  ) : null}
                  {t.milestone ? (
                    <span
                      className="pointer-events-none absolute top-[9px] z-[7] truncate text-[11.5px] font-medium text-foreground"
                      style={{ left: x + dw / 2 + 12, maxWidth: 260 }}
                    >
                      {t.title}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {selectedTask ? (
        <TaskDrawer
          key={selectedTask.id}
          task={selectedTask}
          planning={planning}
          members={members}
          today={today}
          onClose={() => setSelected(null)}
          onMoved={onMoved}
        />
      ) : null}
    </div>
  );
}
