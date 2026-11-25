/**
 * The real-time dashboard: the cockpit (where the live test's arrivals stand, stage by stage, and
 * what the agent does right now), the key figures, the three blocks of the subject, the live feed
 * (each arrival, its steps, their model, duration, cost, input, output and log) and the
 * instruments (rhythm, cost by step, arrivals by channel, LLMOps, triggers).
 */
import { ApiError, type Dashboard as DashboardView, type Run } from '@popilot/popilot-api';
import {
  agentToast,
  Badge,
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  channel,
  cn,
  DonutChart,
  EmptyState,
  formatDuration,
  formatInt,
  formatPercent,
  formatTime,
  formatUsd,
  formatWeekday,
  IconChip,
  KeyValues,
  Kpi,
  LiveTimeline,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  PageHeader,
  Progress,
  plural,
  Tabs,
  TabsList,
  TabsTrigger,
  type TimelineRunData,
  toast,
} from '@popilot/ui';
import { reportWorldReset } from '@popilot/ui/bridge';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Cpu,
  Inbox,
  ListChecks,
  LoaderCircle,
  MessageSquareQuote,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Scale,
  ShieldCheck,
  SquareKanban,
  Timer,
  UserMinus,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { keys, useApi } from '../api.ts';
import { accessWording, modelName } from '../components/labels.ts';
import { ErrorState, Loading, Page, PageBody } from '../components/states.tsx';
import { useDashboard } from '../live.tsx';

const DAYS: Record<string, string> = {
  mon: 'lundi',
  tue: 'mardi',
  wed: 'mercredi',
  thu: 'jeudi',
  fri: 'vendredi',
  sat: 'samedi',
  sun: 'dimanche',
};

/** A run as the timeline of `@popilot/ui` draws it. */
export function toTimeline(run: Run): TimelineRunData {
  const done = run.steps.filter((s) => s.status !== 'pending' && s.status !== 'running').length;
  return {
    id: run.id,
    at: formatTime(run.at, true),
    status:
      run.status === 'queued' || run.status === 'running'
        ? 'running'
        : run.status === 'error'
          ? 'warning'
          : run.status,
    channel: run.channel ?? undefined,
    title: run.title,
    meta: run.meta ?? undefined,
    summary:
      run.status === 'running' || run.status === 'queued'
        ? `${done} ${done > 1 ? 'étapes' : 'étape'} · ${formatDuration(run.durationMs)}`
        : run.status === 'skipped'
          ? (run.outcome ?? 'Sans suite')
          : run.original
            ? `${plural(run.steps.length, 'étape')} · rejoué · ${formatDuration(run.original.ms)} · ${formatUsd(run.original.usd)} d’origine`
            : `${plural(run.steps.length, 'étape')} · ${formatDuration(run.durationMs)} · ${formatUsd(run.costUsd)}`,
    steps: run.steps.map((s) => ({
      id: s.id,
      label: s.label,
      status: s.status,
      detail: s.detail ? accessWording(s.detail) : undefined,
      input: s.input ?? undefined,
      output: s.output ? accessWording(s.output) : undefined,
      model: s.model ?? undefined,
      durationMs: s.durationMs ?? undefined,
      costUsd: s.costUsd ?? undefined,
      at: s.startedAt ? formatTime(s.startedAt, true) : undefined,
      log: s.log.length ? s.log.map(accessWording) : undefined,
      // A replayed answer: « rejoué », with the original call's duration and price (🔥 2).
      replayed: s.original ? { durationMs: s.original.ms, costUsd: s.original.usd } : undefined,
    })),
  };
}

/** The live test's timer, ticking between two events. */
function useElapsed(view: DashboardView['liveTest']): number {
  const [now, setNow] = useState(() => Date.now());
  const [base, setBase] = useState(() => ({ at: Date.now(), elapsed: view?.elapsedMs ?? 0 }));
  useEffect(() => setBase({ at: Date.now(), elapsed: view?.elapsedMs ?? 0 }), [view?.elapsedMs]);
  const running = view?.state === 'running' || view?.state === 'consolidating';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [running]);
  return running ? base.elapsed + (now - base.at) : (view?.elapsedMs ?? 0);
}

function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const TOOL_NAMES: Record<string, string> = {
  support: 'Support',
  inbox: 'Mail',
  feedback: 'Retours clients',
  backoffice: 'Back-office',
  jalon: 'Jalon',
};

function joinFr(words: string[]): string {
  return words.length <= 1
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`;
}

/**
 * During a live test the consolidation waits for all its elements (N = the test's size, as the
 * orchestration decides), not for the N of the settings: « 6 » was shown for a test of 13.
 */
function testBatch(view: DashboardView): number | null {
  const test = view.liveTest;
  return test && (test.state === 'running' || test.state === 'consolidating') ? test.size : null;
}

/** « à 6 éléments », or « à la fin du test (13 éléments) ». */
function batchWhen(view: DashboardView): string {
  const size = testBatch(view);
  return size
    ? `à la fin du test (${plural(size, 'élément')})`
    : `à ${plural(view.triggers.batchSize, 'élément')}`;
}

function Cockpit({ view }: { view: DashboardView }) {
  const test = view.liveTest;
  const elapsed = useElapsed(test);
  const lastBatch = formatTime(view.lastValidationAt);
  return (
    <Card variant="cockpit" className="overflow-hidden" data-testid="cockpit">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_100%_0%,oklch(0.635_0.109_212/0.32),transparent_60%),radial-gradient(40%_70%_at_0%_100%,oklch(0.55_0.2_285/0.25),transparent_60%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(180deg,black,transparent_85%)]"
      />
      <div className="relative px-4 pt-5 pb-5 md:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-2 text-[12px] font-semibold ring-1 ring-white/15 ring-inset">
            {test ? (
              <Radio className="size-3.5 text-pilot-300" />
            ) : (
              <Pause className="size-3.5 text-white/60" />
            )}
            {test
              ? test.state === 'done'
                ? 'Test en direct terminé'
                : test.state === 'consolidating'
                  ? 'Consolidation'
                  : 'Test en direct'
              : 'En veille'}
          </span>
          <span className="text-[13px] text-white/70">
            {test
              ? `Scénario « ${test.scenarioName} » lancé à ${formatTime(test.startedAt)} · ${plural(test.size, 'élément')} ${test.size > 1 ? 'arrivent' : 'arrive'} dans ${joinFr(test.tools.map((t) => TOOL_NAMES[t] ?? t))}`
              : `Tout est lu et validé depuis ${lastBatch}. L’agent attend le prochain retour.`}
          </span>
          {test ? (
            <div className="ml-auto flex w-full min-w-60 items-center gap-3 sm:w-auto">
              <span
                className="font-mono text-[12px] text-white/60 tabular-nums"
                data-testid="timer"
              >
                {clock(elapsed)}
              </span>
              <Progress
                value={test.arrived}
                max={test.size}
                className="h-1.5 flex-1 bg-white/12"
                label="Avancement du test"
              />
              <span className="text-[12.5px] font-semibold tabular-nums" data-testid="progress">
                {test.arrived} sur {test.size}
              </span>
            </div>
          ) : (
            <span className="ml-auto text-[12.5px] text-white/55">
              Lancez un test en direct : l’agent travaille sous vos yeux.
            </span>
          )}
        </div>

        <ol className="mt-5 grid grid-cols-4 gap-y-4 gap-x-2 md:grid-cols-7">
          {view.pipeline.map((s, i) => (
            <li key={s.id} className="relative" data-testid={`stage-${s.id}`} data-state={s.state}>
              {i < view.pipeline.length - 1 ? (
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-[19px] left-[calc(50%+26px)] hidden h-[2px] w-[calc(100%-44px)] rounded-full md:block',
                    s.state === 'done'
                      ? 'bg-[linear-gradient(90deg,#3ddc97,#3ddc97aa)]'
                      : s.state === 'running'
                        ? 'animate-shimmer bg-[linear-gradient(90deg,var(--color-pilot-400),transparent)] bg-[length:200%_100%]'
                        : 'bg-white/12',
                  )}
                />
              ) : null}
              <div className="flex flex-col items-center text-center">
                <span
                  className={cn(
                    'relative inline-flex size-10 items-center justify-center rounded-2xl font-display text-[19px] font-semibold tabular-nums transition-all duration-300',
                    s.state === 'done' && 'bg-white/10 text-white ring-1 ring-white/15 ring-inset',
                    s.state === 'running' &&
                      'bg-pilot-500 text-white shadow-[0_0_0_5px_oklch(0.635_0.109_212/0.25),0_8px_24px_-6px_var(--color-pilot-500)]',
                    s.state === 'pending' &&
                      'bg-white/[0.04] text-white/45 ring-1 ring-white/10 ring-inset',
                  )}
                >
                  {s.value}
                  {s.state === 'done' ? (
                    <span className="absolute -right-1 -bottom-1 inline-flex size-4 items-center justify-center rounded-full bg-[#3ddc97] text-ink-950 ring-2 ring-ink-950">
                      <Check className="size-2.5" strokeWidth={3.5} />
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    'mt-2 text-[12.5px] font-semibold',
                    s.state === 'pending' ? 'text-white/50' : 'text-white',
                  )}
                >
                  {s.label}
                </span>
                <span className="mt-0.5 text-[11.5px] leading-snug text-white/50">{s.note}</span>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-white/[0.06] px-3.5 py-2.5 ring-1 ring-white/10 ring-inset">
          {test && test.state !== 'done' ? (
            <LoaderCircle className="size-4 animate-spin text-pilot-300" />
          ) : test ? (
            <Check className="size-4 text-[#3ddc97]" />
          ) : (
            <Clock className="size-4 text-white/55" />
          )}
          <span className="text-[13px]" data-testid="current">
            <span className="font-semibold">{view.current?.label ?? 'Pilote automatique'}</span>
            <span className="text-white/65">
              {' '}
              ·{' '}
              {view.current?.detail ??
                `${view.triggers.perItem ? 'lecture à chaque arrivée' : 'lecture groupée'}, consolidation ${batchWhen(view)}`}
            </span>
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-white/55">
            <ShieldCheck className="size-3.5 text-[#3ddc97]" />
            {view.llmops.mode === 'demo'
              ? 'Jeu de démonstration : appels et coûts simulés'
              : view.llmops.mode === 'replay'
                ? 'Rejeu des réponses enregistrées'
                : `Appels réels, plafond de ${formatUsd(view.costs.dayCapUsd)} par jour`}
          </span>
        </div>
      </div>
    </Card>
  );
}

function Blocks({ view, go }: { view: DashboardView; go: (p: string) => void }) {
  const api = useApi();
  const requests = useQuery({ queryKey: keys.requests, queryFn: () => api.requests() });
  const groups = useQuery({ queryKey: keys.groups, queryFn: () => api.groups() });
  const tickets = useQuery({ queryKey: keys.tickets, queryFn: () => api.tickets() });
  const newRequests = requests.data?.items.filter((r) => r.isNew).length ?? 0;
  const emerging = groups.data?.items.filter((g) => g.trend === 'emerging').length ?? 0;
  const cycle = tickets.data?.cycle;
  const changed = tickets.data?.items.filter((t) => t.change).length ?? 0;
  const stories = tickets.data?.items.filter((t) => t.hasStory).length ?? 0;
  const blocks = [
    {
      id: 'comprendre',
      title: 'Comprendre',
      icon: MessageSquareQuote,
      hue: 'violet' as const,
      figure: requests.data ? formatInt(requests.data.items.length) : '—',
      unit: 'demandes',
      lines: [
        `${groups.data ? plural(groups.data.items.length, 'groupe') : '— groupes'}, dont ${emerging} émergent${emerging > 1 ? 's' : ''}`,
        newRequests
          ? `${plural(newRequests, 'nouvelle')} depuis ${formatTime(view.lastValidationAt)}`
          : 'Aucune nouvelle depuis la validation',
      ],
      to: '/demandes/groupes',
      cta: 'Voir les groupes',
    },
    {
      id: 'arbitrer',
      title: 'Arbitrer',
      icon: Scale,
      hue: 'blue' as const,
      figure: cycle ? `${formatInt(cycle.load.must + cycle.load.should)}` : '—',
      unit: cycle ? `points Must + Should sur ${cycle.capacityPoints}` : 'points',
      lines: [
        cycle
          ? `Must ${cycle.load.must} pts · plafond ${formatInt(cycle.capacityPoints * 0.6)}`
          : '—',
        'RICE, MoSCoW, score pondéré, ce qui a bougé',
      ],
      to: '/priorisation',
      cta: 'Ouvrir la priorisation',
    },
    {
      id: 'formaliser',
      title: 'Formaliser',
      icon: SquareKanban,
      hue: 'pilot' as const,
      figure: tickets.data ? formatInt(tickets.data.items.length) : '—',
      unit: 'tickets',
      lines: [
        `${stories} avec user story complète, découpés en V1 / V2`,
        changed
          ? `${changed} ${changed > 1 ? 'créés ou mis à jour' : 'créé ou mis à jour'} par l’agent, à valider`
          : 'Rien en attente de validation',
      ],
      to: '/tickets',
      cta: 'Voir les tickets',
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3" data-testid="blocks">
      {blocks.map((b) => (
        <Card key={b.id} className="group/block flex flex-col p-4">
          <div className="flex items-center gap-2.5">
            <IconChip icon={b.icon} hue={b.hue} size="sm" />
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              {b.title}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
              {b.figure}
            </span>
            <span className="text-[13px] text-muted-foreground">{b.unit}</span>
          </div>
          <ul className="mt-2 space-y-0.5 text-[12.5px] text-secondary-foreground">
            {b.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => go(b.to)}
            className="mt-3 inline-flex items-center gap-1 self-start text-[12.5px] font-semibold text-agent-ink"
          >
            {b.cta}
            <ArrowRight className="size-3.5 transition-transform group-hover/block:translate-x-0.5" />
          </button>
        </Card>
      ))}
    </div>
  );
}

function LiveFeed({ runs }: { runs: Run[] }) {
  const [filter, setFilter] = useState('tout');
  const shown = runs.filter((r) =>
    filter === 'tout' ? true : filter === 'rien' ? r.status === 'skipped' : r.status !== 'skipped',
  );
  return (
    <Card className="self-start lg:col-span-7" data-testid="live-feed">
      <CardHeader
        icon={<IconChip icon={Activity} hue="pilot" size="sm" />}
        title="En direct"
        description="Chaque arrivée, étape par étape ; ouvrez une étape pour son entrée, sa sortie et son journal"
        actions={
          <Tabs value={filter} onValueChange={setFilter}>
            <TabsList>
              <TabsTrigger value="tout" count={runs.length}>
                Tout
              </TabsTrigger>
              <TabsTrigger value="demandes">Avec suite</TabsTrigger>
              <TabsTrigger value="rien">Sans suite</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      <CardContent>
        {shown.length ? (
          <LiveTimeline runs={shown.map(toTimeline)} />
        ) : (
          <EmptyState
            icon={Radio}
            hue="pilot"
            compact
            title={runs.length ? 'Rien dans ce filtre' : 'Aucune arrivée depuis la validation'}
            description={
              runs.length
                ? 'Changez de filtre pour voir les autres arrivées.'
                : 'Lancez un test en direct : chaque élément apparaîtra ici dès son arrivée, avec ce que l’agent en fait.'
            }
          />
        )}
      </CardContent>
    </Card>
  );
}

/**
 * What POpilot passed to another team (🔥 5): a customer who leaves is not a request for the PO,
 * but the customer success must know. No reply to the customer, no ticket.
 */
function Alerts({ view, go }: { view: DashboardView; go: (p: string) => void }) {
  if (!view.alerts.length) return null;
  return (
    <Card className="border-warning-line p-4" data-testid="alerts">
      <div className="flex items-center gap-2.5">
        <IconChip icon={UserMinus} hue="amber" size="sm" />
        <div className="min-w-0">
          <div className="text-[14px] font-semibold">Signalé à une autre équipe</div>
          <div className="text-[12.5px] text-muted-foreground">
            Sans demande pour le produit : un départ se traite au customer success.
          </div>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {view.alerts.map((a) => (
          <li
            key={a.id}
            className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-xl border border-border bg-card px-3.5 py-2.5 text-[13px]"
          >
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{a.title}</div>
              <div className="text-secondary-foreground">{a.detail}</div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1 text-[12px] text-muted-foreground">
              <Badge size="sm" tone="warning">
                {a.to}
              </Badge>
              <button
                type="button"
                className="font-semibold text-agent-ink hover:underline"
                onClick={() => go(`/nouveaux-retours/${a.arrivalId}`)}
              >
                Voir le retour
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Instruments({ view }: { view: DashboardView }) {
  const slices = view.charts.arrivalsByChannel.map((a) => ({
    label: a.label,
    value: a.value,
    color: channel(a.channel).color,
  }));
  const total = view.charts.arrivalsByChannel.reduce((s, a) => s + a.value, 0);
  const ops = view.llmops;
  const calls = ops.models.reduce((s, m) => s + m.calls, 0);
  const t = view.triggers;
  // Steps in error count, not only failed calls: never « 0 erreur » with a step in error (🔥 3).
  const errors = Math.max(view.errors.steps, ops.errors);
  // In replay every step costs 0 $: the chart shows the original price of the recorded answers.
  const replayCosts =
    !view.charts.costByStep.values.some((v) => v > 0) &&
    view.charts.originalCostByStep.values.some((v) => v > 0);
  const costs = replayCosts ? view.charts.originalCostByStep : view.charts.costByStep;
  const testSize = testBatch(view);
  const batchN = testSize ?? t.batchSize;
  return (
    <div className="space-y-5 lg:col-span-5">
      <Card>
        <CardHeader
          title="Rythme de l’agent"
          description="Éléments lus par heure, aujourd’hui"
          actions={
            <Badge
              tone={errors ? 'danger' : 'success'}
              size="sm"
              title={view.errors.last ?? undefined}
              data-testid="errors"
            >
              {plural(errors, 'erreur')}
            </Badge>
          }
        />
        <CardContent className="pb-4">
          {/* Counts per hour: bars (a smoothed curve drew values between two hours). */}
          <BarChart
            label="Éléments lus par heure aujourd’hui"
            labels={view.charts.throughput.labels}
            series={[{ label: 'Éléments lus', values: view.charts.throughput.values }]}
            format={(v) => formatInt(v)}
            height={150}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader
          title="Coût par étape"
          description={
            replayCosts
              ? 'Réponses rejouées (0 $) : au prix de leur appel d’origine, en dollars'
              : 'Aujourd’hui, en dollars ; l’enrichissement est du code'
          }
        />
        <CardContent className="pb-4">
          {costs.values.length ? (
            <BarChart
              label="Coût par étape aujourd’hui"
              labels={costs.labels}
              series={[{ label: replayCosts ? 'Coût d’origine' : 'Coût', values: costs.values }]}
              format={(v) => formatUsd(v)}
              horizontal
              height={Math.max(120, 34 * costs.values.length + 30)}
            />
          ) : (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              Aucun appel au modèle depuis minuit.
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Arrivées par canal" description="Les 7 derniers jours" />
        <CardContent>
          <DonutChart
            label="Arrivées par canal sur 7 jours"
            slices={slices}
            center={formatInt(total)}
            centerLabel="retours"
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader
          icon={<IconChip icon={Cpu} hue="ink" size="sm" />}
          title="LLMOps"
          description="Les appels au modèle, contrôlés par le code"
        />
        <CardContent>
          <KeyValues
            items={[
              {
                label: 'Modèles',
                value: calls
                  ? ops.models
                      .map((m) => `${modelName(m.model)} ${formatPercent(m.calls / calls)}`)
                      .join(' · ')
                  : 'aucun appel aujourd’hui',
              },
              {
                label: 'Appels',
                value: `${ops.calls} · ${ops.replayed} rejoués · ${plural(errors, 'étape')} en erreur`,
              },
              {
                label: 'Latence',
                value: ops.original
                  ? `d’origine : médiane ${formatDuration(ops.original.latency.p50Ms)} · 95 % sous ${formatDuration(ops.original.latency.p95Ms)}`
                  : calls
                    ? `médiane ${formatDuration(ops.latency.p50Ms)} · 95 % sous ${formatDuration(ops.latency.p95Ms)}`
                    : '—',
              },
              ...(ops.original
                ? [
                    {
                      label: 'Rejeu',
                      value: `${plural(ops.original.calls, 'réponse')} ${ops.original.calls > 1 ? 'rejouées' : 'rejouée'} à 0 $ ; à l’origine ${formatUsd(ops.original.usd)}`,
                    },
                  ]
                : []),
              { label: 'Cache', value: `${formatPercent(ops.cacheRatio)} des jetons d’entrée` },
              {
                label: 'Contrôles',
                value: `${ops.quotes.exact} citations sur ${ops.quotes.total} exactes · ${ops.injections} consigne${ops.injections > 1 ? 's' : ''} cachée${ops.injections > 1 ? 's' : ''} ignorée${ops.injections > 1 ? 's' : ''}`,
              },
              {
                label: 'Plafonds',
                value: `${formatUsd(view.costs.dayUsd)} sur ${formatUsd(view.costs.dayCapUsd)} par jour · ${formatUsd(view.costs.weekUsd)} sur ${formatUsd(view.costs.weekCapUsd)} par semaine`,
              },
            ]}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader
          icon={<IconChip icon={Zap} hue="amber" size="sm" />}
          title="Déclencheurs"
          description="Quand l’agent se met au travail"
        />
        <CardContent className="space-y-2 text-[13px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">À chaque élément</span>
            <Badge tone={t.perItem ? 'success' : 'neutral'} size="sm">
              {t.perItem ? 'Actif' : 'Coupé'}
            </Badge>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">
              {testSize ? 'Consolidation à la fin du test' : 'Consolidation à N en attente'}
            </span>
            <span className="font-medium tabular-nums">
              {t.pending} sur {batchN}
            </span>
          </div>
          <Progress value={t.pending} max={batchN} tone="agent" />
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Horaire</span>
            <span className="font-medium">
              {t.schedule.enabled
                ? `${t.schedule.days.map((d) => DAYS[d]).join(', ')} à ${t.schedule.time}`
                : 'aucun'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Revue hebdo (votre Claude Code)</span>
            <span className="font-medium">
              {t.weeklyReview.enabled
                ? `${DAYS[t.weeklyReview.day]} à ${t.weeklyReview.time}`
                : 'aucune'}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * « Votre travail : À valider » (Blaise, 25/11): the PO's work is to validate what the agent
 * proposes; the rest of POpilot is for information, kept up to date by the agent. One line, at the
 * top of the dashboard.
 */
function YourWork({ view, go }: { view: DashboardView; go: (path: string) => void }) {
  const r = view.review;
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-agent-line bg-agent-soft px-4 py-2.5"
      data-testid="your-work"
    >
      <ListChecks className="size-[18px] shrink-0 text-agent-ink" aria-hidden />
      <p className="min-w-0 flex-1 text-[13.5px] leading-snug text-foreground">
        <span className="font-semibold">Votre travail : « À valider ».</span>{' '}
        {r.pending ? (
          <>
            {plural(r.pending, 'élément')} {r.pending > 1 ? 'attendent' : 'attend'} votre feu vert
            {r.groups
              ? ` (${plural(r.groups, 'groupe')}, dont ${plural(r.drafts, 'brouillon')})`
              : ''}
            .
          </>
        ) : (
          <>Rien n’attend votre feu vert.</>
        )}{' '}
        <span className="text-secondary-foreground">
          Le reste est pour information : l’agent le tient à jour.
        </span>
      </p>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => go('/a-valider')}
        data-testid="your-work-open"
      >
        Ouvrir « À valider »
        <ArrowRight />
      </Button>
    </div>
  );
}

export function Dashboard({ go }: { go: (path: string) => void }) {
  const api = useApi();
  const client = useQueryClient();
  const dashboard = useDashboard();
  const scenarios = useQuery({ queryKey: keys.scenarios, queryFn: () => api.scenarios() });
  const access = useQuery({ queryKey: ['access'], queryFn: () => api.accessStatus() });
  const reset = useMutation({
    mutationFn: () => api.reset(),
    onSuccess: () => {
      // In the fake browser, every tab is rebuilt as a new page, this one too (the browser says
      // it); alone, this page reloads itself. Never a page of before on a new generation (25/11).
      if (reportWorldReset('reset')) return;
      toast.success('Démo réinitialisée', {
        description: 'Tout revient à l’état d’avant le test, validations et commentaires compris.',
      });
      setTimeout(() => window.location.reload(), 600);
    },
    onError: (e) => toast.error('Réinitialisation impossible', { description: e.message }),
  });
  const launch = useMutation({
    mutationFn: (id: string) => api.startLiveTest(id),
    onSuccess: (test) => {
      agentToast(
        'Test en direct lancé',
        `${plural(test.size, 'élément')} ${test.size > 1 ? 'vont' : 'va'} arriver dans les outils ; suivez l’agent ici.`,
      );
      void client.invalidateQueries({ queryKey: keys.dashboard });
    },
    onError: (e) =>
      e instanceof ApiError && e.code === 'world_used'
        ? toast.warning('Ce monde a déjà servi', {
            description: e.message,
            action: { label: 'Réinitialiser', onClick: () => reset.mutate() },
          })
        : toast.error('Le test n’a pas pu partir', { description: e.message }),
  });

  if (dashboard.isPending) return <Loading />;
  if (dashboard.isError)
    return <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />;
  const view = dashboard.data;
  const running = view.liveTest?.state === 'running' || view.liveTest?.state === 'consolidating';
  const k = view.kpis;
  // Without the access code, the menu offers only what replays at 0 $ (💣 2): a scenario not
  // recorded would fail at each step. The free generation stays, marked « code d’accès ».
  // A server that does not say yet which scenarios are recorded (none marked) keeps its menu.
  const knowsRecorded = (scenarios.data ?? []).some((s) => s.recorded);
  const playable = (scenarios.data ?? []).filter(
    (s) => !knowsRecorded || s.recorded || s.requiresAccess || access.data?.granted,
  );
  const available = playable.filter((s) => s.available && !s.requiresAccess);
  const start = (id = available[0]?.id ?? 'S1') => launch.mutate(id);

  return (
    <Page>
      <PageHeader
        className="px-4 md:px-8"
        eyebrow={
          <>
            <span className="size-1.5 rounded-full bg-success" />
            {/* One text: in the eyebrow's flex row, a loose « · » lost its space after it. */}
            <span className="first-letter:uppercase">{`${formatWeekday(view.now)} · ${formatTime(view.now)}`}</span>
          </>
        }
        title={`Bonjour ${view.po.firstName}`}
        description={
          <>
            L’agent a lu {k.read.value} {k.read.value > 1 ? 'retours' : 'retour'} aujourd’hui ; il
            tient à jour demandes, priorisation et tickets.
          </>
        }
        actions={
          <>
            <Menu>
              <MenuTrigger asChild>
                <Button
                  variant="secondary"
                  loading={reset.isPending}
                  data-testid="reset"
                  aria-label="Réinitialiser"
                >
                  <RotateCcw />
                  <span className="max-sm:hidden">Réinitialiser</span>
                </Button>
              </MenuTrigger>
              <MenuContent className="w-72">
                <MenuLabel>Remettre la démo à zéro</MenuLabel>
                <p className="px-2.5 pb-2 text-[12.5px] leading-snug text-muted-foreground">
                  Tous les outils reviennent à l’état d’avant le test : arrivées, demandes, tickets,
                  validations et commentaires.
                </p>
                <MenuSeparator />
                <MenuItem onSelect={() => reset.mutate()} data-testid="reset-confirm">
                  <RotateCcw />
                  Tout remettre à l’état d’avant
                </MenuItem>
              </MenuContent>
            </Menu>
            <div className="flex">
              <Button
                variant="primary"
                size="md"
                className="rounded-r-none"
                disabled={running}
                loading={launch.isPending}
                onClick={() => start()}
                data-testid="launch"
              >
                <Play className="fill-current" />
                {running ? 'Test en cours…' : 'Lancer un test en direct'}
              </Button>
              <Menu>
                <MenuTrigger asChild>
                  <Button
                    variant="primary"
                    size="md"
                    className="rounded-l-none border-l border-white/25 px-2"
                    disabled={running}
                    aria-label="Choisir le scénario"
                  >
                    <ChevronDown />
                  </Button>
                </MenuTrigger>
                <MenuContent className="w-80">
                  <MenuLabel>Scénario</MenuLabel>
                  {playable.map((s) => (
                    <MenuItem
                      key={s.id}
                      disabled={!s.available}
                      onSelect={() => start(s.id)}
                      className="h-auto items-start py-2"
                    >
                      {s.deterministic ? <Timer /> : <Zap />}
                      <span className="min-w-0">
                        <span className="block font-medium text-foreground">
                          {s.name} · {plural(s.size, 'élément')}
                          {s.requiresAccess ? ' · code d’accès' : ''}
                        </span>
                        <span className="block text-[12px] leading-snug text-muted-foreground">
                          {s.available
                            ? s.description
                            : `${s.description} (pas dans cette version)`}
                        </span>
                      </span>
                    </MenuItem>
                  ))}
                </MenuContent>
              </Menu>
            </div>
          </>
        }
      />
      <PageBody>
        <YourWork view={view} go={go} />
        <Cockpit view={view} />

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi
            label="Retours lus aujourd’hui"
            value={formatInt(k.read.value)}
            icon={Inbox}
            hue="blue"
            delta={
              k.read.delta
                ? { value: k.read.delta, direction: 'up', label: k.read.note ?? '' }
                : undefined
            }
            trend={k.read.trend}
          />
          <Kpi
            label="Demandes extraites"
            value={formatInt(k.requests.value)}
            icon={MessageSquareQuote}
            hue="violet"
            delta={{
              value: k.requests.delta ?? '',
              direction: 'flat',
              label: k.requests.note ?? '',
            }}
            trend={k.requests.trend}
          />
          <Kpi
            label="À valider"
            value={formatInt(k.toValidate.value)}
            icon={ListChecks}
            hue="pilot"
            delta={
              k.toValidate.delta
                ? { value: k.toValidate.delta, direction: 'up', label: k.toValidate.note ?? '' }
                : { value: '0', direction: 'flat', label: k.toValidate.note ?? '' }
            }
            trend={k.toValidate.trend}
          />
          <Kpi
            label="Coût du jour"
            value={formatUsd(k.costTodayUsd.value).replace(/\s?\$$/, '')}
            unit="$"
            icon={Coins}
            hue="amber"
            delta={{
              value: k.costTodayUsd.delta ?? '',
              direction: 'flat',
              good: true,
              // In replay the day costs 0 $: say what the same answers cost when recorded (🔥 2).
              label: view.llmops.original
                ? `rejoué ; ${formatUsd(view.llmops.original.usd)} à l’origine`
                : (k.costTodayUsd.note ?? ''),
            }}
            trend={k.costTodayUsd.trend}
          />
        </div>

        <Blocks view={view} go={go} />
        <Alerts view={view} go={go} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <LiveFeed runs={view.runs} />
          <Instruments view={view} />
        </div>
      </PageBody>
    </Page>
  );
}
