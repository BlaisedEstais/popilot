/** A simple retention: each feature's active accounts week after week, as an index of its first week. */
import { Card, cn, PageHeader, Skeleton } from '@popilot/ui';
import { useApi } from '../lib/api.ts';
import { week } from '../lib/format.ts';
import type { Retention } from '../lib/types.ts';

function tone(v: number | null): string {
  if (v === null) return 'bg-ink-50 text-muted-foreground';
  if (v >= 110) return 'bg-emerald-100 text-emerald-800';
  if (v >= 97) return 'bg-pilot-50 text-ink-800';
  if (v >= 90) return 'bg-amber-100 text-amber-900';
  return 'bg-rose-100 text-rose-800';
}

export function RetentionPage() {
  const { data } = useApi<Retention>('retention');
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader eyebrow="Fidélité par fonction" title="Rétention" description={data?.note} />
      <div className="px-8 pb-16">
        {!data ? (
          <Skeleton className="h-96" />
        ) : (
          <Card className="overflow-x-auto p-1">
            <table className="w-full border-separate border-spacing-1 text-[12.5px]">
              <thead>
                <tr className="text-[11px] text-muted-foreground">
                  <th className="px-2 text-left font-semibold">Fonction</th>
                  {data.weeks.map((w) => (
                    <th key={w.week} className="px-1 font-semibold whitespace-nowrap">
                      {week(w.week)}
                      {w.partial ? '*' : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.features.map((f) => (
                  <tr key={f.key}>
                    <td className="px-2 font-medium whitespace-nowrap">{f.label}</td>
                    {f.index.map((c, i) => (
                      <td
                        key={c.week}
                        className={cn(
                          'h-8 min-w-12 rounded-md text-center tabular-nums',
                          tone(c.value),
                          i === f.index.length - 1 && 'opacity-60',
                        )}
                      >
                        {c.value ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        <p className="mt-3 text-[12px] text-muted-foreground">
          * semaine partielle. Ce n’est pas une rétention par cohorte : elle montre quelles
          fonctions gardent leurs comptes, et quand elles les perdent.
        </p>
      </div>
    </div>
  );
}
