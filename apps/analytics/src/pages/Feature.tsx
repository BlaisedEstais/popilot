/** One feature: its weeks, its metrics and its funnel (the Gantt: opening time, aborted renders). */
import {
  AreaChart,
  BarChart,
  Card,
  CardContent,
  CardHeader,
  Kpi,
  NotFound,
  PageHeader,
  Skeleton,
} from '@popilot/ui';
import { ArrowLeft, Users, Zap } from 'lucide-react';
import { useApi } from '../lib/api.ts';
import { int, pct, UNIT, week } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { FeatureDetail } from '../lib/types.ts';
import { FunnelCard } from './Funnels.tsx';

export function FeaturePage({ featureKey, go }: { featureKey: string; go: (p: string) => void }) {
  const { data, error } = useApi<FeatureDetail>(`features/${featureKey}`);
  if (error)
    return (
      <NotFound
        title="Fonction introuvable"
        path={featureKey}
        description={error}
        homeLabel="Revenir à l’usage par fonction"
        onHome={() => go('/jalon/usage')}
      />
    );
  if (!data || data.feature.key !== featureKey) return <Skeleton className="m-8 h-96" />;
  const f = data.feature;
  const labels = f.series.map((s) => week(s.week));
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow={
          <a
            {...linkProps(go, '/jalon/usage')}
            className="inline-flex items-center gap-1 hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> Usage par fonction
          </a>
        }
        title={f.label}
        description={`Événement clé : « ${f.keyEvent} ». Disponible depuis le ${week(f.since)} ${f.since.slice(0, 4)}.`}
      />
      <div className="space-y-5 px-8 pb-16">
        <div className="grid grid-cols-3 gap-4">
          <Kpi
            label={`Comptes actifs, semaine du ${week(f.week)}`}
            value={int(f.activeAccounts)}
            icon={Users}
            hue="amber"
            delta={{
              value: pct(f.changePct),
              direction: (f.changePct ?? 0) > 0 ? 'up' : (f.changePct ?? 0) < 0 ? 'down' : 'flat',
              good: f.changePct === null ? undefined : f.changePct >= 0,
              label: 'contre les 4 semaines d’avant',
            }}
            trend={f.series.map((s) => s.activeAccounts)}
          />
          <Kpi
            label="Utilisateurs actifs"
            value={int(f.activeUsers)}
            icon={Users}
            hue="blue"
            trend={f.series.map((s) => s.activeUsers)}
          />
          <Kpi
            label="Événements par utilisateur"
            value={f.eventsPerUser.toLocaleString('fr-FR')}
            icon={Zap}
            hue="violet"
            trend={f.series.map((s) => (s.activeUsers ? s.events / s.activeUsers : 0))}
          />
        </div>
        <div className="grid grid-cols-2 gap-5">
          <Card>
            <CardHeader
              title="Comptes actifs par semaine"
              description="La dernière semaine est partielle"
            />
            <CardContent className="pb-4">
              <AreaChart
                label={`Comptes actifs de ${f.label}`}
                labels={labels}
                series={[
                  {
                    label: 'Comptes actifs',
                    values: f.series.map((s) => s.activeAccounts),
                    color: '#d99400',
                  },
                ]}
                height={220}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader title="Événements par semaine" description={f.keyEvent} />
            <CardContent className="pb-4">
              <BarChart
                label={`Événements de ${f.label}`}
                labels={labels}
                series={[
                  { label: 'Événements', values: f.series.map((s) => s.events), color: '#2a78d6' },
                ]}
                height={220}
              />
            </CardContent>
          </Card>
        </div>
        {data.metrics.length > 0 ? (
          <div className="grid grid-cols-2 gap-5">
            {data.metrics.map((m) => (
              <Card key={m.key}>
                <CardHeader title={m.label} description={m.note} />
                <CardContent className="pb-4">
                  <AreaChart
                    label={m.label}
                    labels={Object.keys(m.values).map(week)}
                    series={[{ label: m.label, values: Object.values(m.values), color: '#e34948' }]}
                    height={190}
                    format={(v) => `${v.toLocaleString('fr-FR')} ${UNIT[m.unit] ?? ''}`.trim()}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : null}
        {data.funnels.map((fu) => (
          <FunnelCard key={fu.id} funnel={fu} />
        ))}
      </div>
    </div>
  );
}
