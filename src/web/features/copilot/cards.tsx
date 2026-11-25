/**
 * The cards of the copilot: what it proposes, which the PO applies, or not, with one click. A
 * correction (through the « Arbitrer » API, with the PO's note, editable before applying), other
 * weights (« Appliquer ces poids »), the writing of a story (the « Formaliser » block, about
 * 0,40 $). Nothing is applied before the click; each card says what applying it would do.
 */

import type { InputKey } from '@popilot/core/prioritization.ts';
import { plural } from '@popilot/core/scoring/format.ts';
import type {
  PrepareStoryOutput,
  ProposeChangeOutput,
  SimulateWeightsOutput,
} from '@popilot/core/tools/schemas.ts';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookText,
  Check,
  Loader2,
  PencilLine,
  SlidersHorizontal,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { formatUsd } from '@/lib/format';
import { useApplyChange, useApplyWeights, useDraftStory } from './api.ts';
import { Citation } from './rich-text.tsx';

/** What happened to a card, kept for the session (the panel may be closed and opened again). */
type CardState =
  | { kind: 'open' }
  | { kind: 'done'; text: string }
  | { kind: 'ignored' }
  | { kind: 'error'; text: string };

const states = new Map<string, CardState>();

function useCardState(id: string): [CardState, (s: CardState) => void] {
  const [state, setState] = useState<CardState>(() => states.get(id) ?? { kind: 'open' });
  return [
    state,
    (s) => {
      states.set(id, s);
      setState(s);
    },
  ];
}

const INPUT_LABEL: Record<InputKey, string> = {
  moscow: 'Catégorie MoSCoW',
  impact: 'Impact RICE',
  confidence: 'Confiance RICE',
  effort: 'Effort',
  reach: 'Portée',
  alignment: 'Alignement',
};

function errorOf(error: unknown): string {
  return error instanceof Error ? error.message : 'L’action n’a pas abouti.';
}

/** The frame of a card. */
function CardFrame({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/[0.03] p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1.5 font-medium">
          {icon}
          {title}
        </p>
        <Badge variant="outline" className="shrink-0 text-[0.65rem]">
          Proposé par l’IA
        </Badge>
      </div>
      {children}
    </div>
  );
}

/** The end of a card: its buttons, or what was done. */
function CardFooter({
  state,
  onIgnore,
  onReopen,
  children,
}: {
  state: CardState;
  onIgnore: () => void;
  onReopen: () => void;
  children: ReactNode;
}) {
  if (state.kind === 'done')
    return (
      <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
        <Check className="size-4" aria-hidden />
        {state.text}
      </p>
    );
  if (state.kind === 'ignored')
    return (
      <p className="text-muted-foreground">
        Proposition écartée.{' '}
        <button type="button" className="underline underline-offset-2" onClick={onReopen}>
          La revoir
        </button>
      </p>
    );
  return (
    <div className="space-y-2">
      {state.kind === 'error' ? <p className="text-destructive">{state.text}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <Button variant="ghost" size="sm" onClick={onIgnore}>
          Ignorer
        </Button>
      </div>
    </div>
  );
}

/** A correction of one input of an item. */
export function ChangeCard({ id, card }: { id: string; card: ProposeChangeOutput }) {
  const [state, setState] = useCardState(id);
  const [note, setNote] = useState(card.note);
  const apply = useApplyChange();
  const label = `${INPUT_LABEL[card.input]}${card.objectiveId ? ` (${card.objectiveId})` : ''}`;
  return (
    <CardFrame icon={<PencilLine className="size-4 text-primary" aria-hidden />} title="Correction">
      <p>
        {label} de « {card.title} » <Citation id={card.itemId} check={undefined} />
      </p>
      <p className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted-foreground">{card.current.label}</span>
        <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="font-medium">{card.proposed.label}</span>
      </p>
      <p className="text-xs text-muted-foreground">Effet calculé : {card.effect.summary}</p>
      {state.kind === 'open' || state.kind === 'error' ? (
        <div className="space-y-1">
          <label htmlFor={`note-${id}`} className="text-xs text-muted-foreground">
            Note gardée avec la correction (modifiable)
          </label>
          <Textarea
            id={`note-${id}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="min-h-0 text-sm"
          />
        </div>
      ) : null}
      <CardFooter
        state={state}
        onIgnore={() => setState({ kind: 'ignored' })}
        onReopen={() => setState({ kind: 'open' })}
      >
        <Button
          size="sm"
          disabled={apply.isPending || note.trim() === ''}
          onClick={() =>
            apply.mutate(
              { itemId: card.itemId, request: { ...card.request, note: note.trim() } },
              {
                onSuccess: () =>
                  setState({
                    kind: 'done',
                    text: `Appliqué : ${label} passe à ${card.proposed.label}, avec votre note.`,
                  }),
                onError: (e) => setState({ kind: 'error', text: errorOf(e) }),
              },
            )
          }
        >
          {apply.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Appliquer
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link to={`/priorisation?item=${card.itemId}`}>Voir l’item</Link>
        </Button>
      </CardFooter>
    </CardFrame>
  );
}

function Move({ from, to }: { from: number; to: number }) {
  if (from === to) return <span className="text-muted-foreground">=</span>;
  const Icon = to < from ? ArrowUp : ArrowDown;
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${to < from ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}
    >
      <Icon className="size-3" aria-hidden />
      {Math.abs(from - to)}
    </span>
  );
}

/** Other weights, compared with the page's. */
export function WeightsCard({ id, card }: { id: string; card: SimulateWeightsOutput }) {
  const [state, setState] = useCardState(id);
  const apply = useApplyWeights();
  return (
    <CardFrame
      icon={<SlidersHorizontal className="size-4 text-primary" aria-hidden />}
      title={`Simulation : ${card.simulated.label}`}
    >
      <p className="text-xs text-muted-foreground">
        Classement au score pondéré avec ces poids, comparé à celui de la page ({card.current.label}
        ).
      </p>
      <ol className="space-y-0.5">
        {card.top.map((t) => (
          <li key={t.id} className="flex items-center gap-2 text-xs">
            <span className="w-5 shrink-0 text-right font-medium tabular-nums">
              {t.rankSimulated}.
            </span>
            <span className="min-w-0 flex-1 truncate" title={t.title}>
              {t.title}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {t.rankNow}e aujourd’hui
            </span>
            <span className="w-7 shrink-0 text-right">
              <Move from={t.rankNow} to={t.rankSimulated} />
            </span>
          </li>
        ))}
      </ol>
      <CardFooter
        state={state}
        onIgnore={() => setState({ kind: 'ignored' })}
        onReopen={() => setState({ kind: 'open' })}
      >
        <Button
          size="sm"
          disabled={apply.isPending || card.simulated.isPageWeights}
          onClick={() =>
            apply.mutate(card.apply, {
              onSuccess: () =>
                setState({
                  kind: 'done',
                  text: `Poids appliqués : la page Priorisation classe maintenant avec « ${card.simulated.label} ».`,
                }),
              onError: (e) => setState({ kind: 'error', text: errorOf(e) }),
            })
          }
        >
          {apply.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Appliquer ces poids
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link to="/priorisation">Voir le classement</Link>
        </Button>
      </CardFooter>
    </CardFrame>
  );
}

/** The writing of a story by the « Formaliser » block. */
export function StoryCard({ id, card }: { id: string; card: PrepareStoryOutput }) {
  const [state, setState] = useCardState(id);
  const draft = useDraftStory();
  const navigate = useNavigate();
  return (
    <CardFrame
      icon={<BookText className="size-4 text-primary" aria-hidden />}
      title="Rédiger la story"
    >
      <p>
        « {card.title} » <Citation id={card.itemId} check={undefined} />
      </p>
      <p className="text-xs text-muted-foreground">
        À partir de {plural(card.verbatims, 'verbatim')} de {plural(card.accounts, 'compte')} ;
        trois appels (rédaction, relecture, révision), environ {formatUsd(card.estimate.costUsd)} et{' '}
        {card.estimate.minutes} min.
      </p>
      {card.existingStory ? (
        <p className="text-xs">
          Une story existe déjà :{' '}
          <Link className="underline" to={`/stories?story=${card.existingStory.id}`}>
            {card.existingStory.id}
          </Link>{' '}
          ({card.existingStory.status}
          {card.existingStory.points !== null
            ? `, ${plural(card.existingStory.points, 'point')}`
            : ''}
          ).
        </p>
      ) : null}
      <CardFooter
        state={state}
        onIgnore={() => setState({ kind: 'ignored' })}
        onReopen={() => setState({ kind: 'open' })}
      >
        <Button
          size="sm"
          disabled={draft.isPending}
          onClick={() =>
            draft.mutate(card.itemId, {
              onSuccess: () => {
                setState({
                  kind: 'done',
                  text: 'Rédaction lancée : suivez-la sur la page Stories.',
                });
                navigate(card.link);
              },
              onError: (e) => setState({ kind: 'error', text: errorOf(e) }),
            })
          }
        >
          {draft.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {card.existingStory ? 'Rédiger à nouveau' : 'Rédiger la story'}
        </Button>
      </CardFooter>
    </CardFrame>
  );
}
