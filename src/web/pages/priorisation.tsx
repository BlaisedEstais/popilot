/** Priorisation (bloc « Arbitrer »): RICE, MoSCoW with the capacity check, weighted score, explanations, diff. */

import type { Framework, PrioritizationView } from '@popilot/core/prioritization.ts';
import { dec1, plural } from '@popilot/core/scoring/format.ts';
import { changedCount } from '@popilot/core/scoring/highlights.ts';
import { velocityText } from '@popilot/core/scoring/rice.ts';
import { Camera, FlaskConical, Inbox, Sparkles } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { NAV_ITEMS } from '../app/navigation.ts';
import { ErrorState, PageHeader } from '../components/page.tsx';
import { MoscowView } from '../features/arbitrer/capacity.tsx';
import { ChangesView } from '../features/arbitrer/changes.tsx';
import { ComparisonView } from '../features/arbitrer/comparison.tsx';
import { usePrioritization, useSnapshot } from '../features/arbitrer/hooks.ts';
import { ItemSheet } from '../features/arbitrer/item-sheet.tsx';
import { shortDateTime } from '../features/arbitrer/labels.ts';
import { MatrixView } from '../features/arbitrer/matrix.tsx';
import { MethodCard } from '../features/arbitrer/method.tsx';
import { RiceTable, WeightedTable } from '../features/arbitrer/ranking-table.tsx';
import {
  ScoreAllButton,
  ScoreAllPanel,
  toScore,
  useScoreAll,
} from '../features/arbitrer/score-all.tsx';
import { type Board, useBoard } from '../features/arbitrer/use-board.ts';
import { WeightsPanel } from '../features/arbitrer/weights-panel.tsx';

const page = NAV_ITEMS[3] as (typeof NAV_ITEMS)[number];

const TABS = [
  ['pondere', 'Score pondéré'],
  ['rice', 'RICE'],
  ['moscow', 'MoSCoW et capacité'],
  ['comparaison', 'Comparaison'],
  ['matrice', 'Impact / effort'],
  ['mouvements', 'Ce qui a bougé'],
] as const;
type Tab = (typeof TABS)[number][0];

const FRAMEWORK_OF: Record<Tab, Framework> = {
  pondere: 'weighted',
  rice: 'rice',
  moscow: 'moscow',
  comparaison: 'weighted',
  matrice: 'rice',
  mouvements: 'weighted',
};

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'alert' | 'ok';
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className={cn('text-xl tabular-nums', tone === 'alert' && 'text-destructive')}>
          {value}
        </CardTitle>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardHeader>
    </Card>
  );
}

function Summary({ board }: { board: Board }) {
  const { view, capacity } = board;
  const scored = view.items.filter((i) => i.proposal !== null).length;
  const stale = view.items.filter((i) => i.proposal && i.proposal.newEvidenceIds.length > 0).length;
  // The items whose own inputs changed: a reclassement without any change is not counted.
  const moves = board.diffs ? changedCount(board.diffs.weighted.changes) : null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Stat
        label="Items à arbitrer"
        value={String(view.items.length)}
        hint={
          view.excluded.length
            ? `${plural(view.excluded.length, 'item en cours écarté', 'items en cours écartés')}`
            : 'backlog et besoins nouveaux'
        }
      />
      <Stat
        label="Proposés par l’IA"
        value={`${scored} / ${view.items.length}`}
        hint={
          stale
            ? `${plural(stale, 'proposition à revoir', 'propositions à revoir')} (nouveaux retours)`
            : 'impact, MoSCoW, alignement, effort'
        }
      />
      <Stat
        label="Must / plafond DSDM"
        value={`${dec1(capacity.points.must)} / ${dec1(capacity.ceilings.must)} pts`}
        hint={`cycle de ${plural(view.team.capacityPoints, 'point')}, ${plural(view.team.sprints, 'sprint')}`}
        tone={capacity.points.must > capacity.ceilings.must ? 'alert' : 'ok'}
      />
      <Stat
        label="Ce qui a bougé"
        value={moves === null ? '—' : String(moves)}
        hint={
          view.baseline ? `items changés depuis « ${view.baseline.label} »` : 'pas encore de photo'
        }
      />
    </div>
  );
}

function BoardView({ view }: { view: PrioritizationView }) {
  const board = useBoard(view);
  const scoring = useScoreAll(board);
  const snapshot = useSnapshot();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find(([t]) => t === params.get('vue'))?.[0] ?? 'pondere') as Tab;
  const itemId = params.get('item');
  const set = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: key === 'vue' },
    );
  const open = (id: string) => set('item', id);
  const pending = toScore(view.items);
  return (
    <>
      <PageHeader
        page={page}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={snapshot.isPending}
              onClick={() =>
                snapshot.mutate(
                  // No real date in the name: the photo keeps the time of the demo.
                  { label: `Photo n° ${view.snapshots.length + 1}` },
                  {
                    onSuccess: (s) => toast.success(`Photo prise : « ${s.label} ».`),
                    onError: (e) => toast.error(e.message),
                  },
                )
              }
            >
              <Camera aria-hidden />
              Prendre une photo
            </Button>
            <ScoreAllButton board={board} scoring={scoring} />
          </div>
        }
      />
      {view.devFixture ? (
        <Card size="sm" className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="flex items-start gap-2 text-sm">
            <FlaskConical className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
            <p>
              Jeu factice de développement chargé le {shortDateTime(view.devFixture.loadedAt)} (
              {view.devFixture.label}) : ce n’est pas l’état de la démo. <code>pnpm reset</code>{' '}
              revient au jeu de démo.
            </p>
          </CardContent>
        </Card>
      ) : null}
      <ScoreAllPanel scoring={scoring} />
      {view.items.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Inbox className="size-4 text-muted-foreground" aria-hidden />
              Rien à arbitrer pour l’instant
            </CardTitle>
            <CardDescription>
              La priorisation part des besoins tirés des feedbacks et du backlog. Importez et
              analysez les feedbacks, puis revenez ici.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/feedbacks">Aller aux feedbacks</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/besoins">Voir les besoins</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <Summary board={board} />
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
            Les valeurs marquées d’une étincelle sont proposées par l’IA (Claude) et restent à
            valider ; les scores, les rangs et le contrôle de capacité sont calculés par le code, à
            l’identique à chaque fois.
            {pending.length > 0
              ? ` ${plural(pending.length, 'item attend', 'items attendent')} une proposition : leur rang est provisoire.`
              : ''}
          </p>
          <Tabs value={tab} onValueChange={(v) => set('vue', v)}>
            <TabsList className="h-auto max-w-full flex-wrap justify-start group-data-horizontal/tabs:h-auto">
              {TABS.map(([t, label]) => (
                <TabsTrigger key={t} value={t}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="pondere" className="pt-2">
              <div className="grid items-start gap-4 lg:grid-cols-[18rem_1fr]">
                <WeightsPanel board={board} />
                <WeightedTable board={board} onOpen={open} />
              </div>
            </TabsContent>
            <TabsContent value="rice" className="space-y-3 pt-2">
              <p className="text-sm text-muted-foreground">
                RICE (Intercom) = portée × impact × confiance ÷ effort. Deux adaptations : la portée
                compte les comptes clients sur 90 jours, l’effort est converti en semaines d’équipe
                ({velocityText(board.team)}). Survolez un score pour sa formule.
              </p>
              <RiceTable board={board} onOpen={open} />
            </TabsContent>
            <TabsContent value="moscow" className="pt-2">
              <MoscowView board={board} onOpen={open} />
            </TabsContent>
            <TabsContent value="comparaison" className="pt-2">
              <ComparisonView board={board} onOpen={open} />
            </TabsContent>
            <TabsContent value="matrice" className="pt-2">
              <MatrixView board={board} onOpen={open} />
            </TabsContent>
            <TabsContent value="mouvements" className="pt-2">
              <ChangesView board={board} onOpen={open} />
            </TabsContent>
          </Tabs>
          {view.excluded.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Écartés car déjà engagés :{' '}
              {view.excluded.map((e) => `${e.id} « ${e.title} »`).join(', ')}.
            </p>
          ) : null}
          <MethodCard board={board} />
        </>
      )}
      <ItemSheet
        key={itemId ?? 'none'}
        board={board}
        itemId={itemId}
        framework={FRAMEWORK_OF[tab]}
        onClose={() => set('item', null)}
      />
    </>
  );
}

/** Page « Priorisation ». */
export function PriorisationPage() {
  const query = usePrioritization();
  if (query.isPending)
    return (
      <>
        <PageHeader page={page} />
        <div className="grid gap-3 sm:grid-cols-4">
          {['a', 'b', 'c', 'd'].map((k) => (
            <Skeleton key={k} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96 w-full" />
      </>
    );
  if (query.isError)
    return (
      <>
        <PageHeader page={page} />
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </>
    );
  return <BoardView view={query.data} />;
}
