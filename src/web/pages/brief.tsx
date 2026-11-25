/**
 * Brief du jour, the home page: in one minute, what changed, what is pressing and what to decide
 * today, each point with its evidence. The facts are computed by code; the model writes from them
 * and the code checks every figure, id and link; without the model, a template writes from the
 * same facts. The first visit asks for the writing (in replay, a recorded answer).
 * « Le courrier du jour » starts from here too (the live moment of the demo): its card shows each
 * arrival, then the new ranking and the way to « Ce qui a bougé », and the brief is written again.
 */

import type { BriefView } from '@popilot/core/brief/schema.ts';
import { FlaskConical, Inbox, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatWeekday } from '@/lib/format';
import { useWorkspace } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { NAV_ITEMS } from '../app/navigation.ts';
import { ErrorState } from '../components/page.tsx';
import { useBrief, useBriefWriting } from '../features/brief/api.ts';
import { DecisionCard } from '../features/brief/decisions.tsx';
import { BriefDetails } from '../features/brief/details.tsx';
import { MovesCard } from '../features/brief/moves.tsx';
import { PointList } from '../features/brief/points.tsx';
import { BriefStatus } from '../features/brief/status.tsx';
import { CourrierButton, CourrierCard, CourrierHint } from '../features/courrier/courrier-card.tsx';

const page = NAV_ITEMS[0] as (typeof NAV_ITEMS)[number];

const TONE = {
  neutral: 'border-border text-foreground',
  warning: 'border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300',
  alert: 'border-destructive/30 bg-destructive/5 text-destructive',
} as const;

/** The day of the demo, as the header shows it (« vendredi 27 nov. »). */
function DemoDay() {
  const workspace = useWorkspace();
  if (workspace.isPending) return <Skeleton className="h-5 w-48" />;
  if (workspace.isError) return null;
  return (
    <span className="text-muted-foreground" data-testid="demo-today">
      {formatWeekday(workspace.data.demoToday)}
    </span>
  );
}

/** The figures of the day, in one line, each a link. */
function Summary({ view }: { view: BriefView }) {
  if (view.summary.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="En chiffres" data-testid="brief-summary">
      {view.summary.map((chip) => {
        const className = cn(
          'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
          TONE[chip.tone],
          chip.href ? 'hover:underline' : '',
        );
        return (
          <li key={chip.label}>
            {chip.href ? (
              <Link to={chip.href} className={className}>
                {chip.label}
              </Link>
            ) : (
              <span className={className}>{chip.label}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Nothing analyzed yet: the way to start. */
function EmptyBrief({ view }: { view: BriefView }) {
  const pending = view.facts.find((f) => f.kind === 'analyse');
  return (
    <Card className="border-dashed">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Inbox className="size-4 text-muted-foreground" aria-hidden />
          Pas encore de brief : aucun retour n’est analysé
        </CardTitle>
        <CardDescription>
          Le brief se calcule à partir des retours analysés, des besoins et du classement.{' '}
          {pending ? pending.lines[0] : 'Importez et analysez les retours pour commencer.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild variant="outline">
          <Link to="/feedbacks">Aller aux feedbacks</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

/** Page « Brief du jour ». */
export function BriefPage() {
  const brief = useBrief();
  const view = brief.data;
  const writing = useBriefWriting(view?.job ?? null);
  const asked = useRef(false);

  // The first visit asks for the writing once (in replay: the recorded answer, at no cost).
  useEffect(() => {
    if (!view || asked.current) return;
    if (view.status === 'missing' && !view.job) {
      asked.current = true;
      writing.start({ force: false, trigger: 'auto' });
    }
  }, [view, writing]);

  const busy = writing.running || Boolean(view?.job);
  const write = () => writing.start({ force: true, trigger: 'manual' });
  const ai = view?.brief?.source === 'ai';

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-80 space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-heading text-2xl font-semibold tracking-tight">{page.title}</h1>
            <DemoDay />
            {view?.brief ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge
                    variant="outline"
                    className={ai ? 'border-primary/30 text-primary' : 'text-muted-foreground'}
                    tabIndex={0}
                  >
                    {ai ? <Sparkles aria-hidden /> : null}
                    {ai ? 'Généré par l’IA' : 'Sans IA (gabarit)'}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  {ai
                    ? 'Rédigé par un modèle à partir de faits calculés par le code ; chaque chiffre, identifiant et lien a été vérifié par le code. À vérifier : il propose, vous décidez.'
                    : 'Écrit par du code, à partir des mêmes faits, sans appel au modèle.'}
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
          {view ? <Summary view={view} /> : <Skeleton className="h-5 w-96 max-w-full" />}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <div className="flex flex-wrap justify-end gap-2">
            {view && view.status !== 'empty' ? <CourrierButton /> : null}
            <Button
              size="sm"
              variant="outline"
              onClick={write}
              disabled={!view || view.status === 'empty' || busy}
            >
              <RefreshCw className={busy ? 'animate-spin' : undefined} aria-hidden />
              Régénérer
            </Button>
          </div>
          {view && view.status !== 'empty' ? <CourrierHint /> : null}
        </div>
      </div>
      <CourrierCard />

      {brief.isPending ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="space-y-3">
            {['a', 'b', 'c', 'd'].map((k) => (
              <Skeleton key={k} className="h-28 w-full" />
            ))}
          </div>
          <Skeleton className="h-80 w-full" />
        </div>
      ) : brief.isError ? (
        <ErrorState error={brief.error} onRetry={() => void brief.refetch()} />
      ) : view?.status === 'empty' || !view?.brief ? (
        view ? (
          <EmptyBrief view={view} />
        ) : null
      ) : (
        <>
          {view.devFixture ? (
            <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-xs">
              <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-amber-700" aria-hidden />
              <span>
                Jeu factice de développement ({view.devFixture.label}) : ce n’est pas l’état de la
                démo. <code>pnpm reset</code> revient au jeu de démo.
              </span>
            </p>
          ) : null}
          {writing.startError ? <ErrorState error={writing.startError} onRetry={write} /> : null}
          <BriefStatus view={view} job={writing.job} onWrite={write} disabled={busy} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <PointList brief={view.brief} view={view} />
            <aside className="space-y-4" aria-label="Décisions et mouvements">
              <DecisionCard brief={view.brief} arbitrage={view.arbitrage} />
              <MovesCard view={view} />
            </aside>
          </div>
          <BriefDetails view={view} brief={view.brief} />
        </>
      )}
    </>
  );
}
