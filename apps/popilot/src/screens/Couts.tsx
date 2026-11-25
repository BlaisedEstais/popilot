/**
 * Coûts: the demo's single cost guard (day and week, spent against cap and alert threshold, live
 * or replay and why, alert mails waiting), then this world's model calls (V1 ledger: key figures,
 * cost by task, calls by model, the last calls), and the rule in words (cahier V2 § 8,
 * `docs/v2/architecture.md` § 10).
 */
import type { AccessStatus, GuardStatus, LlmOps } from '@popilot/popilot-api';
import type { LedgerEntry, LedgerResponse } from '@popilot/popilot-api/v1';
import {
  Badge,
  BarChart,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  cn,
  EmptyState,
  formatDay,
  formatDuration,
  formatInt,
  formatPercent,
  formatTime,
  formatUsd,
  IconChip,
  Kpi,
  PageHeader,
  plural,
  Skeleton,
  Table,
  TableFrame,
  TBody,
  Td,
  THead,
  Th,
  Tr,
} from '@popilot/ui';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CircleAlert,
  Coins,
  Cpu,
  FlaskConical,
  History,
  LifeBuoy,
  Lock,
  Mail,
  MailCheck,
  Radio,
  Receipt,
  ShieldCheck,
  Timer,
  TrendingDown,
  Zap,
} from 'lucide-react';
import { keys, useApi } from '../api.ts';
import { modelName, taskName } from '../components/labels.ts';
import { ErrorState, Loading, Page, PageBody } from '../components/states.tsx';
import { useDashboard } from '../live.tsx';
import { useNavigate } from '../nav.ts';

const task = taskName;
const model = modelName;

/**
 * What a call cost and lasted, for a reader (seconde revue du 25/11, 🔥 2): a replayed answer is
 * free and instant, so its price and duration are the original call's, said « d’origine ».
 */
function costOf(e: LedgerEntry): number {
  return e.replayed && e.original ? e.original.costUsd : e.costUsd;
}
function durationOf(e: LedgerEntry): number {
  return e.replayed && e.original ? e.original.durationMs : e.durationMs;
}

/** Calls, cost and duration per key (task or model), at the price of origin for the replayed. */
function totalsBy(
  entries: readonly LedgerEntry[],
  key: (e: LedgerEntry) => string,
): Array<[string, { calls: number; costUsd: number; durationMs: number }]> {
  const out = new Map<string, { calls: number; costUsd: number; durationMs: number }>();
  for (const e of entries) {
    const v = out.get(key(e)) ?? { calls: 0, costUsd: 0, durationMs: 0 };
    out.set(key(e), {
      calls: v.calls + 1,
      costUsd: v.costUsd + costOf(e),
      durationMs: v.durationMs + durationOf(e),
    });
  }
  return [...out.entries()].sort((a, b) => b[1].costUsd - a[1].costUsd || b[1].calls - a[1].calls);
}

/** « 20 $ » for a round amount, « 12,50 $ » otherwise. */
function usd(n: number): string {
  return Number.isInteger(n) ? `${formatInt(n)} $` : formatUsd(n);
}

/** « 2026-W48 » → « semaine 48 »; « 2026-11-27 » → « 27 nov. ». */
function periodName(key: string): string {
  const week = /^\d{4}-W(\d{1,2})$/.exec(key);
  if (week) return `semaine ${Number(week[1])}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return formatDay(`${key}T12:00:00Z`);
  return key;
}

// ─── The guard ────────────────────────────────────────────────────────────────────────────────

function PeriodMeter({
  title,
  period,
  testId,
}: {
  title: string;
  period: GuardStatus['day'];
  testId: string;
}) {
  const { spentUsd: spent, capUsd: cap, warnUsd: warn } = period;
  const pct = cap > 0 ? Math.min(100, (spent / cap) * 100) : 0;
  const warnPct = cap > 0 ? Math.min(100, (warn / cap) * 100) : 0;
  const state = spent >= cap ? 'cap' : spent >= warn ? 'warn' : 'ok';
  const fill = { ok: 'bg-success', warn: 'bg-warning', cap: 'bg-danger' }[state];
  return (
    <div className="space-y-3" data-testid={testId} data-state={state}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[13px] font-semibold">{title}</div>
          <div className="text-[12px] text-muted-foreground">{periodName(period.key)}</div>
        </div>
        <div className="text-right">
          <span className="font-display text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {formatUsd(spent)}
          </span>
          <span className="ml-1.5 text-[13px] text-muted-foreground">sur {usd(cap)}</span>
        </div>
      </div>
      <div className="relative pt-1 pb-5">
        <div
          role="progressbar"
          aria-label={`${title} : dépensé sur le plafond`}
          aria-valuemin={0}
          aria-valuemax={cap}
          aria-valuenow={spent}
          className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
        >
          <div
            className={cn('h-full rounded-full transition-[width] duration-500 ease-out', fill)}
            style={{ width: `${Math.max(pct, spent > 0 ? 1.5 : 0)}%` }}
          />
        </div>
        <div
          aria-hidden
          className="absolute top-0 h-[18px] w-0.5 -translate-x-1/2 rounded-full bg-warning"
          style={{ left: `${warnPct}%` }}
        />
        <span
          className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium text-warning-ink"
          style={{ left: `${warnPct}%` }}
        >
          alerte {usd(warn)}
        </span>
        <span className="absolute right-0 bottom-0 text-[11px] text-muted-foreground">plafond</span>
      </div>
      <p className="text-[12.5px] text-secondary-foreground">
        {state === 'cap'
          ? 'Plafond atteint : les appels sont rejoués jusqu’à la fin de la période.'
          : state === 'warn'
            ? `Seuil d’alerte franchi : encore ${formatUsd(cap - spent)} avant le plafond.`
            : `${formatPercent(cap > 0 ? spent / cap : 0, spent > 0 && spent < cap / 10 ? 1 : 0)} du plafond · encore ${formatUsd(warn - spent)} avant l’alerte.`}
      </p>
    </div>
  );
}

/**
 * Two modes not to mix up (revue du 24/11, 🔥 2): the guard's, for the whole demo (real calls
 * allowed under the cap, or replay once a cap is reached), and this visitor's (real calls only with
 * the access code; without it, the recorded answers).
 */
function visitorMode(guard: GuardStatus, simulated: boolean, access: AccessStatus | undefined) {
  if (simulated) return { label: 'Simulé dans ce navigateur', real: false };
  if (guard.mode === 'replay') return { label: 'Rejeu (plafond atteint)', real: false };
  if (access?.granted) return { label: 'Appels réels (code d’accès)', real: true };
  return { label: 'Rejeu, sans code d’accès', real: false };
}

function GuardCard({
  guard,
  simulated,
  access,
}: {
  guard: GuardStatus;
  simulated: boolean;
  access: AccessStatus | undefined;
}) {
  const replay = guard.mode === 'replay';
  const facts = [
    {
      label: 'La garde',
      value: replay
        ? 'Rejeu pour tous les visiteurs'
        : simulated
          ? 'Simulée dans ce navigateur'
          : 'Appels réels permis, sous plafond',
    },
    { label: 'Votre visite', value: visitorMode(guard, simulated, access).label },
    { label: 'Le jour repart', value: 'à minuit, heure de Paris' },
    { label: 'La semaine repart', value: 'le lundi à 0 h' },
  ];
  return (
    <Card className="flex flex-col lg:col-span-7" data-testid="guard">
      <CardHeader
        icon={<IconChip icon={ShieldCheck} hue="emerald" size="sm" />}
        title="La garde des coûts"
        description="Une seule pour toute la démo, tous visiteurs confondus, sur le vrai calendrier (le monde de la démo, lui, vit le vendredi 27 novembre)"
        actions={
          replay ? (
            <Badge tone="warning" icon={History} data-testid="guard-mode">
              Rejeu
            </Badge>
          ) : simulated ? (
            <Badge tone="info" icon={FlaskConical} data-testid="guard-mode">
              Simulé
            </Badge>
          ) : (
            <Badge tone="success" icon={Zap} data-testid="guard-mode">
              Appels réels permis
            </Badge>
          )
        }
      />
      <CardContent className="flex flex-1 flex-col gap-5">
        {replay ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-warning-line bg-warning-soft px-3.5 py-2.5 text-[13px] leading-snug text-warning-ink">
            <History className="mt-0.5 size-4 shrink-0" />
            <span>
              {guard.reason === 'week_cap'
                ? 'Plafond de la semaine atteint : la démo rejoue les réponses enregistrées jusqu’à lundi 0 h (heure de Paris).'
                : 'Plafond du jour atteint : la démo rejoue les réponses enregistrées jusqu’à minuit (heure de Paris).'}
            </span>
          </div>
        ) : null}
        <div className="grid gap-6 md:grid-cols-2 md:gap-8">
          <PeriodMeter title="Aujourd’hui, en vrai" period={guard.day} testId="guard-day" />
          <PeriodMeter title="Cette semaine" period={guard.week} testId="guard-week" />
        </div>
        <dl className="mt-auto grid gap-2 sm:grid-cols-2">
          {facts.map((f) => (
            <div key={f.label} className="rounded-xl bg-muted/70 px-3 py-2.5">
              <dt className="text-[11.5px] font-medium text-muted-foreground">{f.label}</dt>
              <dd className="mt-0.5 text-[13px] font-medium leading-snug">{f.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
      <CardFooter className="flex-wrap">
        {guard.unsentAlerts ? (
          <>
            <Mail className="size-4 text-warning" />
            <span data-testid="guard-alerts">
              {guard.unsentAlerts} mail{guard.unsentAlerts > 1 ? 's' : ''} d’alerte en attente
              d’envoi
            </span>
          </>
        ) : (
          <>
            <MailCheck className="size-4 text-success" />
            <span data-testid="guard-alerts">Aucun mail d’alerte en attente</span>
          </>
        )}
      </CardFooter>
    </Card>
  );
}

function RuleCard({ guard }: { guard: GuardStatus }) {
  const ratio = guard.day.capUsd > 0 ? guard.day.warnUsd / guard.day.capUsd : 0.6;
  const rules = [
    {
      icon: Lock,
      title: 'Une réservation avant chaque appel',
      text: 'Le prix estimé (le prompt, plus la sortie maximale de la tâche) est réservé, et refusé s’il ferait passer le jour ou la semaine au-delà du plafond. Après l’appel, le prix réel le remplace.',
    },
    {
      icon: TrendingDown,
      title: 'Des plafonds qu’on ne peut que baisser',
      text: `${usd(guard.day.capUsd)} par jour, ${usd(guard.week.capUsd)} par semaine, à l’heure de Paris. Le serveur peut les baisser, jamais les relever : relever est un changement de code relu.`,
    },
    {
      icon: Mail,
      title: `Un mail à ${formatPercent(ratio)}`,
      text: `À ${usd(guard.day.warnUsd)} dans la journée ou ${usd(guard.week.warnUsd)} dans la semaine, et au premier refus, un mail prévient Blaise ; un seul par seuil et par période.`,
    },
    {
      icon: History,
      title: 'Puis le rejeu',
      text: 'Au premier refus, la démo rejoue les réponses enregistrées jusqu’à la fin de la période (minuit, ou lundi 0 h), et le dit ici. Pas d’aller-retour entre réel et rejoué.',
    },
  ];
  return (
    <Card className="lg:col-span-5" data-testid="rule">
      <CardHeader
        icon={<IconChip icon={Receipt} hue="amber" size="sm" />}
        title="La règle"
        description="Ce qui se passe avant, pendant et après chaque appel payant"
      />
      <CardContent>
        <ul className="space-y-3.5">
          {rules.map((r) => (
            <li key={r.title} className="flex gap-3">
              <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-muted text-secondary-foreground">
                <r.icon className="size-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold leading-snug">{r.title}</div>
                <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{r.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ─── The world's calls ────────────────────────────────────────────────────────────────────────

function CallBadge({ entry }: { entry: LedgerEntry }) {
  if (entry.outcome === 'error')
    return (
      <Badge tone="danger" size="sm" icon={CircleAlert} title={entry.error?.message}>
        erreur
      </Badge>
    );
  if (entry.replayed)
    return (
      <Badge tone="info" size="sm" icon={History}>
        rejoué
      </Badge>
    );
  if (entry.fallback)
    return (
      <Badge tone="warning" size="sm" icon={LifeBuoy}>
        secours
      </Badge>
    );
  return (
    <Badge tone="outline" size="sm">
      réel
    </Badge>
  );
}

function tokens(e: LedgerEntry): string {
  const t = e.tokens;
  const cache = t.cacheRead + t.cacheWrite;
  if (t.input + t.output + cache === 0) return '—';
  return `${formatInt(t.input)} / ${formatInt(cache)} / ${formatInt(t.output)}`;
}

function CallsTable({ entries }: { entries: LedgerEntry[] }) {
  const replayed = entries.some((e) => e.replayed && e.original);
  return (
    <Card data-testid="calls">
      <CardHeader
        icon={<IconChip icon={Radio} hue="pilot" size="sm" />}
        title="Les derniers appels"
        description={
          replayed
            ? 'Chaque appel au modèle, du plus récent au plus ancien, à l’heure de la démo ; une réponse rejouée ne coûte rien : sa durée et son coût sont ceux de l’appel d’origine'
            : 'Chaque appel au modèle, tentatives comprises, du plus récent au plus ancien, à l’heure de la démo'
        }
        actions={
          <Badge tone="neutral" size="sm">
            {formatInt(entries.length)}
          </Badge>
        }
      />
      <CardContent className="px-0 pb-0">
        <TableFrame className="max-h-[480px] rounded-t-none rounded-b-2xl border-x-0 border-b-0 shadow-none">
          <Table>
            <THead>
              <tr>
                <Th>Heure</Th>
                <Th>Tâche</Th>
                <Th>Modèle</Th>
                <Th numeric title="Entrée / cache / sortie">
                  Jetons
                </Th>
                <Th numeric>{replayed ? 'Durée d’origine' : 'Durée'}</Th>
                <Th numeric>{replayed ? 'Coût d’origine' : 'Coût'}</Th>
                <Th>Rejoué</Th>
              </tr>
            </THead>
            <TBody>
              {entries.map((e) => (
                <Tr key={e.id}>
                  <Td className="whitespace-nowrap font-mono text-[12px] text-secondary-foreground">
                    {formatTime(e.worldAt ?? e.at, true)}
                  </Td>
                  <Td className="whitespace-nowrap font-medium">{task(e.task)}</Td>
                  <Td className="whitespace-nowrap text-secondary-foreground">{model(e.model)}</Td>
                  <Td numeric className="whitespace-nowrap text-secondary-foreground">
                    {tokens(e)}
                  </Td>
                  <Td numeric className="whitespace-nowrap">
                    {formatDuration(durationOf(e))}
                  </Td>
                  <Td
                    numeric
                    className="whitespace-nowrap font-medium"
                    title={
                      e.replayed && e.original
                        ? `Rejoué : 0 $ facturé ; l’appel d’origine a coûté ${formatUsd(e.original.costUsd)}`
                        : undefined
                    }
                  >
                    {formatUsd(costOf(e))}
                  </Td>
                  <Td>
                    <CallBadge entry={e} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableFrame>
      </CardContent>
    </Card>
  );
}

function Ledger({
  ledger,
  original,
}: {
  ledger: LedgerResponse;
  /** The replayed answers as they were recorded (🔥 2): their price and latency of origin. */
  original: LlmOps['original'];
}) {
  const go = useNavigate();
  const { summary, entries } = ledger;
  const t = summary.total;
  if (entries.length === 0 && t.calls === 0)
    return (
      <Card>
        <EmptyState
          icon={Cpu}
          hue="pilot"
          title="Aucun appel au modèle pour l’instant"
          description="Lancez un test en direct depuis le tableau de bord : chaque lecture, regroupement ou ticket apparaîtra ici avec son modèle, sa durée et son coût."
          action={
            <Button variant="secondary" onClick={() => go('/tableau-de-bord')}>
              Ouvrir le tableau de bord
              <ArrowRight />
            </Button>
          }
        />
      </Card>
    );
  // Per task and per model, at the price and duration of origin for the replayed answers (the
  // summary counts what was billed: 0 $ and 0 ms in replay, an empty chart; seconde revue, 🔥 2).
  const byTask = totalsBy(entries, (e) => e.task);
  const byModel = totalsBy(entries, (e) => e.model);
  const origin = entries.some((e) => e.replayed && e.original);
  const real = t.calls - t.replayed;
  return (
    <>
      <div
        className="grid grid-cols-2 gap-4 lg:grid-cols-5 [&>*]:min-w-0"
        data-testid="ledger-kpis"
      >
        <Kpi
          label="Appels"
          value={formatInt(t.calls)}
          icon={Cpu}
          hue="pilot"
          footer={`${formatInt(real)} réel${real > 1 ? 's' : ''}`}
        />
        <Kpi
          label="Coût"
          value={formatUsd(t.costUsd).replace(/\s?\$$/, '')}
          unit="$"
          icon={Coins}
          hue="amber"
          footer={
            original
              ? `rejoué ; ${formatUsd(original.usd)} à l’origine`
              : t.calls
                ? `${formatUsd(t.costUsd / t.calls)} par appel`
                : '—'
          }
        />
        <Kpi
          label={origin ? 'Durée d’origine' : 'Durée'}
          value={formatDuration(
            origin ? entries.reduce((n, e) => n + durationOf(e), 0) : t.durationMs,
          )}
          icon={Timer}
          hue="blue"
          footer={
            original
              ? `${formatDuration(original.latency.p50Ms)} en médiane ; rejoué en un instant`
              : t.calls
                ? `${formatDuration(t.durationMs / t.calls)} par appel`
                : '—'
          }
        />
        <Kpi
          label="Rejoués"
          value={formatInt(t.replayed)}
          icon={History}
          hue="sky"
          footer="réponses enregistrées, sans coût"
        />
        <Kpi
          label="Erreurs"
          value={formatInt(t.errors)}
          icon={CircleAlert}
          hue={t.errors ? 'rose' : 'emerald'}
          footer="tentatives comprises"
          className="col-span-2 lg:col-span-1"
        />
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader
            title="Coût par tâche"
            description={
              origin
                ? 'En dollars, au prix des appels d’origine (rejoués ici sans frais)'
                : 'En dollars, toutes les étapes du monde'
            }
          />
          <CardContent className="pb-4">
            <BarChart
              label="Coût par tâche"
              labels={byTask.map(([k]) => task(k))}
              series={[{ label: 'Coût', values: byTask.map(([, v]) => v.costUsd) }]}
              format={(v) => formatUsd(v)}
              horizontal
              height={Math.max(120, 34 * byTask.length + 30)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader
            title="Appels par modèle"
            description={
              origin
                ? 'Le nombre d’appels ; leur coût et leur durée moyenne d’origine dessous'
                : 'Le nombre d’appels ; leur coût et leur durée moyenne dessous'
            }
          />
          <CardContent className="space-y-3 pb-4">
            <BarChart
              label="Appels par modèle"
              labels={byModel.map(([k]) => model(k))}
              series={[{ label: 'Appels', values: byModel.map(([, v]) => v.calls) }]}
              format={(v) => formatInt(v)}
              horizontal
              height={Math.max(100, 34 * byModel.length + 30)}
            />
            <ul className="space-y-1 text-[12.5px]">
              {byModel.map(([k, v]) => (
                <li key={k} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{model(k)}</span>
                  <span className="tabular-nums">
                    {plural(v.calls, 'appel')} · {formatUsd(v.costUsd)} ·{' '}
                    {formatDuration(v.calls ? v.durationMs / v.calls : 0)} en moyenne
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <CallsTable entries={[...entries].sort((a, b) => b.at.localeCompare(a.at))} />
    </>
  );
}

// ─── The page ─────────────────────────────────────────────────────────────────────────────────

export function Couts() {
  const api = useApi();
  const guard = useQuery({
    queryKey: keys.costs,
    queryFn: () => api.costs(),
    refetchInterval: 5000,
  });
  const ledger = useQuery({
    queryKey: keys.ledger,
    // Every call of the world (a few dozen per test): the charts sum them at the price of origin.
    queryFn: () => api.ledger(500),
    refetchInterval: 5000,
  });

  const access = useQuery({ queryKey: ['access'], queryFn: () => api.accessStatus() });
  const dashboard = useDashboard();

  if (guard.isPending) return <Loading rows={2} />;
  if (guard.isError) return <ErrorState error={guard.error} retry={() => void guard.refetch()} />;
  const g = guard.data;
  const visitor = visitorMode(g, api.kind === 'demo', access.data);

  return (
    <Page>
      <PageHeader
        className="px-4 md:px-8"
        eyebrow={
          <>
            <span
              className={cn(
                'size-1.5 rounded-full',
                api.kind === 'demo' ? 'bg-info' : visitor.real ? 'bg-success' : 'bg-warning',
              )}
            />
            {api.kind === 'demo'
              ? 'Jeu de démonstration, coûts simulés'
              : `Votre visite : ${visitor.label.charAt(0).toLowerCase()}${visitor.label.slice(1)}`}
          </>
        }
        title="Coûts"
        description="La garde de toute la démo, puis les appels au modèle de ce monde, un par un."
      />
      <PageBody>
        {api.kind === 'demo' ? (
          <div
            className="flex items-start gap-3 rounded-2xl border border-info-line bg-info-soft px-4 py-3 text-[13px] leading-snug text-info-ink"
            data-testid="demo-costs"
          >
            <FlaskConical className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="font-semibold">Coûts simulés.</span> Jeu de démonstration : les
              montants viennent du test joué dans ce navigateur ; rien n’est appelé ni facturé.
            </span>
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 [&>*]:min-w-0">
          <GuardCard guard={g} simulated={api.kind === 'demo'} access={access.data} />
          <RuleCard guard={g} />
        </div>
        <h2 className="pt-3 font-display text-[19px] font-semibold tracking-[-0.02em]">
          Les appels de ce monde
        </h2>
        {ledger.isPending ? (
          <div className="space-y-4" role="status" aria-busy="true" aria-label="Chargement">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              {['a', 'b', 'c', 'd', 'e'].map((k) => (
                <Skeleton key={k} className="h-28 rounded-2xl" />
              ))}
            </div>
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        ) : ledger.isError ? (
          <Card>
            <ErrorState error={ledger.error} retry={() => void ledger.refetch()} />
          </Card>
        ) : (
          <Ledger ledger={ledger.data} original={dashboard.data?.llmops.original ?? null} />
        )}
      </PageBody>
    </Page>
  );
}
