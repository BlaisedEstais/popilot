/**
 * The arbitration of the Must when they pass their ceiling (`src/core/scoring/arbitrage.ts`):
 * every Must with what taking it out of the cycle would cost and the weights under which it is
 * the last one. The brief shows it under its decision; « MoSCoW et capacité » adds, on each line,
 * the button that moves it to Should (the PO decides, a note is kept with the correction).
 */

import { shortName } from '@popilot/core/brief/format.ts';
import type { MustArbitrage, MustOption } from '@popilot/core/scoring/arbitrage.ts';
import { dec1, euros, ordinal, plural, pluralDec1 } from '@popilot/core/scoring/format.ts';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { links } from '../../app/navigation.ts';

/** What taking one Must out would cost, in a few words. */
export function optionCost(o: MustOption): string {
  const parts = [`${plural(o.accounts, 'compte')}, ${euros(o.arrEUR)} d’ARR`];
  if (o.potentialArrEUR > 0)
    parts.push(`${euros(o.potentialArrEUR)} potentiels (${plural(o.prospects, 'prospect')})`);
  if (o.churn.length > 0)
    parts.push(`${o.churn.join(' et ')} ${o.churn.length > 1 ? 'menacent' : 'menace'} de partir`);
  if (o.objective) parts.push(`${o.objective.id} ${o.objective.score}/3`);
  return parts.join(' ; ');
}

/** The Must, what each costs, and under which weights it is the last one. */
export function ArbitrageList({
  arbitrage,
  dense = false,
  action,
}: {
  arbitrage: MustArbitrage;
  /** Smaller, for the side card of the brief. */
  dense?: boolean;
  /** A control at the end of each line (« Repasser en Should »). */
  action?: (option: MustOption) => ReactNode;
}) {
  const alone = arbitrage.options.length > 0 && arbitrage.options.every((o) => o.enough);
  const enough = alone
    ? `Sortir un seul des ${arbitrage.options.length} Must suffit`
    : `Il faut sortir au moins ${pluralDec1(arbitrage.overflow, 'point')} de Must`;
  const weights = arbitrage.weightsLabel ? `« ${arbitrage.weightsLabel} »` : 'actuels';
  return (
    <div className="space-y-1.5" data-testid="must-arbitrage">
      <p className={cn('text-muted-foreground', dense ? 'text-xs' : 'text-sm')}>
        {dense
          ? `Ce que chacun coûte, dans l’ordre des poids ${weights} :`
          : `Must : ${dec1(arbitrage.mustPoints)} / ${dec1(arbitrage.ceiling)} points. ${enough} : voici ce que chacun coûte, dans l’ordre des poids ${weights}.`}
      </p>
      <ul className="divide-y rounded-lg border bg-background">
        {arbitrage.options.map((o) => (
          <li
            key={o.itemId}
            className={cn('space-y-0.5', dense ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm')}
          >
            <div className="flex items-baseline justify-between gap-2">
              <Link to={links.item(o.itemId)} className="font-medium hover:underline">
                <span className="text-muted-foreground tabular-nums">{ordinal(o.rank)}</span>{' '}
                {shortName(o.title)}
              </Link>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {plural(o.points, 'point')}
              </span>
            </div>
            <p className={cn('text-muted-foreground', dense ? '' : 'text-xs')}>{optionCost(o)}</p>
            {o.lastUnder.length > 0 ? (
              <p className={cn('text-amber-700 dark:text-amber-400', dense ? '' : 'text-xs')}>
                Dernier Must avec les poids {o.lastUnder.map((l) => `« ${l} »`).join(', ')}
              </p>
            ) : null}
            {action ? <div className="pt-1">{action(o)}</div> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
