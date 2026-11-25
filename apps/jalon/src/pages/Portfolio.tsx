/**
 * The planning of all the projects: one row per project, its span, how far it went, its
 * milestones, against the demo's day. A click opens the project's own Gantt.
 */
import { Badge, Card, PageHeader } from '@popilot/ui';
import { useJalon } from '../App.tsx';
import { addDays, daysBetween, projectColor, shortDate } from '../lib/labels.ts';
import { linkProps } from '../lib/router.ts';

const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });

export function PortfolioPage() {
  const { data, go } = useJalon();
  const projects = data.projects.filter((p) => p.status === 'active' && p.id !== '9106');
  const start = '2026-01-01';
  const end = '2027-12-31';
  const total = daysBetween(start, end);
  const pct = (date: string) => `${(daysBetween(start, date) / total) * 100}%`;
  const months: string[] = [];
  for (let m = start; m < end; m = `${addDays(m, 32).slice(0, 7)}-01`) months.push(m);
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Tous les projets"
        title="Planning des projets"
        description="La durée, l’avancement et les jalons de chaque projet actif, au vendredi 27 novembre."
      />
      <div className="px-8 pb-24">
        <Card className="overflow-hidden">
          <div className="grid grid-cols-[280px_1fr] border-b border-border text-[11.5px] text-muted-foreground">
            <div className="border-r border-border px-4 py-2 font-semibold uppercase tracking-[0.05em]">
              Projet
            </div>
            <div className="relative h-9">
              {months.map((m) => (
                <span
                  key={m}
                  className="absolute top-0 flex h-9 items-center border-l border-border/70 pl-1.5 capitalize"
                  style={{ left: pct(m) }}
                >
                  {MONTH.format(new Date(`${m}T00:00:00Z`)).replace('.', '')}
                  {m.endsWith('-01-01') ? (
                    <span className="ml-1 font-semibold text-foreground">{m.slice(0, 4)}</span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>
          {projects.map((p) => {
            const color = projectColor(p.id);
            const milestones = data.tasks.filter((t) => t.projectId === p.id && t.milestone);
            return (
              <a
                key={p.id}
                {...linkProps(go, `/projets/${p.id}/gantt`)}
                className="grid grid-cols-[280px_1fr] border-b border-border last:border-0 hover:bg-ink-25"
              >
                <div className="flex items-center gap-2.5 border-r border-border px-4 py-3.5">
                  <span
                    className="size-2.5 shrink-0 rounded-[3px]"
                    style={{ backgroundColor: color }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{p.name}</span>
                    <span className="block truncate text-[12px] text-muted-foreground">
                      {p.taskCount.toLocaleString('fr-FR')} tâches · {p.client ?? 'interne'}
                    </span>
                  </span>
                  {p.blockedTasks > 0 ? (
                    <Badge tone="danger" size="sm">
                      {p.blockedTasks}
                    </Badge>
                  ) : null}
                </div>
                <div className="relative h-[60px]">
                  <span
                    className="absolute inset-y-0 w-[2px] bg-[var(--jalon-today)]/70"
                    style={{ left: pct(data.today) }}
                  />
                  <span
                    className="absolute top-[22px] h-4 overflow-hidden rounded-md"
                    style={{
                      left: pct(p.startDate),
                      width: `${(daysBetween(p.startDate, p.endDate) / total) * 100}%`,
                      backgroundColor: `color-mix(in oklch, ${color} 22%, white)`,
                      border: `1px solid color-mix(in oklch, ${color} 50%, white)`,
                    }}
                  >
                    <span
                      className="absolute inset-y-0 left-0"
                      style={{ width: `${p.progressPct}%`, backgroundColor: color }}
                    />
                  </span>
                  {milestones.map((m) => (
                    <span
                      key={m.id}
                      title={`${m.title} · ${shortDate(m.endDate)}`}
                      className="absolute top-[25px] size-2.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-ink-800 ring-2 ring-card"
                      style={{ left: pct(m.endDate) }}
                    />
                  ))}
                </div>
              </a>
            );
          })}
        </Card>
        <p className="mt-3 text-[12.5px] text-muted-foreground">
          Le projet type et les projets archivés ne figurent pas ici. Trait rouge : aujourd’hui ;
          losanges : les jalons.
        </p>
      </div>
    </div>
  );
}
