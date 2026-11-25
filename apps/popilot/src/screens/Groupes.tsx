/**
 * « Groupes » (Comprendre): one need, said in different words by several people. Each group's
 * volume, accounts and ARR, its trend over eight weeks (emerging when most of it is recent), its
 * channels and its tickets; opened beside the list, its requests word for word and its accounts.
 */
import type { Group, GroupDetail } from '@popilot/popilot-api';
import {
  Avatar,
  Badge,
  BarChart,
  Card,
  CardContent,
  CardHeader,
  ChannelBadge,
  cn,
  EmptyState,
  formatEur,
  formatInt,
  KeyValues,
  PlanBadge,
  PriorityBadge,
  plural,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  Sparkline,
  Table,
  TableFrame,
  Tabs,
  TabsList,
  TabsTrigger,
  TBody,
  Td,
  THead,
  Th,
  Tr,
} from '@popilot/ui';
import { useQuery } from '@tanstack/react-query';
import { Bug, CircleHelp, Eye, Flame, Layers, Lightbulb, Sparkles, Wrench } from 'lucide-react';
import { useState } from 'react';
import { keys, useApi } from '../api.ts';
import { BlockEyebrow, DemandesViews } from '../components/blocks.tsx';
import {
  AREA,
  eurShort,
  GROUP_KIND,
  prospectsLabel,
  reachLabel,
  TREND,
  when,
} from '../components/labels.ts';
import { AppLink } from '../components/links.tsx';
import { Markdown, unbreakable } from '../components/markdown.tsx';
import { ErrorState, Loading } from '../components/states.tsx';
import { useNavigate } from '../nav.ts';

const DEMO_DAY = '2026-11-27';

const KIND_ICON = { bug: Bug, feature: Lightbulb, improvement: Wrench, to_clarify: CircleHelp };
const KIND_TONE = {
  bug: 'danger',
  feature: 'info',
  improvement: 'teal',
  to_clarify: 'warning',
} as const;

function GroupCard({ g, selected, onOpen }: { g: Group; selected: boolean; onOpen: () => void }) {
  const Icon = KIND_ICON[g.kind];
  return (
    <article
      data-testid={`group-${g.id}`}
      className={cn(
        'relative flex flex-col rounded-2xl border bg-card p-4 transition-[box-shadow,border-color] focus-within:ring-2 focus-within:ring-pilot-300',
        selected
          ? 'border-pilot-300 shadow-raised ring-1 ring-pilot-200'
          : 'border-border shadow-xs hover:border-border-strong hover:shadow-card',
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge size="sm" tone={KIND_TONE[g.kind]} icon={Icon}>
          {GROUP_KIND[g.kind]}
        </Badge>
        <span className="text-[11.5px] text-muted-foreground" data-peek-compact="hide">
          {AREA[g.area]}
        </span>
        {g.isNew ? (
          <Badge size="sm" tone="agent" icon={Sparkles}>
            Nouveau
          </Badge>
        ) : g.newRequestCount ? (
          <Badge size="sm" tone="agent">
            +{g.newRequestCount}
          </Badge>
        ) : null}
        {g.trend === 'emerging' ? (
          <Badge size="sm" tone="warning" icon={Flame}>
            Émergent
          </Badge>
        ) : null}
        {g.status === 'watching' ? (
          <Badge size="sm" tone="outline" icon={Eye}>
            En observation
          </Badge>
        ) : null}
        <span className="ml-auto font-mono text-[11px] text-muted-foreground">{g.id}</span>
      </div>
      <h3 className="mt-2 font-display text-[15px] font-semibold leading-snug tracking-[-0.01em]">
        <button
          type="button"
          onClick={onOpen}
          className="text-left outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']"
        >
          {g.title}
        </button>
      </h3>
      <div className="mt-auto flex items-end gap-3 pt-3" data-peek-compact="hide">
        <div className="grid flex-1 grid-cols-3 gap-2 text-[12px] text-muted-foreground">
          <div>
            <div className="font-display text-[18px] font-semibold leading-none text-foreground tabular-nums">
              {g.requestCount}
            </div>
            {g.requestCount > 1 ? 'demandes' : 'demande'}
          </div>
          <div title={g.prospectCount ? prospectsLabel(g) : undefined}>
            <div className="font-display text-[18px] font-semibold leading-none text-foreground tabular-nums">
              {g.accountCount}
              {g.prospectCount ? (
                <span className="text-[12px] font-medium text-muted-foreground">
                  {' '}
                  +{g.prospectCount}
                </span>
              ) : null}
            </div>
            {g.prospectCount ? 'clients + prosp.' : g.accountCount > 1 ? 'clients' : 'client'}
          </div>
          <div>
            <div className="font-display text-[18px] font-semibold leading-none text-foreground tabular-nums">
              {eurShort(g.arrEur)}
            </div>
            d’ARR clients
          </div>
        </div>
        <Sparkline
          values={g.weekly}
          className="w-20"
          height={30}
          color={g.trend === 'emerging' ? '#eb6834' : undefined}
          label={`Demandes par semaine : ${g.weekly.join(', ')}`}
        />
      </div>
    </article>
  );
}

function GroupBody({ g }: { g: GroupDetail }) {
  const go = useNavigate();
  const weeks = g.weekly.map((_, i) => (i === 7 ? 'cette sem.' : `S−${7 - i}`));
  return (
    <div className="space-y-5 px-5 py-5">
      <Card className="p-4">
        <Markdown text={g.description} className="text-[14px]" />
        {g.note ? (
          <p className="mt-2 text-[12.5px] text-muted-foreground">{unbreakable(g.note)}</p>
        ) : null}
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ['Demandes', formatInt(g.requestCount)],
            ['Clients', formatInt(g.accountCount)],
            ['ARR concerné', formatEur(g.arrEur)],
            [
              'Prospects',
              g.prospectCount ? `${g.prospectCount} · ${eurShort(g.prospectArrEur)} pot.` : '0',
            ],
            ['Enterprise', formatInt(g.enterpriseCount)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-muted px-3 py-2">
              <div className="text-[11.5px] text-muted-foreground">{label}</div>
              <div className="font-display text-[17px] font-semibold tabular-nums">{value}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Demandes par semaine"
          description={`Tendance : ${TREND[g.trend].toLowerCase()}${g.trend === 'emerging' ? ', la plupart sur les 7 derniers jours' : ''}`}
        />
        <CardContent className="pb-4">
          <BarChart
            label="Demandes par semaine, les 8 dernières"
            labels={weeks}
            series={[{ label: 'Demandes', values: g.weekly }]}
            height={140}
          />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {g.channels.map((c) => (
              <ChannelBadge key={c.channel} id={c.channel} size="sm" label={`${c.count}`} />
            ))}
          </div>
        </CardContent>
      </Card>
      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
          Tickets
        </h3>
        {g.tickets.length ? (
          <div className="space-y-1.5">
            {g.tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => go(`/tickets/${t.id}`)}
                className="flex w-full items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-[13px] hover:border-border-strong hover:shadow-xs"
              >
                <span className="font-mono text-[12px] text-muted-foreground">{t.id}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{t.title}</span>
                {t.moscow ? <PriorityBadge value={t.moscow} size="sm" /> : null}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground">
            Pas de ticket : le groupe reste en observation jusqu’à ce qu’il rassemble assez de
            demandes.
          </p>
        )}
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            Les demandes, mot pour mot
          </h3>
          <AppLink to={`/demandes?groupe=${g.id}`} className="text-[12px]">
            Toutes dans « Demandes »
          </AppLink>
        </div>
        <div className="space-y-1.5">
          {g.requests.slice(0, 12).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => go(`/demandes/${r.id}?groupe=${g.id}`)}
              className="block w-full rounded-xl border border-border bg-card px-3 py-2.5 text-left text-[13px] hover:border-border-strong hover:shadow-xs"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                <ChannelBadge id={r.channel} size="sm" />
                <span className="font-medium text-secondary-foreground">
                  {r.account?.name ?? r.author.name}
                </span>
                {r.account ? <PlanBadge plan={r.account.plan} /> : null}
                {r.isNew ? (
                  <Badge size="sm" tone="agent">
                    Nouvelle
                  </Badge>
                ) : null}
                <span className="ml-auto">{when(r.receivedAt, DEMO_DAY)}</span>
              </div>
              <p className="mt-1 line-clamp-2 leading-snug">« {r.quote} »</p>
            </button>
          ))}
        </div>
      </section>
      {g.accounts.length ? (
        <section>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            Les comptes
          </h3>
          <TableFrame>
            <Table>
              <THead>
                <tr>
                  <Th>Compte</Th>
                  <Th>Plan</Th>
                  <Th numeric>ARR</Th>
                  <Th numeric>Demandes</Th>
                </tr>
              </THead>
              <TBody>
                {g.accounts.map((a) => (
                  <Tr key={a.account.id}>
                    <Td>
                      <span className="flex items-center gap-2 font-medium">
                        <Avatar name={a.account.name} size="sm" />
                        {a.account.name}
                      </span>
                    </Td>
                    <Td>
                      {a.account.prospect ? (
                        <Badge size="sm" tone="info">
                          Prospect
                        </Badge>
                      ) : (
                        <PlanBadge plan={a.account.plan} />
                      )}
                    </Td>
                    <Td numeric>{formatEur(a.account.arrEur)}</Td>
                    <Td numeric>{a.requestCount}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableFrame>
        </section>
      ) : null}
      <KeyValues
        items={[
          { label: 'Zone', value: AREA[g.area] },
          { label: 'Créé', value: when(g.createdAt, DEMO_DAY) },
          { label: 'Mis à jour', value: when(g.updatedAt, DEMO_DAY) },
        ]}
      />
    </div>
  );
}

export function Groupes({ selected }: { selected?: string }) {
  const api = useApi();
  const go = useNavigate();
  const [filter, setFilter] = useState('tout');
  const groups = useQuery({ queryKey: keys.groups, queryFn: () => api.groups() });
  const requests = useQuery({ queryKey: keys.requests, queryFn: () => api.requests() });
  const detail = useQuery({
    queryKey: keys.group(selected ?? ''),
    queryFn: () => api.group(selected ?? ''),
    enabled: Boolean(selected),
  });
  if (groups.isPending) return <Loading />;
  if (groups.isError)
    return <ErrorState error={groups.error} retry={() => void groups.refetch()} />;
  const all = groups.data.items;
  const shown = all.filter((g) =>
    filter === 'bugs'
      ? g.kind === 'bug'
      : filter === 'emergents'
        ? g.trend === 'emerging' || g.newRequestCount > 0
        : filter === 'preciser'
          ? g.needsClarification
          : true,
  );
  return (
    <SidePeek
      depth={selected ? 1 : 0}
      onEscape={() => go('/demandes/groupes')}
      className="min-h-0 flex-1"
    >
      <SidePeekPane>
        <div className="@container px-4 pt-6 pb-8 md:px-6">
          <div className="mb-4 space-y-3" data-peek-compact="hide">
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground">
                <BlockEyebrow block="comprendre" />
              </div>
              <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em]">
                Demandes
              </h1>
              <p className="mt-0.5 text-[13.5px] text-secondary-foreground">
                {all.length} groupes, chacun un besoin dit par plusieurs clients avec leurs mots ;
                l’agent y rattache chaque nouvelle demande.
              </p>
            </div>
            <DemandesViews
              view="groupes"
              requests={requests.data?.items.length}
              groups={all.length}
            />
          </div>
          <Tabs value={filter} onValueChange={setFilter} data-peek-compact="hide">
            <TabsList className="flex-wrap">
              <TabsTrigger value="tout" count={all.length}>
                Tous
              </TabsTrigger>
              <TabsTrigger value="emergents">Qui bougent</TabsTrigger>
              <TabsTrigger value="bugs">Bugs</TabsTrigger>
              <TabsTrigger value="preciser">À préciser</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="mt-4 grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
            {shown.length ? (
              shown.map((g) => (
                <GroupCard
                  key={g.id}
                  g={g}
                  selected={g.id === selected}
                  onOpen={() => go(`/demandes/groupes/${g.id}`)}
                />
              ))
            ) : (
              <EmptyState icon={Layers} hue="violet" compact title="Aucun groupe dans ce filtre" />
            )}
          </div>
        </div>
      </SidePeekPane>
      <SidePeekPanel
        level={1}
        open={Boolean(selected)}
        eyebrow={
          detail.data ? `Groupe ${detail.data.id} · ${GROUP_KIND[detail.data.kind]}` : 'Groupe'
        }
        title={detail.data?.title ?? selected ?? ''}
        subtitle={
          detail.data
            ? `${plural(detail.data.requestCount, 'demande')} : ${reachLabel(detail.data)}`
            : undefined
        }
        onClose={() => go('/demandes/groupes')}
        backLabel="Retour aux groupes"
      >
        {detail.data ? (
          <GroupBody g={detail.data} />
        ) : detail.isError ? (
          <ErrorState error={detail.error} retry={() => void detail.refetch()} />
        ) : (
          <Loading rows={2} />
        )}
      </SidePeekPanel>
    </SidePeek>
  );
}
