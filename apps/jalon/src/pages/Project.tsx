/**
 * A project: its head (client, dates, progress, people) and its three views, Gantt, Kanban and
 * List. On a planning of more than 1 000 tasks, the Gantt shows what Gantt v2 does to the
 * customers: a load that drags (a short wait here, the incident banner above it).
 */
import {
  Avatar,
  AvatarStack,
  Badge,
  Button,
  cn,
  EmptyState,
  Mono,
  NotFound,
  Progress,
  Skeleton,
  Table,
  TableFrame,
  Tabs,
  TabsList,
  TabsTrigger,
  TBody,
  Td,
  THead,
  Th,
  Tr,
  toast,
} from '@popilot/ui';
import {
  Archive,
  CalendarRange,
  Diamond,
  GripVertical,
  KanbanSquare,
  List,
  MessageSquare,
  Share2,
} from 'lucide-react';
import { type DragEvent, useEffect, useMemo, useState } from 'react';
import { useJalon } from '../App.tsx';
import { Gantt } from '../components/Gantt.tsx';
import { IncidentBanner } from '../components/IncidentBanner.tsx';
import { apiSend, useApi } from '../lib/api.ts';
import { memberById, projectColor, STATUS, shortDate } from '../lib/labels.ts';
import type { Planning, ProjectSummary, Task, TaskUpdate } from '../lib/types.ts';

/** How long Gantt v2 makes the demo wait on a planning of more than 1 000 tasks (ms). */
const LARGE_PLANNING_WAIT = 1400;

function LoadingLarge({ planning }: { planning: { taskCount: number; linkCount: number } }) {
  const [pct, setPct] = useState(4);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(
      () => setPct(Math.min(96, 4 + ((Date.now() - started) / LARGE_PLANNING_WAIT) * 92)),
      60,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <div
      className="flex flex-1 items-center justify-center bg-card p-10"
      data-testid="gantt-loading"
    >
      <div className="w-full max-w-md text-center">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-pilot-50 text-pilot-600 ring-1 ring-pilot-100 ring-inset">
          <CalendarRange className="size-6 animate-pulse" />
        </span>
        <h3 className="mt-4 font-display text-[17px] font-semibold">Ouverture du planning…</h3>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Gantt v2 calcule {planning.taskCount.toLocaleString('fr-FR')} tâches et{' '}
          {planning.linkCount.toLocaleString('fr-FR')} liens. Sur les plannings de plus de 1 000
          tâches, l’ouverture est lente en ce moment.
        </p>
        <Progress value={pct} tone="success" className="mt-5 h-2" label="Chargement du planning" />
      </div>
    </div>
  );
}

function GanttView({ project, taskId }: { project: ProjectSummary; taskId: string | null }) {
  const { data, reload, go } = useJalon();
  const {
    data: planning,
    error,
    reload: reloadPlanning,
  } = useApi<Planning>(`projects/${project.id}/planning`);
  const large = project.taskCount > 1000;
  const [waited, setWaited] = useState(!large);
  useEffect(() => {
    if (!large) return;
    setWaited(false);
    const timer = setTimeout(() => setWaited(true), LARGE_PLANNING_WAIT);
    return () => clearTimeout(timer);
  }, [large]);
  if (error) return <p className="p-8 text-danger-ink">{error}</p>;
  if (planning && planning.tasks.length === 0)
    return (
      <EmptyState
        icon={Archive}
        title="Projet archivé"
        description={`Livré le ${shortDate(project.endDate)} ; ses ${project.taskCount} tâches restent dans les exports CSV.`}
      />
    );
  return (
    <>
      {large ? <IncidentBanner banner={data.statusBanner} force className="border-t" /> : null}
      {!planning || !waited ? (
        planning ? (
          <LoadingLarge planning={planning} />
        ) : (
          <div className="space-y-2 p-6">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-8" />
            ))}
          </div>
        )
      ) : (
        <div className="flex min-h-0 flex-1 flex-col" data-testid="gantt-ready">
          {taskId && !planning.tasks.some((t) => t.id === taskId) ? (
            <NotFound
              compact
              className="border-b border-border"
              title={`Tâche ${taskId} introuvable`}
              description={`Aucune tâche de ce numéro dans « ${project.name} ».`}
              homeLabel="Fermer"
              onHome={() => go(`/projets/${project.id}/gantt`)}
            />
          ) : null}
          <Gantt
            planning={planning}
            members={data.members}
            today={data.today}
            onMoved={() => {
              reloadPlanning();
              reload();
            }}
            selectedId={taskId}
            onSelect={(id) =>
              go(id ? `/projets/${project.id}/gantt/${id}` : `/projets/${project.id}/gantt`)
            }
          />
        </div>
      )}
    </>
  );
}

function KanbanView({ project }: { project: ProjectSummary }) {
  const { data, reload } = useJalon();
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [over, setOver] = useState<string | null>(null);
  const tasks = data.tasks
    .filter((t) => t.projectId === project.id)
    .map((t) => (moves[t.id] ? { ...t, kanbanColumn: moves[t.id] as string } : t));
  const lanes = project.kanban.swimlanes.length > 0 ? project.kanban.swimlanes : [null];
  const columns = project.kanban.columns;

  async function move(task: Task, column: string) {
    if (task.kanbanColumn === column) return;
    setMoves((m) => ({ ...m, [task.id]: column }));
    try {
      const result = await apiSend<TaskUpdate>('PATCH', `tasks/${task.id}`, {
        kanbanColumn: column,
      });
      toast.success(`Déplacée dans « ${column} »`, {
        description: `${result.task.title} · ${STATUS[result.task.status].label.toLowerCase()}`,
      });
      reload();
    } catch (e) {
      toast.error('Déplacement refusé', {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setMoves((m) => {
        const { [task.id]: _gone, ...rest } = m;
        return rest;
      });
    }
  }

  return (
    <div
      className="pp-scroll min-h-0 flex-1 overflow-auto bg-background px-6 py-5"
      data-testid="kanban"
    >
      <div className="inline-flex min-w-full flex-col gap-5">
        {lanes.map((lane) => (
          <section key={lane ?? 'all'}>
            {lane ? (
              <h3 className="mb-2.5 flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                <span className="h-3.5 w-1 rounded-full bg-pilot-500" />
                {lane}
                <span className="font-normal normal-case tracking-normal">
                  · {tasks.filter((t) => t.swimlane === lane).length}
                </span>
              </h3>
            ) : null}
            <div className="flex gap-3.5">
              {columns.map((column) => {
                const cards = tasks.filter(
                  (t) => t.kanbanColumn === column && (lane === null || t.swimlane === lane),
                );
                const zone = `${lane ?? ''}|${column}`;
                return (
                  // biome-ignore lint/a11y/noStaticElementInteractions: the drop zone of the Kanban's drag and drop (the drawer of the Gantt changes a status from the keyboard).
                  <div
                    key={column}
                    data-column={column}
                    onDragOver={(e: DragEvent) => {
                      e.preventDefault();
                      setOver(zone);
                    }}
                    onDragLeave={() => setOver((z) => (z === zone ? null : z))}
                    onDrop={(e: DragEvent) => {
                      e.preventDefault();
                      setOver(null);
                      const id = e.dataTransfer.getData('text/plain');
                      const task = tasks.find((t) => t.id === id);
                      if (task) void move(task, column);
                    }}
                    className={cn(
                      'flex w-[228px] shrink-0 flex-col rounded-2xl border bg-ink-50/70 p-2 transition-colors',
                      over === zone ? 'border-pilot-300 bg-pilot-50' : 'border-border/60',
                    )}
                  >
                    <div className="flex items-center gap-2 px-1.5 pt-1 pb-2">
                      <span className="text-[13px] font-semibold">{column}</span>
                      <span className="rounded-full bg-ink-150 px-1.5 text-[11px] font-semibold leading-[18px] text-secondary-foreground tabular-nums">
                        {cards.length}
                      </span>
                    </div>
                    <div className="flex min-h-[64px] flex-col gap-2">
                      {cards.map((t) => {
                        const who = memberById(data.members, t.assigneeId);
                        const late = t.status !== 'done' && t.endDate < data.today;
                        return (
                          <article
                            key={t.id}
                            draggable
                            data-card={t.id}
                            onDragStart={(e: DragEvent) =>
                              e.dataTransfer.setData('text/plain', t.id)
                            }
                            className="group cursor-grab rounded-xl border border-border bg-card p-3 shadow-xs transition-shadow hover:shadow-raised active:cursor-grabbing"
                          >
                            <div className="flex items-start gap-1.5">
                              <p
                                className={cn(
                                  'min-w-0 flex-1 text-[13px] leading-snug font-medium',
                                  t.status === 'done' &&
                                    'text-muted-foreground line-through decoration-ink-300',
                                )}
                              >
                                {t.title}
                              </p>
                              <GripVertical className="size-4 shrink-0 text-ink-300 opacity-0 group-hover:opacity-100" />
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1">
                              {t.milestone ? (
                                <Badge tone="violet" size="sm" icon={Diamond}>
                                  Jalon
                                </Badge>
                              ) : null}
                              {t.status === 'blocked' ? (
                                <Badge tone="danger" size="sm">
                                  Bloquée
                                </Badge>
                              ) : null}
                              {t.labels.slice(0, 2).map((l) => (
                                <Badge key={l} tone="neutral" size="sm">
                                  {l}
                                </Badge>
                              ))}
                            </div>
                            <div className="mt-2.5 flex items-center gap-2 text-[11.5px] text-muted-foreground">
                              <span
                                className={cn(
                                  'tabular-nums',
                                  late && 'font-semibold text-danger-ink',
                                )}
                              >
                                {shortDate(t.endDate)}
                              </span>
                              {t.commentCount > 0 ? (
                                <span className="inline-flex items-center gap-1">
                                  <MessageSquare className="size-3" />
                                  {t.commentCount}
                                </span>
                              ) : null}
                              <span className="ml-auto">
                                {who ? <Avatar name={who.name} size="xs" /> : null}
                              </span>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function ListView({ project }: { project: ProjectSummary }) {
  const { data } = useJalon();
  const tasks = data.tasks.filter((t) => t.projectId === project.id);
  const details = project.taskCount - tasks.length;
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-auto px-6 py-5">
      <TableFrame>
        <Table>
          <THead>
            <tr>
              <Th>Tâche</Th>
              <Th>Lot</Th>
              <Th>Responsable</Th>
              <Th>Début</Th>
              <Th>Fin</Th>
              <Th>Statut</Th>
              <Th numeric>Charge</Th>
            </tr>
          </THead>
          <TBody>
            {tasks.map((t) => {
              const who = memberById(data.members, t.assigneeId);
              const status = STATUS[t.status];
              return (
                <Tr key={t.id}>
                  <Td>
                    <div className="flex items-center gap-2">
                      {t.milestone ? (
                        <Diamond className="size-3 fill-ink-700 text-ink-700" />
                      ) : null}
                      <span className="font-medium">{t.title}</span>
                    </div>
                    <Mono>{t.id}</Mono>
                  </Td>
                  <Td className="text-secondary-foreground">{t.swimlane ?? '—'}</Td>
                  <Td>
                    {who ? (
                      <span className="inline-flex items-center gap-2">
                        <Avatar name={who.name} size="xs" />
                        {who.name}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </Td>
                  <Td className="tabular-nums">{shortDate(t.startDate)}</Td>
                  <Td className="tabular-nums">{shortDate(t.endDate)}</Td>
                  <Td>
                    <Badge tone={status.tone} size="sm">
                      {status.label}
                    </Badge>
                  </Td>
                  <Td numeric>{t.estimateHours} h</Td>
                </Tr>
              );
            })}
          </TBody>
        </Table>
      </TableFrame>
      {details > 0 ? (
        <p className="mt-3 text-[12.5px] text-muted-foreground">
          Et {details.toLocaleString('fr-FR')} tâches de détail, visibles dans le planning Gantt
          (dépliez une tâche).
        </p>
      ) : null}
    </div>
  );
}

const VIEW_LABEL = { gantt: 'Gantt', kanban: 'Kanban', liste: 'Liste' } as const;

export function ProjectPage({
  projectId,
  view,
  taskId = null,
}: {
  projectId: string;
  view: string | null;
  /** `/projets/9101/gantt/9101-003`: the task open beside the Gantt. */
  taskId?: string | null;
}) {
  const { data, go } = useJalon();
  const project = data.projects.find((p) => p.id === projectId);
  const current =
    view === 'kanban' || view === 'liste' || view === 'gantt'
      ? view
      : (project?.mainView ?? 'gantt');
  const people = useMemo(
    () => (project ? project.memberIds.map((id) => memberById(data.members, id)?.name ?? id) : []),
    [project, data.members],
  );
  if (!project) {
    // A customer's feedback cites a page of its own organisation (`/projets/4402/gantt`): the demo
    // organisation does not see it, but a project of its own shows the same view.
    const same =
      current === 'gantt'
        ? [...data.projects].sort((a, b) => b.taskCount - a.taskCount)[0]
        : data.projects.find((p) => p.status === 'active' && p.mainView === current);
    return (
      <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
        <NotFound
          title="Projet introuvable dans cette organisation"
          path={`/projets/${projectId}${view ? `/${view}` : ''}`}
          description="Ce projet n’est pas dans l’organisation de démo : c’est sans doute celui d’un client, dans son propre espace Jalon, que Camille ne voit pas."
          homeLabel="Revenir aux projets"
          onHome={() => go('/projets')}
          actions={
            same ? (
              <Button
                size="sm"
                variant="primary"
                className="h-auto min-h-8 max-w-full py-1.5 text-center whitespace-normal"
                onClick={() => go(`/projets/${same.id}/${current}`)}
              >
                Ouvrir « {same.name} » ({VIEW_LABEL[current]})
              </Button>
            ) : null
          }
        />
      </div>
    );
  }
  const color = projectColor(project.id);
  const guests = project.guestIds
    .map((id) => memberById(data.members, id))
    .filter((m) => m !== undefined);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-b border-border bg-card px-6 pt-5">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-1 items-start gap-3.5">
            <span
              className="mt-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
              style={{ backgroundColor: color }}
            >
              <CalendarRange className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] text-muted-foreground">
                {project.client ?? 'Projet interne'} · {shortDate(project.startDate)} →{' '}
                {shortDate(project.endDate)}
              </p>
              <h1 className="font-display text-[23px] leading-tight font-semibold tracking-[-0.02em]">
                {project.name}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-40">
              <div className="mb-1 flex justify-between text-[12px] text-muted-foreground">
                <span>Avancement</span>
                <span className="font-semibold text-foreground tabular-nums">
                  {project.progressPct} %
                </span>
              </div>
              <Progress value={project.progressPct} tone="success" className="h-2" />
            </div>
            <AvatarStack names={people} max={5} />
            {guests.length > 0 ? (
              <Badge tone="outline" size="sm">
                {guests.length} invité{guests.length > 1 ? 's' : ''}
              </Badge>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                toast.info('Partager avec le client', {
                  description:
                    'Pas encore de lien en lecture seule : invitez le client sur le projet (il voit alors tout le projet, temps compris).',
                })
              }
            >
              <Share2 />
              Partager
            </Button>
          </div>
        </div>
        <Tabs
          value={current}
          onValueChange={(v) => go(`/projets/${project.id}/${v}`)}
          className="mt-4"
        >
          <TabsList variant="underline" className="border-b-0">
            <TabsTrigger value="gantt">
              <CalendarRange />
              Planning Gantt
            </TabsTrigger>
            <TabsTrigger value="kanban">
              <KanbanSquare />
              Kanban
            </TabsTrigger>
            <TabsTrigger value="liste">
              <List />
              Liste
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </header>
      {current === 'gantt' ? (
        <GanttView key={project.id} project={project} taskId={taskId} />
      ) : current === 'kanban' ? (
        <KanbanView project={project} />
      ) : (
        <ListView project={project} />
      )}
    </div>
  );
}
