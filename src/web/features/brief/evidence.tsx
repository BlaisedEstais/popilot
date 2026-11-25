/**
 * The evidence of a point: a chip per feedback, need, item or story, each a link to its screen.
 * Over a feedback, the exact words of the customer (a substring of the feedback, from the data).
 */

import { CHANNEL_SHORT, cutAtWord, shortName } from '@popilot/core/brief/format.ts';
import { briefLinks } from '@popilot/core/brief/links.ts';
import type { BriefEvidenceCard, BriefFact, BriefView } from '@popilot/core/brief/schema.ts';
import { BookText, Lightbulb, ListOrdered, MessageSquare } from 'lucide-react';
import { Link } from 'react-router';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type Kind = 'feedback' | 'need' | 'item' | 'story';

/** What an id is, from the facts that cite it (a new need is both a need and an item: need). */
function kindOf(id: string, facts: readonly BriefFact[]): Kind {
  if (/^FB-/.test(id)) return 'feedback';
  if (/^US-/.test(id)) return 'story';
  if (facts.some((f) => f.evidence.needIds.includes(id))) return 'need';
  return 'item';
}

const ICON = { feedback: MessageSquare, need: Lightbulb, item: ListOrdered, story: BookText };
const WORD = { feedback: 'Retour', need: 'Besoin', item: 'Item', story: 'Story' };

function hrefOf(id: string, kind: Kind): string {
  switch (kind) {
    case 'feedback':
      return briefLinks.feedback(id).href;
    case 'need':
      return briefLinks.need(id).href;
    case 'story':
      return briefLinks.story(id).href;
    default:
      return briefLinks.item(id).href;
  }
}

/** One piece of evidence. */
export function EvidenceChip({
  id,
  facts,
  view,
}: {
  id: string;
  facts: readonly BriefFact[];
  view: Pick<BriefView, 'evidence' | 'names'>;
}) {
  const kind = kindOf(id, facts);
  const Icon = ICON[kind];
  const card: BriefEvidenceCard | undefined =
    kind === 'feedback' ? view.evidence.find((e) => e.feedbackId === id) : undefined;
  // Cut after a whole word, never in the middle of one.
  const label = card ? cutAtWord(card.orgLabel, 24) : shortName(view.names[id] ?? id, 24);
  const chip = (
    <Link
      to={hrefOf(id, kind)}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-md border bg-background px-1.5 py-0.5 text-xs',
        'text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground',
      )}
      data-testid="evidence-chip"
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className="font-mono text-[0.7rem]">{id}</span>
      <span>{label}</span>
    </Link>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>{chip}</TooltipTrigger>
      <TooltipContent className="max-w-sm flex-col items-start gap-1 text-left">
        <span className="font-medium">
          {WORD[kind]} {id}
          {card ? ` · ${CHANNEL_SHORT[card.channel]} du ${formatDate(card.receivedAt)}` : ''}
        </span>
        {card ? (
          <span>{card.quote ? `« ${card.quote} »` : 'Retour sans demande extraite.'}</span>
        ) : (
          <span>{view.names[id] ?? 'Ouvrir pour voir le détail.'}</span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
