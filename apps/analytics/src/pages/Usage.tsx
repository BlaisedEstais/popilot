/** Usage by feature: the last complete week, the move against the four weeks before, the trend. */
import {
  Badge,
  Card,
  cn,
  PageHeader,
  Skeleton,
  Sparkline,
  Table,
  TableFrame,
  TBody,
  Td,
  THead,
  Th,
  Tr,
} from '@popilot/ui';
import { useApi } from '../lib/api.ts';
import { int, pct, week } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { Feature, Week } from '../lib/types.ts';

const PLAN_SHORT: Record<string, string> = { free: 'F', pro: 'P', business: 'B', enterprise: 'E' };

export function UsagePage({ go }: { go: (p: string) => void }) {
  const { data } = useApi<{ weeks: Week[]; features: Feature[] }>('features');
  const last = data?.features[0]?.week;
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Toute la base"
        title="Usage par fonction"
        description={
          last
            ? `Semaine du ${week(last)} (dernière complète), comparée à la moyenne des quatre semaines d’avant. Courbe : comptes actifs sur 11 semaines.`
            : undefined
        }
      />
      <div className="px-8 pb-16">
        {!data ? (
          <Skeleton className="h-96" />
        ) : (
          <TableFrame>
            <Table>
              <THead>
                <tr>
                  <Th>Fonction</Th>
                  <Th>Plans</Th>
                  <Th numeric>Comptes actifs</Th>
                  <Th numeric>Utilisateurs</Th>
                  <Th numeric>Événements</Th>
                  <Th numeric>Par utilisateur</Th>
                  <Th numeric>Variation</Th>
                  <Th>11 semaines</Th>
                </tr>
              </THead>
              <TBody>
                {data.features.map((f) => (
                  <Tr key={f.key}>
                    <Td className="min-w-[240px]">
                      <a
                        {...linkProps(go, `/jalon/usage/${f.key}`)}
                        className="font-semibold hover:underline"
                      >
                        {f.label}
                      </a>
                      <div className="text-[12px] text-muted-foreground">{f.keyEvent}</div>
                    </Td>
                    <Td>
                      <span className="inline-flex gap-0.5">
                        {(['free', 'pro', 'business', 'enterprise'] as const).map((p) => (
                          <span
                            key={p}
                            className={cn(
                              'inline-flex size-5 items-center justify-center rounded text-[10.5px] font-semibold',
                              f.plans.includes(p)
                                ? 'bg-ink-800 text-white'
                                : 'bg-ink-100 text-ink-300',
                            )}
                          >
                            {PLAN_SHORT[p]}
                          </span>
                        ))}
                      </span>
                    </Td>
                    <Td numeric className="font-semibold">
                      {int(f.activeAccounts)}
                    </Td>
                    <Td numeric>{int(f.activeUsers)}</Td>
                    <Td numeric>{int(f.events)}</Td>
                    <Td numeric>{f.eventsPerUser.toLocaleString('fr-FR')}</Td>
                    <Td numeric>
                      <Badge
                        tone={
                          f.changePct === null
                            ? 'neutral'
                            : f.changePct <= -8
                              ? 'danger'
                              : f.changePct >= 8
                                ? 'success'
                                : 'neutral'
                        }
                        size="sm"
                      >
                        {pct(f.changePct)}
                      </Badge>
                    </Td>
                    <Td className="w-[170px]">
                      <div className="w-[150px]">
                        <Sparkline
                          values={f.series.map((s) => s.activeAccounts)}
                          color="#d99400"
                          height={28}
                          label={`Comptes actifs de ${f.label}`}
                        />
                      </div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableFrame>
        )}
        <Card variant="muted" className="mt-4 p-4 text-[12.5px] text-muted-foreground">
          Un compte est actif sur une fonction s’il a produit son événement clé dans la semaine. La
          semaine du 23/11 n’est pas comparée : elle s’arrête le vendredi 27 à 9 h.
        </Card>
      </div>
    </div>
  );
}
