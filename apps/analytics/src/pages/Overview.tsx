/** The front page: the most used features, the biggest moves, the metrics that jumped. */
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  IconChip,
  Kpi,
  PageHeader,
  Skeleton,
} from '@popilot/ui';
import { Activity, Siren, TrendingDown, Users } from 'lucide-react';
import { useApi } from '../lib/api.ts';
import { int, pct, UNIT, week } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { Overview } from '../lib/types.ts';

export function OverviewPage({ go }: { go: (p: string) => void }) {
  const { data } = useApi<Overview>('overview');
  if (!data) return <Skeleton className="m-8 h-96" />;
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow={`Semaine du ${week(data.week)}`}
        title="Vue d’ensemble"
        description="Ce qui a bougé la dernière semaine complète, sur toute la base."
      />
      <div className="space-y-5 px-8 pb-16">
        <div className="grid grid-cols-3 gap-4">
          {data.top.slice(0, 3).map((f) => (
            <Kpi
              key={f.key}
              label={f.label}
              value={int(f.activeAccounts)}
              unit="comptes"
              icon={Users}
              hue="amber"
              footer={`${int(f.activeUsers)} utilisateurs actifs`}
            />
          ))}
        </div>
        <div className="grid grid-cols-12 gap-5">
          <Card className="col-span-12 lg:col-span-7 border-danger-line">
            <CardHeader
              icon={<IconChip icon={Siren} hue="rose" size="sm" />}
              title="Indicateurs qui ont sauté"
              description={`Semaine du ${week(data.week)} contre celle du ${week(data.previousWeek)}`}
            />
            <CardContent className="space-y-3 pb-5">
              {data.jumps.map((j) => (
                <div key={j.key} className="rounded-xl bg-danger-soft/60 p-3.5">
                  <p className="text-[13px] font-semibold">{j.label}</p>
                  <p className="mt-1 font-display text-[18px] font-semibold tabular-nums">
                    {j.before.toLocaleString('fr-FR')} {UNIT[j.unit]} →{' '}
                    <span className="text-danger-ink">
                      {j.now.toLocaleString('fr-FR')} {UNIT[j.unit]}
                    </span>
                  </p>
                  {j.note ? (
                    <p className="mt-1 text-[12px] text-muted-foreground">{j.note}</p>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>
          <Card className="col-span-12 lg:col-span-5">
            <CardHeader
              icon={<IconChip icon={Activity} hue="amber" size="sm" />}
              title="Plus fortes variations"
              description="Comptes actifs, contre les quatre semaines d’avant"
            />
            <CardContent className="space-y-2 pb-5">
              {data.movers.map((m) => (
                <a
                  key={m.key}
                  {...linkProps(go, `/jalon/usage/${m.key}`)}
                  className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent"
                >
                  {(m.changePct ?? 0) < 0 ? (
                    <TrendingDown className="size-4 text-danger" />
                  ) : (
                    <Activity className="size-4 text-success" />
                  )}
                  <span className="flex-1 text-[13px] font-medium">{m.label}</span>
                  <span className="text-[12px] text-muted-foreground tabular-nums">
                    {int(m.activeAccounts)} comptes
                  </span>
                  <Badge tone={(m.changePct ?? 0) < 0 ? 'danger' : 'success'} size="sm">
                    {pct(m.changePct)}
                  </Badge>
                </a>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
