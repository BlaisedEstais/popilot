/**
 * « Le courrier du jour » on screen: the button that starts it (on « Feedbacks » and on the home
 * page), then a card that shows each arrival as soon as it is analyzed (channel, who, what the
 * analysis found, where its requests went, an injection set aside) and the progress of the run.
 * At the end, the card says first what changes a decision (the cycle, an account that threatens
 * to leave, a blocked sale, a new need: `src/core/scoring/highlights.ts`), each with its cause and
 * its evidence; the top of the ranking that keeps its ranks, the detail of the moves and the swaps
 * due to the scale are folded, one click away. Everything shown is computed by the code from the
 * state; what the model wrote (summaries, statements) carries the « IA » mark.
 */

import type { Channel } from '@popilot/core/common.ts';
import type { ArrivalView, CourrierView } from '@popilot/core/courrier.ts';
import { ordinal, plural } from '@popilot/core/scoring/format.ts';
import { splitMoves } from '@popilot/core/scoring/highlights.ts';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Ban,
  ClipboardList,
  Mail,
  MessageSquare,
  NotebookPen,
  Plus,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Fold } from '@/components/fold';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { links } from '../../app/navigation.ts';
import { HighlightList, Reranked } from '../arbitrer/highlights.tsx';
import {
  AiMark,
  SentimentText,
  SignalBadge,
  TypeBadge,
  UrgencyText,
} from '../comprendre/badges.tsx';
import { CHANNEL_LABEL, PLAN_LABEL } from '../comprendre/labels.ts';
import { JobPanel } from '../jobs/job-panel.tsx';
import { useCourrier } from './api.ts';

const CHANNEL_ICON: Record<Channel, ReactNode> = {
  email: <Mail aria-hidden />,
  ticket: <Ticket aria-hidden />,
  comment: <MessageSquare aria-hidden />,
  nps: <Star aria-hidden />,
  sales_note: <NotebookPen aria-hidden />,
};

/** « Courrier du jour 0/6 » : starts the run. */
export function CourrierButton({ variant = 'outline' }: { variant?: 'outline' | 'default' }) {
  const courrier = useCourrier();
  const live = courrier.view.data?.live;
  const left = live ? live.total - live.imported : null;
  return (
    <Button
      size="sm"
      variant={variant}
      onClick={courrier.start}
      disabled={courrier.running || courrier.starting || left === 0}
      title={
        left === 0
          ? 'Tout le courrier du jour est arrivé (Réglages : revenir au matin de la démo).'
          : 'Les arrivées du jour : analyse, regroupement, nouveau classement et ce qui a bougé.'
      }
      data-testid="courrier-start"
    >
      <Mail aria-hidden />
      Courrier du jour
      {live ? (
        <span className="text-muted-foreground tabular-nums">
          {live.imported}/{live.total}
        </span>
      ) : null}
    </Button>
  );
}

/**
 * What the courrier will do to the brief, said next to its button on the home page: the brief is
 * not written again at each gesture of the PO, it is written again with the courrier.
 */
export function CourrierHint() {
  const courrier = useCourrier();
  const live = courrier.view.data?.live;
  if (!live || live.imported >= live.total) return null;
  return (
    <p className="text-xs text-muted-foreground" data-testid="courrier-hint">
      {courrier.running
        ? 'Le brief se réécrira à la fin du courrier.'
        : 'Le brief se réécrira avec le courrier du jour.'}
    </p>
  );
}

function ArrivalRow({ arrival }: { arrival: ArrivalView }) {
  const a = arrival.analysis;
  return (
    <li
      className="space-y-1.5 rounded-lg border p-3 text-sm data-[pending=true]:opacity-50"
      data-pending={arrival.feedbackId === null}
      data-testid="courrier-arrival"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="flex items-center gap-1 text-muted-foreground [&>svg]:size-4">
          {CHANNEL_ICON[arrival.channel]}
          {CHANNEL_LABEL[arrival.channel]}
        </span>
        {arrival.feedbackId ? (
          <Link
            to={links.feedback(arrival.feedbackId)}
            className="font-mono text-xs text-primary hover:underline"
          >
            {arrival.feedbackId}
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">en attente</span>
        )}
        {arrival.who ? <span className="font-medium">{arrival.who}</span> : null}
        {arrival.plan ? <Badge variant="outline">{PLAN_LABEL[arrival.plan]}</Badge> : null}
        {arrival.feedbackId && !a ? (
          <span className="text-xs text-muted-foreground">analyse en cours…</span>
        ) : null}
      </div>
      {arrival.subject ? <p className="text-xs text-muted-foreground">{arrival.subject}</p> : null}
      {a ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <TypeBadge type={a.type} />
            <span>
              urgence <UrgencyText urgency={a.urgency} />
            </span>
            <span>
              · <SentimentText sentiment={a.sentiment} />
            </span>
            {a.signals
              .filter((s) => s !== 'quantified')
              .map((s) => (
                <SignalBadge key={s} signal={s} />
              ))}
          </div>
          <p>
            {a.summary} <AiMark>Analyse proposée par l’IA</AiMark>
          </p>
          {a.injection ? (
            <p className="flex items-start gap-1.5 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs">
              <Ban className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
              <span>
                Consigne cachée repérée et ignorée : elle ne change ni l’urgence ni le classement
                {a.injectionQuote ? (
                  <>
                    {' '}
                    (<span className="line-through">« {a.injectionQuote} »</span>)
                  </>
                ) : null}
                .
              </span>
            </p>
          ) : null}
          {a.requests.length > 0 ? (
            <ul className="space-y-1 text-xs">
              {a.requests.map((r) => (
                <li key={`${r.statement}-${r.quote}`} className="flex flex-wrap items-center gap-1">
                  <span>« {r.statement} »</span>
                  <ArrowRight className="size-3 text-muted-foreground" aria-hidden />
                  {r.needId ? (
                    <Link to={links.need(r.needId)} className="text-primary hover:underline">
                      {r.needId} {r.needLabel}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">mise de côté</span>
                  )}
                  {r.createdNeed ? (
                    <Badge variant="outline" className="border-primary/40 text-primary">
                      <Plus aria-hidden />
                      nouveau besoin
                    </Badge>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              Aucune demande produit : rien à prioriser.
            </p>
          )}
        </>
      ) : null}
    </li>
  );
}

/** The rank of an item of the top after the run, against the photo. */
function RankChange({ rank, fromRank }: { rank: number; fromRank: number | null }) {
  if (fromRank === null) return <Badge variant="outline">nouveau</Badge>;
  if (fromRank > rank)
    return (
      <span className="flex items-center text-xs text-emerald-700 tabular-nums">
        <ArrowUp className="size-3" aria-hidden />
        {ordinal(fromRank)} avant
      </span>
    );
  if (fromRank < rank)
    return (
      <span className="flex items-center text-xs text-red-700 tabular-nums">
        <ArrowDown className="size-3" aria-hidden />
        {ordinal(fromRank)} avant
      </span>
    );
  return <span className="text-xs text-muted-foreground">même rang</span>;
}

/**
 * The end of the run: what changes a decision first, then, folded, the top of the ranking (when
 * it keeps its ranks), the detail of the moves and the swaps due to the scale.
 */
function AfterRun({ view }: { view: CourrierView }) {
  const { moved, same, reranked } = splitMoves(view.moves ?? []);
  const detail = [...moved, ...same];
  const topKept = view.top.length > 0 && view.top.every((t) => t.fromRank === t.rank);
  return (
    <section
      className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3"
      data-testid="courrier-decisions"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Ce qui change une décision</h3>
        <Button size="sm" asChild>
          <Link to={links.changes()} data-testid="courrier-changes-link">
            Ouvrir « Ce qui a bougé »
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
      {view.highlights.length > 0 ? (
        <HighlightList highlights={view.highlights} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Rien qui change une décision : le plafond du cycle, le haut du classement, les comptes à
          risque et les ventes bloquées sont les mêmes qu’avant le courrier.
        </p>
      )}
      <div className="space-y-2 border-t border-primary/15 pt-2">
        <Fold
          summary={
            topKept
              ? view.top.length === 1
                ? 'Le haut du classement ne bouge pas : le premier garde son rang.'
                : `Le haut du classement ne bouge pas : les ${view.top.length} premiers gardent leur rang.`
              : 'Le haut du classement après le courrier (score pondéré).'
          }
        >
          <ol className="space-y-1 text-sm" data-testid="courrier-top">
            {view.top.map((t) => (
              <li key={t.itemId} className="flex items-center gap-2">
                <span className="w-7 text-right font-semibold tabular-nums">{ordinal(t.rank)}</span>
                <Link to={links.item(t.itemId)} className="flex-1 hover:underline">
                  {t.title}
                </Link>
                <RankChange rank={t.rank} fromRank={t.fromRank} />
              </li>
            ))}
          </ol>
        </Fold>
        {detail.length > 0 ? (
          <Fold summary={`Le détail, item par item (${plural(detail.length, 'changement')}).`}>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {detail.map((m) => (
                <li key={m.itemId}>
                  <span className="font-medium text-foreground">{m.title}</span> : {m.cause}
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}
        {reranked.length > 0 ? (
          <Fold
            summary={`${plural(reranked.length, 'reclassement', 'reclassements')} sans changement de leurs entrées.`}
          >
            <Reranked moves={reranked} />
          </Fold>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Calculé par le code depuis la photo « Avant le courrier du jour », avec les poids actuels :
        chaque changement vient d’un retour arrivé, d’un signal ou d’une nouvelle proposition de
        l’IA.
      </p>
    </section>
  );
}

/**
 * The card of the run: shown once a run is started (or found running), then the last run, after a
 * reload too, until the PO closes it or goes back to the morning of the demo (no run any more).
 */
export function CourrierCard() {
  const courrier = useCourrier();
  const view = courrier.view.data;
  const job = courrier.job;
  if (!courrier.open) return null;
  const done = !courrier.running && view?.lastRun?.status === 'succeeded';
  return (
    <Card data-testid="courrier-card">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <ClipboardList className="size-4 text-primary" aria-hidden />
            Le courrier du jour
          </span>
          {!courrier.running ? (
            <Button variant="ghost" size="icon-xs" onClick={courrier.close} aria-label="Fermer">
              <X aria-hidden />
            </Button>
          ) : null}
        </CardTitle>
        <CardDescription>
          Chaque arrivée est analysée, ses demandes rejoignent un besoin (ou en créent un), les
          items qui ont de nouvelles preuves sont réévalués, puis le classement est recalculé.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {done && view?.lastRun ? <AfterRun view={view} /> : null}
        {job ? <JobPanel job={job} onCancel={courrier.cancel} /> : null}
        {view ? (
          <ol className="grid gap-2 lg:grid-cols-2" aria-label="Les arrivées du jour">
            {view.arrivals.map((arrival) => (
              <ArrivalRow key={`${arrival.channel}-${arrival.sourceId}`} arrival={arrival} />
            ))}
          </ol>
        ) : (
          <Skeleton className="h-40 w-full" />
        )}
      </CardContent>
    </Card>
  );
}
