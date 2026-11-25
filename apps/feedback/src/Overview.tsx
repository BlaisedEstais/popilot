/**
 * The overview: what Jalon's customers say, every source together. Four key figures (the last NPS
 * and its move, the volume, the in-app rating, what is new), the split by source and by week, the
 * NPS campaigns with their promoters, passives and detractors, the latest negative feedback and the
 * accounts that speak most.
 */

import type { LiveStatus } from '@popilot/tool-kit/client';
import { LivePill, RelativeTime } from '@popilot/tool-kit/react';
import {
  BarChart,
  Card,
  CardHeader,
  cn,
  DonutChart,
  EmptyState,
  formatDay,
  formatInt,
  IconChip,
  Kpi,
  PlanBadge,
  Skeleton,
} from '@popilot/ui';
import {
  CalendarRange,
  ChartPie,
  Gauge,
  Inbox,
  MessageSquareWarning,
  Sparkle,
  Star,
  Users,
} from 'lucide-react';
import type { Campaign, Kind, Overview as OverviewData } from './api.ts';
import { authorName, ScoreMark, SOURCES, SourceBadge } from './bits.tsx';

const KINDS: Kind[] = ['comment', 'nps', 'form', 'mention'];

function weekLabel(monday: string): string {
  return formatDay(`${monday}T12:00:00+01:00`);
}

export function Overview({
  data,
  live,
  onOpen,
  onList,
}: {
  data: OverviewData | undefined;
  live: LiveStatus;
  onOpen: (id: string) => void;
  onList: (path: string) => void;
}) {
  if (!data)
    return (
      <div className="space-y-5 px-8 py-7">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  const [last, previous] = data.campaigns;
  const npsDelta = last && previous ? last.npsScore - previous.npsScore : 0;
  const weeklyTotals = data.weeks.map((_, i) =>
    KINDS.reduce((sum, k) => sum + (data.perWeek[k][i] ?? 0), 0),
  );
  const firstWeek = data.weeks[0];
  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-6 px-8 pt-6 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1.5 text-[12.5px] font-medium text-muted-foreground">
            Jalon · retours.app
          </div>
          <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.025em]">
            Vue d’ensemble
          </h1>
          <p className="mt-1 max-w-2xl text-[14px] text-secondary-foreground">
            Ce que disent les clients de Jalon, toutes sources confondues : {formatInt(data.total)}{' '}
            retours depuis le {firstWeek ? weekLabel(firstWeek) : '—'}
            {data.newCount > 0 ? (
              <>
                , dont{' '}
                <button
                  type="button"
                  onClick={() => onList('/jalon/retours')}
                  className="font-semibold text-foreground underline decoration-border-strong underline-offset-[3px] hover:decoration-foreground"
                >
                  {data.newCount} à lire
                </button>
              </>
            ) : null}
            .
          </p>
        </div>
        <LivePill status={live} className="mt-1" />
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {last ? (
          <Kpi
            label={last.name.replace(/^Enquête /, '')}
            icon={Gauge}
            hue="violet"
            value={last.npsScore > 0 ? `+${last.npsScore}` : String(last.npsScore)}
            delta={
              previous
                ? {
                    value: `${npsDelta > 0 ? '+' : ''}${npsDelta}`,
                    direction: npsDelta > 0 ? 'up' : npsDelta < 0 ? 'down' : 'flat',
                    good: npsDelta >= 0,
                    label: `contre ${previous.npsScore > 0 ? '+' : ''}${previous.npsScore} à l’enquête d’avant · ${formatInt(last.answered)} réponses`,
                  }
                : undefined
            }
            trend={[...data.campaigns].reverse().map((c) => c.npsScore)}
          />
        ) : null}
        <Kpi
          label="Retours reçus"
          icon={Inbox}
          hue="teal"
          value={formatInt(data.total)}
          delta={{
            value: `${weeklyTotals.at(-1) ?? 0} cette sem.`,
            direction: 'flat',
            label: `sur ${data.weeks.length} semaines, quatre sources`,
          }}
          trend={weeklyTotals}
        />
        <Kpi
          label="Note in-app moyenne"
          icon={Star}
          hue="amber"
          value={
            data.comments.averageRating === null
              ? '—'
              : data.comments.averageRating.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
          }
          unit="/ 5"
          delta={{
            value: `${data.comments.rated} notes`,
            direction: 'flat',
            label: 'commentaires laissés avec une note',
          }}
          trend={data.comments.perWeek}
        />
        <Kpi
          label="À lire"
          icon={Sparkle}
          hue="blue"
          value={formatInt(data.newCount)}
          delta={{
            value: `${data.archived} archivés`,
            direction: 'flat',
            label: 'nouveaux depuis la dernière lecture',
          }}
          footer={
            <div className="flex flex-wrap gap-1.5">
              {KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onList(`/jalon/${SOURCES[k].path}`)}
                  className={cn(
                    'inline-flex h-6 items-center gap-1.5 rounded-md border px-1.5 text-[11.5px] transition-colors hover:border-border-strong',
                    data.byKind[k].new > 0
                      ? 'border-info-line bg-info-soft text-info-ink'
                      : 'border-border text-muted-foreground',
                  )}
                >
                  <span
                    aria-hidden
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: SOURCES[k].color }}
                  />
                  {SOURCES[k].label} {data.byKind[k].new}
                </button>
              ))}
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card>
          <CardHeader
            icon={<IconChip icon={ChartPie} hue="violet" size="sm" />}
            title="Par source"
            description="Tous les retours gardés, archivés compris"
          />
          <div className="px-5 pb-5">
            <DonutChart
              label="Répartition des retours par source"
              slices={KINDS.map((k) => ({
                label: SOURCES[k].plural,
                value: data.byKind[k].total,
                color: SOURCES[k].color,
              }))}
              center={formatInt(data.total)}
              centerLabel="retours"
            />
          </div>
        </Card>
        <Card>
          <CardHeader
            icon={<IconChip icon={CalendarRange} hue="teal" size="sm" />}
            title="Par semaine"
            description="Retours reçus chaque semaine, par source"
            actions={
              <ul className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground md:flex">
                {KINDS.map((k) => (
                  <li key={k} className="flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className="size-2 rounded-[2px]"
                      style={{ backgroundColor: SOURCES[k].color }}
                    />
                    {SOURCES[k].label}
                  </li>
                ))}
              </ul>
            }
          />
          <div className="px-4 pb-4">
            <BarChart
              label="Retours reçus par semaine et par source"
              labels={data.weeks.map(weekLabel)}
              series={KINDS.map((k) => ({
                label: SOURCES[k].plural,
                values: data.perWeek[k],
                color: SOURCES[k].color,
              }))}
              stacked
              height={196}
            />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card>
          <CardHeader
            icon={<IconChip icon={MessageSquareWarning} hue="rose" size="sm" />}
            title="Derniers retours négatifs"
            description="Notes basses, détracteurs, demandes de résiliation : à lire en premier"
          />
          {data.recentNegative.length === 0 ? (
            <div className="px-5 pb-6">
              <EmptyState
                compact
                icon={MessageSquareWarning}
                hue="emerald"
                title="Aucun retour négatif à lire"
                description="Rien de mal noté parmi les retours en cours."
              />
            </div>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {data.recentNegative.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(s.id)}
                    className="block w-full px-5 py-3 text-left transition-colors hover:bg-accent/60"
                  >
                    <div className="flex items-center gap-2">
                      <SourceBadge kind={s.kind} />
                      <ScoreMark summary={s} />
                      <span className="min-w-0 truncate text-[12.5px] font-medium text-secondary-foreground">
                        {s.account?.name ?? authorName(s)}
                      </span>
                      <RelativeTime
                        at={s.at}
                        now={data.clock}
                        className="ml-auto shrink-0 text-[12px] text-muted-foreground"
                      />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-snug text-foreground/90">
                      « {s.text} »
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader
              icon={<IconChip icon={Gauge} hue="violet" size="sm" />}
              title="Campagnes NPS"
              description="Score de chaque enquête, et ce que disent les réponses commentées"
            />
            <ul className="space-y-1 px-3 pb-3">
              {data.campaigns.map((c) => (
                <CampaignRow key={c.id} campaign={c} onClick={() => onList(`/jalon/nps/${c.id}`)} />
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader
              icon={<IconChip icon={Users} hue="blue" size="sm" />}
              title="Les comptes qui parlent le plus"
            />
            <ul className="space-y-0.5 px-3 pb-3">
              {data.topAccounts.map((a) => (
                <li
                  key={a.account.id}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px]"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{a.account.name}</span>
                  <PlanBadge plan={a.account.plan} />
                  <span className="w-20 text-right text-[12px] tabular-nums text-muted-foreground">
                    {a.count} retours
                  </span>
                  <span
                    className={cn(
                      'w-16 text-right text-[12px] tabular-nums',
                      a.negative > 0 ? 'text-danger-ink' : 'text-muted-foreground',
                    )}
                  >
                    {a.negative} négatif{a.negative > 1 ? 's' : ''}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function CampaignRow({ campaign: c, onClick }: { campaign: Campaign; onClick: () => void }) {
  const listed = Math.max(c.listed, 1);
  const parts = [
    { n: c.promoters, cls: 'bg-success', label: 'promoteurs' },
    { n: c.passives, cls: 'bg-warning', label: 'passifs' },
    { n: c.detractors, cls: 'bg-danger', label: 'détracteurs' },
  ];
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-accent/70"
      >
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'w-14 font-display text-[22px] font-semibold tabular-nums tracking-tight',
              c.npsScore >= 30
                ? 'text-success-ink'
                : c.npsScore >= 20
                  ? 'text-warning-ink'
                  : 'text-danger-ink',
            )}
          >
            {c.npsScore > 0 ? `+${c.npsScore}` : c.npsScore}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold">{c.name}</div>
            <div className="text-[11.5px] text-muted-foreground">
              {formatInt(c.answered)} réponses sur {formatInt(c.sent)} envois · {c.listed}{' '}
              commentées
            </div>
          </div>
        </div>
        <div className="mt-2 ml-[68px] flex h-1.5 overflow-hidden rounded-full bg-muted">
          {parts.map((p) =>
            p.n > 0 ? (
              <span
                key={p.label}
                className={p.cls}
                style={{ width: `${(p.n / listed) * 100}%` }}
                title={`${p.n} ${p.label}`}
              />
            ) : null,
          )}
        </div>
        <div className="mt-1 ml-[68px] text-[11px] text-muted-foreground">
          {c.promoters} promoteurs · {c.passives} passifs · {c.detractors} détracteurs
        </div>
      </button>
    </li>
  );
}
