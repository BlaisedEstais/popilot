/**
 * MoSCoW: the capacity bar of the cycle (DSDM ceilings), the alerts, and the four columns. When
 * the Must pass their ceiling, the arbitration replaces the single candidate of the check: every
 * Must, what taking it out would cost, the weights under which it is the last one, and a button
 * on each line to move it to Should (the PO decides; a note is kept with the correction).
 */

import { MOSCOW, type Moscow } from '@popilot/core/prioritization.ts';
import { type MustOption, mustArbitrage } from '@popilot/core/scoring/arbitrage.ts';
import {
  dec1,
  MOSCOW_LABEL,
  ordinal,
  percent,
  plural,
  pluralDec1,
} from '@popilot/core/scoring/format.ts';
import type { CapacityAlert } from '@popilot/core/scoring/moscow.ts';
import { AlertTriangle, CheckCircle2, Info, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { prioritizationApi } from './api.ts';
import { ArbitrageList } from './arbitrage.tsx';
import { useReplaceItem } from './hooks.ts';
import { MOSCOW_COLOR } from './labels.ts';
import type { Board } from './use-board.ts';

const ICON = { error: AlertTriangle, warning: AlertTriangle, info: Info } as const;

function AlertLine({ alert }: { alert: CapacityAlert }) {
  const Icon =
    alert.level === 'info' && !alert.text.includes('déborde') ? CheckCircle2 : ICON[alert.level];
  return (
    <div
      className={cn(
        'flex gap-2 rounded-lg border p-3 text-sm',
        alert.level === 'error' && 'border-destructive/30 bg-destructive/5',
        alert.level === 'warning' && 'border-amber-500/30 bg-amber-500/5',
        alert.level === 'info' && 'border-border bg-muted/30',
      )}
      role={alert.level === 'error' ? 'alert' : undefined}
    >
      <Icon
        className={cn(
          'mt-0.5 size-4 shrink-0',
          alert.level === 'error'
            ? 'text-destructive'
            : alert.level === 'warning'
              ? 'text-amber-600'
              : 'text-muted-foreground',
        )}
        aria-hidden
      />
      <p>{alert.text}</p>
    </div>
  );
}

/** The bar of the cycle: Must, Should, Could against the capacity, with the DSDM ceilings. */
export function CapacityBar({ board }: { board: Board }) {
  const c = board.capacity;
  const total = c.points.must + c.points.should + c.points.could;
  const scale = Math.max(c.capacityPoints, total) * 1.02;
  const pct = (p: number) => `${(p / scale) * 100}%`;
  // The labels of the ceilings, one line lower when two of them would overlap (a cycle asked for
  // far beyond its capacity squeezes the three marks together).
  const labels: Array<{ points: number; text: string; row: number }> = [];
  for (const [points, text] of [
    [c.ceilings.must, `Must ≤ 60 % (${dec1(c.ceilings.must)})`],
    [c.ceilings.mustShould, `≤ 80 % (${dec1(c.ceilings.mustShould)})`],
    [c.capacityPoints, `capacité ${c.capacityPoints}`],
  ] as Array<[number, string]>) {
    const before = labels.at(-1);
    const close = before !== undefined && ((points - before.points) / scale) * 100 < 14;
    labels.push({ points, text, row: close ? before.row + 1 : 0 });
  }
  const segments: Array<[Moscow, number]> = [
    ['must', c.points.must],
    ['should', c.points.should],
    ['could', c.points.could],
  ];
  return (
    <div className="space-y-2">
      <div
        className="relative h-9 overflow-hidden rounded-lg bg-muted"
        role="img"
        aria-label={`Must ${pluralDec1(c.points.must, 'point')}, Should ${dec1(c.points.should)}, Could ${dec1(c.points.could)}, pour une capacité de ${plural(c.capacityPoints, 'point')}`}
      >
        <div className="absolute inset-y-0 left-0 flex" style={{ width: pct(total) }}>
          {segments.map(([m, p]) =>
            p > 0 ? (
              <div
                key={m}
                className="flex h-full items-center justify-center overflow-hidden text-xs font-medium text-white"
                style={{ width: `${(p / total) * 100}%`, background: MOSCOW_COLOR[m] }}
                title={`${MOSCOW_LABEL[m]} : ${plural(p, 'point')}`}
              >
                {p / scale > 0.08 ? `${MOSCOW_LABEL[m]} ${dec1(p)}` : ''}
              </div>
            ) : null,
          )}
        </div>
        {total > c.capacityPoints ? (
          <div
            className="absolute inset-y-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(255,255,255,0.45)_4px,rgba(255,255,255,0.45)_8px)]"
            style={{ left: pct(c.capacityPoints), width: pct(total - c.capacityPoints) }}
            aria-hidden
          />
        ) : null}
        {[
          [c.ceilings.must, '60 %'],
          [c.ceilings.mustShould, '80 %'],
          [c.capacityPoints, '100 %'],
        ].map(([p, label]) => (
          <div
            key={label}
            className="absolute inset-y-0 border-l-2 border-dashed border-foreground/60"
            style={{ left: pct(p as number) }}
            aria-hidden
          />
        ))}
      </div>
      <div
        className="relative text-[11px] text-muted-foreground"
        style={{ height: `${(Math.max(...labels.map((l) => l.row)) + 1) * 1}rem` }}
        aria-hidden
      >
        {labels.map((l) => (
          <span
            key={l.text}
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: pct(l.points), top: `${l.row}rem` }}
          >
            {l.text}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Moves one Must to Should, chosen by the PO in the arbitration (a note is kept). */
function DemoteButton({ option }: { option: MustOption }) {
  const replace = useReplaceItem();
  const [busy, setBusy] = useState(false);
  const apply = async () => {
    setBusy(true);
    try {
      const item = await prioritizationApi.override(option.itemId, {
        input: 'moscow',
        objectiveId: null,
        value: 'should',
        note: 'Repassé en Should pour respecter le plafond DSDM de 60 % de Must : choisi par le PO parmi les Must de l’arbitrage du contrôle de capacité.',
      });
      replace(item);
      toast.success(`« ${option.title} » repassé en Should.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'La correction n’a pas pu être enregistrée.',
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size="xs" variant="outline" onClick={() => void apply()} disabled={busy}>
      <Wand2 aria-hidden />
      Repasser en Should
    </Button>
  );
}

/** The MoSCoW tab. */
export function MoscowView({ board, onOpen }: { board: Board; onOpen: (id: string) => void }) {
  const c = board.capacity;
  const arbitrage = useMemo(
    () =>
      mustArbitrage(
        board.view.items,
        { weights: board.weights, objectiveFocus: board.focus, team: board.team },
        board.view.objectives.map((o) => o.id),
      ),
    [board.view.items, board.weights, board.focus, board.team, board.view.objectives],
  );
  const byCategory = (m: Moscow | null) =>
    board.rankings.moscow.order.map((id) => board.item(id)).filter((i) => i && i.row.moscow === m);
  const slot = new Map(c.slots.map((s) => [s.itemId, s]));
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Capacité du cycle</CardTitle>
          <CardDescription>
            {board.view.team.cycleLabel} : {plural(c.capacityPoints, 'point')}. Must{' '}
            {percent(c.shares.must)}, Must + Should {percent(c.shares.mustShould)}, avec les Could{' '}
            {percent(c.shares.planned)}. Plafonds DSDM : les Must prennent au plus 60 % de l’effort
            du cycle, et environ 20 % restent en Could, la marge qui absorbe les imprévus.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <CapacityBar board={board} />
          <div className="space-y-2">
            {c.alerts
              // With the arbitration, its list replaces the single candidate of the Must alert.
              .filter((a) => !(arbitrage && a.text.startsWith('Must :')))
              .map((a) => (
                <AlertLine key={a.text} alert={a} />
              ))}
          </div>
          {arbitrage ? (
            <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <p className="text-sm font-medium">
                Les Must dépassent leur plafond : quel Must sortir du cycle ?
              </p>
              <ArbitrageList arbitrage={arbitrage} action={(o) => <DemoteButton option={o} />} />
              <p className="text-xs text-muted-foreground">
                DSDM plafonne les Must à 60 % du cycle : au-delà, le risque de ne pas tous les
                livrer augmente. Le Must le moins bien classé dépend des poids : c’est au PO de
                trancher.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {MOSCOW.map((m) => {
          const items = byCategory(m);
          return (
            <Card
              key={m}
              size="sm"
              className="border-t-4"
              style={{ borderTopColor: MOSCOW_COLOR[m] }}
            >
              <CardHeader>
                <CardTitle className="flex items-baseline justify-between">
                  <span>{MOSCOW_LABEL[m]}</span>
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">
                    {m === 'wont'
                      ? `${items.length} item${items.length > 1 ? 's' : ''}`
                      : plural(c.points[m], 'point')}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {items.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucun item.</p>
                ) : null}
                {items.map((item) =>
                  item ? (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => onOpen(item.id)}
                      className="flex w-full items-start justify-between gap-2 rounded-md border bg-card px-2.5 py-2 text-left text-sm hover:bg-muted/50"
                    >
                      <span className="min-w-0">
                        <span className="line-clamp-2 font-medium leading-snug">{item.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {item.moscow.origin === 'po'
                            ? 'corrigé par le PO · '
                            : item.moscow.origin === 'model'
                              ? 'proposé par l’IA · '
                              : ''}
                          {ordinal(board.rankings.rice.rank.get(item.id) ?? 0)} en RICE
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-xs tabular-nums">
                        {item.row.effortPoints === null
                          ? 'à estimer'
                          : plural(item.row.effortPoints, 'pt', 'pts')}
                        {slot.get(item.id)?.fits === false ? (
                          <span className="block text-destructive">hors cycle</span>
                        ) : null}
                      </span>
                    </button>
                  ) : null,
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      {c.unclassified.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          À classer ({c.unclassified.length}) :{' '}
          {c.unclassified.map((id) => board.item(id)?.title ?? id).join(', ')}. Le modèle propose
          une catégorie à la demande (« Tout scorer »).
        </p>
      ) : null}
    </div>
  );
}
