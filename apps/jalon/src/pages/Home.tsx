/**
 * Jalon's home: the organisation's projects as cards (progress, dates, people, next milestone,
 * what is blocked), the key figures of the week, the milestones to come and the release notes.
 */
import {
  AvatarStack,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  IconChip,
  Kpi,
  PageHeader,
  Progress,
  toast,
} from '@popilot/ui';
import {
  ArrowRight,
  CalendarClock,
  CalendarRange,
  CircleAlert,
  Clock3,
  Diamond,
  FolderKanban,
  KanbanSquare,
  List,
  ListChecks,
  Megaphone,
  Plus,
  Upload,
} from 'lucide-react';
import { useJalon } from '../App.tsx';
import { daysBetween, longDate, memberById, projectColor, shortDate } from '../lib/labels.ts';
import { linkProps } from '../lib/router.ts';
import type { ProjectSummary } from '../lib/types.ts';

const VIEW_LABEL = { gantt: 'Planning Gantt', kanban: 'Kanban', liste: 'Liste' } as const;
const VIEW_ICON = { gantt: CalendarRange, kanban: KanbanSquare, liste: List } as const;

function ProjectCard({ p }: { p: ProjectSummary }) {
  const { data, go } = useJalon();
  const color = projectColor(p.id);
  const ViewIcon = VIEW_ICON[p.mainView];
  const names = p.memberIds.map((id) => memberById(data.members, id)?.name ?? id);
  return (
    <a
      {...linkProps(go, `/projets/${p.id}/${p.mainView}`)}
      className="block"
      data-testid={`project-${p.id}`}
    >
      <Card interactive className="h-full overflow-hidden">
        <div
          className="h-1.5"
          style={{ background: `linear-gradient(90deg, ${color}, ${color}99)` }}
        />
        <div className="p-5">
          <div className="flex items-start gap-3">
            <span
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl font-display text-[15px] font-semibold text-white"
              style={{ backgroundColor: color }}
            >
              <ViewIcon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-[16px] leading-snug font-semibold tracking-[-0.01em]">
                {p.name}
              </h3>
              <p className="truncate text-[12.5px] text-muted-foreground">
                {p.client ?? 'Interne'}
              </p>
            </div>
            <Badge tone="outline" size="sm">
              {VIEW_LABEL[p.mainView]}
            </Badge>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Progress
              value={p.progressPct}
              tone="success"
              className="h-2 flex-1"
              label={`Avancement ${p.progressPct} %`}
            />
            <span className="text-[13px] font-semibold tabular-nums">{p.progressPct} %</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-secondary-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="size-3.5 text-muted-foreground" />
              {shortDate(p.startDate)} → {shortDate(p.endDate)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ListChecks className="size-3.5 text-muted-foreground" />
              {p.taskCount.toLocaleString('fr-FR')} tâches
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3.5">
            <AvatarStack names={names} max={4} />
            <div className="flex min-w-0 items-center gap-1.5">
              {p.blockedTasks > 0 ? (
                <Badge tone="danger" size="sm" icon={CircleAlert}>
                  {p.blockedTasks} bloquée
                </Badge>
              ) : null}
              {p.nextMilestone ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
                  <Diamond className="size-3 shrink-0 fill-pilot-500 text-pilot-500" />
                  <span className="truncate">
                    {p.nextMilestone.title} · {shortDate(p.nextMilestone.date)}
                  </span>
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </Card>
    </a>
  );
}

export function HomePage() {
  const { data, go } = useJalon();
  const active = data.projects.filter((p) => p.status === 'active');
  const running = data.tasks.filter((t) => t.status === 'in_progress').length;
  const blocked = data.tasks.filter((t) => t.status === 'blocked');
  const milestones = data.tasks
    .filter((t) => t.milestone && t.status !== 'done' && t.endDate >= data.today)
    .sort((a, b) => (a.endDate < b.endDate ? -1 : 1));
  const soon = milestones.filter((t) => daysBetween(data.today, t.endDate) <= 30);
  const weekHours = data.timeEntries
    .filter((e) => e.date >= '2026-11-23' && e.date <= data.today)
    .reduce((s, e) => s + e.hours, 0);
  const total = active.reduce((s, p) => s + p.taskCount, 0);
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow={
          <>
            <span className="size-1.5 rounded-full bg-success" />
            {longDate(data.today).replace(/^./, (c) => c.toUpperCase())}
          </>
        }
        title="Bonjour Camille"
        description={`${active.length} projets actifs, ${total.toLocaleString('fr-FR')} tâches. ${blocked.length > 0 ? `${blocked.length} tâche bloquée à débloquer.` : 'Rien de bloqué.'}`}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() =>
                toast.info('Import Excel ou MS Project', {
                  description:
                    'Tâches, durées, liens fin-début et jalons ; pas les ressources (Réglages › Intégrations).',
                })
              }
            >
              <Upload />
              Importer
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                toast.info('Pas encore de modèles de projet', {
                  description:
                    'Dupliquez « Projet type - maison individuelle », puis recalez les dates.',
                })
              }
            >
              <Plus />
              Nouveau projet
            </Button>
          </>
        }
      />
      <div className="space-y-6 px-8 pb-24">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Kpi
            label="Projets actifs"
            value={String(active.length)}
            icon={FolderKanban}
            hue="emerald"
            footer="dont 1 projet type à dupliquer"
          />
          <Kpi
            label="Tâches en cours"
            value={String(running)}
            icon={ListChecks}
            hue="blue"
            footer={`${blocked.length} bloquée`}
          />
          <Kpi
            label="Jalons à 30 jours"
            value={String(soon.length)}
            icon={Diamond}
            hue="violet"
            footer={soon[0] ? `${soon[0].title}, ${shortDate(soon[0].endDate)}` : 'aucun'}
          />
          <Kpi
            label="Heures saisies cette semaine"
            value={String(weekHours)}
            unit="h"
            icon={Clock3}
            hue="amber"
            footer="du lundi 23 au vendredi 27"
          />
        </div>
        <div className="grid grid-cols-12 gap-6">
          <section className="col-span-12 xl:col-span-8">
            <div className="mb-3 flex items-end justify-between">
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em]">
                Projets
              </h2>
              <a
                {...linkProps(go, '/planning')}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-pilot-700 hover:underline"
              >
                Planning de tous les projets <ArrowRight className="size-3.5" />
              </a>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {active.map((p) => (
                <ProjectCard key={p.id} p={p} />
              ))}
            </div>
          </section>
          <aside className="col-span-12 space-y-5 xl:col-span-4">
            <Card>
              <CardHeader
                icon={<IconChip icon={Diamond} hue="violet" size="sm" />}
                title="Prochains jalons"
                description="Tous projets confondus"
              />
              <CardContent className="space-y-1 pb-4">
                {milestones.slice(0, 5).map((m) => {
                  const project = data.projects.find((p) => p.id === m.projectId);
                  return (
                    <a
                      key={m.id}
                      {...linkProps(go, `/projets/${m.projectId}/gantt`)}
                      className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-accent"
                    >
                      <span className="w-12 shrink-0 text-center">
                        <span className="block font-display text-[18px] leading-none font-semibold tabular-nums">
                          {m.endDate.slice(8, 10)}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">
                          {shortDate(m.endDate).replace(/^\d+\s/, '')}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">{m.title}</span>
                        <span className="block truncate text-[12px] text-muted-foreground">
                          {project?.name}
                        </span>
                      </span>
                      <span
                        className="size-2.5 shrink-0 rotate-45 rounded-[2px]"
                        style={{ backgroundColor: projectColor(m.projectId) }}
                      />
                    </a>
                  );
                })}
              </CardContent>
            </Card>
            {blocked.length > 0 ? (
              <Card className="border-danger-line">
                <CardHeader
                  icon={<IconChip icon={CircleAlert} hue="rose" size="sm" />}
                  title="À débloquer"
                  description="Ce qui retient un jalon"
                />
                <CardContent className="space-y-3 pb-4">
                  {blocked.map((t) => (
                    <a
                      key={t.id}
                      {...linkProps(go, `/projets/${t.projectId}/gantt`)}
                      className="block rounded-xl bg-danger-soft/60 px-3 py-2.5 hover:bg-danger-soft"
                    >
                      <span className="block text-[13px] font-semibold text-danger-ink">
                        {t.title}
                      </span>
                      <span className="block text-[12px] text-secondary-foreground">
                        {data.projects.find((p) => p.id === t.projectId)?.name} · prévue jusqu’au{' '}
                        {shortDate(t.endDate)} · {memberById(data.members, t.assigneeId)?.name}
                      </span>
                    </a>
                  ))}
                </CardContent>
              </Card>
            ) : null}
            <Card>
              <CardHeader
                icon={<IconChip icon={Megaphone} hue="emerald" size="sm" />}
                title="Nouveautés"
                actions={
                  <a
                    {...linkProps(go, '/nouveautes')}
                    className="text-[12.5px] font-medium text-pilot-700 hover:underline"
                  >
                    Tout voir
                  </a>
                }
              />
              <CardContent className="space-y-3 pb-4">
                {data.whatsNew.slice(0, 2).map((r) => (
                  <div key={r.id}>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold">{r.name}</span>
                      <span className="text-[12px] text-muted-foreground">{shortDate(r.date)}</span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] leading-snug text-secondary-foreground">
                      {r.notes}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}
