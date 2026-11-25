/** Every customer account, filtered and sorted: the list POpilot's enrichment starts from. */
import { Badge, cn, PlanBadge } from '@popilot/ui';
import { useState } from 'react';
import { useApi } from '../lib/api.ts';
import { day, eur, HEALTH, int } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { AccountSummary } from '../lib/types.ts';
import { Grid, Loading, PageTitle, Select } from './parts.tsx';

export function AccountsPage({ go }: { go: (p: string) => void }) {
  const initial = new URLSearchParams(location.hash.split('?')[1] ?? '').get('q') ?? '';
  const [q, setQ] = useState(initial);
  const [plan, setPlan] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [health, setHealth] = useState('');
  const [sort, setSort] = useState('arr');
  const params = new URLSearchParams({
    sort,
    ...(q ? { q } : {}),
    ...(plan ? { plan } : {}),
    ...(followUp ? { followUp } : {}),
    ...(health ? { health } : {}),
  });
  const { data } = useApi<{
    accounts: AccountSummary[];
    total: number;
    followed: number;
    base: number;
  }>(`accounts?${params}`);
  const filtered = Boolean(q || plan || followUp || health);
  return (
    <div>
      <PageTitle
        title="Comptes"
        sub={
          data
            ? filtered
              ? `${data.total} sur les ${data.followed} comptes suivis (base : ${int(data.base)} comptes)`
              : `${data.followed} comptes suivis sur ${int(data.base)}`
            : undefined
        }
      />
      <div className="flex flex-wrap items-center gap-3 border-y border-border bg-card px-5 py-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filtrer : nom, domaine, ville, contact, étiquette"
          aria-label="Filtrer les comptes"
          className="h-7 w-72 rounded border border-border px-2 text-[12.5px]"
        />
        <Select
          label="Plan"
          value={plan}
          onChange={setPlan}
          options={[
            ['', 'tous'],
            ['enterprise', 'Enterprise'],
            ['business', 'Business'],
            ['pro', 'Pro'],
            ['free', 'Free'],
          ]}
        />
        <Select
          label="Suivi"
          value={followUp}
          onChange={setFollowUp}
          options={[
            ['', 'tous'],
            ['am', 'AM'],
            ['self_serve', 'Self-serve'],
          ]}
        />
        <Select
          label="Santé"
          value={health}
          onChange={setHealth}
          options={[
            ['', 'toutes'],
            ['risk', 'À risque'],
            ['watch', 'À surveiller'],
            ['good', 'Bon'],
            ['churned', 'Perdu'],
          ]}
        />
        <Select
          label="Tri"
          value={sort}
          onChange={setSort}
          options={[
            ['arr', 'ARR'],
            ['renewal', 'renouvellement'],
            ['health', 'santé'],
            ['name', 'nom'],
          ]}
        />
      </div>
      {!data ? (
        <Loading />
      ) : (
        <div className="bg-card">
          <Grid
            head={[
              'Compte',
              'Plan',
              'ARR',
              'Sièges',
              'Actifs 30 j',
              'Suivi',
              'Renouvellement',
              'Santé',
              'Étiquettes',
            ]}
          >
            {data.accounts.map((a) => (
              <tr
                key={a.id}
                className={cn(
                  'cursor-pointer hover:bg-ink-50',
                  a.status === 'deleted' && 'text-muted-foreground line-through',
                )}
                onClick={() => go(`/comptes/${a.id}`)}
              >
                <td>
                  <a
                    {...linkProps(go, `/comptes/${a.id}`)}
                    className="font-semibold text-foreground hover:underline"
                  >
                    {a.name}
                  </a>
                  <div className="text-[11.5px] text-muted-foreground">
                    {a.id} · {a.domain}
                  </div>
                </td>
                <td>
                  <PlanBadge plan={a.plan} />
                </td>
                <td className="text-right tabular-nums">{eur(a.arrEUR)}</td>
                <td className="text-right tabular-nums">{int(a.seats)}</td>
                <td className="text-right tabular-nums">{int(a.activeUsers30d)}</td>
                <td>
                  {a.followUp === 'am' ? (
                    (a.accountManager?.name ?? 'AM')
                  ) : (
                    <span className="text-muted-foreground">self-serve</span>
                  )}
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {day(a.renewalDate)}
                  {a.renewalInDays >= 0 && a.renewalInDays <= 90 ? (
                    <span className="ml-1 text-warning-ink">({a.renewalInDays} j)</span>
                  ) : null}
                </td>
                <td>
                  <Badge tone={HEALTH[a.health.label]?.tone ?? 'neutral'} size="sm">
                    {a.health.score} · {HEALTH[a.health.label]?.label}
                  </Badge>
                </td>
                <td className="max-w-[220px] truncate text-[11.5px] text-muted-foreground">
                  {a.tags.join(', ')}
                </td>
              </tr>
            ))}
          </Grid>
        </div>
      )}
    </div>
  );
}
