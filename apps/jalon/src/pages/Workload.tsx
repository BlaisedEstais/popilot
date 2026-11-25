/**
 * The workload view: planned hours by person and by week, against a capacity of 35 h for everyone
 * (Jalon does not know part time nor leave: the profiles say it in words, the view does not).
 */
import { Avatar, Card, cn, IconChip, PageHeader, Tip } from '@popilot/ui';
import { Info } from 'lucide-react';
import { useJalon } from '../App.tsx';
import { shortDate } from '../lib/labels.ts';

function tone(ratio: number): string {
  if (ratio > 1.05) return 'bg-danger-soft text-danger-ink ring-danger-line';
  if (ratio >= 0.85) return 'bg-pilot-100 text-pilot-800 ring-pilot-200';
  if (ratio >= 0.5) return 'bg-pilot-50 text-pilot-700 ring-pilot-100';
  return 'bg-ink-50 text-muted-foreground ring-ink-150';
}

export function WorkloadPage() {
  const { data } = useJalon();
  const weeks = [...new Set(data.workload.map((w) => w.week))].sort();
  const people = data.members.filter((m) => data.workload.some((w) => w.userId === m.id));
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Équipe"
        title="Charge"
        description="Heures planifiées par personne et par semaine, sur les 8 prochaines semaines."
      />
      <div className="space-y-4 px-8 pb-24">
        <Card className="flex items-start gap-3 border-warning-line bg-warning-soft/50 p-4">
          <IconChip icon={Info} hue="amber" size="sm" />
          <p className="text-[13px] text-secondary-foreground">
            <span className="font-semibold text-foreground">
              Capacité : {data.settings.workload.capacity}.
            </span>{' '}
            Les absences et les temps partiels ne sont pas encore pris en compte : une personne à 80
            % ou en congés compte 35 h.
          </p>
        </Card>
        <Card className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-border text-[11.5px] uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-5 py-3 text-left font-semibold">Personne</th>
                {weeks.map((w) => (
                  <th key={w} className="px-2 py-3 text-center font-semibold whitespace-nowrap">
                    sem. du {shortDate(w)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {people.map((m) => (
                <tr key={m.id} className="border-b border-border last:border-0">
                  <td className="px-5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={m.name} size="sm" />
                      <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1.5 font-medium">
                          {m.name}
                          {m.about ? (
                            <Tip content={m.about}>
                              <Info className="size-3.5 text-warning-ink" aria-label={m.about} />
                            </Tip>
                          ) : null}
                        </div>
                        <div className="text-[11.5px] text-muted-foreground">{m.title}</div>
                      </div>
                    </div>
                  </td>
                  {weeks.map((w) => {
                    const row = data.workload.find((x) => x.userId === m.id && x.week === w);
                    const ratio = row ? row.plannedHours / row.capacityHours : 0;
                    return (
                      <td key={w} className="px-1.5 py-1.5 text-center">
                        <span
                          className={cn(
                            'inline-flex h-9 w-full min-w-[68px] flex-col items-center justify-center rounded-lg ring-1 ring-inset tabular-nums',
                            tone(ratio),
                          )}
                        >
                          <span className="text-[13px] font-semibold">
                            {row?.plannedHours ?? 0} h
                          </span>
                          <span className="text-[10.5px] opacity-75">
                            {Math.round(ratio * 100)} %
                          </span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <div className="flex items-center gap-4 text-[12px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded bg-ink-50 ring-1 ring-ink-150" /> moins de 50 %
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded bg-pilot-50 ring-1 ring-pilot-100" /> 50 à 85 %
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded bg-pilot-100 ring-1 ring-pilot-200" /> 85 à 105 %
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded bg-danger-soft ring-1 ring-danger-line" /> surcharge
          </span>
        </div>
      </div>
    </div>
  );
}
