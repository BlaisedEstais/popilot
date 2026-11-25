/**
 * « Depuis la dernière photo »: what changes a decision since the reference photo (the same
 * highlights as the courrier card and « Ce qui a bougé »), then the count of the other changes and
 * of the reclassements without any change of their own, and the way to the full view.
 */

import { briefLinks } from '@popilot/core/brief/links.ts';
import type { BriefView } from '@popilot/core/brief/schema.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import { splitMoves } from '@popilot/core/scoring/highlights.ts';
import { Camera, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/lib/format';
import { HighlightList } from '../arbitrer/highlights.tsx';

/** The moves since the reference photo. */
export function MovesCard({ view }: { view: BriefView }) {
  if (!view.baseline)
    return (
      <Card size="sm" className="border-dashed" data-testid="brief-moves">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Camera className="size-4 text-muted-foreground" aria-hidden />
            Depuis la dernière photo
          </CardTitle>
          <CardDescription>
            Pas encore de photo du classement. Après la première (Priorisation, « Prendre une photo
            »), chaque mouvement s’affiche ici avec sa cause.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  const { moved, same, reranked } = splitMoves(view.moves);
  const changed = moved.length + same.length;
  return (
    <Card size="sm" data-testid="brief-moves">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Camera className="size-4 text-muted-foreground" aria-hidden />
          Depuis la photo « {view.baseline.label} »
        </CardTitle>
        <CardDescription className="text-xs">
          Prise le {formatDateTime(view.baseline.takenAt)} ; classement pondéré
          {view.weightsLabel ? ` (poids « ${view.weightsLabel} »)` : ''}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {view.moves.length === 0 ? (
          <p className="text-sm text-muted-foreground">Rien n’a bougé depuis cette photo.</p>
        ) : view.highlights.length > 0 ? (
          <HighlightList highlights={view.highlights} dense />
        ) : (
          <p className="text-sm text-muted-foreground">
            Rien qui change une décision depuis cette photo.
          </p>
        )}
        {view.moves.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            En tout :{' '}
            {[
              changed > 0
                ? plural(changed, 'item aux entrées changées', 'items aux entrées changées')
                : null,
              reranked.length > 0
                ? `${plural(reranked.length, 'reclassement', 'reclassements')} sans changement de leurs entrées`
                : null,
            ]
              .filter(Boolean)
              .join(', ')}
            .
          </p>
        ) : null}
        <Link
          to={briefLinks.moves().href}
          className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
        >
          Voir ce qui a bougé
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </CardContent>
    </Card>
  );
}
