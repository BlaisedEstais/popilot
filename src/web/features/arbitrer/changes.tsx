/**
 * « Ce qui a bougé » : the diff between the last photo of the ranking and now. First what changes
 * a decision (`src/core/scoring/highlights.ts`), then the ranks that change, each with its cause
 * (new feedback, new signal, re-estimate, correction); the items that keep their rank with new
 * inputs, and the reclassements without any change of their own, are folded.
 */

import type { Framework, RankChange } from '@popilot/core/prioritization.ts';
import { ordinal, plural } from '@popilot/core/scoring/format.ts';
import { decisionHighlights, splitMoves } from '@popilot/core/scoring/highlights.ts';
import { ArrowDown, ArrowUp, Camera, Equal, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Fold } from '@/components/fold';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { links } from '../../app/navigation.ts';
import { HighlightList, Reranked } from './highlights.tsx';
import { useSnapshot } from './hooks.ts';
import { shortDateTime } from './labels.ts';
import type { Board } from './use-board.ts';

const FRAMEWORKS: Array<[Framework, string]> = [
  ['weighted', 'Score pondéré'],
  ['rice', 'RICE'],
  ['moscow', 'MoSCoW'],
];

function ChangeIcon({ change }: { change: RankChange['change'] }) {
  const map = {
    up: [ArrowUp, 'text-emerald-600 bg-emerald-500/10', 'monte'],
    down: [ArrowDown, 'text-destructive bg-destructive/10', 'descend'],
    new: [Plus, 'text-primary bg-primary/10', 'nouveau'],
    removed: [X, 'text-muted-foreground bg-muted', 'sorti'],
    same: [Equal, 'text-muted-foreground bg-muted', 'même rang'],
  } as const;
  const [Icon, style, label] = map[change];
  return (
    <span
      className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', style)}
      role="img"
      aria-label={label}
    >
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

/**
 * Takes a photo with a label typed by the PO. Until the PO types one, the field shows the name
 * proposed for the next photo (« Photo n° 3 »), which follows the photos taken meanwhile (by this
 * form, the button of the page or the courrier du jour), without a reload.
 */
export function SnapshotForm({ defaultLabel }: { defaultLabel: string }) {
  const [typed, setTyped] = useState<string | null>(null);
  const label = typed ?? defaultLabel;
  const snapshot = useSnapshot();
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        snapshot.mutate(
          { label: label.trim() || defaultLabel },
          {
            onSuccess: (s) => {
              // The next photo gets the next proposed name again.
              setTyped(null);
              toast.success(`Photo prise : « ${s.label} ».`);
            },
            onError: (error) => toast.error(error.message),
          },
        );
      }}
    >
      <Input
        value={label}
        onChange={(e) => setTyped(e.target.value)}
        className="w-72"
        aria-label="Nom de la photo"
        maxLength={120}
      />
      <Button type="submit" variant="outline" size="sm" disabled={snapshot.isPending}>
        <Camera aria-hidden />
        Prendre une photo
      </Button>
    </form>
  );
}

/** One move of the diff: its icon, the item, its ranks, its cause and the feedbacks that came. */
function ChangeRow({ c, onOpen }: { c: RankChange; onOpen: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => (c.change === 'removed' ? undefined : onOpen(c.itemId))}
      className="flex w-full items-start gap-3 rounded-xl border bg-card p-3 text-left text-sm hover:bg-muted/40"
    >
      <ChangeIcon change={c.change} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{c.title}</span>
          <Badge variant="outline" className="tabular-nums">
            {c.fromRank === null ? '—' : ordinal(c.fromRank)} →{' '}
            {c.toRank === null ? '—' : ordinal(c.toRank)}
          </Badge>
        </div>
        <p className="text-muted-foreground">{c.cause}</p>
        {c.evidence.length > 0 && c.change !== 'new' ? (
          <div className="flex flex-wrap gap-1">
            {c.evidence.slice(0, 6).map((e) => (
              <Link
                key={e.feedbackId}
                to={links.feedback(e.feedbackId)}
                onClick={(ev) => ev.stopPropagation()}
                className="rounded-md border px-1.5 py-0.5 font-mono text-xs text-primary hover:bg-primary/10"
              >
                {e.feedbackId}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </button>
  );
}

export function ChangesView({ board, onOpen }: { board: Board; onOpen: (id: string) => void }) {
  const [framework, setFramework] = useState<Framework>('weighted');
  const baseline = board.view.baseline;
  // No real date in the name: the photo keeps the time of the demo, the browser would give the
  // real one.
  const defaultLabel = `Photo n° ${board.view.snapshots.length + 1}`;
  const highlights = useMemo(
    () =>
      baseline
        ? decisionHighlights({
            before: baseline.rows,
            items: board.view.items,
            settings: { weights: board.weights, objectiveFocus: board.focus, team: board.team },
            demoToday: board.view.demoToday,
            framework,
          })
        : [],
    [
      baseline,
      board.view.items,
      board.weights,
      board.focus,
      board.team,
      board.view.demoToday,
      framework,
    ],
  );
  if (!baseline || !board.diffs) {
    return (
      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-base">Pas encore de photo du classement</CardTitle>
          <CardDescription>
            Une photo fige les entrées de chaque item. À chaque import de feedbacks, Boussole montre
            ce qui monte, descend ou apparaît, et pourquoi (le retour qui est arrivé, le signal, la
            nouvelle estimation).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SnapshotForm defaultLabel={defaultLabel} />
        </CardContent>
      </Card>
    );
  }
  const diff = board.diffs[framework];
  const { moved, same, reranked } = splitMoves(diff.changes);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Depuis la photo « {baseline.label} »</CardTitle>
          <CardDescription>
            Prise le {shortDateTime(baseline.takenAt)}. Les deux classements sont recalculés avec
            les poids actuels : un mouvement vient toujours des données (un retour, un signal, une
            estimation, une correction), jamais d’un curseur.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <fieldset className="flex gap-1">
            <legend className="sr-only">Cadre comparé</legend>
            {FRAMEWORKS.map(([f, label]) => (
              <Button
                key={f}
                size="sm"
                variant={framework === f ? 'default' : 'outline'}
                onClick={() => setFramework(f)}
                aria-pressed={framework === f}
              >
                {label}
              </Button>
            ))}
          </fieldset>
          <SnapshotForm defaultLabel={defaultLabel} />
        </CardContent>
      </Card>
      {diff.changes.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-base">Rien n’a bougé depuis cette photo</CardTitle>
            <CardDescription>
              Aucune entrée n’a changé, et le classement est le même.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-4" data-testid="changes">
          <section className="space-y-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3">
            <h3 className="text-sm font-semibold">Ce qui change une décision</h3>
            {highlights.length > 0 ? (
              <HighlightList highlights={highlights} vue="mouvements" />
            ) : (
              <p className="text-sm text-muted-foreground">
                Rien qui change une décision : ni le plafond du cycle, ni le haut du classement, ni
                un compte à risque, ni une vente bloquée.
              </p>
            )}
          </section>
          {moved.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">
                {moved.length > 1 ? `Les ${moved.length} rangs qui changent` : 'Le rang qui change'}
              </h3>
              {moved.map((c) => (
                <ChangeRow key={c.itemId} c={c} onOpen={onOpen} />
              ))}
            </section>
          ) : null}
          {same.length > 0 ? (
            <Fold
              size="sm"
              summary={`${plural(same.length, 'item garde son rang', 'items gardent leur rang')}, ${same.length > 1 ? 'leurs entrées ont' : 'ses entrées ont'} changé`}
            >
              {same.map((c) => (
                <ChangeRow key={c.itemId} c={c} onOpen={onOpen} />
              ))}
            </Fold>
          ) : null}
          {reranked.length > 0 ? (
            <Fold
              size="sm"
              summary={`${plural(reranked.length, 'reclassement', 'reclassements')} sans changement de leurs entrées`}
            >
              <Reranked moves={reranked} />
            </Fold>
          ) : null}
        </div>
      )}
    </div>
  );
}
