/**
 * The verbatims a story rests on: a `[FB-0042]` reference shown as a chip (the exact quote and who
 * said it on hover, the feedback one click away), the context with its references, and the list
 * of the verbatims quoted.
 */

import type { StoryEvidence } from '@popilot/core/story.ts';
import { Quote } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatDate } from '@/lib/format';
import { CHANNEL_LABELS, PLAN_LABELS } from './labels.ts';

/** « Groupe Ardanel · Enterprise · ticket · 18 novembre 2026 ». */
function whoAndWhen(ev: StoryEvidence): string {
  return [
    ev.who,
    ev.plan ? PLAN_LABELS[ev.plan] : null,
    CHANNEL_LABELS[ev.channel],
    formatDate(ev.receivedAt.slice(0, 10)),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** A reference to a feedback, with its quote on hover. */
export function EvidenceChip({
  id,
  evidence,
}: {
  id: string;
  evidence: StoryEvidence | undefined;
}) {
  const chip = (
    <Badge variant="outline" asChild className="font-mono">
      <Link to={`/feedbacks?fb=${id}`}>{id}</Link>
    </Badge>
  );
  if (!evidence) return chip;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{chip}</TooltipTrigger>
      <TooltipContent className="max-w-sm">
        <p>« {evidence.quote} »</p>
        <p className="mt-1 opacity-80">{whoAndWhen(evidence)}</p>
      </TooltipContent>
    </Tooltip>
  );
}

/** A text with its `[FB-…]` references as chips. */
export function TextWithRefs({ text, evidence }: { text: string; evidence: StoryEvidence[] }) {
  const byId = new Map(evidence.map((e) => [e.feedbackId, e]));
  const parts = text.split(/(\[FB-\d{4,}\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const ref = /^\[(FB-\d{4,})\]$/.exec(part)?.[1];
        const key = `${i}-${part.slice(0, 12)}`;
        return ref ? (
          <EvidenceChip key={key} id={ref} evidence={byId.get(ref)} />
        ) : (
          <Fragment key={key}>{part}</Fragment>
        );
      })}
    </>
  );
}

/** The verbatims quoted, one block each (the first ones, then all on request). */
export function EvidenceList({
  evidence,
  first = 4,
}: {
  evidence: StoryEvidence[];
  first?: number;
}) {
  const [all, setAll] = useState(false);
  if (evidence.length === 0)
    return (
      <p className="text-sm text-muted-foreground">Aucun verbatim client rattaché à cette story.</p>
    );
  const shown = all ? evidence : evidence.slice(0, first);
  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {shown.map((ev) => (
          <li
            key={ev.feedbackId}
            className="rounded-lg border-l-2 border-primary/40 bg-muted/40 px-3 py-2"
          >
            <p className="flex gap-2 text-sm">
              <Quote className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span>{ev.quote}</span>
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-2 pl-5.5 text-xs text-muted-foreground">
              {whoAndWhen(ev)}
              <Link to={`/feedbacks?fb=${ev.feedbackId}`} className="font-mono hover:underline">
                {ev.feedbackId}
              </Link>
            </p>
          </li>
        ))}
      </ul>
      {evidence.length > first ? (
        <Button variant="ghost" size="sm" onClick={() => setAll((a) => !a)}>
          {all
            ? 'Voir moins'
            : evidence.length - first === 1
              ? 'Voir l’autre verbatim'
              : `Voir les ${evidence.length - first} autres verbatims`}
        </Button>
      ) : null}
    </div>
  );
}
