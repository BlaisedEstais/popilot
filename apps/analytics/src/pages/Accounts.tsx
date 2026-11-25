/** One account's usage by feature over 30 days, next to the whole base. */
import {
  Card,
  CardContent,
  CardHeader,
  NotFound,
  PageHeader,
  PlanBadge,
  ShellLink,
  Skeleton,
} from '@popilot/ui';
import { useApi } from '../lib/api.ts';
import { int } from '../lib/format.ts';
import type { AccountUsage } from '../lib/types.ts';

export function AccountsPage({ path, go }: { path: string; go: (p: string) => void }) {
  const id = /^\/jalon\/comptes\/([^/?#]+)/.exec(path)?.[1] ?? 'ACC-001';
  const { data: list } = useApi<{
    accounts: { id: string; name: string; plan: string; activeUsers30d: number }[];
  }>('accounts');
  const { data, error } = useApi<AccountUsage>(`accounts/${encodeURIComponent(id)}/usage`);
  if (error)
    return (
      <NotFound
        title={`Compte ${id} introuvable`}
        description={error}
        homeLabel="Revenir aux comptes"
        onHome={() => go('/jalon/comptes')}
      />
    );
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Usage d’un compte"
        title={data?.name ?? 'Comptes'}
        description={
          data
            ? `${int(data.activeUsers30d)} utilisateurs actifs sur ${int(data.seats)} sièges · ${data.period}`
            : undefined
        }
        actions={
          <div className="flex items-center gap-3">
            <ShellLink url={`admin.jalon.app/comptes/${id}`} showTool className="text-[12.5px]">
              Fiche dans le Back-office
            </ShellLink>
            <select
              aria-label="Compte"
              value={id}
              onChange={(e) => go(`/jalon/comptes/${e.target.value}`)}
              className="h-9 max-w-[280px] rounded-lg border border-border bg-card px-2 text-[13px]"
            >
              {list?.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        }
      />
      <div className="px-8 pb-16">
        {!data ? (
          <Skeleton className="h-96" />
        ) : (
          <Card>
            <CardHeader
              title="Part des utilisateurs actifs qui ont utilisé chaque fonction"
              description="Barre : ce compte · trait : toute la base (pondérée par utilisateurs actifs)"
              actions={<PlanBadge plan={data.plan} size="md" />}
            />
            <CardContent className="space-y-2 pb-5">
              {data.features.map((f) => (
                <div
                  key={f.key}
                  className="grid grid-cols-[180px_1fr_120px] items-center gap-3 text-[13px]"
                >
                  <span className={f.available ? '' : 'text-muted-foreground'}>{f.label}</span>
                  <span className="relative h-5 rounded-md bg-ink-100">
                    {f.pct !== null ? (
                      <span
                        className="absolute inset-y-0 left-0 rounded-md bg-pilot-400"
                        style={{ width: `${f.pct}%` }}
                      />
                    ) : null}
                    {f.basePct !== null ? (
                      <span
                        className="absolute -inset-y-0.5 w-[2px] bg-ink-800"
                        style={{ left: `${f.basePct}%` }}
                        title={`Base : ${f.basePct} %`}
                      />
                    ) : null}
                  </span>
                  <span className="text-right text-muted-foreground tabular-nums">
                    {f.pct === null ? 'non mesuré' : `${f.pct} %`}
                    {f.basePct !== null ? ` · base ${f.basePct} %` : ''}
                    {f.available ? '' : ' · hors plan'}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
