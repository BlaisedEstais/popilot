/** The product metrics, week by week. */
import { AreaChart, Card, CardContent, CardHeader, PageHeader, Skeleton } from '@popilot/ui';
import { useApi } from '../lib/api.ts';
import { UNIT, week } from '../lib/format.ts';
import type { Metric, Week } from '../lib/types.ts';

export function MetricsPage() {
  const { data } = useApi<{ weeks: Week[]; metrics: Metric[] }>('metrics');
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Qualité de service"
        title="Indicateurs"
        description="Temps d’ouverture du Gantt par taille de planning, rendus interrompus, reconnexions Android, notifications, recherche, API."
      />
      <div className="grid grid-cols-1 gap-5 px-8 pb-16 xl:grid-cols-2">
        {data
          ? data.metrics.map((m) => {
              const values = Object.values(m.values);
              const last = values[values.length - 2] ?? 0;
              return (
                <Card key={m.key} data-metric={m.key}>
                  <CardHeader
                    title={m.label}
                    description={m.note}
                    actions={
                      <span className="font-display text-[20px] font-semibold tabular-nums">
                        {last.toLocaleString('fr-FR')}
                        <span className="ml-0.5 text-[13px] text-muted-foreground">
                          {UNIT[m.unit]}
                        </span>
                      </span>
                    }
                  />
                  <CardContent className="pb-4">
                    <AreaChart
                      label={m.label}
                      labels={Object.keys(m.values).map(week)}
                      series={[
                        {
                          label: m.label,
                          values,
                          color: m.key.startsWith('gantt') ? '#e34948' : '#d99400',
                        },
                      ]}
                      height={170}
                      format={(v) => `${v.toLocaleString('fr-FR')} ${UNIT[m.unit] ?? ''}`.trim()}
                    />
                  </CardContent>
                </Card>
              );
            })
          : [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-64" />)}
      </div>
    </div>
  );
}
