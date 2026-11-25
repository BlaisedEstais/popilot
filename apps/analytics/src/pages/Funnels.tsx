/** The funnels: each step's share of the first one and of the previous one. */
import { Badge, Card, CardContent, CardHeader, PageHeader, Skeleton } from '@popilot/ui';
import { useApi } from '../lib/api.ts';
import { int, week } from '../lib/format.ts';
import type { Funnel } from '../lib/types.ts';

const SEGMENT_COLORS = ['#d99400', '#2a78d6', '#1baf7a', '#e34948'];

export function FunnelCard({ funnel }: { funnel: Funnel }) {
  return (
    <Card data-funnel={funnel.id}>
      <CardHeader
        title={funnel.name}
        description={`Du ${week(funnel.period.start)} au ${week(funnel.period.end)}`}
        actions={
          funnel.objectiveId ? (
            <Badge tone="info" size="sm">
              Objectif {funnel.objectiveId}
            </Badge>
          ) : null
        }
      />
      <CardContent className="space-y-6 pb-5">
        {funnel.segments.map((s, si) => {
          const color = SEGMENT_COLORS[si % SEGMENT_COLORS.length] ?? '#d99400';
          return (
            <div key={s.label}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-semibold">{s.label}</p>
                <p className="text-[12.5px] text-muted-foreground">
                  conversion de bout en bout{' '}
                  <span className="font-display text-[16px] font-semibold text-foreground tabular-nums">
                    {s.conversionPct.toLocaleString('fr-FR')} %
                  </span>
                </p>
              </div>
              <div className="space-y-1.5">
                {s.steps.map((step, i) => (
                  <div
                    key={step.label}
                    className="grid grid-cols-[minmax(180px,260px)_1fr_150px] items-center gap-3 text-[12.5px]"
                  >
                    <span className="truncate text-secondary-foreground" title={step.label}>
                      {step.label}
                    </span>
                    <span className="relative h-6 rounded-md bg-ink-100">
                      <span
                        className="absolute inset-y-0 left-0 rounded-md"
                        style={{
                          width: `${Math.max(0.6, step.ofFirstPct)}%`,
                          backgroundColor: color,
                        }}
                      />
                      <span className="absolute inset-y-0 left-2 flex items-center text-[11.5px] font-semibold text-ink-900 mix-blend-normal">
                        {int(step.count)}
                      </span>
                    </span>
                    <span className="text-right text-muted-foreground tabular-nums">
                      {step.ofFirstPct.toLocaleString('fr-FR')} %
                      {i > 0 ? <> · étape {step.ofPreviousPct.toLocaleString('fr-FR')} %</> : null}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        {funnel.note ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-[12.5px] text-secondary-foreground">
            {funnel.note}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function FunnelsPage() {
  const { data } = useApi<{ funnels: Funnel[] }>('funnels');
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Parcours"
        title="Entonnoirs"
        description="Activation des nouveaux comptes, ouverture du Gantt avant et après la v2, de l’essai à l’abonnement."
      />
      <div className="space-y-5 px-8 pb-16">
        {data ? (
          data.funnels.map((f) => <FunnelCard key={f.id} funnel={f} />)
        ) : (
          <Skeleton className="h-96" />
        )}
      </div>
    </div>
  );
}
