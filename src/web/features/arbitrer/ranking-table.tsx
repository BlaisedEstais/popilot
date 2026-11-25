/** The ranked tables: weighted score (with the share of each criterion) and RICE (with its inputs). */

import { CRITERIA, type PriorityItem } from '@popilot/core/prioritization.ts';
import { dec1, IMPACT_LABEL, ordinal, percent, plural } from '@popilot/core/scoring/format.ts';
import { riceFormula } from '@popilot/core/scoring/rice.ts';
import { CRITERION_LABEL } from '@popilot/core/scoring/weighted.ts';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { AiMark, ItemCell, MoscowBadge, RankDelta } from './bits.tsx';
import { useFlip } from './flip.ts';
import { CRITERION_COLOR, eur, keur, on100 } from './labels.ts';
import type { Board } from './use-board.ts';

/** Row of a ranked table: clickable, focusable, opens the detail. */
function Row({
  item,
  onOpen,
  innerRef,
  children,
}: {
  item: PriorityItem;
  onOpen: (id: string) => void;
  innerRef: (node: HTMLTableRowElement | null) => void;
  children: React.ReactNode;
}) {
  return (
    <tr
      ref={innerRef}
      tabIndex={0}
      onClick={() => onOpen(item.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(item.id);
        }
      }}
      className="cursor-pointer border-b bg-card transition-colors last:border-0 hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none"
      aria-label={`Ouvrir le détail : ${item.title}`}
      data-testid={`row-${item.id}`}
    >
      {children}
    </tr>
  );
}

const th =
  'h-9 px-2 text-left align-middle text-xs font-medium text-muted-foreground whitespace-nowrap';
const td = 'px-2 py-2.5 align-middle';

/** The weighted score, with a bar made of the contribution of each criterion. */
function ScoreBar({ item, board }: { item: PriorityItem; board: Board }) {
  const ws = board.rankings.weightedScores.get(item.id);
  if (!ws || ws.score === null) return <span className="text-muted-foreground">—</span>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex min-w-28 items-center gap-2">
          <span className="w-7 text-right font-semibold tabular-nums">{on100(ws.score)}</span>
          <div
            className={cn(
              'flex h-2 flex-1 overflow-hidden rounded-full bg-muted',
              ws.partial && 'outline-1 outline-dashed outline-muted-foreground/50',
            )}
            aria-hidden
          >
            {CRITERIA.map((c) =>
              ws.criteria[c].contribution ? (
                <div
                  key={c}
                  style={{
                    width: `${(ws.criteria[c].contribution ?? 0) * 100}%`,
                    background: CRITERION_COLOR[c],
                  }}
                />
              ) : null,
            )}
          </div>
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-72 flex-col items-start gap-0.5">
        <div className="font-medium">
          Score {on100(ws.score)} / 100{ws.partial ? ' (partiel)' : ''}
        </div>
        {CRITERIA.filter((c) => ws.criteria[c].weight > 0).map((c) => (
          <div key={c}>
            {CRITERION_LABEL[c]} :{' '}
            {ws.criteria[c].value === null
              ? 'inconnu, écarté'
              : `${dec1(ws.criteria[c].value ?? 0)} → ${plural(Math.round((ws.criteria[c].contribution ?? 0) * 100), 'pt')}`}
          </div>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}

/** Ranking by weighted score. */
export function WeightedTable({ board, onOpen }: { board: Board; onOpen: (id: string) => void }) {
  const order = board.rankings.weighted.order;
  const flip = useFlip<HTMLTableRowElement>(order);
  return (
    <div className="relative overflow-x-auto rounded-xl ring-1 ring-foreground/10">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40">
          <tr>
            <th className={cn(th, 'w-14')}>Rang</th>
            <th className={th}>Item</th>
            <th className={th}>Score pondéré</th>
            <th className={th}>MoSCoW</th>
            <th className={cn(th, 'text-right')}>RICE</th>
            <th className={cn(th, 'text-right')}>Comptes · ARR</th>
          </tr>
        </thead>
        <tbody>
          {order.map((id) => {
            const item = board.item(id);
            if (!item) return null;
            const rank = board.rankings.weighted.rank.get(id);
            const rice = board.rankings.riceScores.get(id) ?? null;
            const value = item.facts.arrEUR + item.facts.potentialArrEUR;
            return (
              <Row key={id} item={item} onOpen={onOpen} innerRef={flip(id)}>
                <td className={cn(td, 'whitespace-nowrap')}>
                  <span className="inline-block w-5 text-right font-semibold tabular-nums">
                    {rank}
                  </span>
                  <RankDelta from={board.previous?.get(id)} to={rank} />
                </td>
                <td className={cn(td, 'max-w-72')}>
                  <ItemCell item={item} />
                </td>
                <td className={td}>
                  <ScoreBar item={item} board={board} />
                </td>
                <td className={td}>
                  <MoscowBadge category={item.moscow.category} origin={item.moscow.origin} />
                </td>
                <td className={cn(td, 'text-right tabular-nums whitespace-nowrap')}>
                  {rice === null ? <span className="text-muted-foreground">—</span> : dec1(rice)}
                  <div className="text-xs text-muted-foreground">
                    {ordinal(board.rankings.rice.rank.get(id) ?? 0)}
                  </div>
                </td>
                <td className={cn(td, 'text-right tabular-nums whitespace-nowrap')}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>
                        {plural(item.row.reach, 'compte')}
                        <span className="block text-xs text-muted-foreground">{keur(value)}</span>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {eur(item.facts.arrEUR)} d’ARR des comptes concernés
                      {item.facts.potentialArrEUR > 0
                        ? ` + ${eur(item.facts.potentialArrEUR)} d’ARR potentiel (prospects)`
                        : ''}
                    </TooltipContent>
                  </Tooltip>
                </td>
              </Row>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Ranking by RICE, with its four inputs and where they come from. */
export function RiceTable({ board, onOpen }: { board: Board; onOpen: (id: string) => void }) {
  const order = board.rankings.rice.order;
  const flip = useFlip<HTMLTableRowElement>(order);
  return (
    <div className="relative overflow-x-auto rounded-xl ring-1 ring-foreground/10">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40">
          <tr>
            <th className={cn(th, 'w-12')}>Rang</th>
            <th className={th}>Item</th>
            <th className={cn(th, 'text-right')}>Portée</th>
            <th className={th}>Impact</th>
            <th className={cn(th, 'text-right')}>Confiance</th>
            <th className={cn(th, 'text-right')}>Effort</th>
            <th className={cn(th, 'text-right')}>RICE</th>
          </tr>
        </thead>
        <tbody>
          {order.map((id) => {
            const item = board.item(id);
            if (!item) return null;
            const rice = board.rankings.riceScores.get(id) ?? null;
            const { impact, effort, confidence, reach } = item.rice;
            return (
              <Row key={id} item={item} onOpen={onOpen} innerRef={flip(id)}>
                <td className={cn(td, 'font-semibold tabular-nums')}>
                  {board.rankings.rice.rank.get(id)}
                </td>
                <td className={cn(td, 'max-w-80')}>
                  <ItemCell item={item} />
                </td>
                <td className={cn(td, 'text-right tabular-nums whitespace-nowrap')}>
                  {plural(reach.value, 'compte')} <AiMark origin={reach.origin} />
                  <div className="text-xs text-muted-foreground">
                    {plural(item.rice.reachUsers, 'utilisateur')}
                  </div>
                </td>
                <td className={cn(td, 'whitespace-nowrap')}>
                  {impact.value === null ? (
                    <span className="text-muted-foreground">à proposer</span>
                  ) : (
                    <>
                      {String(impact.value).replace('.', ',')} · {IMPACT_LABEL[impact.value]}{' '}
                      <AiMark origin={impact.origin} />
                    </>
                  )}
                </td>
                <td className={cn(td, 'text-right tabular-nums')}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>
                        {percent(confidence.value)} <AiMark origin={confidence.origin} />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-72 flex-col items-start gap-0.5">
                      {item.confidenceRule.map((c) => (
                        <div key={c.criterion}>
                          {c.ok ? '✓' : '✗'} {c.detail}
                        </div>
                      ))}
                    </TooltipContent>
                  </Tooltip>
                </td>
                <td className={cn(td, 'text-right tabular-nums whitespace-nowrap')}>
                  {effort.value === null ? (
                    <span className="text-muted-foreground">à estimer</span>
                  ) : (
                    <>
                      {plural(effort.value, 'point')} <AiMark origin={effort.origin} />
                      <div className="text-xs text-muted-foreground">
                        {dec1(effort.weeks ?? 0)} sem. d’équipe
                      </div>
                    </>
                  )}
                </td>
                <td className={cn(td, 'text-right')}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="font-semibold tabular-nums">
                        {rice === null ? '—' : dec1(rice)}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-80">
                      {riceFormula(item.row, board.team)}
                    </TooltipContent>
                  </Tooltip>
                </td>
              </Row>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
