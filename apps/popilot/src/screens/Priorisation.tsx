/**
 * « Priorisation » (Arbitrer). The decision is on the V2 tickets and roadmap (`Arbitrage.tsx`,
 * `GET /api/priorities`: capacity, MoSCoW, ranks, what moved). This file keeps the V1's scores as
 * a lighting (revue jury du 24/11, 💣 1): the same core (`rankAll`, `explainRank` of
 * `@popilot/popilot-api/v1`), the weighted score with its presets and weights, and RICE, computed
 * by code on the V1's own evidence. Its MoSCoW, capacity and « ce qui a bougé » are gone from the
 * screen: they contradicted the roadmap's (« 186 / 51,2 »). An item opens beside the list with why
 * it ranks where it does, and its evidence.
 */
import type {
  Framework,
  PrioritizationView,
  PriorityItem,
  Team,
  WeightPresetId,
  Weights,
} from '@popilot/popilot-api/v1';
import {
  allDivergences,
  CRITERIA,
  CRITERION_HELP,
  CRITERION_LABEL,
  capacityCheck,
  diffRankings,
  explainRank,
  IMPACT_LABEL,
  matchingPreset,
  rankAll,
  WEIGHT_MAX,
} from '@popilot/popilot-api/v1';
import {
  AgentBadge,
  Button,
  Card,
  CardContent,
  CardHeader,
  cn,
  EmptyState,
  formatEur,
  formatInt,
  IconChip,
  Mono,
  PageHeader,
  Progress,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  Tabs,
  TabsList,
  TabsTrigger,
  Why,
} from '@popilot/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Lightbulb, Scale, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { keys, useApi } from '../api.ts';
import { EvidenceList } from '../components/evidence.tsx';
import { accounts, eurShort, pts } from '../components/labels.ts';
import { ErrorState, Loading } from '../components/states.tsx';
import { useNavigate } from '../nav.ts';
import { param, withParam } from '../router.ts';
import { Arbitrage, PrioNav } from './Arbitrage.tsx';

/** The lighting's two scores (`vue=eclairage`, `vue=rice`). */
const TABS = [
  ['eclairage', 'Score pondéré', 'weighted'],
  ['rice', 'RICE', 'rice'],
] as const;

function teamOf(view: PrioritizationView): Team {
  return {
    velocityPointsPerSprint: view.team.velocityPointsPerSprint,
    sprintWeeks: view.team.sprintWeeks,
    cycle: {
      label: view.team.cycleLabel,
      sprints: view.team.sprints,
      capacityPoints: view.team.capacityPoints,
    },
  };
}

const dec1 = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** The board: local weights (saved after a pause), the three rankings, the capacity, the diff. */
function useBoard(view: PrioritizationView) {
  const api = useApi();
  const client = useQueryClient();
  const team = useMemo(() => teamOf(view), [view]);
  const rows = useMemo(() => view.items.map((i) => i.row), [view.items]);
  const objectiveIds = useMemo(() => view.objectives.map((o) => o.id), [view.objectives]);
  const [weights, setWeights] = useState<Weights>(view.weights);
  const [focus, setFocus] = useState<string | null>(view.objectiveFocus);
  const [previous, setPrevious] = useState<Map<string, number> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const save = useMutation({
    mutationFn: (w: {
      weights: Weights;
      objectiveFocus: string | null;
      presetId: WeightPresetId | null;
    }) => api.saveWeights(w as Parameters<typeof api.saveWeights>[0]),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.prioritization }),
  });
  const settings = useMemo(
    () => ({ weights, objectiveFocus: focus, team }),
    [weights, focus, team],
  );
  const rankings = useMemo(() => rankAll(rows, settings), [rows, settings]);
  const capacity = useMemo(
    () => capacityCheck(rows, rankings.moscow, team),
    [rows, rankings, team],
  );
  const explainContext = useMemo(
    () => ({ items: view.items, rankings, settings, objectives: view.objectives }),
    [view.items, rankings, settings, view.objectives],
  );
  const divergences = useMemo(() => allDivergences(explainContext), [explainContext]);
  const diff = useMemo(() => {
    if (!view.baseline) return null;
    return diffRankings(view.baseline.rows, rows, {
      framework: 'weighted',
      weights,
      objectiveFocus: focus,
      team,
      fromSnapshotId: view.baseline.id,
      toSnapshotId: 'current',
      label: () => 'retour',
    });
  }, [view.baseline, rows, weights, focus, team]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const commit = (next: Weights, nextFocus: string | null) => {
    setPrevious(rankings.weighted.rank);
    setTimeout(() => setPrevious(null), 4000);
    setWeights(next);
    setFocus(nextFocus);
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () =>
        save.mutate({
          weights: next,
          objectiveFocus: nextFocus,
          presetId: matchingPreset(next, nextFocus, objectiveIds),
        }),
      600,
    );
  };
  return {
    view,
    team,
    rows,
    weights,
    focus,
    presetId: matchingPreset(weights, focus, objectiveIds),
    rankings,
    capacity,
    explainContext,
    divergences,
    diff,
    previous,
    saving: save.isPending,
    setWeight: (c: keyof Weights, v: number) => commit({ ...weights, [c]: v }, focus),
    applyPreset: (id: WeightPresetId) => {
      const p = view.presets.find((x) => x.id === id);
      if (p) commit({ ...p.weights }, p.objectiveFocus);
    },
  };
}
type Board = ReturnType<typeof useBoard>;

function WeightsPanel({ board }: { board: Board }) {
  return (
    <Card className="self-start" data-peek-compact="hide" data-testid="weights">
      <CardHeader
        icon={<IconChip icon={SlidersHorizontal} hue="blue" size="sm" />}
        title="Vos poids"
        description={
          board.saving ? 'Enregistrement…' : 'Le PO choisit ; le classement suit aussitôt'
        }
      />
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5">
          {board.view.presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => board.applyPreset(p.id)}
              title={p.description}
              className={cn(
                'rounded-lg border px-2.5 py-2 text-left text-[12.5px] font-medium transition-colors',
                board.presetId === p.id
                  ? 'border-info-line bg-info-soft text-info-ink'
                  : 'border-border bg-card hover:bg-accent',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        {CRITERIA.map((c) => (
          <label key={c} className="block" title={CRITERION_HELP[c]}>
            <span className="flex items-center justify-between text-[12.5px]">
              <span className="font-medium">{CRITERION_LABEL[c]}</span>
              <span className="font-mono tabular-nums text-muted-foreground">
                {board.weights[c] ?? 0}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={WEIGHT_MAX}
              step={1}
              value={board.weights[c] ?? 0}
              onChange={(e) => board.setWeight(c, Number(e.target.value))}
              className="mt-1 w-full accent-[var(--info)]"
              aria-label={`Poids : ${CRITERION_LABEL[c]}`}
            />
          </label>
        ))}
        {board.focus ? (
          <p className="text-[12px] text-muted-foreground">
            Alignement mesuré sur{' '}
            {board.view.objectives.find((o) => o.id === board.focus)?.label ?? board.focus}.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Delta({ before, after }: { before: number | undefined; after: number }) {
  if (before === undefined || before === after) return null;
  const up = after < before;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums',
        up ? 'text-success-ink' : 'text-danger-ink',
      )}
    >
      {up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
      {Math.abs(before - after)}
    </span>
  );
}

function ItemRow({
  item,
  rank,
  framework,
  board,
  selected,
  compact,
  onOpen,
}: {
  item: PriorityItem;
  rank: number;
  framework: Framework;
  board: Board;
  selected: boolean;
  /** An item is open beside the list: the row keeps its rank, title and category. */
  compact: boolean;
  onOpen: () => void;
}) {
  const score = board.rankings.weightedScores.get(item.id);
  const rice = board.rankings.riceScores.get(item.id) ?? null;
  return (
    <div
      data-testid={`prio-${item.id}`}
      className={cn(
        'relative flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 transition-[border-color,box-shadow] focus-within:ring-2 focus-within:ring-pilot-300',
        selected
          ? 'border-pilot-300 shadow-card ring-1 ring-pilot-200'
          : 'border-border hover:border-border-strong hover:shadow-xs',
      )}
    >
      <span className="w-7 text-center font-display text-[17px] font-semibold tabular-nums">
        {rank}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Mono className="shrink-0 text-[11.5px]">{item.id}</Mono>
          <button
            type="button"
            onClick={onOpen}
            className="min-w-0 truncate text-left text-[13.5px] font-semibold outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
          >
            {item.title}
          </button>
          {framework === 'weighted' ? (
            <Delta before={board.previous?.get(item.id)} after={rank} />
          ) : null}
        </div>
        <div
          className={cn(
            'mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground',
            compact && 'hidden',
          )}
        >
          <span>{accounts(item.row.reach)}</span>
          <span>{eurShort(item.row.arrEUR + item.row.potentialArrEUR)}</span>
          {item.row.effortPoints !== null ? <span>{pts(item.row.effortPoints)}</span> : null}
          {item.proposal ? (
            <span className="inline-flex items-center gap-1 text-agent-ink">
              <Sparkles className="size-3" />
              proposé par l’IA
            </span>
          ) : null}
        </div>
      </div>
      <div className={cn('hidden w-40 shrink-0', !compact && 'sm:block')}>
        {framework === 'rice' ? (
          <div className="text-right font-mono text-[12.5px] tabular-nums">
            {rice === null ? '—' : dec1(rice)}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Progress value={(score?.score ?? 0) * 100} max={100} tone="ink" className="flex-1" />
            <span className="w-8 text-right font-mono text-[12px] tabular-nums">
              {score?.score === null || score === undefined ? '—' : Math.round(score.score * 100)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function ItemBody({ board, item }: { board: Board; item: PriorityItem }) {
  const go = useNavigate();
  const ex = explainRank(item, 'weighted', board.explainContext);
  const score = board.rankings.weightedScores.get(item.id);
  return (
    <div className="space-y-5 px-5 py-5">
      <Card className="p-4">
        <div className="flex items-end gap-3">
          <span className="font-display text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
            {score?.score === null || score === undefined ? '—' : Math.round(score.score * 100)}
          </span>
          <div className="pb-1">
            <div className="text-[13px] font-semibold">sur 100</div>
            <div className="text-[12px] text-muted-foreground">
              {ex.rank ? `${ex.rank}e sur ${board.view.items.length}` : 'pas encore classé'} · RICE
              : {board.rankings.rice.rank.get(item.id) ?? '—'}e
            </div>
          </div>
        </div>
        {score ? (
          <div className="mt-4 space-y-2.5">
            {CRITERIA.map((c) => {
              const v = score.criteria[c];
              return (
                <div
                  key={c}
                  className="grid grid-cols-[96px_1fr_44px] items-center gap-2.5 text-[12.5px]"
                >
                  <span className="text-secondary-foreground">{CRITERION_LABEL[c]}</span>
                  <Progress value={(v.value ?? 0) * 100} max={100} tone="ink" />
                  <span className="text-right font-mono tabular-nums">
                    {v.value === null ? '—' : `${Math.round(v.value * 100)}`}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
        <p className="mt-3 font-mono text-[11.5px] text-muted-foreground">{ex.formula}</p>
      </Card>
      {ex.reasons.length ? <Why>{ex.reasons.map((r) => r.text).join(' ')}</Why> : null}
      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
          Les faits, calculés par le code
        </h3>
        <ul className="pp-prose list-disc pl-5 text-[13.5px]">
          {ex.facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>
      {item.facts.evidence.length ? (
        <section>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            Les retours derrière ce rang ({item.facts.evidence.length})
          </h3>
          <EvidenceList
            rows={[...item.facts.evidence].sort(
              (a, b) =>
                Number(b.inWindow) - Number(a.inWindow) || b.receivedAt.localeCompare(a.receivedAt),
            )}
          />
        </section>
      ) : null}
      {ex.sensitivity.length ? (
        <section>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            Ce qui ferait bouger son rang
          </h3>
          <ul className="pp-prose list-disc pl-5 text-[13.5px]">
            {ex.sensitivity.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {ex.divergences.length ? (
        <section>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            Selon les autres méthodes
          </h3>
          <ul className="space-y-1 text-[13px] text-secondary-foreground">
            {ex.divergences.map((d) => (
              <li key={`${d.itemId}-${d.pair}`}>{d.text}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {item.row.impact !== null ? (
        <p className="text-[12.5px] text-muted-foreground">
          Impact RICE : {IMPACT_LABEL[item.row.impact]} ·{' '}
          {item.proposal ? <AgentBadge size="sm">Proposé par l’IA, corrigeable</AgentBadge> : null}
        </p>
      ) : null}
      {item.kind === 'backlog' ? (
        <Button variant="secondary" size="sm" onClick={() => go(`/tickets/${item.id}`)}>
          Ouvrir le ticket {item.id}
        </Button>
      ) : null}
    </div>
  );
}

function BoardView({
  view,
  selected,
  path,
}: {
  view: PrioritizationView;
  selected?: string;
  path: string;
}) {
  const go = useNavigate();
  const board = useBoard(view);
  const tab: (typeof TABS)[number][0] = param(path, 'vue') === 'rice' ? 'rice' : 'eclairage';
  const framework = TABS.find((t) => t[0] === tab)?.[2] ?? 'weighted';
  const base = withParam('/priorisation', 'vue', tab);
  const open = (id: string) =>
    go(withParam(`/priorisation/${id}`, 'vue', tab === 'eclairage' ? null : tab));
  const byId = new Map(view.items.map((i) => [i.id, i]));
  const order = board.rankings[framework].order;
  const item = selected ? byId.get(selected) : undefined;
  return (
    <SidePeek depth={item ? 1 : 0} onEscape={() => go(base)} className="min-h-0 flex-1">
      <SidePeekPane>
        <div className="@container">
          <PageHeader
            className="px-4 md:px-8"
            eyebrow={
              <>
                <Scale className="size-3.5" />
                Arbitrer
              </>
            }
            title="Priorisation"
            description="L’éclairage de la V1 : score pondéré et RICE, calculés par le code sur ses propres preuves ; ce que l’IA a proposé est marqué. La décision (capacité, MoSCoW, rangs) est dans « L’arbitrage »."
          />
          <div className="space-y-5 px-4 pb-10 md:px-8">
            <div data-peek-compact="hide" className={cn(item && 'hidden')}>
              <PrioNav tab="eclairage" />
            </div>
            <div
              className={cn(
                'flex items-start gap-3 rounded-2xl border border-info-line bg-info-soft px-4 py-3 text-[13px] leading-snug text-info-ink',
                item && 'hidden',
              )}
              data-peek-compact="hide"
              data-testid="lighting"
            >
              <Lightbulb className="mt-0.5 size-4 shrink-0" />
              <span>
                <span className="font-semibold">Un éclairage, pas la décision.</span> Ces scores
                rangent les {formatInt(view.items.length)} besoins et tickets de la V1 (retours
                consolidés en besoins N-0xx) ; la roadmap de la V2 garde ses propres rangs, sa
                capacité et son MoSCoW.
              </span>
            </div>
            <Tabs
              value={tab}
              onValueChange={(v) =>
                go(
                  withParam(
                    selected ? `/priorisation/${selected}` : '/priorisation',
                    'vue',
                    selected && v === 'eclairage' ? null : v,
                  ),
                )
              }
            >
              <TabsList className="flex-wrap">
                {TABS.map(([id, label]) => (
                  <TabsTrigger key={id} value={id}>
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div
              className={cn(
                'grid grid-cols-1 items-start gap-4',
                tab === 'eclairage' && !item && '@4xl:grid-cols-[17rem_minmax(0,1fr)]',
              )}
            >
              {tab === 'eclairage' && !item ? <WeightsPanel board={board} /> : null}
              <div className="space-y-1.5">
                {tab === 'rice' ? (
                  <p className="pb-1 text-[12.5px] text-muted-foreground">
                    RICE = portée × impact × confiance ÷ effort ; la portée compte les comptes
                    clients, l’effort est en semaines d’équipe.
                  </p>
                ) : null}
                {order.map((id, i) => {
                  const it = byId.get(id);
                  return it ? (
                    <ItemRow
                      key={id}
                      item={it}
                      rank={i + 1}
                      framework={framework}
                      board={board}
                      selected={id === selected}
                      compact={Boolean(item)}
                      onOpen={() => open(id)}
                    />
                  ) : null;
                })}
                {board.divergences.length ? (
                  <p className="pt-2 text-[12px] text-muted-foreground">
                    {board.divergences.length} items sont classés très différemment selon la méthode
                    : ouvrez-les pour voir pourquoi.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </SidePeekPane>
      <SidePeekPanel
        level={1}
        open={Boolean(item)}
        eyebrow={item ? `${item.id} · éclairage de la V1` : undefined}
        title={item?.title ?? ''}
        subtitle={
          item
            ? `${accounts(item.row.reach)} · ${formatEur(item.row.arrEUR + item.row.potentialArrEUR)} en jeu`
            : undefined
        }
        onClose={() => go(base)}
        backLabel="Retour au classement"
      >
        {item ? <ItemBody board={board} item={item} /> : null}
      </SidePeekPanel>
    </SidePeek>
  );
}

/** The V1's scores, as a lighting: `/priorisation?vue=eclairage`, `?vue=rice`, `/priorisation/<id>`. */
function Eclairage({ selected, path }: { selected?: string; path: string }) {
  const api = useApi();
  const view = useQuery({ queryKey: keys.prioritization, queryFn: () => api.prioritization() });
  if (view.isPending) return <Loading />;
  if (view.isError) return <ErrorState error={view.error} retry={() => void view.refetch()} />;
  if (!view.data.items.length)
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <EmptyState icon={Scale} hue="blue" title="Rien à éclairer pour l’instant" />
      </div>
    );
  return <BoardView view={view.data} selected={selected} path={path} />;
}

export function Priorisation({ selected, path }: { selected?: string; path: string }) {
  const vue = param(path, 'vue');
  // The decision first (the V2 roadmap); the V1's scores only when asked, or for one of its items.
  if (!selected && (vue === null || vue === 'roadmap' || vue === 'bouge'))
    return (
      <Arbitrage
        tab={vue === 'bouge' ? 'bouge' : 'roadmap'}
        fallback={<Eclairage selected={selected} path={path} />}
      />
    );
  return <Eclairage selected={selected} path={path} />;
}
