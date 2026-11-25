/** The points of the brief: a title that says the fact, one or two sentences, the evidence, where to look. */

import type { Brief, BriefView } from '@popilot/core/brief/schema.ts';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { EvidenceChip } from './evidence.tsx';

/** The list of points. */
export function PointList({ brief, view }: { brief: Brief; view: BriefView }) {
  const facts = brief.facts;
  const isNew = (factIds: readonly string[]) =>
    view.window.kind === 'photo' &&
    factIds.some((id) => view.facts.find((f) => f.id === id)?.isNew === true);
  return (
    <ol className="space-y-2.5" aria-label="Les points du jour" data-testid="brief-points">
      {brief.points.map((point, i) => (
        <li
          key={`${point.factIds.join('|')}-${point.title}`}
          className="rounded-xl border bg-card px-4 py-2.5 text-card-foreground shadow-xs"
        >
          <div className="flex items-start gap-2.5">
            <span
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[0.7rem] font-semibold text-primary"
              aria-hidden
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1 font-heading text-[0.95rem] leading-snug font-semibold">
                {point.title}
                {isNew(point.factIds) ? (
                  <Badge variant="outline" className="border-primary/30 text-primary">
                    Nouveau
                  </Badge>
                ) : null}
              </h2>
              <p className="text-sm leading-normal text-muted-foreground">{point.text}</p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {point.evidenceIds.map((id) => (
                  <EvidenceChip key={id} id={id} facts={facts} view={view} />
                ))}
                <Link
                  to={point.link.href}
                  className="ml-auto inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
                >
                  {point.link.label}
                  <ChevronRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
