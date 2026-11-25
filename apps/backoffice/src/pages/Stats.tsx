/** The figures of the base: ARR, plans, health, renewals to come, usage, AM portfolios. */
import { Badge } from '@popilot/ui';
import { useApi } from '../lib/api.ts';
import { day, eur, FEATURE, HEALTH, int, millions } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { Stats } from '../lib/types.ts';
import { Grid, Loading, PageTitle, Panel } from './parts.tsx';

const PLAN: Record<string, string> = {
  enterprise: 'Enterprise',
  business: 'Business',
  pro: 'Pro',
  free: 'Free',
};

export function StatsPage({ go }: { go: (p: string) => void }) {
  const { data } = useApi<Stats>('stats');
  if (!data) return <Loading />;
  const figures: [string, string][] = [
    ['Comptes suivis', `${data.followed} sur ${int(data.base.accounts)}`],
    ['ARR suivi', eur(data.arrEUR)],
    ['Sièges', int(data.seats)],
    ['Utilisateurs actifs 30 j', int(data.activeUsers30d)],
    ['Suivis par un AM', `${data.followUp.am} · self-serve ${data.followUp.selfServe}`],
    ['Prospects', `${data.prospects.count} · ${eur(data.prospects.potentialArrEUR)}`],
  ];
  return (
    <div>
      <PageTitle
        title="Statistiques"
        sub={`${data.followed} comptes suivis sur ${int(data.base.accounts)} au ${day(data.today)} (${data.accounts} actifs, ${data.deleted} supprimé) : ${eur(data.arrEUR)} d’ARR sur ${millions(data.base.arrEUR)}. Le reste de la base est dans Analytics.`}
      />
      <div className="space-y-3 px-5 pb-5">
        <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
          {figures.map(([label, value]) => (
            <div key={label} className="rounded-md border border-border bg-card px-3 py-2.5">
              <p className="text-[11px] uppercase tracking-[0.04em] text-muted-foreground">
                {label}
              </p>
              <p className="mt-0.5 text-[16px] font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-12 gap-3">
          <Panel title="Par plan" className="col-span-12 lg:col-span-6">
            <Grid head={['Plan', 'Comptes', 'Sièges', 'ARR', 'Part de l’ARR']}>
              {data.byPlan.map((p) => (
                <tr key={p.plan}>
                  <td>{PLAN[p.plan]}</td>
                  <td className="text-right tabular-nums">{p.accounts}</td>
                  <td className="text-right tabular-nums">{int(p.seats)}</td>
                  <td className="text-right tabular-nums">{eur(p.arrEUR)}</td>
                  <td>
                    <span
                      className="inline-block h-2 rounded-sm bg-pilot-500 align-middle"
                      style={{ width: `${(p.arrEUR / data.arrEUR) * 160}px` }}
                    />{' '}
                    <span className="tabular-nums">
                      {Math.round((p.arrEUR / data.arrEUR) * 100)} %
                    </span>
                  </td>
                </tr>
              ))}
            </Grid>
          </Panel>
          <Panel title="Santé des comptes" className="col-span-12 lg:col-span-6">
            <Grid head={['Santé', 'Comptes', 'ARR']}>
              {data.health.map((h) => (
                <tr key={h.label}>
                  <td>
                    <Badge tone={HEALTH[h.label]?.tone ?? 'neutral'} size="sm">
                      {HEALTH[h.label]?.label}
                    </Badge>
                  </td>
                  <td className="text-right tabular-nums">{h.accounts}</td>
                  <td className="text-right tabular-nums">{eur(h.arrEUR)}</td>
                </tr>
              ))}
            </Grid>
          </Panel>
          <Panel
            title="Renouvellements des 90 prochains jours"
            className="col-span-12 lg:col-span-7"
          >
            <Grid head={['Compte', 'Plan', 'ARR', 'Date', 'Suivi', 'Santé']}>
              {data.renewals.map((a) => (
                <tr key={a.id}>
                  <td>
                    <a {...linkProps(go, `/comptes/${a.id}`)} className="font-medium underline">
                      {a.name}
                    </a>
                  </td>
                  <td>{PLAN[a.plan]}</td>
                  <td className="text-right tabular-nums">{eur(a.arrEUR)}</td>
                  <td className="whitespace-nowrap tabular-nums">
                    {day(a.renewalDate)}{' '}
                    <span className="text-muted-foreground">({a.renewalInDays} j)</span>
                  </td>
                  <td>{a.accountManager?.name ?? 'self-serve'}</td>
                  <td>
                    <Badge tone={HEALTH[a.health.label]?.tone ?? 'neutral'} size="sm">
                      {a.health.score}
                    </Badge>
                  </td>
                </tr>
              ))}
            </Grid>
          </Panel>
          <Panel
            title="Usage moyen sur 30 jours (pondéré par utilisateurs actifs)"
            className="col-span-12 lg:col-span-5"
          >
            <div className="space-y-1 p-3">
              {data.usage.map((u) => (
                <div key={u.feature} className="grid grid-cols-[70px_1fr_36px] items-center gap-2">
                  <span className="text-muted-foreground">{FEATURE[u.feature] ?? u.feature}</span>
                  <span className="h-2.5 rounded-sm bg-ink-100">
                    <span
                      className="block h-full rounded-sm bg-pilot-500"
                      style={{ width: `${u.pct}%` }}
                    />
                  </span>
                  <span className="text-right tabular-nums">{u.pct} %</span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Portefeuilles des AM" className="col-span-12">
            <Grid head={['AM', 'Comptes', 'ARR']}>
              {data.accountManagers.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td className="text-right tabular-nums">{m.accounts}</td>
                  <td className="text-right tabular-nums">{eur(m.arrEUR)}</td>
                </tr>
              ))}
            </Grid>
          </Panel>
        </div>
      </div>
    </div>
  );
}
