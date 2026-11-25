/**
 * « Priorisation » (Arbitrer) on the V2 tickets and roadmap (revue jury du 24/11, 💣 1), redrawn
 * after Blaise's feedback (25/11: « trop proche de Tickets »): it shows the arbitration, not the
 * tickets. The cycle's capacity and its MoSCoW load against the DSDM ceilings; the cycle line by
 * line in the arbitration's order (Must, Should, Could), with the running total against the
 * capacity, who asks and the RICE lighting; beside it, what moved and why; then the medium and
 * long terms and the open tickets outside the roadmap. The same figures as the dashboard's
 * « Arbitrer » card and the Tickets screen (`GET /api/priorities`). The V1's RICE and weighted
 * score stay as a lighting (`Priorisation.tsx`).
 */
import {
  ApiError,
  type Priorities,
  type PriorityMove,
  type PriorityRow,
} from '@popilot/popilot-api';
import {
  AgentBadge,
  Badge,
  Card,
  CardContent,
  CardHeader,
  cn,
  EmptyState,
  IconChip,
  Mono,
  PageHeader,
  PriorityBadge,
  plural,
  Tabs,
  TabsList,
  TabsTrigger,
  Why,
} from '@popilot/ui';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarRange,
  CircleCheck,
  Gauge,
  History,
  Lightbulb,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { keys, useApi } from '../api.ts';
import { BlockEyebrow } from '../components/blocks.tsx';
import { eurShort, HORIZON, PRIORITY, prospectsLabel, pts, when } from '../components/labels.ts';
import { ErrorState, Loading, Page, PageBody } from '../components/states.tsx';
import { useNavigate } from '../nav.ts';
import { withParam } from '../router.ts';

const DEMO_DAY = '2026-11-27';
const dec1 = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** The three views of « Priorisation »: the arbitration, what moved, the V1's lighting. */
export type PrioTab = 'roadmap' | 'bouge' | 'eclairage';

export function PrioNav({ tab, moves }: { tab: PrioTab; moves?: number }) {
  const go = useNavigate();
  return (
    <Tabs
      value={tab}
      onValueChange={(v) =>
        go(withParam('/priorisation', 'vue', v === 'roadmap' ? null : (v as PrioTab)))
      }
    >
      <TabsList className="flex-wrap" data-testid="prio-nav">
        <TabsTrigger value="roadmap">L’arbitrage</TabsTrigger>
        <TabsTrigger value="bouge" count={moves || undefined} countTone="agent">
          Ce qui a bougé
        </TabsTrigger>
        <TabsTrigger value="eclairage">Éclairage : scores de la V1</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

const MOSCOW_ORDER = ['must', 'should', 'could', 'wont'] as const;
const MOSCOW_WORD = { must: 'Must', should: 'Should', could: 'Could', wont: 'Won’t' } as const;
/** The MoSCoW scale in one hue (blue, the PO's choice; never the agent's cyan), as `PriorityBadge`. */
const MOSCOW_FILL = {
  must: 'bg-info',
  should: 'bg-info/55',
  could: 'bg-info/25',
  wont: 'bg-ink-300',
} as const;

/**
 * The cycle's capacity, as the arbitration reads it: its MoSCoW load on one bar against the two
 * DSDM ceilings (marked and named on the bar), the verdict, and the margin left.
 */
function CycleCard({ cycle }: { cycle: Priorities['cycle'] }) {
  const cap = cycle.capacityPoints || 1;
  const parts = (['must', 'should', 'could'] as const).filter((k) => cycle.load[k] > 0);
  const total = cycle.load.must + cycle.load.should + cycle.load.could;
  const mustShould = cycle.load.must + cycle.load.should;
  const margin = cycle.capacityPoints - total;
  const figures = [
    {
      label: 'Must',
      value: cycle.load.must,
      cap: cycle.mustCapPoints,
      note: 'plafond 60 %',
      over: cycle.load.must > cycle.mustCapPoints,
    },
    {
      label: 'Must + Should',
      value: mustShould,
      cap: cycle.mustShouldCapPoints,
      note: 'plafond 80 %',
      over: mustShould > cycle.mustShouldCapPoints,
    },
    {
      label: 'Total',
      value: total,
      cap: cycle.capacityPoints,
      note: margin >= 0 ? `${pts(margin)} de marge` : `${pts(-margin)} de trop`,
      over: total > cycle.capacityPoints,
    },
  ];
  return (
    <Card className="p-5" data-testid="prio-cycle">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <IconChip icon={Gauge} hue="blue" size="sm" />
        <div className="min-w-0">
          <div className="text-[14px] font-semibold">Capacité du cycle : {cycle.label}</div>
          <div className="text-[12.5px] text-muted-foreground">{cycle.period}</div>
        </div>
        <Badge
          size="sm"
          tone={cycle.fits ? 'success' : 'danger'}
          icon={cycle.fits ? CircleCheck : TriangleAlert}
          className="ml-auto"
        >
          {cycle.fits ? 'Plafonds DSDM tenus' : 'Plafond DSDM dépassé'}
        </Badge>
      </div>
      <div className="mt-5 grid grid-cols-1 items-end gap-5 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <div className="relative h-4 rounded-full bg-muted">
            <div className="flex h-full gap-[2px] overflow-hidden rounded-full">
              {parts.map((k) => (
                <div
                  key={k}
                  className={cn('h-full first:rounded-l-full', MOSCOW_FILL[k])}
                  style={{ width: `${(cycle.load[k] / cap) * 100}%` }}
                  title={`${MOSCOW_WORD[k]} : ${dec1(cycle.load[k])} points`}
                />
              ))}
            </div>
            {[
              { at: cycle.mustCapPoints, label: '60 %' },
              { at: cycle.mustShouldCapPoints, label: '80 %' },
            ].map((m) => (
              <span
                key={m.label}
                aria-hidden
                className="absolute -top-1.5 -bottom-1.5 w-[2px] rounded-full bg-ink-900"
                style={{ left: `${(m.at / cap) * 100}%` }}
              >
                <span className="absolute -top-4 left-1/2 -translate-x-1/2 font-mono text-[10.5px] text-muted-foreground">
                  {m.label}
                </span>
              </span>
            ))}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
            {parts.map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn('size-2.5 rounded-[3px]', MOSCOW_FILL[k])} />
                {MOSCOW_WORD[k]} {pts(cycle.load[k])}
              </span>
            ))}
            <span>Capacité {pts(cycle.capacityPoints)}</span>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-x-5 gap-y-1">
          {figures.map((f) => (
            <div key={f.label}>
              <dt className="text-[11.5px] font-medium text-muted-foreground">{f.label}</dt>
              <dd className="mt-0.5 whitespace-nowrap tabular-nums">
                <span
                  className={cn(
                    'font-display text-[20px] font-semibold tracking-[-0.02em]',
                    f.over && 'text-danger-ink',
                  )}
                >
                  {dec1(f.value)}
                </span>
                <span className="text-[12.5px] text-muted-foreground"> / {dec1(f.cap)}</span>
              </dd>
              <dd className="text-[11.5px] text-muted-foreground">{f.note}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

/** What the agent did to a line, waiting in « À valider »: short, its full words in the tooltip. */
function ChangeMark({ row }: { row: PriorityRow }) {
  if (!row.change) return null;
  const what =
    row.change === 'created' ? 'Créé' : row.change === 'moved' ? 'Déplacé' : 'Mis à jour';
  return (
    <span title={`${what} par l’agent, à valider`} className="relative z-[1] shrink-0">
      <AgentBadge size="sm">à valider</AgentBadge>
    </span>
  );
}

/** Who asks, on one line: « 2 clients · 173 k€ + 3 prosp. » (the whole in the tooltip). */
function reachLine(row: PriorityRow): { short: string; full: string } {
  const customers = row.accountCount
    ? `${plural(row.accountCount, 'client')} · ${eurShort(row.arrEur)}`
    : 'aucun client';
  return {
    short: row.prospectCount ? `${customers} + ${row.prospectCount} prosp.` : customers,
    full: row.prospectCount ? `${customers} + ${prospectsLabel(row)}` : customers,
  };
}

/**
 * One line of the arbitration (not a ticket's card): its rank, the version, its points and where
 * they bring the cycle (the running total against the capacity), who asks, the RICE lighting and
 * what the agent changed. The line opens the ticket; its justification is its tooltip.
 */
function ArbitrationLine({
  row,
  running,
  capacity,
}: {
  row: PriorityRow;
  /** Points of the cycle up to and with this line. */
  running: number | null;
  capacity: number | null;
}) {
  const go = useNavigate();
  return (
    <div
      className="relative grid grid-cols-[1.75rem_minmax(0,1fr)_2.75rem] items-center gap-x-3 border-t border-border px-3 py-2 text-[13px] transition-colors first:border-t-0 focus-within:bg-accent hover:bg-accent/60 md:grid-cols-[1.75rem_minmax(0,1fr)_2.75rem_6.5rem_10rem_2.75rem]"
      data-testid={`prio-row-${row.ticketId}${row.version ? `-${row.version}` : ''}`}
      title={row.justification ?? undefined}
    >
      <span className="text-center font-mono text-[12.5px] tabular-nums text-muted-foreground">
        {row.rank ?? '—'}
      </span>
      <div className="flex min-w-0 items-center gap-2">
        <Mono className="shrink-0 text-[11.5px]">{row.ticketId}</Mono>
        {row.version ? (
          <Badge size="sm" tone="outline" className="shrink-0">
            {row.version}
          </Badge>
        ) : null}
        <button
          type="button"
          onClick={() => go(`/tickets/${row.ticketId}`)}
          className="min-w-0 truncate text-left font-medium outline-none after:absolute after:inset-0 after:content-['']"
        >
          {row.versionTitle ?? row.title}
        </button>
        <ChangeMark row={row} />
      </div>
      <span className="text-right font-mono text-[12.5px] tabular-nums">
        {row.points !== null ? dec1(row.points) : '—'}
      </span>
      <span className="hidden md:block" aria-hidden={running === null}>
        {running !== null && capacity ? (
          <span
            className="flex items-center gap-1.5"
            title={`${dec1(running)} / ${dec1(capacity)} pts`}
          >
            <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <span
                className={cn(
                  'absolute inset-y-0 left-0 rounded-full',
                  running > capacity ? 'bg-danger' : 'bg-ink-400',
                )}
                style={{ width: `${Math.min(100, (running / capacity) * 100)}%` }}
              />
            </span>
            <span className="w-7 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
              {Math.round(running)}
            </span>
          </span>
        ) : null}
      </span>
      <span
        className="hidden truncate text-right text-[12px] tabular-nums text-secondary-foreground md:block"
        title={reachLine(row).full}
      >
        {reachLine(row).short}
      </span>
      <span
        className="hidden text-right font-mono text-[12px] tabular-nums text-muted-foreground md:block"
        title="RICE de la V2 : un éclairage, pas la décision"
      >
        {row.rice ? dec1(row.rice.score) : '—'}
      </span>
    </div>
  );
}

/** The head of the lines' columns (from md up). */
function LinesHead({ withRunning }: { withRunning: boolean }) {
  return (
    <div className="hidden grid-cols-[1.75rem_minmax(0,1fr)_2.75rem_6.5rem_10rem_2.75rem] gap-x-3 px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground md:grid">
      <span className="text-center">Rang</span>
      <span>Version</span>
      <span className="text-right">Points</span>
      <span>{withRunning ? 'Cumul du cycle' : ''}</span>
      <span className="text-right">Qui l’attend</span>
      <span className="text-right" title="Un éclairage, pas la décision">
        RICE
      </span>
    </div>
  );
}

/**
 * The cycle, line by line: Must, then Should, then Could (the arbitration's order), each with its
 * points against its DSDM ceiling; the running total shows where the capacity ends.
 */
function CycleLines({
  h,
  cycle,
}: {
  h: Priorities['horizons'][number];
  cycle: Priorities['cycle'];
}) {
  let running = 0;
  const groups = MOSCOW_ORDER.map((m) => ({
    m,
    rows: h.rows
      .filter((r) => (r.moscow ?? 'could') === m)
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)),
  })).filter((g) => g.rows.length);
  const ceiling: Record<(typeof MOSCOW_ORDER)[number], string | null> = {
    must: `plafond ${dec1(cycle.mustCapPoints)} (60 %)`,
    should: `Must + Should : plafond ${dec1(cycle.mustShouldCapPoints)} (80 %)`,
    could: null,
    wont: 'hors du cycle',
  };
  return (
    <Card data-testid={`prio-horizon-${h.id}`}>
      <CardHeader
        icon={<IconChip icon={CalendarRange} hue="blue" size="sm" />}
        title={`Le cycle, ligne par ligne : ${h.label.toLowerCase()}`}
        description={`${h.period} · ${plural(h.rows.length, 'version')} · ordre d’arbitrage : Must, Should, Could`}
        actions={
          <span className="text-[13px] tabular-nums text-muted-foreground">
            <strong className="text-foreground">{dec1(h.points)}</strong>
            {h.capacityPoints !== null ? ` / ${dec1(h.capacityPoints)}` : ''} pts
          </span>
        }
      />
      <CardContent className="space-y-4">
        <LinesHead withRunning />
        {groups.map((g) => {
          const sum = g.rows.reduce((n, r) => n + (r.points ?? 0), 0);
          return (
            <section key={g.m}>
              <div className="mb-1.5 flex flex-wrap items-center gap-2 px-1">
                <PriorityBadge value={g.m} size="sm" />
                <span className="text-[12.5px] font-semibold tabular-nums">{pts(sum)}</span>
                {ceiling[g.m] ? (
                  <span className="text-[12px] text-muted-foreground">· {ceiling[g.m]}</span>
                ) : null}
              </div>
              <div className="overflow-hidden rounded-xl border border-border">
                {g.rows.map((r) => {
                  running += g.m === 'wont' ? 0 : (r.points ?? 0);
                  return (
                    <ArbitrationLine
                      key={`${r.ticketId}-${r.version ?? ''}`}
                      row={r}
                      running={g.m === 'wont' ? null : running}
                      capacity={h.capacityPoints}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}
        {!groups.length ? (
          <p className="py-2 text-[13px] text-muted-foreground">Rien de planifié dans ce cycle.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** A later horizon: its lines, compact (rank, version, points, MoSCoW). */
function LaterHorizon({ h }: { h: Priorities['horizons'][number] }) {
  const go = useNavigate();
  return (
    <Card data-testid={`prio-horizon-${h.id}`}>
      <CardHeader
        icon={<IconChip icon={CalendarRange} hue="ink" size="sm" />}
        title={h.label}
        description={`${h.period} · ${plural(h.rows.length, 'version')}`}
        actions={
          <span className="text-[13px] tabular-nums text-muted-foreground">
            <strong className="text-foreground">{dec1(h.points)}</strong>
            {h.capacityPoints !== null ? ` / ${dec1(h.capacityPoints)}` : ''} pts
          </span>
        }
      />
      <CardContent>
        {h.rows.length ? (
          <ul className="overflow-hidden rounded-xl border border-border">
            {h.rows.map((r) => (
              <li
                key={`${r.ticketId}-${r.version ?? ''}`}
                className="relative flex items-center gap-2 border-t border-border px-3 py-2 text-[13px] first:border-t-0 hover:bg-accent/60"
                data-testid={`prio-row-${r.ticketId}${r.version ? `-${r.version}` : ''}`}
                title={r.justification ?? undefined}
              >
                <span className="w-5 shrink-0 text-center font-mono text-[12px] tabular-nums text-muted-foreground">
                  {r.rank ?? '—'}
                </span>
                <Mono className="shrink-0 text-[11.5px]">{r.ticketId}</Mono>
                {r.version ? (
                  <Badge size="sm" tone="outline" className="shrink-0">
                    {r.version}
                  </Badge>
                ) : null}
                <button
                  type="button"
                  onClick={() => go(`/tickets/${r.ticketId}`)}
                  className="min-w-0 flex-1 truncate text-left font-medium outline-none after:absolute after:inset-0 after:content-['']"
                >
                  {r.versionTitle ?? r.title}
                </button>
                <ChangeMark row={r} />
                <span className="shrink-0 font-mono text-[12px] tabular-nums text-muted-foreground">
                  {r.points !== null ? `${dec1(r.points)} pts` : ''}
                </span>
                {r.moscow ? (
                  <PriorityBadge value={r.moscow} size="sm" className="shrink-0" />
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-2 text-[13px] text-muted-foreground">Rien de planifié ici.</p>
        )}
      </CardContent>
    </Card>
  );
}

/** The fields of a move that changed, « Should → Must », « rang 3 → 1 ». */
function moveParts(m: PriorityMove): ReactNode[] {
  const out: ReactNode[] = [];
  const b = m.before;
  const a = m.after;
  if (b.horizon !== a.horizon)
    out.push(
      `${b.horizon ? HORIZON[b.horizon] : 'Hors roadmap'} → ${a.horizon ? HORIZON[a.horizon] : 'hors roadmap'}`,
    );
  if (b.moscow !== a.moscow)
    out.push(
      `${b.moscow ? MOSCOW_WORD[b.moscow] : '—'} → ${a.moscow ? MOSCOW_WORD[a.moscow] : 'hors du cycle'}`,
    );
  if (b.priority !== a.priority)
    out.push(
      `priorité ${b.priority ? PRIORITY[b.priority] : '—'} → ${a.priority ? PRIORITY[a.priority] : '—'}`,
    );
  if (b.rank !== a.rank && b.horizon === a.horizon)
    out.push(`rang ${b.rank ?? '—'} → ${a.rank ?? '—'}`);
  return out;
}

/** Whether a move brings a version into the cycle (up) or takes it out (down). */
function moveDirection(m: PriorityMove): 'in' | 'out' | null {
  if (m.after.horizon === 'short' && m.before.horizon !== 'short') return 'in';
  if (m.before.horizon === 'short' && m.after.horizon !== 'short') return 'out';
  return null;
}

function MoveStatus({ m }: { m: PriorityMove }) {
  if (m.rejected)
    return (
      <Badge size="sm" tone="neutral" icon={Undo2}>
        Refusé, défait
      </Badge>
    );
  if (m.pending) return <AgentBadge size="sm">Proposé par l’agent, à valider</AgentBadge>;
  return (
    <Badge size="sm" tone="success">
      {m.by === 'po' ? 'Décidé par le PO' : 'Validé'}
    </Badge>
  );
}

function MoveCard({ m, compact = false }: { m: PriorityMove; compact?: boolean }) {
  const go = useNavigate();
  const dir = moveDirection(m);
  return (
    <div className={cn('rounded-xl border border-border bg-card p-3', m.rejected && 'opacity-60')}>
      <div className="flex flex-wrap items-center gap-2">
        {dir ? (
          <span
            className={cn(
              'inline-flex size-5 items-center justify-center rounded-full',
              dir === 'in' ? 'bg-info-soft text-info-ink' : 'bg-warning-soft text-warning-ink',
            )}
            title={dir === 'in' ? 'Entre dans le cycle' : 'Sort du cycle'}
          >
            {dir === 'in' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
          </span>
        ) : null}
        <Mono className="text-[12px]">{m.ticketId}</Mono>
        {m.version ? (
          <Badge size="sm" tone="outline">
            {m.version}
          </Badge>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{m.title}</span>
        {compact ? null : (
          <span className="text-[11.5px] text-muted-foreground">{when(m.at, DEMO_DAY)}</span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {moveParts(m).map((p, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a few static parts, never reordered
          <Badge key={i} size="sm" tone="warning" icon={ArrowRight}>
            {p}
          </Badge>
        ))}
        {compact ? null : <MoveStatus m={m} />}
      </div>
      <p
        className={cn(
          'mt-2 text-[12.5px] leading-snug text-secondary-foreground',
          compact && 'line-clamp-3',
        )}
        title={compact ? m.reason : undefined}
      >
        <span className="font-semibold text-foreground">Pourquoi : </span>
        {m.reason}
      </p>
      {compact ? (
        <div className="mt-2">
          <MoveStatus m={m} />
        </div>
      ) : null}
      {m.reviewGroupId && m.pending ? (
        <button
          type="button"
          onClick={() => go(`/a-valider/${m.reviewGroupId}`)}
          className="mt-1.5 text-[12.5px] font-semibold text-agent-ink hover:underline"
        >
          Voir dans « À valider » →
        </button>
      ) : null}
    </div>
  );
}

function MovesView({ moves }: { moves: PriorityMove[] }) {
  if (!moves.length)
    return (
      <Card>
        <EmptyState
          icon={History}
          hue="violet"
          title="Rien n’a bougé"
          description="Depuis l’état d’avant de la démo, aucune version n’a changé d’horizon, de MoSCoW, de priorité ni de rang. Lancez un test en direct : l’arbitrage de l’agent apparaîtra ici, à valider."
        />
      </Card>
    );
  return (
    <div className="space-y-2" data-testid="prio-moves">
      {moves.map((m) => (
        <MoveCard key={m.id} m={m} />
      ))}
    </div>
  );
}

/** Beside the cycle: what moved and why (the latest), then the scores' lighting. */
function MovesAside({ moves, lighting }: { moves: PriorityMove[]; lighting: string }) {
  const go = useNavigate();
  const shown = moves.slice(0, 4);
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3 2xl:grid-cols-1">
      <Card data-testid="prio-moves-aside" className="lg:col-span-2 2xl:col-span-1">
        <CardHeader
          icon={<IconChip icon={History} hue="violet" size="sm" />}
          title="Ce qui a bougé, et pourquoi"
          description={
            moves.length
              ? `${plural(moves.length, 'mouvement')} depuis l’état d’avant`
              : 'Rien depuis l’état d’avant'
          }
        />
        <CardContent className="grid grid-cols-1 gap-2 md:grid-cols-2 2xl:grid-cols-1">
          {shown.length ? (
            shown.map((m) => <MoveCard key={m.id} m={m} compact />)
          ) : (
            <p className="text-[12.5px] leading-snug text-muted-foreground md:col-span-2 2xl:col-span-1">
              Lancez un test en direct : l’arbitrage de l’agent (ce qui entre dans le cycle, ce qui
              en sort) apparaît ici, avec sa raison, à valider.
            </p>
          )}
          {moves.length > shown.length ? (
            <button
              type="button"
              onClick={() => go(withParam('/priorisation', 'vue', 'bouge'))}
              className="justify-self-start text-[12.5px] font-semibold text-agent-ink hover:underline md:col-span-2 2xl:col-span-1"
            >
              Tout voir ({moves.length}) →
            </button>
          ) : null}
        </CardContent>
      </Card>
      <Card data-testid="prio-lighting-aside">
        <CardHeader
          icon={<IconChip icon={Lightbulb} hue="amber" size="sm" />}
          title="L’éclairage des scores"
          description="Un éclairage, pas la décision"
        />
        <CardContent className="space-y-2.5">
          <p className="text-[12.5px] leading-snug text-secondary-foreground">
            La colonne RICE vient des tickets de la V2. Le score pondéré et le RICE de la V1,
            calculés par le code sur leurs propres preuves, montrent ce qu’un autre classement
            changerait.
          </p>
          <p className="text-[12px] leading-snug text-muted-foreground">{lighting}</p>
          <button
            type="button"
            onClick={() => go(withParam('/priorisation', 'vue', 'eclairage'))}
            className="text-[12.5px] font-semibold text-agent-ink hover:underline"
          >
            Voir les scores de la V1 →
          </button>
        </CardContent>
      </Card>
    </div>
  );
}

export function Arbitrage({
  tab,
  fallback,
}: {
  tab: 'roadmap' | 'bouge';
  /** Shown when the server does not serve `/api/priorities` yet (404): the V1's lighting. */
  fallback: ReactNode;
}) {
  const api = useApi();
  const view = useQuery({ queryKey: keys.priorities, queryFn: () => api.priorities() });
  if (view.isPending) return <Loading />;
  if (view.isError && view.error instanceof ApiError && view.error.status === 404) return fallback;
  if (view.isError) return <ErrorState error={view.error} retry={() => void view.refetch()} />;
  const p = view.data;
  const short = p.horizons.find((h) => h.id === 'short');
  const later = p.horizons.filter((h) => h.id !== 'short');
  return (
    <Page>
      <PageHeader
        className="px-4 md:px-8"
        eyebrow={<BlockEyebrow block="arbitrer" />}
        title="Priorisation"
        description="L’arbitrage : ce qui entre dans le cycle, ce qui attend, ce qui en sort, et pourquoi. Le contenu des tickets (story, critères) est dans « Tickets »."
      />
      <PageBody>
        <PrioNav tab={tab} moves={p.moves.length} />
        {tab === 'bouge' ? (
          <MovesView moves={p.moves} />
        ) : (
          <>
            <CycleCard cycle={p.cycle} />
            {/* The lines need the width (a title, then six columns): beside them on a wide
                screen, « Ce qui a bougé » and the lighting go under them below 1 536 px. */}
            <div className="grid grid-cols-1 items-start gap-5 2xl:grid-cols-12">
              <div className="space-y-5 2xl:col-span-8">
                {short ? <CycleLines h={short} cycle={p.cycle} /> : null}
              </div>
              <div className="2xl:col-span-4">
                <MovesAside moves={p.moves} lighting={p.lighting} />
              </div>
            </div>
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
              {later.map((h) => (
                <LaterHorizon key={h.id} h={h} />
              ))}
            </div>
            {p.unplanned.length ? (
              <Card data-testid="prio-unplanned">
                <CardHeader
                  icon={<IconChip icon={Lightbulb} hue="amber" size="sm" />}
                  title="Hors roadmap"
                  description={`${plural(p.unplanned.length, 'ticket ouvert', 'tickets ouverts')}, par priorité`}
                />
                <CardContent>
                  <div className="overflow-hidden rounded-xl border border-border">
                    {p.unplanned.map((r) => (
                      <ArbitrationLine key={r.ticketId} row={r} running={null} capacity={null} />
                    ))}
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </>
        )}
        {tab === 'bouge' ? <Why>{p.lighting}</Why> : null}
      </PageBody>
    </Page>
  );
}
