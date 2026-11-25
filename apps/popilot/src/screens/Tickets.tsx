/**
 * « Tickets » (Formaliser): the backlog by horizon and rank, the cycle's load against the DSDM
 * ceilings; and a ticket's page: the user story, its acceptance criteria in Gherkin with their
 * sources, the technical details, the split into versions with each one's Claude cost (estimated
 * from delivered tickets), the context (accounts, ARR), the priority with its noted justification, the horizon,
 * and what the agent changed, waiting for validation.
 */
import type { Story, TicketDetail, TicketSummary } from '@popilot/popilot-api';
import {
  AgentBadge,
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  cn,
  DiffView,
  EmptyState,
  formatEur,
  IconChip,
  KeyValues,
  Mono,
  PageHeader,
  PlanBadge,
  PriorityBadge,
  Progress,
  plural,
  Table,
  TableFrame,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TBody,
  Td,
  THead,
  Th,
  Tr,
  toast,
  uniqueKeys,
  Why,
} from '@popilot/ui';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpenCheck,
  Bug,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  FilePenLine,
  Layers,
  ListChecks,
  Plus,
  Scale,
  Scissors,
  Sparkles,
  SquareKanban,
  Target,
  UsersRound,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { keys, useApi } from '../api.ts';
import {
  AREA,
  accounts,
  arrLabel,
  claudeCost,
  claudeCostLine,
  eurShort,
  HORIZON,
  HORIZON_PERIOD,
  PRIORITY,
  PRIORITY_TONE,
  pts,
  reachLabel,
  TICKET_STATUS,
  TICKET_TYPE,
  when,
  withClaudeEur,
} from '../components/labels.ts';
import { AppLink } from '../components/links.tsx';
import { inline, Markdown } from '../components/markdown.tsx';
import { ErrorState, Loading, Page, PageBody } from '../components/states.tsx';
import { useNavigate } from '../nav.ts';
import { param, withParam } from '../router.ts';

const DEMO_DAY = '2026-11-27';

/**
 * « En tant que » and « afin de » before a vowel: « En tant qu’utilisateur », « afin d’éviter »
 * (the elision the template forgot, « En tant que utilisateur »). Returns the words to put before,
 * with their space when there is no elision.
 */
export function elide(words: 'En tant que' | 'afin de', next: string): string {
  if (!/^[aeiouyàâäéèêëîïôöùûü]/i.test(next.trim())) return `${words} `;
  return words === 'En tant que' ? 'En tant qu’' : 'afin d’';
}

/** `[D-0042]` in a justification or a context becomes a link to the request. */
function withRefs(text: string): string {
  return text.replace(/\[(D-\d{4})\]/g, '[$1](popilot.app/demandes/$1)');
}

function CycleLoad({
  cycle,
}: {
  cycle: { capacityPoints: number; load: Record<string, number>; label: string; period: string };
}) {
  const cap = cycle.capacityPoints || 1;
  const parts = [
    { key: 'must', label: 'Must', className: 'bg-pilot-600' },
    { key: 'should', label: 'Should', className: 'bg-info' },
    { key: 'could', label: 'Could', className: 'bg-teal-500' },
  ];
  const total = parts.reduce((s, p) => s + (cycle.load[p.key] ?? 0), 0);
  return (
    <Card className="p-4" data-testid="cycle-load">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[13px] font-semibold">{cycle.label}</span>
        <span className="text-[12.5px] text-muted-foreground">{cycle.period}</span>
        <span className="ml-auto text-[13px] tabular-nums">
          <strong className="font-display text-[17px]">{total}</strong> / {cycle.capacityPoints}{' '}
          points
        </span>
      </div>
      <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-muted">
        <div className="flex h-full">
          {parts.map((p) => (
            <div
              key={p.key}
              className={cn('h-full', p.className)}
              style={{ width: `${((cycle.load[p.key] ?? 0) / cap) * 100}%` }}
              title={`${p.label} : ${cycle.load[p.key] ?? 0} points`}
            />
          ))}
        </div>
        {[0.6, 0.8].map((r) => (
          <span
            key={r}
            aria-hidden
            className="absolute inset-y-0 w-px bg-ink-950/60"
            style={{ left: `${r * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
        {parts.map((p) => (
          <span key={p.key} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', p.className)} />
            {p.label} {pts(cycle.load[p.key] ?? 0)}
          </span>
        ))}
        <span>
          Plafonds DSDM : Must ≤ {(cap * 0.6).toLocaleString('fr-FR')} · Must + Should ≤{' '}
          {(cap * 0.8).toLocaleString('fr-FR')}
        </span>
      </div>
    </Card>
  );
}

function TicketRow({ t, onOpen }: { t: TicketSummary; onOpen: () => void }) {
  return (
    <Tr className="cursor-pointer" onClick={onOpen} data-testid={`ticket-${t.id}`}>
      <Td className="w-12 text-center font-mono text-[12px] text-muted-foreground tabular-nums">
        {t.rank ?? '—'}
      </Td>
      {/* The ticket's column takes what is left and cuts a long title; the others keep their
          figures whole (« 10 · 453 k€ » was cut at 1 440 px). */}
      <Td className="w-full max-w-0 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Mono className="shrink-0 text-[12px]">{t.id}</Mono>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            title={t.title}
            className="min-w-0 truncate text-left font-medium hover:underline"
          >
            {t.title}
          </button>
        </div>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-muted-foreground">
          <span className="truncate">
            {TICKET_TYPE[t.type]} · {AREA[t.area]} · {TICKET_STATUS[t.status]}
          </span>
          {t.change ? (
            <AgentBadge size="sm">
              {t.change === 'created' ? 'Créé' : 'Mis à jour'}, à valider
            </AgentBadge>
          ) : null}
          {t.hasStory ? (
            <Badge size="sm" tone="success" icon={BookOpenCheck}>
              Story
            </Badge>
          ) : null}
        </div>
      </Td>
      <Td className="whitespace-nowrap">
        {t.priority ? (
          <Badge size="sm" tone={PRIORITY_TONE[t.priority]}>
            {PRIORITY[t.priority]}
          </Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </Td>
      <Td className="whitespace-nowrap">
        {t.moscow ? <PriorityBadge value={t.moscow} size="sm" /> : '—'}
      </Td>
      <Td numeric className="whitespace-nowrap">
        {t.storyPoints ?? '—'}
      </Td>
      <Td numeric className="whitespace-nowrap">
        {t.costEstimateUsd !== null ? (
          <>
            {claudeCost(t.costEstimateUsd).eur}
            <div className="text-[11.5px] text-muted-foreground">
              {claudeCost(t.costEstimateUsd).usd} API
            </div>
          </>
        ) : (
          '—'
        )}
      </Td>
      <Td numeric className="hidden whitespace-nowrap lg:table-cell">
        {t.accountCount ? `${t.accountCount} · ${eurShort(t.arrEur)}` : '—'}
        {t.prospectCount ? (
          <div className="text-[11.5px] text-muted-foreground">
            + {t.prospectCount} prosp. · {eurShort(t.prospectArrEur)}
          </div>
        ) : null}
      </Td>
    </Tr>
  );
}

/** The page's subtitle, true to the list: how many tickets already have their story. */
/**
 * What the screen is for (Blaise, 25/11: Priorisation and Tickets looked alike): Tickets is what is
 * shared with the developers; the arbitration is in « Priorisation ».
 */
function ticketsLine(items: TicketSummary[]): string {
  const stories = items.filter((t) => t.hasStory).length;
  const head = `Ce qui est partagé avec les devs : user story, critères d’acceptation, découpage V1 / V2 et coût Claude. ${items.length} ${items.length > 1 ? 'tickets' : 'ticket'}`;
  if (!stories) return `${head}, aucun n’a encore sa user story.`;
  return `${head}, dont ${stories} avec leur user story et leurs critères.`;
}

/** On a phone, a ticket as a card: the table cut its columns at 390 px. */
function TicketCard({ t, onOpen }: { t: TicketSummary; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="block w-full rounded-2xl border border-border bg-card p-3.5 text-left shadow-xs hover:border-border-strong"
      data-testid={`ticket-card-${t.id}`}
    >
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
          {t.rank ?? '—'}
        </span>
        <Mono className="text-[12px]">{t.id}</Mono>
        <span className="ml-auto text-[12px] text-muted-foreground tabular-nums">
          {t.storyPoints ? pts(t.storyPoints) : ''}
          {t.costEstimateUsd !== null
            ? ` · ${claudeCost(t.costEstimateUsd).eur} (${claudeCost(t.costEstimateUsd).usd} API)`
            : ''}
        </span>
      </div>
      <div className="mt-1 line-clamp-2 text-[14px] font-medium leading-snug">{t.title}</div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {t.priority ? (
          <Badge size="sm" tone={PRIORITY_TONE[t.priority]}>
            {PRIORITY[t.priority]}
          </Badge>
        ) : null}
        {t.moscow ? <PriorityBadge value={t.moscow} size="sm" /> : null}
        {t.change ? (
          <AgentBadge size="sm">
            {t.change === 'created' ? 'Créé' : 'Mis à jour'}, à valider
          </AgentBadge>
        ) : null}
        {t.accountCount || t.prospectCount ? (
          <span className="text-[12px] text-muted-foreground">{reachLabel(t)}</span>
        ) : null}
      </div>
    </button>
  );
}

export function Tickets({ path }: { path: string }) {
  const api = useApi();
  const go = useNavigate();
  const tab = param(path, 'horizon') ?? 'short';
  const tickets = useQuery({ queryKey: keys.tickets, queryFn: () => api.tickets() });
  if (tickets.isPending) return <Loading />;
  if (tickets.isError)
    return <ErrorState error={tickets.error} retry={() => void tickets.refetch()} />;
  const { items, cycle } = tickets.data;
  const by = (h: string) =>
    items.filter((t) => (h === 'none' ? t.horizon === null : t.horizon === h));
  const changed = items.filter((t) => t.change);
  const shown = tab === 'agent' ? changed : by(tab);
  return (
    <Page>
      <PageHeader
        className="px-4 md:px-8"
        eyebrow={
          <>
            <SquareKanban className="size-3.5" />
            Formaliser
          </>
        }
        title="Tickets"
        description={ticketsLine(items)}
      />
      <PageBody>
        <CycleLoad cycle={cycle} />
        <Tabs value={tab} onValueChange={(v) => go(withParam('/tickets', 'horizon', v))}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="short" count={by('short').length}>
              Court terme
            </TabsTrigger>
            <TabsTrigger value="medium" count={by('medium').length}>
              Moyen terme
            </TabsTrigger>
            <TabsTrigger value="long" count={by('long').length}>
              Long terme
            </TabsTrigger>
            <TabsTrigger value="none" count={by('none').length}>
              Hors roadmap
            </TabsTrigger>
            <TabsTrigger value="agent" count={changed.length} countTone="agent">
              Changés par l’agent
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {shown.length ? (
          <div className="space-y-2 md:hidden" data-testid="tickets-cards">
            {shown.map((t) => (
              <TicketCard key={t.id} t={t} onOpen={() => go(`/tickets/${t.id}`)} />
            ))}
          </div>
        ) : null}
        {shown.length ? (
          <TableFrame className="hidden overflow-x-auto md:block">
            <Table className="min-w-[720px]">
              <THead>
                <tr>
                  <Th
                    className="w-12 text-center"
                    title="Rang du ticket dans l’horizon, d’après sa première version (un ticket à deux versions n’y prend qu’un rang ; Priorisation et « À valider » donnent le rang de chaque version)"
                  >
                    Rang
                  </Th>
                  <Th className="w-full">Ticket</Th>
                  <Th>Priorité</Th>
                  <Th>MoSCoW</Th>
                  <Th numeric>Points</Th>
                  <Th numeric>
                    <span title="En euros via Claude Code (le forfait), et en dollars via l’API Claude, au barème des tickets livrés de même taille">
                      Coût Claude
                    </span>
                  </Th>
                  <Th
                    numeric
                    className="hidden lg:table-cell"
                    title="Les clients et leur ARR ; les prospects à part, avec leur ARR potentiel"
                  >
                    Clients · ARR
                  </Th>
                </tr>
              </THead>
              <TBody>
                {shown.map((t) => (
                  <TicketRow key={t.id} t={t} onOpen={() => go(`/tickets/${t.id}`)} />
                ))}
              </TBody>
            </Table>
          </TableFrame>
        ) : (
          <EmptyState
            icon={SquareKanban}
            hue="pilot"
            title={tab === 'agent' ? 'Rien en attente' : 'Aucun ticket ici'}
            description={
              tab === 'agent'
                ? 'L’agent n’a créé ni modifié aucun ticket depuis la dernière validation.'
                : 'Aucun ticket sur cet horizon.'
            }
          />
        )}
      </PageBody>
    </Page>
  );
}

const KEYWORD_TONE: Record<string, string> = {
  'Étant donné que': 'text-violet-600',
  "Étant donné qu'": 'text-violet-600',
  Quand: 'text-info-ink',
  Lorsque: 'text-info-ink',
  Alors: 'text-success-ink',
  Et: 'text-muted-foreground',
  Mais: 'text-muted-foreground',
};

const CRITERION_KIND = { nominal: 'Nominal', edge: 'Cas limite', error: 'Erreur' } as const;

function Gherkin({ story }: { story: Story }) {
  return (
    <div className="space-y-3">
      {story.acceptanceCriteria.map((s) => (
        <div
          key={s.title}
          className={cn(
            'rounded-xl border p-3.5',
            s.isNew ? 'border-agent-line bg-agent-soft/40' : 'border-border bg-card',
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              size="sm"
              tone={s.kind === 'nominal' ? 'teal' : s.kind === 'edge' ? 'warning' : 'danger'}
            >
              {CRITERION_KIND[s.kind]}
            </Badge>
            <span className="text-[13.5px] font-semibold">{s.title}</span>
            {s.isNew ? <AgentBadge size="sm">Ajouté par l’agent, à valider</AgentBadge> : null}
            <span className="ml-auto flex flex-wrap gap-1">
              {s.requestIds.map((id) => (
                <AppLink
                  key={id}
                  to={`/demandes/${id}`}
                  className="rounded-md border border-border bg-muted px-1.5 py-px font-mono text-[10.5px] text-secondary-foreground no-underline"
                >
                  {id}
                </AppLink>
              ))}
            </span>
          </div>
          <div className="mt-2.5 space-y-1 font-mono text-[12.5px] leading-relaxed">
            {s.steps.map((st) => (
              <div key={`${st.keyword}-${st.text}`} className="flex gap-2">
                <span
                  className={cn(
                    'w-[118px] shrink-0 text-right font-semibold',
                    KEYWORD_TONE[st.keyword] ?? '',
                  )}
                >
                  {st.keyword}
                </span>
                <span className="text-foreground">{st.text}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <div className="mb-1.5 text-[12.5px] font-semibold">{title}</div>
      <ul className="pp-prose list-disc pl-5 text-[13.5px]">
        {uniqueKeys(items).map((k, n) => (
          <li key={k}>{inline(withRefs(items[n] ?? ''))}</li>
        ))}
      </ul>
    </div>
  );
}

const INVEST_LABEL = {
  independent: 'Indépendante',
  negotiable: 'Négociable',
  valuable: 'Valeur',
  estimable: 'Estimable',
  small: 'Petite',
  testable: 'Testable',
} as const;

function StoryCard({ t }: { t: TicketDetail }) {
  const story = t.story;
  if (!story)
    return (
      <Card className="p-6">
        <EmptyState
          icon={BookOpenCheck}
          hue="pilot"
          compact
          title="Pas encore de user story"
          description="Le contexte, les demandes et le découpage sont déjà là. La rédaction (story, critères Gherkin, cas limites) est un travail de modèle cher : « Rédiger la story » prépare la consigne pour votre Claude Code, branché sur le MCP de POpilot."
          action={<WriteStoryButton t={t} />}
        />
        {t.description ? (
          <Markdown text={withRefs(t.description)} className="mt-4 text-[14px]" />
        ) : null}
      </Card>
    );
  const u = 'text-white underline decoration-pilot-400 decoration-2 underline-offset-4';
  return (
    <Card className="overflow-hidden" data-testid="story">
      <div className="relative overflow-hidden bg-[linear-gradient(135deg,var(--color-ink-950),var(--color-ink-800))] px-6 py-5 text-white">
        <div
          aria-hidden
          className="absolute -top-16 -right-10 size-52 rounded-full bg-pilot-500/30 blur-3xl"
        />
        <div className="relative text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">
          User story
        </div>
        <p className="relative mt-2 font-display text-[19px] leading-snug font-medium tracking-[-0.01em] text-white/90">
          {elide('En tant que', story.asA)}
          <span className={u}>{story.asA}</span>, je veux <span className={u}>{story.iWant}</span>,{' '}
          {elide('afin de', story.soThat)}
          <span className={u}>{story.soThat}</span>.
        </p>
      </div>
      <Tabs defaultValue="criteres" className="gap-0">
        <div className="overflow-x-auto px-6">
          <TabsList variant="underline">
            <TabsTrigger value="criteres" count={story.acceptanceCriteria.length}>
              Critères d’acceptation
            </TabsTrigger>
            <TabsTrigger value="contexte">Contexte</TabsTrigger>
            <TabsTrigger value="technique">Détails techniques</TabsTrigger>
            <TabsTrigger value="pret">INVEST et DoR</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="criteres" className="px-6 pt-4 pb-6">
          <Gherkin story={story} />
        </TabsContent>
        <TabsContent value="contexte" className="space-y-4 px-6 pt-4 pb-6">
          <Markdown text={withRefs(story.context)} className="text-[14px]" />
          <ListBlock title="Questions ouvertes" items={story.openQuestions} />
        </TabsContent>
        <TabsContent value="technique" className="space-y-4 px-6 pt-4 pb-6">
          <ListBlock title="Règles" items={story.rules} />
          <ListBlock title="Cas limites" items={story.edgeCases} />
          <ListBlock title="Dépendances" items={story.dependencies} />
          <ListBlock title="Hors périmètre" items={story.outOfScope} />
        </TabsContent>
        <TabsContent value="pret" className="space-y-4 px-6 pt-4 pb-6">
          <div className="grid gap-2 sm:grid-cols-2">
            {story.invest.map((i) => (
              <div
                key={i.criterion}
                className="flex gap-2 rounded-lg border border-border p-2.5 text-[13px]"
              >
                {i.ok ? (
                  <Check className="mt-0.5 size-4 shrink-0 text-success" />
                ) : (
                  <X className="mt-0.5 size-4 shrink-0 text-danger" />
                )}
                <div>
                  <div className="font-semibold">
                    {i.criterion[0]?.toUpperCase()} · {INVEST_LABEL[i.criterion]}
                  </div>
                  <div className="text-muted-foreground">{i.comment}</div>
                </div>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-1.5 text-[12.5px] font-semibold">Definition of Ready</div>
            <ul className="space-y-1 text-[13px]">
              {story.definitionOfReady.map((d) => (
                <li key={d.item} className="flex gap-2">
                  {d.ok ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-success" />
                  ) : (
                    <X className="mt-0.5 size-4 shrink-0 text-danger" />
                  )}
                  <span>
                    {d.item}
                    {d.note ? <span className="text-muted-foreground"> · {d.note}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
}

function Versions({ t }: { t: TicketDetail }) {
  const total = t.versions.reduce((s, v) => s + v.costEstimateUsd, 0);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {t.versions.map((v, i) => (
        <div
          key={v.label}
          className={cn(
            'relative overflow-hidden rounded-xl border p-4',
            i === 0
              ? 'border-pilot-200 bg-[linear-gradient(160deg,var(--color-pilot-50),var(--card)_55%)]'
              : 'border-border bg-card',
          )}
        >
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex h-6 items-center rounded-md px-2 font-display text-[13px] font-bold text-white',
                i === 0 ? 'bg-pilot-600' : 'bg-ink-800',
              )}
            >
              {v.label}
            </span>
            <span className="text-[14px] font-semibold">{v.title}</span>
          </div>
          {v.scope ? (
            <p className="mt-2 text-[13px] leading-snug text-secondary-foreground">{v.scope}</p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <PriorityBadge value={v.moscow} size="sm" />
            <Badge size="sm" tone="info">
              {HORIZON[v.horizon]}
            </Badge>
          </div>
          <div className="mt-3.5 flex items-end justify-between gap-2">
            <div className="font-display text-[22px] font-semibold leading-none tabular-nums">
              {v.points}{' '}
              <span className="text-[13px] font-medium text-muted-foreground">points</span>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Via Claude Code
              </div>
              <div className="font-display text-[18px] font-semibold tabular-nums text-agent-ink">
                {claudeCost(v.costEstimateUsd).eur}
              </div>
              <div className="text-[11.5px] tabular-nums text-muted-foreground">
                {claudeCost(v.costEstimateUsd).usd} via l’API
              </div>
            </div>
          </div>
        </div>
      ))}
      <p className="text-[12px] text-muted-foreground sm:col-span-2">
        {claudeCost(total).eur} {t.versions.map((v) => v.label).join(' + ')} via Claude Code (
        {claudeCost(total).usd} via l’API Claude), au barème des tickets livrés de même taille.
      </p>
    </div>
  );
}

/**
 * « Rédiger la story » (revue du 24/11, 🔥 7): the instruction for the PO's Claude Code, with the
 * ticket as context, copied to the clipboard. The expensive writing goes to Claude Code (cahier
 * V2, § 7), which reads the ticket and its requests through POpilot's MCP.
 */
function WriteStoryButton({ t }: { t: TicketDetail }) {
  const go = useNavigate();
  return (
    <Button
      variant="soft"
      data-testid="write-story"
      onClick={async () => {
        const prompt = [
          `Rédige la user story de ${t.id} (« ${t.title} ») pour Jalon. Lis d’abord le ticket avec l’outil get_ticket du MCP de POpilot, puis ses demandes avec get_request.`,
          'Écris : « En tant que…, je veux…, afin de… » ; 3 à 5 critères d’acceptation en Gherkin (un nominal, un cas limite, une erreur), chacun avec les demandes qui le justifient [D-0042] ; les règles, les cas limites, ce qui est hors du périmètre et les questions ouvertes. Ne cite que des phrases exactes des demandes.',
          '',
          toMarkdown(t),
        ].join('\n');
        try {
          await navigator.clipboard.writeText(prompt);
          toast.success('Consigne copiée pour Claude Code', {
            description:
              'Collez-la dans Claude Code branché sur le MCP de POpilot ; la story vous reviendra à relire.',
            action: { label: 'Brancher', onClick: () => go('/reglages') },
          });
        } catch {
          toast.error('Copie impossible', {
            description: 'Le navigateur refuse le presse-papiers.',
          });
        }
      }}
    >
      <Sparkles />
      Rédiger la story
    </Button>
  );
}

/** The ticket as Markdown, for the PO's Claude Code. */
function toMarkdown(t: TicketDetail): string {
  const lines = [`# ${t.id} · ${t.title}`, '', t.summary, ''];
  if (t.story) {
    lines.push(
      `${elide('En tant que', t.story.asA)}${t.story.asA}, je veux ${t.story.iWant}, ${elide('afin de', t.story.soThat)}${t.story.soThat}.`,
      '',
    );
    lines.push('## Critères d’acceptation', '');
    for (const c of t.story.acceptanceCriteria) {
      lines.push(`### ${c.title}`);
      for (const s of c.steps) lines.push(`${s.keyword} ${s.text}`);
      lines.push('');
    }
  }
  lines.push('## Versions', '');
  for (const v of t.versions)
    lines.push(`- ${v.label} · ${v.title} (${v.points} points, ${v.moscow})`);
  if (t.justification) lines.push('', '## Pourquoi', '', t.justification);
  return lines.join('\n');
}

export function TicketPage({ id }: { id: string }) {
  const api = useApi();
  const go = useNavigate();
  const ticket = useQuery({ queryKey: keys.ticket(id), queryFn: () => api.ticket(id) });
  // The V1 prioritization ranks the V1 items: link to it only when this ticket is one of them.
  const prioritization = useQuery({
    queryKey: keys.prioritization,
    queryFn: () => api.prioritization(),
  });
  const ranked = prioritization.data?.items.some((i) => i.id === id) ?? false;
  const [copied, setCopied] = useState(false);
  if (ticket.isPending) return <Loading />;
  if (ticket.isError)
    return <ErrorState error={ticket.error} retry={() => void ticket.refetch()} />;
  const t = ticket.data;
  const total = t.versions.reduce((s, v) => s + v.costEstimateUsd, 0);
  return (
    <Page>
      <PageHeader
        className="px-4 md:px-8"
        eyebrow={
          <>
            <button type="button" onClick={() => go('/tickets')} className="hover:text-foreground">
              Tickets
            </button>
            <ChevronRight className="size-3.5" />
            <span>Formaliser</span>
            <ChevronRight className="size-3.5" />
            <Mono className="text-[12px]">{t.id}</Mono>
          </>
        }
        title={t.title}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(toMarkdown(t));
                  setCopied(true);
                  toast.success('Copié pour Claude Code', {
                    description: 'Le ticket en Markdown.',
                  });
                } catch {
                  toast.error('Copie impossible', {
                    description: 'Le navigateur refuse le presse-papiers.',
                  });
                }
              }}
            >
              {copied ? <Check /> : <Copy />}
              Copier pour Claude Code
            </Button>
            {t.change ? (
              <Button variant="validate" onClick={() => go('/a-valider')}>
                <ListChecks />
                <span className="max-sm:hidden">Voir dans « À valider »</span>
                <span className="sm:hidden">À valider</span>
              </Button>
            ) : null}
          </>
        }
      >
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <Badge tone={t.type === 'bug' ? 'danger' : 'info'} icon={t.type === 'bug' ? Bug : Target}>
            {TICKET_TYPE[t.type]}
          </Badge>
          {t.priority ? (
            <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY[t.priority]}</Badge>
          ) : null}
          {t.moscow ? <PriorityBadge value={t.moscow} /> : null}
          {t.horizon ? (
            <Badge tone="info" icon={Clock}>
              {HORIZON[t.horizon]} · {HORIZON_PERIOD[t.horizon]}
            </Badge>
          ) : null}
          <Badge tone={t.status === 'ready' ? 'success' : 'neutral'}>
            {TICKET_STATUS[t.status]}
          </Badge>
          {t.change ? (
            <AgentBadge>
              {t.change === 'created'
                ? 'Créé par l’agent, à valider'
                : 'Mis à jour par l’agent, à valider'}
            </AgentBadge>
          ) : null}
          {t.groups.map((g) => (
            <span
              key={g.id}
              className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground"
            >
              <Layers className="size-3.5" />
              <AppLink to={`/demandes/groupes/${g.id}`}>{g.title}</AppLink>
            </span>
          ))}
        </div>
      </PageHeader>
      <PageBody className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:space-y-0">
        <div className="space-y-5 lg:col-span-8">
          {t.pendingChanges.length ? (
            <Card variant="agent" className="p-4">
              <div className="mb-3 flex items-center gap-2">
                <FilePenLine className="size-4 text-agent" />
                <span className="text-[14px] font-semibold">En attente de votre validation</span>
              </div>
              <DiffView
                title="Ce que l’agent change, et pourquoi"
                changes={t.pendingChanges.map((c) => ({
                  field: c.field,
                  kind: c.kind,
                  before: c.before ? withClaudeEur(c.before) : undefined,
                  after: c.after ? withClaudeEur(c.after) : undefined,
                  why: c.why,
                }))}
              />
            </Card>
          ) : null}
          <StoryCard t={t} />
          {t.versions.length ? (
            <Card>
              <CardHeader
                icon={<IconChip icon={Scissors} hue="pilot" size="sm" />}
                title="Découpage"
                description="Des versions livrables chacune, la V1 d’abord"
              />
              <CardContent>
                <Versions t={t} />
              </CardContent>
            </Card>
          ) : null}
          <Card>
            <CardHeader
              icon={<IconChip icon={UsersRound} hue="violet" size="sm" />}
              title="Contexte"
              description={`${plural(t.requestCount, 'demande')} : ${reachLabel(t)}${t.accountCount ? ` (ARR concerné ${formatEur(t.arrEur)})` : ''}`}
            />
            <CardContent className="px-0 pb-0">
              {t.accounts.length ? (
                <TableFrame className="overflow-x-auto rounded-none border-x-0 border-b-0 shadow-none">
                  <Table>
                    <THead>
                      <tr>
                        <Th>Compte</Th>
                        <Th>Plan</Th>
                        <Th numeric>ARR</Th>
                        <Th numeric>Demandes</Th>
                        <Th>Dernier signal</Th>
                      </tr>
                    </THead>
                    <TBody>
                      {t.accounts.map((a) => (
                        <Tr key={a.account.id}>
                          <Td>
                            <span className="flex items-center gap-2.5 font-medium">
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
                          <Td numeric>{arrLabel(a.account.arrEur, a.account.prospect)}</Td>
                          <Td numeric>{a.requestCount}</Td>
                          <Td className="text-muted-foreground">{when(a.lastAt, DEMO_DAY)}</Td>
                        </Tr>
                      ))}
                    </TBody>
                  </Table>
                </TableFrame>
              ) : (
                <p className="px-6 pb-5 text-[13px] text-muted-foreground">
                  Aucune demande client liée.
                </p>
              )}
            </CardContent>
          </Card>
          {t.evidence.length ? (
            <Card>
              <CardHeader
                title="Les demandes derrière"
                description="Les plus récentes, mot pour mot"
              />
              <CardContent className="space-y-1.5">
                {t.evidence.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => go(`/demandes/${r.id}`)}
                    className="block w-full rounded-xl border border-border bg-card px-3 py-2.5 text-left text-[13px] hover:border-border-strong hover:shadow-xs"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                      <Mono className="text-[11.5px]">{r.id}</Mono>
                      <span className="font-medium text-secondary-foreground">
                        {r.account?.name ?? r.author.name}
                      </span>
                      {r.isNew ? (
                        <Badge size="sm" tone="agent">
                          Nouvelle
                        </Badge>
                      ) : null}
                      <span className="ml-auto">{when(r.receivedAt, DEMO_DAY)}</span>
                    </div>
                    <p className="mt-1 line-clamp-2">« {r.quote} »</p>
                  </button>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
        <div className="space-y-5 lg:col-span-4">
          <Card data-testid="prioritization-card">
            <CardHeader
              icon={<IconChip icon={Scale} hue="blue" size="sm" />}
              title="Priorisation"
              description={
                t.rank && t.horizon
                  ? `Rang ${t.rank} des tickets du ${HORIZON[t.horizon].toLowerCase()}`
                  : 'Pas encore planifié'
              }
            />
            <CardContent>
              <div className="flex flex-wrap items-center gap-2">
                {t.priority ? (
                  <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY[t.priority]}</Badge>
                ) : null}
                {t.moscow ? <PriorityBadge value={t.moscow} /> : null}
              </div>
              {t.rice ? (
                <KeyValues
                  className="mt-3"
                  items={[
                    { label: 'RICE', value: `${t.rice.score.toLocaleString('fr-FR')}` },
                    {
                      label: 'Détail',
                      value: `${accounts(t.rice.reach)} × ${t.rice.impact.toLocaleString('fr-FR')} × ${Math.round(t.rice.confidence * 100)} % ÷ ${t.rice.effortWeeks.toLocaleString('fr-FR')} sem.`,
                    },
                  ]}
                />
              ) : null}
              {t.justification ? (
                <Why>
                  <span>{inline(withRefs(t.justification))}</span>
                </Why>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] font-semibold text-agent-ink">
                <button type="button" onClick={() => go('/priorisation')}>
                  Voir l’arbitrage →
                </button>
                {ranked ? (
                  <button
                    type="button"
                    onClick={() => go(`/priorisation/${t.id}`)}
                    className="text-muted-foreground hover:text-agent-ink"
                  >
                    Son éclairage par les scores de la V1
                  </button>
                ) : null}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader
              icon={<IconChip icon={Coins} hue="amber" size="sm" />}
              title="Coût Claude estimé"
            />
            <CardContent>
              <div className="flex flex-wrap items-baseline gap-x-2" data-testid="ticket-cost">
                <span className="font-display text-[30px] font-semibold tracking-[-0.03em] tabular-nums">
                  {claudeCost(total).eur}
                </span>
                <span className="text-[12.5px] text-muted-foreground">
                  {t.versions.map((v) => v.label).join(' + ') || '—'} via Claude Code
                </span>
              </div>
              <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
                ({claudeCost(total).usd} via l’API Claude), au barème des tickets livrés de même
                taille.
                {t.costActualUsd !== null
                  ? ` Coût réel mesuré : ${claudeCostLine(t.costActualUsd)}.`
                  : ''}
              </p>
            </CardContent>
          </Card>
          {t.story ? (
            <Card>
              <CardHeader
                icon={<IconChip icon={Sparkles} hue="pilot" size="sm" />}
                title="Estimation"
              />
              <CardContent className="space-y-2 text-[13px]">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Points</span>
                  <span className="font-semibold tabular-nums">{t.story.estimation.points}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Confiance</span>
                  <span className="font-medium">
                    {
                      { low: 'faible', medium: 'moyenne', high: 'haute' }[
                        t.story.estimation.confidence
                      ]
                    }
                  </span>
                </div>
                <Progress value={t.story.estimation.points} max={20} tone="agent" />
                <p className="text-[12.5px] text-muted-foreground">
                  {withClaudeEur(t.story.estimation.rationale)}
                </p>
                {t.story.estimation.anchors.map((a) => (
                  <div key={a.ticketId} className="text-[12.5px]">
                    <AppLink to={`/tickets/${a.ticketId}`} className="font-mono text-[12px]">
                      {a.ticketId}
                    </AppLink>{' '}
                    ({pts(a.points)},{' '}
                    {
                      { smaller: 'plus petit', similar: 'comparable', larger: 'plus gros' }[
                        a.comparison
                      ]
                    }
                    ) : <span className="text-muted-foreground">{a.rationale}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
          <Card>
            <CardHeader icon={<IconChip icon={Clock} hue="sky" size="sm" />} title="Historique" />
            <CardContent>
              <ol className="space-y-2 text-[13px]">
                {t.history.map((h) => (
                  <li key={`${h.at}-${h.label}`} className="flex gap-2">
                    <span
                      className={cn(
                        'mt-1.5 size-2 shrink-0 rounded-full',
                        h.by === 'agent' ? 'bg-agent' : h.by === 'po' ? 'bg-success' : 'bg-ink-400',
                      )}
                    />
                    <span>
                      {h.label}
                      <span className="text-muted-foreground"> · {when(h.at, DEMO_DAY)}</span>
                    </span>
                  </li>
                ))}
              </ol>
              {t.labels.length ? (
                <div className="mt-3 flex flex-wrap gap-1">
                  {t.labels.map((l) => (
                    <Badge key={l} size="sm" tone="outline">
                      {l}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {t.dependsOn.length ? (
                <p className="mt-2 text-[12.5px] text-muted-foreground">
                  Dépend de{' '}
                  {t.dependsOn.map((d, i) => (
                    <span key={d}>
                      {i ? ', ' : ''}
                      <AppLink to={`/tickets/${d}`}>{d}</AppLink>
                    </span>
                  ))}
                </p>
              ) : null}
            </CardContent>
          </Card>
          {t.origin === 'popilot' ? (
            <p className="flex items-center gap-1.5 px-1 text-[12px] text-muted-foreground">
              <Plus className="size-3.5" />
              Créé par POpilot à partir d’un groupe de demandes.
            </p>
          ) : null}
        </div>
      </PageBody>
    </Page>
  );
}
