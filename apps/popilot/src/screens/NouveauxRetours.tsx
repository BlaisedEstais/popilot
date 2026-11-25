/**
 * « Nouveaux retours » (cahier V2, § 6): every element that arrived in the tools and that the agent
 * read, its context, and what it was turned into (requests, the groups they joined, nothing for a
 * noise). Not to validate one by one: to see. The list a third, the element two thirds.
 */
import type { Arrival, Request } from '@popilot/popilot-api';
import {
  AgentBadge,
  Badge,
  Card,
  ChannelBadge,
  cn,
  EmptyState,
  formatTime,
  KeyValues,
  PlanBadge,
  ShellLink,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@popilot/ui';
import { useQuery } from '@tanstack/react-query';
import {
  Ban,
  CircleAlert,
  CircleHelp,
  Inbox,
  LoaderCircle,
  MessageSquareText,
  ShieldAlert,
  Sparkles,
  UserMinus,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { keys, useApi } from '../api.ts';
import { ChannelIcon } from '../components/channel-icon.tsx';
import { arrLabel, sourceLabel, when } from '../components/labels.ts';
import { AppLink } from '../components/links.tsx';
import { ErrorState, Loading } from '../components/states.tsx';
import { useNavigate } from '../nav.ts';

const DEMO_DAY = '2026-11-27';

function Outcome({ a }: { a: Arrival }) {
  switch (a.outcome) {
    case 'pending':
    case 'reading':
      return (
        <Badge size="sm" tone="agent" icon={LoaderCircle}>
          {a.outcome === 'pending' ? 'En attente' : 'En lecture'}
        </Badge>
      );
    case 'noise':
      return (
        <Badge size="sm" tone="neutral" icon={Ban}>
          Sans demande
        </Badge>
      );
    case 'clarify':
      return (
        <Badge size="sm" tone="warning" icon={CircleHelp}>
          À préciser
        </Badge>
      );
    case 'churn':
      return (
        <Badge size="sm" tone="warning" icon={UserMinus}>
          Départ · signalé au CS
        </Badge>
      );
    case 'error':
      return (
        <Badge size="sm" tone="danger">
          Erreur
        </Badge>
      );
    default:
      return (
        <Badge size="sm" tone="violet" icon={MessageSquareText}>
          {a.requestIds.length} {a.requestIds.length > 1 ? 'demandes' : 'demande'}
        </Badge>
      );
  }
}

function ArrivalCard({
  a,
  selected,
  onOpen,
}: {
  a: Arrival;
  selected: boolean;
  onOpen: () => void;
}) {
  return (
    <article
      data-testid={`arrival-${a.id}`}
      className={cn(
        'relative rounded-2xl border bg-card p-3.5 transition-[box-shadow,border-color] focus-within:ring-2 focus-within:ring-pilot-300',
        selected
          ? 'border-pilot-300 shadow-raised ring-1 ring-pilot-200'
          : 'border-border shadow-xs hover:border-border-strong hover:shadow-card',
        a.outcome === 'noise' && !selected && 'bg-muted/40',
      )}
    >
      <div className="flex items-start gap-3">
        <ChannelIcon id={a.channel} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <span className="font-medium text-secondary-foreground">{sourceLabel(a.source)}</span>
            <span className="font-mono">{when(a.receivedAt, DEMO_DAY)}</span>
            {a.isNew ? (
              <Badge size="sm" tone="agent" icon={Sparkles}>
                Nouveau
              </Badge>
            ) : null}
            {a.live ? (
              <Badge size="sm" tone="info">
                Test en direct
              </Badge>
            ) : null}
          </div>
          <h3 className="mt-1 text-[13.5px] font-semibold leading-snug">
            <button
              type="button"
              onClick={onOpen}
              className="text-left outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']"
            >
              {a.title}
            </button>
          </h3>
          <div
            className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground"
            data-peek-compact="hide"
          >
            <span>{a.account?.name ?? a.author.name}</span>
            {a.account ? <PlanBadge plan={a.account.plan} /> : null}
            {a.account ? <span>{arrLabel(a.account.arrEur, a.account.prospect)}</span> : null}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5" data-peek-compact="hide">
            <Outcome a={a} />
            {a.groups.map((g) => (
              <Badge
                key={g.id}
                size="sm"
                tone={g.isNew ? 'agent' : 'outline'}
                className="max-w-full min-w-0"
              >
                <span className="truncate">
                  {g.isNew ? 'Nouveau groupe · ' : ''}
                  {g.title}
                </span>
              </Badge>
            ))}
            {a.injection ? (
              <Badge size="sm" tone="warning" icon={ShieldAlert}>
                Consigne cachée ignorée
              </Badge>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

/** The text with each request's quote highlighted (exact substrings only). */
function Highlighted({ text, quotes }: { text: string; quotes: string[] }) {
  const marks: { start: number; end: number }[] = [];
  for (const q of quotes) {
    const at = text.indexOf(q);
    if (at >= 0) marks.push({ start: at, end: at + q.length });
  }
  marks.sort((x, y) => x.start - y.start);
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of marks) {
    if (m.start < last) continue;
    out.push(text.slice(last, m.start));
    out.push(
      <mark
        key={m.start}
        className="rounded bg-agent-soft px-0.5 text-foreground ring-1 ring-agent-line"
      >
        {text.slice(m.start, m.end)}
      </mark>,
    );
    last = m.end;
  }
  out.push(text.slice(last));
  return <p className="whitespace-pre-line text-[14px] leading-relaxed">{out}</p>;
}

function ArrivalBody({ a, requests }: { a: Arrival; requests: Request[] }) {
  const go = useNavigate();
  const mine = requests.filter((r) => a.requestIds.includes(r.id));
  return (
    <div className="space-y-5 px-5 py-5">
      <Card variant="flat" className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 text-[13px]">
          <ChannelBadge id={a.channel} size="sm" label={sourceLabel(a.source)} />
          <span className="font-medium">{a.author.name}</span>
          {a.author.email ? <span className="text-muted-foreground">{a.author.email}</span> : null}
          <span className="ml-auto font-mono text-[12px] text-muted-foreground">
            {when(a.receivedAt, DEMO_DAY)}
          </span>
        </div>
        <div className="px-4 py-3.5">
          <Highlighted text={a.text} quotes={mine.map((r) => r.quote)} />
        </div>
        <div className="border-t border-border px-4 py-2.5">
          <ShellLink url={a.source.url} showTool>
            Ouvrir dans son outil
          </ShellLink>
        </div>
      </Card>

      <section>
        <h3 className="mb-2.5 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
          Ce que l’agent en a tiré
        </h3>
        {a.outcome === 'churn' ? (
          <Card
            className="flex items-start gap-3 border-warning-line bg-warning-soft p-4 text-[13.5px]"
            data-testid="churn"
          >
            <UserMinus className="mt-0.5 size-4 text-warning-ink" />
            <div>
              <div className="font-semibold text-warning-ink">
                Un client qui part : {a.noiseReason ?? 'signalé au customer success'}
              </div>
              <div className="text-secondary-foreground">
                Pas de demande pour le produit ni de réponse au client : l’alerte va au customer
                success, et le tableau de bord la montre.
              </div>
            </div>
          </Card>
        ) : a.outcome === 'error' ? (
          <Card className="flex items-start gap-3 border-danger-line bg-danger-soft p-4 text-[13.5px]">
            <CircleAlert className="mt-0.5 size-4 text-danger-ink" />
            <div>
              <div className="font-semibold text-danger-ink">La lecture a échoué</div>
              <div className="text-secondary-foreground">
                Rien n’est créé. L’étape en erreur et son journal sont sur le tableau de bord.
              </div>
            </div>
          </Card>
        ) : a.outcome === 'noise' ? (
          <Card variant="muted" className="flex items-start gap-3 p-4 text-[13.5px]">
            <Ban className="mt-0.5 size-4 text-muted-foreground" />
            <div>
              <div className="font-semibold">
                Rien n’est créé : {a.noiseReason ?? 'sans demande'}
              </div>
              <div className="text-muted-foreground">
                Ni demande, ni brouillon de réponse. Le tableau de bord le note.
              </div>
            </div>
          </Card>
        ) : mine.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">La lecture est en cours.</p>
        ) : (
          <div className="space-y-2">
            {mine.map((r) => (
              <Card key={r.id} variant="agent" className="p-3.5">
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <AppLink to={`/demandes/${r.id}`} className="font-mono text-[12px]">
                    {r.id}
                  </AppLink>
                  <AgentBadge size="sm">Mot pour mot</AgentBadge>
                  {r.status === 'to_clarify' ? (
                    <Badge size="sm" tone="warning" icon={CircleHelp}>
                      Question au client
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-1.5 text-[13.5px] leading-snug">« {r.quote} »</p>
                <p className="mt-1 text-[12.5px] text-muted-foreground">{r.statement}</p>
                <div className="mt-2 text-[12.5px]">
                  Groupe : <AppLink to={`/demandes/groupes/${r.groupId}`}>{r.groupTitle}</AppLink>
                </div>
              </Card>
            ))}
          </div>
        )}
        {a.injection ? (
          <Card className="mt-2 flex items-start gap-3 border-warning-line bg-warning-soft p-3.5 text-[13px]">
            <ShieldAlert className="mt-0.5 size-4 text-warning-ink" />
            <div>
              <div className="font-semibold text-warning-ink">
                Consigne cachée signalée, sans effet
              </div>
              <div className="text-secondary-foreground">
                Le texte s’adresse à l’assistant IA : il est lu comme une donnée. Ni la priorité ni
                la réponse n’en tiennent compte.
              </div>
            </div>
          </Card>
        ) : null}
      </section>

      {a.account ? (
        <Card variant="flat" className="p-4">
          <div className="mb-3 text-[13px] font-semibold">Le compte, vu du back-office</div>
          <KeyValues
            items={[
              { label: 'Compte', value: `${a.account.name} · ${a.account.id}` },
              { label: 'Plan', value: <PlanBadge plan={a.account.plan} size="md" /> },
              { label: 'ARR', value: arrLabel(a.account.arrEur, a.account.prospect) },
              {
                label: 'Suivi',
                value: a.account.am
                  ? `AM : ${a.account.am}`
                  : a.account.prospect
                    ? 'Prospect'
                    : 'Self-serve',
              },
            ]}
          />
          <div className="mt-3">
            <ShellLink url={a.account.url} showTool>
              Voir dans le back-office
            </ShellLink>
          </div>
        </Card>
      ) : null}
      {a.runId ? (
        <button
          type="button"
          onClick={() => go('/tableau-de-bord')}
          className="text-[12.5px] font-semibold text-agent-ink"
        >
          Voir ses étapes sur le tableau de bord →
        </button>
      ) : null}
    </div>
  );
}

export function NouveauxRetours({ selected }: { selected?: string }) {
  const api = useApi();
  const go = useNavigate();
  const [filter, setFilter] = useState('tout');
  const arrivals = useQuery({ queryKey: keys.arrivals, queryFn: () => api.arrivals() });
  const requests = useQuery({ queryKey: keys.requests, queryFn: () => api.requests() });
  if (arrivals.isPending) return <Loading />;
  if (arrivals.isError)
    return <ErrorState error={arrivals.error} retry={() => void arrivals.refetch()} />;
  const items = arrivals.data.items;
  const fresh = items.filter((a) => a.isNew);
  const shown = items.filter((a) =>
    filter === 'nouveaux'
      ? a.isNew
      : filter === 'avec'
        ? a.outcome === 'requests' || a.outcome === 'clarify'
        : filter === 'sans'
          ? a.outcome === 'noise' || a.outcome === 'churn'
          : true,
  );
  const open = items.find((a) => a.id === selected);
  const since = formatTime(arrivals.data.lastValidationAt);
  return (
    <SidePeek
      depth={open ? 1 : 0}
      onEscape={() => go('/nouveaux-retours')}
      className="min-h-0 flex-1"
    >
      <SidePeekPane>
        <div className="@container px-4 pt-6 pb-8 md:px-6">
          <div className="mb-4" data-peek-compact="hide">
            <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em]">
              Nouveaux retours
            </h1>
            <p className="mt-0.5 text-[13.5px] text-secondary-foreground">
              {fresh.length
                ? `${fresh.length} ${fresh.length > 1 ? 'éléments arrivés' : 'élément arrivé'} depuis la validation de ${since}, et ceux des 7 derniers jours.`
                : `Rien de neuf depuis la validation de ${since} ; voici les 7 derniers jours.`}
            </p>
          </div>
          <Tabs value={filter} onValueChange={setFilter} className="gap-3">
            <TabsList className="flex-wrap">
              <TabsTrigger value="tout" count={items.length}>
                Tout
              </TabsTrigger>
              <TabsTrigger value="nouveaux" count={fresh.length} countTone="agent">
                Nouveaux
              </TabsTrigger>
              <TabsTrigger value="avec">Avec suite</TabsTrigger>
              <TabsTrigger value="sans">Sans suite</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="mt-4 space-y-2.5">
            {shown.length ? (
              shown.map((a) => (
                <ArrivalCard
                  key={a.id}
                  a={a}
                  selected={a.id === selected}
                  onOpen={() => go(`/nouveaux-retours/${a.id}`)}
                />
              ))
            ) : (
              <EmptyState
                icon={Inbox}
                hue="blue"
                compact
                title="Rien dans ce filtre"
                description="Lancez un test en direct depuis le tableau de bord : les éléments arrivent ici en direct."
              />
            )}
          </div>
        </div>
      </SidePeekPane>
      <SidePeekPanel
        level={1}
        open={Boolean(open)}
        eyebrow={
          open ? `${sourceLabel(open.source)} · ${when(open.receivedAt, DEMO_DAY)}` : undefined
        }
        title={open?.title ?? ''}
        subtitle={open?.account?.name ?? open?.author.name}
        onClose={() => go('/nouveaux-retours')}
        backLabel="Retour aux retours"
      >
        {open ? <ArrivalBody a={open} requests={requests.data?.items ?? []} /> : null}
      </SidePeekPanel>
    </SidePeek>
  );
}
