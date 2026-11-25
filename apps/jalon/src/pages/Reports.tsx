/**
 * Reports: the organisation's dashboards (`dashboards.json`), their widgets computed from the
 * projects, tasks, time and workload. Export in CSV only: no PDF, no share link yet.
 */
import {
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tip,
} from '@popilot/ui';
import { CircleCheck, Diamond, FileDown, Link2, Printer } from 'lucide-react';
import type { ReactNode } from 'react';
import { useJalon } from '../App.tsx';
import { downloadCsv } from '../lib/csv.ts';
import { daysBetween, memberById, shortDate } from '../lib/labels.ts';
import type { Bootstrap } from '../lib/types.ts';

type Widget = Bootstrap['dashboards'][number]['widgets'][number];

function WidgetCard({ w }: { w: Widget }) {
  const { data } = useJalon();
  const projects = data.projects.filter((p) => w.projectIds.includes(p.id));
  const short = (name: string) => name.split(' - ')[0] ?? name;
  let body: ReactNode = null;
  if (w.type === 'progress_by_project')
    body = (
      <BarChart
        label={w.title}
        labels={projects.map((p) => short(p.name))}
        series={[
          { label: 'Avancement', values: projects.map((p) => p.progressPct), color: '#1baf7a' },
        ]}
        horizontal
        height={180}
        format={(v) => `${v} %`}
      />
    );
  else if (w.type === 'upcoming_milestones') {
    const list = data.tasks.filter(
      (t) =>
        w.projectIds.includes(t.projectId) &&
        t.milestone &&
        t.endDate >= data.today &&
        daysBetween(data.today, t.endDate) <= 30,
    );
    body = list.length ? (
      <ul className="space-y-2">
        {list.map((t) => (
          <li key={t.id} className="flex items-center gap-2.5 text-[13px]">
            <Diamond className="size-3 fill-ink-700 text-ink-700" />
            <span className="flex-1 truncate">{t.title}</span>
            <span className="text-muted-foreground tabular-nums">{shortDate(t.endDate)}</span>
          </li>
        ))}
      </ul>
    ) : (
      <EmptyState compact icon={Diamond} title="Aucun jalon dans les 30 jours" />
    );
  } else if (w.type === 'late_tasks') {
    const list = data.tasks.filter(
      (t) =>
        w.projectIds.includes(t.projectId) &&
        t.status !== 'done' &&
        (t.endDate < data.today || t.status === 'blocked'),
    );
    body = list.length ? (
      <ul className="space-y-2">
        {list.map((t) => (
          <li key={t.id} className="rounded-lg bg-danger-soft/60 px-3 py-2 text-[13px]">
            <span className="font-medium text-danger-ink">{t.title}</span>
            <span className="block text-[12px] text-muted-foreground">
              {t.status === 'blocked' ? 'bloquée' : 'en retard'} · fin prévue le{' '}
              {shortDate(t.endDate)}
            </span>
          </li>
        ))}
      </ul>
    ) : (
      <EmptyState compact icon={CircleCheck} hue="emerald" title="Rien en retard" />
    );
  } else if (w.type === 'hours_by_project')
    body = (
      <BarChart
        label={w.title}
        labels={projects.map((p) => short(p.name))}
        series={[
          {
            label: 'Heures',
            values: projects.map((p) =>
              data.timeEntries.filter((e) => e.projectId === p.id).reduce((s, e) => s + e.hours, 0),
            ),
            color: '#2a78d6',
          },
        ]}
        horizontal
        height={200}
        format={(v) => `${v} h`}
      />
    );
  else if (w.type === 'hours_by_person') {
    const people = data.members.filter((m) => data.timeEntries.some((e) => e.userId === m.id));
    body = (
      <BarChart
        label={w.title}
        labels={people.map((m) => m.name)}
        series={[
          {
            label: 'Heures',
            values: people.map((m) =>
              data.timeEntries.filter((e) => e.userId === m.id).reduce((s, e) => s + e.hours, 0),
            ),
            color: '#6250d6',
          },
        ]}
        horizontal
        height={240}
        format={(v) => `${v} h`}
      />
    );
  } else if (w.type === 'workload') {
    const weeks = [...new Set(data.workload.map((x) => x.week))].sort();
    body = (
      <BarChart
        label={w.title}
        labels={weeks.map((x) => shortDate(x))}
        series={[
          {
            label: 'Planifié',
            values: weeks.map((x) =>
              data.workload.filter((r) => r.week === x).reduce((s, r) => s + r.plannedHours, 0),
            ),
            color: '#1baf7a',
          },
          {
            label: 'Capacité',
            values: weeks.map((x) =>
              data.workload.filter((r) => r.week === x).reduce((s, r) => s + r.capacityHours, 0),
            ),
            color: '#c4c7d4',
          },
        ]}
        height={220}
        format={(v) => `${v} h`}
      />
    );
  }
  return (
    <Card className={w.type === 'workload' || w.type === 'hours_by_person' ? 'col-span-2' : ''}>
      <CardHeader
        title={w.title}
        description={
          projects.length > 0 ? projects.map((p) => short(p.name)).join(', ') : 'Toute l’équipe'
        }
      />
      <CardContent className="pb-4">{body}</CardContent>
    </Card>
  );
}

export function ReportsPage() {
  const { data } = useJalon();
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Tableaux de bord"
        title="Rapports"
        description="Les tableaux de bord de l’organisation, recalculés à chaque ouverture."
        actions={
          <>
            <Tip content="Pas encore de lien de partage : les tableaux de bord restent internes.">
              <span>
                <Button variant="ghost" disabled>
                  <Link2 />
                  Partager
                </Button>
              </span>
            </Tip>
            <Tip content="Pas d’export PDF : imprimez la page depuis le navigateur.">
              <span>
                <Button variant="ghost" disabled>
                  <Printer />
                  PDF
                </Button>
              </span>
            </Tip>
            <Button
              variant="secondary"
              onClick={() =>
                downloadCsv(
                  'jalon-projets.csv',
                  ['projet', 'client', 'début', 'fin', 'avancement', 'tâches', 'heures saisies'],
                  data.projects.map((p) => [
                    p.name,
                    p.client ?? '',
                    p.startDate,
                    p.endDate,
                    `${p.progressPct} %`,
                    p.taskCount,
                    p.hoursLogged,
                  ]),
                )
              }
            >
              <FileDown />
              Exporter en CSV
            </Button>
          </>
        }
      />
      <div className="px-8 pb-24">
        <Tabs defaultValue={data.dashboards[0]?.id}>
          <TabsList>
            {data.dashboards.map((d) => (
              <TabsTrigger key={d.id} value={d.id}>
                {d.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {data.dashboards.map((d) => (
            <TabsContent key={d.id} value={d.id}>
              <p className="mb-3 text-[12.5px] text-muted-foreground">
                Créé par {memberById(data.members, d.ownerId)?.name} · export{' '}
                {d.exportFormats.join(', ').toUpperCase()}
              </p>
              <div className="grid grid-cols-2 gap-5">
                {d.widgets.map((w) => (
                  <WidgetCard key={w.title} w={w} />
                ))}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </div>
  );
}
