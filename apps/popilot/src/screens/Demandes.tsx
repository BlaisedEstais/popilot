/**
 * « Demandes » (Comprendre): every need expressed by one person, word for word, with its source,
 * its account and its group. Searchable and filtered; a request opens beside the list with its
 * source (the quote highlighted, an exact substring), its enrichment and its neighbours.
 */
import type { Request, RequestDetail } from '@popilot/popilot-api';
import {
  AgentBadge,
  Badge,
  Card,
  cn,
  EmptyState,
  formatEur,
  KeyValues,
  PlanBadge,
  ShellLink,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  Tabs,
  TabsList,
  TabsTrigger,
  Verbatim,
} from '@popilot/ui';
import { useQuery } from '@tanstack/react-query';
import { CircleHelp, Search, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { keys, useApi } from '../api.ts';
import { BlockEyebrow, DemandesViews } from '../components/blocks.tsx';
import { ChannelIcon } from '../components/channel-icon.tsx';
import {
  arrLabel,
  FEEDBACK_TYPE,
  SIGNAL,
  sourceLabel,
  URGENCY,
  when,
} from '../components/labels.ts';
import { AppLink, SmartLink } from '../components/links.tsx';
import { ErrorState, Loading } from '../components/states.tsx';
import { useNavigate } from '../nav.ts';
import { param, withParam } from '../router.ts';
import { Groupes } from './Groupes.tsx';

const DEMO_DAY = '2026-11-27';

function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function RequestRow({
  r,
  selected,
  onOpen,
}: {
  r: Request;
  selected: boolean;
  onOpen: () => void;
}) {
  return (
    <article
      data-testid={`request-${r.id}`}
      className={cn(
        'relative rounded-xl border bg-card p-3 transition-[box-shadow,border-color] focus-within:ring-2 focus-within:ring-pilot-300',
        selected
          ? 'border-pilot-300 shadow-card ring-1 ring-pilot-200'
          : 'border-border hover:border-border-strong hover:shadow-xs',
      )}
    >
      <div className="flex items-start gap-3">
        <ChannelIcon id={r.channel} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <span className="font-mono">{r.id}</span>
            <span>·</span>
            <span className="font-medium text-secondary-foreground">{sourceLabel(r.source)}</span>
            <span>·</span>
            <span>{when(r.receivedAt, DEMO_DAY)}</span>
            {r.isNew ? (
              <Badge size="sm" tone="agent" icon={Sparkles}>
                Nouvelle
              </Badge>
            ) : null}
            {r.status === 'to_clarify' ? (
              <Badge size="sm" tone="warning" icon={CircleHelp}>
                À préciser
              </Badge>
            ) : null}
            {r.signals.includes('injection') ? (
              <Badge size="sm" tone="warning" icon={ShieldAlert}>
                Consigne cachée
              </Badge>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onOpen}
            className="mt-1 block text-left text-[13.5px] leading-snug outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
          >
            « {r.quote} »
          </button>
          <div
            className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground"
            data-peek-compact="hide"
          >
            <span className="font-medium text-secondary-foreground">
              {r.account?.name ?? r.author.name}
            </span>
            {r.account ? <PlanBadge plan={r.account.plan} /> : null}
            {r.account ? <span>{arrLabel(r.account.arrEur, r.account.prospect)}</span> : null}
            <span>·</span>
            <span className="truncate">{r.groupTitle}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function RequestBody({ d }: { d: RequestDetail }) {
  const e = d.enrichment;
  return (
    <div className="space-y-5 px-5 py-5">
      <Verbatim
        channel={d.channel}
        source={sourceLabel(d.source)}
        account={d.account?.name ?? d.author.name}
        plan={d.account?.plan}
        arr={d.account ? arrLabel(d.account.arrEur, d.account.prospect) : undefined}
        when={when(d.receivedAt, DEMO_DAY)}
        text={d.sourceText}
        highlight={d.quote}
        footer={
          <ShellLink url={d.source.url} showTool>
            Ouvrir la source
          </ShellLink>
        }
      />
      <Card variant="agent" className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <AgentBadge size="sm">Reformulé par l’agent</AgentBadge>
          <Badge size="sm">{FEEDBACK_TYPE[d.type]}</Badge>
          <Badge
            size="sm"
            tone={d.urgency === 'critical' || d.urgency === 'high' ? 'warning' : 'neutral'}
          >
            Urgence {URGENCY[d.urgency].toLowerCase()}
          </Badge>
          {d.signals.map((s) => (
            <Badge key={s} size="sm" tone={s === 'injection' ? 'warning' : 'info'}>
              {SIGNAL[s]}
            </Badge>
          ))}
        </div>
        <p className="mt-2 text-[14px] leading-relaxed">{d.statement}</p>
        <div className="mt-2 text-[13px] text-secondary-foreground">
          Groupe : <AppLink to={`/demandes/groupes/${d.groupId}`}>{d.groupTitle}</AppLink>
          {d.ticketIds.length ? (
            <>
              {' '}
              · Tickets :{' '}
              {d.ticketIds.map((t, i) => (
                <span key={t}>
                  {i ? ', ' : ''}
                  <AppLink to={`/tickets/${t}`} className="font-mono text-[12.5px]">
                    {t}
                  </AppLink>
                </span>
              ))}
            </>
          ) : null}
        </div>
      </Card>
      <Card variant="flat" className="p-4">
        <div className="mb-3 text-[13px] font-semibold">Enrichi depuis le back-office</div>
        {e.account || e.facts.length ? (
          <KeyValues
            items={[
              ...(e.account
                ? [{ label: 'Compte', value: `${e.account.name} · ${e.account.id}` }]
                : []),
              ...(e.account && !e.account.prospect
                ? [{ label: 'ARR', value: formatEur(e.account.arrEur) }]
                : []),
              ...e.facts,
              ...e.usage.map((u) => ({ label: `Usage ${u.label}`, value: u.value })),
            ]}
          />
        ) : (
          <p className="text-[13px] text-muted-foreground">
            Aucun compte retrouvé pour cet auteur.
          </p>
        )}
        {e.logs.length ? (
          <div className="mt-3 space-y-1">
            <div className="text-[12px] font-semibold text-muted-foreground">Journaux liés</div>
            {e.logs.map((l) => (
              <div
                key={`${l.at}-${l.text}`}
                className="font-mono text-[11.5px] text-secondary-foreground"
              >
                {l.at.slice(0, 10)} · {l.text}
              </div>
            ))}
          </div>
        ) : null}
        {e.account ? (
          <div className="mt-3">
            <ShellLink url={e.account.url} showTool>
              Voir dans le back-office
            </ShellLink>
          </div>
        ) : null}
      </Card>
      {e.existing.length ? (
        <section>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            Ce qui existe déjà
          </h3>
          <ul className="space-y-1 text-[13px]">
            {e.existing.map((l) => (
              <li key={l.url + l.label}>
                <SmartLink url={l.url}>{l.label}</SmartLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {d.siblings.length ? (
        <section>
          <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            Les autres demandes du groupe
          </h3>
          <div className="space-y-1.5">
            {d.siblings.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-border bg-card px-3 py-2 text-[13px]"
              >
                <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
                  <AppLink to={`/demandes/${s.id}`} className="font-mono text-[11.5px]">
                    {s.id}
                  </AppLink>
                  <span>{s.account?.name ?? s.author.name}</span>
                  <span className="ml-auto">{when(s.receivedAt, DEMO_DAY)}</span>
                </div>
                <p className="mt-0.5 line-clamp-2">« {s.quote} »</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/**
 * « Demandes » (Comprendre), two views in tabs (Blaise, 25/11): the requests (`/demandes`) and
 * their groups (`/demandes/groupes`, formerly its own screen; the old addresses redirect here).
 */
export function Demandes({
  view,
  selected,
  path,
}: {
  view: 'demandes' | 'groupes';
  selected?: string;
  path: string;
}) {
  return view === 'groupes' ? (
    <Groupes selected={selected} />
  ) : (
    <RequestsView selected={selected} path={path} />
  );
}

function RequestsView({ selected, path }: { selected?: string; path: string }) {
  const api = useApi();
  const go = useNavigate();
  const groups = useQuery({ queryKey: keys.groups, queryFn: () => api.groups() });
  const [filter, setFilter] = useState('tout');
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query);
  const group = param(path, 'groupe');
  const requests = useQuery({ queryKey: keys.requests, queryFn: () => api.requests() });
  const detail = useQuery({
    queryKey: keys.request(selected ?? ''),
    queryFn: () => api.request(selected ?? ''),
    enabled: Boolean(selected),
  });
  if (requests.isPending) return <Loading />;
  if (requests.isError)
    return <ErrorState error={requests.error} retry={() => void requests.refetch()} />;
  const all = requests.data.items;
  const shown = all.filter((r) => {
    if (group && r.groupId !== group) return false;
    if (filter === 'nouvelles' && !r.isNew) return false;
    if (filter === 'preciser' && r.status !== 'to_clarify') return false;
    if (filter === 'enterprise' && r.account?.plan !== 'enterprise') return false;
    if (q) {
      const hay = norm(
        `${r.quote} ${r.statement} ${r.account?.name ?? ''} ${r.author.name} ${r.groupTitle} ${r.id}`,
      );
      return norm(q)
        .split(/\s+/)
        .every((w) => hay.includes(w));
    }
    return true;
  });
  const base = group ? withParam('/demandes', 'groupe', group) : '/demandes';
  const target = (id: string) => (group ? `/demandes/${id}?groupe=${group}` : `/demandes/${id}`);
  const groupTitle = group ? all.find((r) => r.groupId === group)?.groupTitle : null;
  return (
    <SidePeek depth={selected ? 1 : 0} onEscape={() => go(base)} className="min-h-0 flex-1">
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
                {all.length} besoins exprimés, chacun mot pour mot et relié à sa source, à son
                compte et à son groupe.
              </p>
            </div>
            <DemandesViews
              view="demandes"
              requests={all.length}
              groups={groups.data?.items.length}
            />
          </div>
          <div className="flex flex-col gap-3">
            <label className="flex h-10 items-center gap-2 rounded-xl border border-input bg-card px-3 shadow-xs focus-within:border-pilot-300 focus-within:ring-2 focus-within:ring-pilot-200">
              <Search className="size-4 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Chercher un mot, un compte, un groupe…"
                className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-muted-foreground"
                aria-label="Chercher dans les demandes"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2" data-peek-compact="hide">
              <Tabs value={filter} onValueChange={setFilter}>
                <TabsList className="flex-wrap">
                  <TabsTrigger value="tout" count={all.length}>
                    Toutes
                  </TabsTrigger>
                  <TabsTrigger
                    value="nouvelles"
                    count={all.filter((r) => r.isNew).length}
                    countTone="agent"
                  >
                    Nouvelles
                  </TabsTrigger>
                  <TabsTrigger value="preciser">À préciser</TabsTrigger>
                  <TabsTrigger value="enterprise">Enterprise</TabsTrigger>
                </TabsList>
              </Tabs>
              {group ? (
                <button
                  type="button"
                  onClick={() => go('/demandes')}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-agent-line bg-agent-soft px-2 text-[12px] font-medium text-agent-ink"
                >
                  {groupTitle ?? group}
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
          </div>
          <div className="mt-2 text-[12px] text-muted-foreground">
            {shown.length} {shown.length > 1 ? 'demandes' : 'demande'}
          </div>
          <div className="mt-2 space-y-2">
            {shown.length ? (
              shown
                .slice(0, 200)
                .map((r) => (
                  <RequestRow
                    key={r.id}
                    r={r}
                    selected={r.id === selected}
                    onOpen={() => go(target(r.id))}
                  />
                ))
            ) : (
              <EmptyState
                icon={Search}
                hue="violet"
                compact
                title="Aucune demande ne correspond"
                description="Essayez un autre mot, ou retirez un filtre."
              />
            )}
          </div>
        </div>
      </SidePeekPane>
      <SidePeekPanel
        level={1}
        open={Boolean(selected)}
        eyebrow={detail.data ? `Demande ${detail.data.id}` : 'Demande'}
        title={
          detail.data ? (detail.data.account?.name ?? detail.data.author.name) : (selected ?? '')
        }
        subtitle={
          detail.data ? `${sourceLabel(detail.data.source)} · ${detail.data.groupTitle}` : undefined
        }
        onClose={() => go(base)}
        backLabel="Retour aux demandes"
      >
        {detail.data ? (
          <RequestBody d={detail.data} />
        ) : detail.isError ? (
          <ErrorState error={detail.error} retry={() => void detail.refetch()} />
        ) : (
          <Loading rows={2} />
        )}
      </SidePeekPanel>
    </SidePeek>
  );
}
