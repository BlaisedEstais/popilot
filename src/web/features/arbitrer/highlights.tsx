/**
 * « Ce qui change une décision » : the changes since a photo that matter (the cycle that crosses
 * a ceiling, a move in the top of the ranking, an account that threatens to leave, a blocked sale,
 * a new need), each with its cause and the feedbacks that prove it, one click away. Computed by
 * code (`src/core/scoring/highlights.ts`), the same on the courrier card, « Ce qui a bougé » and
 * the brief. The rest of the moves is folded by the screens that show them.
 */

import type { RankChange } from '@popilot/core/prioritization.ts';
import { ordinal } from '@popilot/core/scoring/format.ts';
import type { DecisionHighlight } from '@popilot/core/scoring/highlights.ts';
import {
  ArrowUpDown,
  Gauge,
  HandCoins,
  Layers,
  type LucideIcon,
  Plus,
  UserRoundX,
} from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { links } from '../../app/navigation.ts';

const KIND: Record<DecisionHighlight['kind'], { icon: LucideIcon; style: string; label: string }> =
  {
    capacity: { icon: Gauge, style: 'text-destructive bg-destructive/10', label: 'capacité' },
    rank: { icon: ArrowUpDown, style: 'text-primary bg-primary/10', label: 'classement' },
    churn: { icon: UserRoundX, style: 'text-destructive bg-destructive/10', label: 'départ' },
    sales: { icon: HandCoins, style: 'text-amber-700 bg-amber-500/10', label: 'vente' },
    moscow: { icon: Layers, style: 'text-primary bg-primary/10', label: 'MoSCoW' },
    new: { icon: Plus, style: 'text-primary bg-primary/10', label: 'nouveau' },
  };

type Vue = Parameters<typeof links.item>[1];

/** Where a highlight leads: the capacity tab for the cycle, else its first item. */
function hrefOf(h: DecisionHighlight, vue: Vue): string | null {
  if (h.kind === 'capacity') return '/priorisation?vue=moscow';
  const first = h.itemIds[0];
  return first ? links.item(first, vue) : null;
}

/** The list of highlights (nothing when there is none). */
export function HighlightList({
  highlights,
  vue,
  dense = false,
}: {
  highlights: readonly DecisionHighlight[];
  /** Tab of « Priorisation » an item opens in (kept when the list is in that page). */
  vue?: Vue;
  /** Smaller, for a side card. */
  dense?: boolean;
}) {
  if (highlights.length === 0) return null;
  return (
    <ul className={cn(dense ? 'space-y-2' : 'space-y-2.5')} data-testid="highlights">
      {highlights.map((h) => {
        const { icon: Icon, style, label } = KIND[h.kind];
        const href = hrefOf(h, vue);
        return (
          <li key={`${h.kind}-${h.title}`} className="flex items-start gap-2.5">
            <span
              className={cn(
                'mt-0.5 flex shrink-0 items-center justify-center rounded-full',
                dense ? 'size-5' : 'size-6',
                style,
              )}
              role="img"
              aria-label={label}
            >
              <Icon className={dense ? 'size-3' : 'size-3.5'} aria-hidden />
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className={cn('leading-snug font-medium', dense ? 'text-[0.8rem]' : 'text-sm')}>
                {href ? (
                  <Link to={href} className="hover:underline">
                    {h.title}
                  </Link>
                ) : (
                  h.title
                )}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {/* In a side card, the title and its proof; the cause is one click away. */}
                {dense ? null : h.cause}
                {h.feedbackIds.length > 0 ? (
                  <span
                    className={cn('inline-flex flex-wrap gap-1 align-middle', dense ? '' : 'ml-1')}
                  >
                    {h.feedbackIds.slice(0, 3).map((id) => (
                      <Link
                        key={id}
                        to={links.feedback(id)}
                        className="rounded border px-1 font-mono text-[0.68rem] text-primary hover:bg-primary/10"
                        data-testid="highlight-proof"
                      >
                        {id}
                      </Link>
                    ))}
                  </span>
                ) : null}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The reclassements without any change of their own inputs: the item that passed each one, or,
 * for the swaps due to the scale of the weighted score, the reason once.
 */
export function Reranked({ moves }: { moves: readonly RankChange[] }) {
  const scale = moves.filter((m) => m.causes.some((c) => c.kind === 'scale'));
  const passed = moves.filter((m) => !scale.includes(m));
  const where = (m: RankChange) =>
    `${m.fromRank === null ? '—' : ordinal(m.fromRank)} → ${m.toRank === null ? '—' : ordinal(m.toRank)}`;
  const reason = scale[0]?.causes
    .find((c) => c.kind === 'scale')
    ?.text.replace(/^aucune de ses entrées n’a changé : /, '');
  return (
    <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
      {passed.length > 0 ? (
        <ul className="space-y-1">
          {passed.map((m) => (
            <li key={m.itemId}>
              <span className="text-foreground">« {m.title} »</span> {where(m)} :{' '}
              {m.causes.map((c) => c.text).join(' ; ')}.
            </li>
          ))}
        </ul>
      ) : null}
      {scale.length > 0 ? (
        <p>
          {scale.map((m) => `« ${m.title} » ${where(m)}`).join(', ')}. Le score pondéré se lit par
          rapport au maximum de la liste : {reason ?? 'les items voisins ont bougé'}.
        </p>
      ) : null}
    </div>
  );
}
