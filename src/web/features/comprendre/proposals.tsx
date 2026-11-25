/** The merges proposed by the model, for the PO to accept or dismiss, and the requests set aside. */

import type { MergeProposal, NeedDetail, NeedsResponse } from '@popilot/core/comprendre.ts';
import { Merge, X } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AiMark } from './badges.tsx';

/** The pending merge proposals. */
export function MergeProposals({
  proposals,
  needs,
  onDecide,
  busy,
}: {
  proposals: readonly MergeProposal[];
  needs: readonly NeedDetail[];
  onDecide: (id: string, action: 'accept' | 'dismiss') => void;
  busy: boolean;
}) {
  const pending = proposals.filter((p) => p.status === 'pending');
  if (pending.length === 0) return null;
  const label = (id: string) => {
    const need = needs.find((n) => n.id === id);
    return need ? `${need.label} (${need.stats.feedbackIds.length})` : id;
  };
  return (
    <Card size="sm" className="border-primary/20 bg-primary/[0.02]">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {pending.length === 1 ? 'Une fusion proposée' : `${pending.length} fusions proposées`}
          <AiMark />
        </CardTitle>
        <CardDescription>
          Des besoins qui semblent servir le même but. Rien n’est fusionné sans votre accord.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {pending.map((p) => (
          <div
            key={p.id}
            className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-background p-3 text-sm"
            data-testid={`proposal-${p.id}`}
          >
            <div className="space-y-1">
              <p>
                {p.sourceNeedIds.map((id, i) => (
                  <span key={id}>
                    {i > 0 ? ', ' : ''}
                    <Link className="font-medium hover:underline" to={`/besoins?besoin=${id}`}>
                      {label(id)}
                    </Link>
                  </span>
                ))}{' '}
                → dans{' '}
                <Link
                  className="font-medium hover:underline"
                  to={`/besoins?besoin=${p.targetNeedId}`}
                >
                  {label(p.targetNeedId)}
                </Link>
              </p>
              <p className="text-muted-foreground">{p.rationale}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => onDecide(p.id, 'accept')} disabled={busy}>
                <Merge aria-hidden />
                Fusionner
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onDecide(p.id, 'dismiss')}
                disabled={busy}
              >
                <X aria-hidden />
                Garder séparés
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** The requests the consolidation set aside (not a product need), with the reason. */
export function SetAside({ items }: { items: NeedsResponse['setAside'] }) {
  if (items.length === 0) return null;
  return (
    <details className="rounded-xl p-3 text-sm ring-1 ring-foreground/10">
      <summary className="cursor-pointer font-medium">
        {items.length === 1 ? 'Une demande écartée' : `${items.length} demandes écartées`}{' '}
        <span className="font-normal text-muted-foreground">
          (pas un besoin produit : question d’usage, incident ponctuel, facturation…)
        </span>
      </summary>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item.requestId} className="text-sm">
            <Link className="font-medium hover:underline" to={`/feedbacks?fb=${item.feedbackId}`}>
              {item.feedbackId}
            </Link>{' '}
            · {item.statement}
            <span className="block text-xs text-muted-foreground">{item.rationale}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
