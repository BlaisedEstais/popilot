/** Small pieces shared by the tables and the detail panel. */

import type { InputOrigin, Moscow, PriorityItem } from '@popilot/core/prioritization.ts';
import { MOSCOW_LABEL } from '@popilot/core/scoring/format.ts';
import { ArrowDown, ArrowUp, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { MOSCOW_STYLE, ORIGIN_LABEL } from './labels.ts';

/** The MoSCoW badge, « à classer » when there is none yet. */
export function MoscowBadge({
  category,
  origin,
}: {
  category: Moscow | null;
  origin?: InputOrigin;
}) {
  if (category === null)
    return (
      <Badge variant="outline" className="text-muted-foreground">
        à classer
      </Badge>
    );
  return (
    <Badge variant="outline" className={cn('gap-1', MOSCOW_STYLE[category])}>
      {MOSCOW_LABEL[category]}
      {origin === 'model' ? (
        <>
          <Sparkles aria-hidden />
          <span className="sr-only">(proposé par l’IA)</span>
        </>
      ) : null}
      {origin === 'po' ? (
        <span role="img" aria-label="corrigé par le PO">
          ✎
        </span>
      ) : null}
    </Badge>
  );
}

/** A mark next to a value proposed by the model (AI Act, art. 50: generated content is shown as such). */
export function AiMark({ origin }: { origin: InputOrigin }) {
  if (origin === 'model')
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span role="img" aria-label="proposé par l’IA" className="inline-flex">
            <Sparkles className="inline size-3 text-primary" aria-hidden />
          </span>
        </TooltipTrigger>
        <TooltipContent>Proposé par l’IA (Claude), à valider.</TooltipContent>
      </Tooltip>
    );
  if (origin === 'po')
    return (
      <span role="img" className="text-xs text-primary" aria-label="corrigé par le PO">
        ✎
      </span>
    );
  return null;
}

/** « Calculé », « Proposé par l’IA »… */
export function OriginBadge({ origin, detail }: { origin: InputOrigin; detail?: string | null }) {
  const variant = origin === 'pending' ? 'outline' : origin === 'model' ? 'secondary' : 'outline';
  return (
    <Badge
      variant={variant}
      className={cn(
        origin === 'model' && 'text-primary',
        origin === 'po' && 'border-primary/40 text-primary',
      )}
    >
      {origin === 'model' ? <Sparkles aria-hidden /> : null}
      {ORIGIN_LABEL[origin]}
      {detail ? ` · ${detail}` : ''}
    </Badge>
  );
}

/** The trend, when it says something. */
export function TrendBadge({ item }: { item: PriorityItem }) {
  if (item.facts.trend === 'emerging')
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="destructive" className="gap-1">
            <TrendingUp aria-hidden />
            émergent
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-72">{item.facts.trendExplanation}</TooltipContent>
      </Tooltip>
    );
  if (item.facts.trend === 'declining')
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1 text-muted-foreground">
            <TrendingDown aria-hidden />
            en baisse
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-72">{item.facts.trendExplanation}</TooltipContent>
      </Tooltip>
    );
  return null;
}

/** Title of an item and what it is, in one cell. */
export function ItemCell({ item }: { item: PriorityItem }) {
  const need = item.needs[0];
  const sub: ReactNode[] = [];
  sub.push(item.backlogId ? `${item.backlogId}` : 'Nouveau besoin');
  if (item.kind === 'backlog' && need && need.label !== item.title)
    sub.push(`besoin : ${need.label}`);
  if (item.kind === 'backlog' && item.needs.length === 0) sub.push('sans demande client');
  return (
    <div className="min-w-0 space-y-0.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium leading-snug">{item.title}</span>
        <TrendBadge item={item} />
        {item.proposal === null ? (
          <Badge variant="outline" className="text-muted-foreground">
            à scorer
          </Badge>
        ) : item.proposal.newEvidenceIds.length > 0 ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="outline" className="border-amber-500/40 text-amber-700">
                +{item.proposal.newEvidenceIds.length} retour
                {item.proposal.newEvidenceIds.length > 1 ? 's' : ''}
              </Badge>
            </TooltipTrigger>
            <TooltipContent>
              Arrivé{item.proposal.newEvidenceIds.length > 1 ? 's' : ''} après la proposition de
              l’IA : les chiffres sont à jour, la justification pourrait l’être aussi (« Rescorer
              »).
            </TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      <div className="truncate text-xs text-muted-foreground">{sub.join(' · ')}</div>
    </div>
  );
}

/** ▲ 2 / ▼ 3 next to a rank that just moved. */
export function RankDelta({ from, to }: { from: number | undefined; to: number | undefined }) {
  if (from === undefined || to === undefined || from === to)
    return <span className="inline-block w-7" />;
  const up = to < from;
  return (
    <span
      className={cn(
        'inline-flex w-7 items-center text-xs font-medium tabular-nums transition-opacity',
        up ? 'text-emerald-600' : 'text-destructive',
      )}
      role="img"
      aria-label={up ? `monte de ${from - to}` : `descend de ${to - from}`}
    >
      {up ? (
        <ArrowUp className="size-3" aria-hidden />
      ) : (
        <ArrowDown className="size-3" aria-hidden />
      )}
      {Math.abs(from - to)}
    </span>
  );
}
