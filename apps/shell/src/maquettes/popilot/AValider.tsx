/**
 * « À valider », the PO's validation page (cahier V2, § 6): the groups of updates since the last
 * validation, a group opened beside the list (1/3, 2/3), an element of the group beside it
 * (1/5, 2/5, 2/5); validate an element, a whole group, or comment (a comment becomes a follow-up
 * and never blocks). The path says what is open: /a-valider/<group>/<element>.
 */
import {
  AgentBadge,
  Badge,
  Button,
  Card,
  ChannelBadge,
  CommentThread,
  cn,
  DiffSummary,
  DiffView,
  KeyValues,
  PlanBadge,
  PriorityBadge,
  SegmentedProgress,
  ShellLink,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
  ValidateButton,
  ValidateGroupButton,
  Verbatim,
} from '@popilot/ui';
import {
  ArrowUpRight,
  Building2,
  CircleAlert,
  FilePenLine,
  FileText,
  MessageSquareText,
  Plus,
  Send,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import {
  DRAFTS,
  GANTT_DEMANDS,
  GROUP_COMMENTS,
  GROUPS,
  type Group,
  JAL_160_CHANGES,
} from './data.ts';

const STRIPE: Record<Group['hue'], string> = {
  rose: 'before:bg-rose-500',
  violet: 'before:bg-violet-500',
  teal: 'before:bg-teal-500',
  amber: 'before:bg-amber-500',
  sky: 'before:bg-sky-500',
};
const CATEGORY: Record<Group['hue'], string> = {
  rose: 'border-rose-200 bg-rose-50 text-rose-700',
  violet: 'border-violet-200 bg-violet-50 text-violet-700',
  teal: 'border-teal-200 bg-teal-50 text-teal-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  sky: 'border-sky-200 bg-sky-50 text-sky-700',
};

function GroupCard({
  group,
  selected,
  validated,
  onOpen,
  onValidate,
}: {
  group: Group;
  selected: boolean;
  validated: boolean;
  onOpen: () => void;
  onValidate: (v: boolean) => void;
}) {
  const done = validated ? group.total : 0;
  return (
    <article
      aria-current={selected || undefined}
      className={cn(
        'group/card relative overflow-hidden rounded-2xl border bg-card py-3.5 pr-3.5 pl-4.5 transition-[box-shadow,border-color] duration-200 before:absolute before:inset-y-0 before:left-0 before:w-[4px] focus-within:ring-2 focus-within:ring-pilot-300',
        STRIPE[group.hue],
        selected
          ? 'border-pilot-300 shadow-raised ring-1 ring-pilot-200'
          : 'border-border shadow-xs hover:border-border-strong hover:shadow-card',
      )}
    >
      <div className={cn('transition-opacity', validated && 'opacity-55')}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5" data-peek-compact="hide">
              <span
                className={cn(
                  'inline-flex h-5 items-center rounded-md border px-1.5 text-[11px] font-medium',
                  CATEGORY[group.hue],
                )}
              >
                {group.category}
              </span>
              {group.isNew ? (
                <Badge tone="agent" size="sm" icon={Sparkles}>
                  Nouveau
                </Badge>
              ) : null}
              {group.flagged ? (
                <Badge tone="warning" size="sm" icon={CircleAlert}>
                  {group.flagged} à regarder
                </Badge>
              ) : null}
              <span className="ml-auto text-[11.5px] text-muted-foreground">{group.updatedAt}</span>
            </div>
            <h3 className="mt-1.5 font-display text-[15px] font-semibold leading-snug tracking-[-0.01em]">
              {/* The whole card opens the group: the title's button stretches over it. */}
              <button
                type="button"
                onClick={onOpen}
                className="text-left outline-none after:absolute after:inset-0 after:content-['']"
              >
                {group.title}
              </button>
            </h3>
          </div>
        </div>
        <p
          className="mt-1 text-[13px] leading-snug text-secondary-foreground"
          data-peek-compact="hide"
        >
          {group.summary}
        </p>
        <div
          className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground"
          data-peek-compact="hide"
        >
          <span className="inline-flex items-center gap-1">
            <MessageSquareText className="size-3.5" />
            {group.demands} {group.demands > 1 ? 'demandes' : 'demande'}
          </span>
          {group.tickets.created ? (
            <span className="inline-flex items-center gap-1">
              <Plus className="size-3.5" />
              {group.tickets.created} ticket créé
            </span>
          ) : null}
          {group.tickets.updated ? (
            <span className="inline-flex items-center gap-1">
              <FilePenLine className="size-3.5" />
              {group.tickets.updated} ticket mis à jour
            </span>
          ) : null}
          {group.drafts ? (
            <span className="inline-flex items-center gap-1">
              <Send className="size-3.5" />
              {group.drafts} {group.drafts > 1 ? 'brouillons' : 'brouillon'}
            </span>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2.5">
        <SegmentedProgress
          className="max-w-40 flex-1"
          segments={[
            { value: done, tone: 'success', label: 'validés' },
            {
              value: group.total - done,
              tone: validated ? 'muted' : 'warning',
              label: 'à valider',
            },
          ]}
        />
        <span className="text-[11.5px] tabular-nums text-muted-foreground">
          {done} sur {group.total}
        </span>
        <span className="relative z-[1] ml-auto" data-peek-compact="hide">
          <ValidateButton
            validated={validated}
            onChange={onValidate}
            size="xs"
            label="Valider tout"
          />
        </span>
      </div>
    </article>
  );
}

function Row({
  icon,
  title,
  meta,
  selected,
  onOpen,
  aside,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  selected?: boolean;
  onOpen: () => void;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'relative flex items-start gap-3 rounded-xl border bg-card p-3 transition-[border-color,box-shadow] focus-within:ring-2 focus-within:ring-pilot-300',
        selected
          ? 'border-pilot-300 shadow-card ring-1 ring-pilot-200'
          : 'border-border hover:border-border-strong hover:shadow-xs',
      )}
    >
      {icon}
      <div className="min-w-0 flex-1">
        {/* The whole row opens the element: the title's button stretches over it. */}
        <button
          type="button"
          onClick={onOpen}
          className="block text-left text-[13.5px] font-semibold leading-snug outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
        >
          {title}
        </button>
        {meta ? <div className="mt-0.5 text-[12px] text-muted-foreground">{meta}</div> : null}
        {children}
      </div>
      {aside ? <div className="relative z-[1] shrink-0">{aside}</div> : null}
    </div>
  );
}

function SectionTitle({ children, count }: { children: ReactNode; count?: number }) {
  return (
    <h3 className="mb-2.5 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
      {children}
      {count !== undefined ? (
        <span className="rounded-full bg-ink-150 px-1.5 text-[10.5px] leading-[17px] text-secondary-foreground">
          {count}
        </span>
      ) : null}
    </h3>
  );
}

function GroupPanelBody({
  group,
  itemId,
  open,
  validated,
  toggle,
}: {
  group: Group;
  itemId?: string;
  open: (id: string) => void;
  validated: Set<string>;
  toggle: (id: string, v: boolean) => void;
}) {
  const isGantt = group.id === 'regression-gantt-v2';
  const demands = isGantt ? GANTT_DEMANDS : GANTT_DEMANDS.slice(0, group.demands);
  return (
    <div className="space-y-6 px-5 py-5">
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="text-[12.5px] text-muted-foreground">
          Depuis votre dernière validation, ce matin à 9:12
        </div>
        <DiffSummary
          className="mt-2"
          items={[
            { label: `+${group.demands} demandes`, tone: 'agent', icon: Plus },
            ...(group.tickets.updated
              ? [{ label: 'JAL-160 mis à jour', tone: 'info' as const, icon: FilePenLine }]
              : []),
            ...(isGantt
              ? [{ label: 'Should → Must', tone: 'warning' as const, icon: TrendingUp }]
              : []),
            ...(group.drafts
              ? [
                  {
                    label: `${group.drafts} brouillon pour l’AM`,
                    tone: 'neutral' as const,
                    icon: Send,
                  },
                ]
              : []),
          ]}
        />
        <div className="mt-3.5 pp-prose text-[14px]">
          <p>
            Trois nouvelles demandes disent que le Gantt v2 fige toujours sur les grands plannings,
            dont celle de <strong>Solvane Industries</strong> (Enterprise, 117 504 €), dont le
            renouvellement du 31/01 attend un correctif daté. Le correctif v2.0.1 ne règle que les
            plannings de moins de 300 tâches : l’agent propose de passer <strong>JAL-160</strong> en
            Must et d’y ajouter le cas des plannings de 3 000 tâches.
          </p>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <AgentBadge size="sm">Rédigé par l’agent, à valider</AgentBadge>
          <span className="text-[12px] text-muted-foreground">
            15 demandes · 9 comptes · {group.arr} d’ARR
          </span>
        </div>
      </div>

      <section>
        <SectionTitle count={demands.length}>Nouvelles demandes</SectionTitle>
        <div className="space-y-2">
          {demands.map((d) => (
            <Row
              key={d.id}
              selected={itemId === d.id}
              onOpen={() => open(d.id)}
              icon={<ChannelBadge id={d.channel} size="sm" label={d.source} className="mt-0.5" />}
              title={
                <span className="flex flex-wrap items-center gap-1.5">
                  {d.account}
                  <PlanBadge plan={d.plan} />
                </span>
              }
              meta={`${d.arr} · ${d.when}`}
              aside={
                <ValidateButton
                  size="xs"
                  validated={validated.has(d.id)}
                  onChange={(v) => toggle(d.id, v)}
                />
              }
            >
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug text-secondary-foreground">
                « {d.text} »
              </p>
            </Row>
          ))}
        </div>
      </section>

      {group.tickets.updated ? (
        <section>
          <SectionTitle count={1}>Ticket mis à jour</SectionTitle>
          <Row
            selected={itemId === 'jal-160'}
            onOpen={() => open('jal-160')}
            icon={
              <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-info-soft text-info-ink">
                <FileText className="size-4" />
              </span>
            }
            title={
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[12px] font-medium text-muted-foreground">
                  JAL-160
                </span>
                Ouvrir et manipuler vite les grands plannings Gantt
              </span>
            }
            aside={
              <ValidateButton
                size="xs"
                validated={validated.has('jal-160')}
                onChange={(v) => toggle('jal-160', v)}
              />
            }
          >
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <PriorityBadge
                value="should"
                size="sm"
                className="line-through decoration-1 opacity-60"
              />
              <ArrowUpRight className="size-3.5 text-muted-foreground" />
              <PriorityBadge value="must" size="sm" trend="up" />
              <Badge size="sm" tone="success" icon={Plus}>
                1 scénario
              </Badge>
              <Badge size="sm" tone="neutral">
                Contexte réécrit
              </Badge>
              <Badge size="sm" tone="warning" icon={CircleAlert}>
                À regarder : la priorité
              </Badge>
            </div>
          </Row>
        </section>
      ) : null}

      {group.drafts ? (
        <section>
          <SectionTitle count={1}>Brouillon de réponse</SectionTitle>
          {DRAFTS.map((d) => (
            <Row
              key={d.id}
              selected={itemId === d.id}
              onOpen={() => open(d.id)}
              icon={
                <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-agent-soft text-agent-ink">
                  <Send className="size-4" />
                </span>
              }
              title={d.subject}
              meta={`À ${d.to}, ${d.toRole}`}
              aside={
                <ValidateButton
                  size="xs"
                  validated={validated.has(d.id)}
                  onChange={(v) => toggle(d.id, v)}
                />
              }
            />
          ))}
        </section>
      ) : null}

      <section>
        <SectionTitle>Commentaires et suites</SectionTitle>
        <CommentThread
          comments={GROUP_COMMENTS}
          onSubmit={() =>
            toast.success('Suite notée', { description: 'Un ticket de suite, lié au groupe.' })
          }
        />
      </section>
    </div>
  );
}

function ItemPanelBody({ itemId }: { itemId: string }) {
  if (itemId === 'jal-160') {
    return (
      <div className="px-5 py-5">
        <DiffView title="Ce que l’agent change, et pourquoi" changes={JAL_160_CHANGES} />
      </div>
    );
  }
  const draft = DRAFTS.find((d) => d.id === itemId);
  if (draft) {
    return (
      <div className="space-y-4 px-5 py-5">
        <Badge tone="agent" size="md">
          {draft.rule}
        </Badge>
        <Card variant="flat" className="overflow-hidden">
          <div className="space-y-1.5 border-b border-border px-4 py-3 text-[13px]">
            <div>
              <span className="text-muted-foreground">À </span>
              <span className="font-medium">{draft.to}</span>
              <span className="text-muted-foreground"> · {draft.toRole}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Objet </span>
              <span className="font-medium">{draft.subject}</span>
            </div>
          </div>
          <p className="whitespace-pre-line px-4 py-3.5 text-[14px] leading-relaxed">
            {draft.body}
          </p>
        </Card>
        <p className="text-[12px] text-muted-foreground">
          Rien ne part de la démo : un brouillon validé reste un brouillon.
        </p>
      </div>
    );
  }
  const d = GANTT_DEMANDS.find((x) => x.id === itemId) ?? GANTT_DEMANDS[0];
  if (!d) return null;
  return (
    <div className="space-y-5 px-5 py-5">
      <Verbatim
        channel={d.channel}
        source={d.source}
        account={d.account}
        plan={d.plan}
        arr={d.arr}
        when={`aujourd’hui, ${d.when}`}
        text={d.text}
        highlight={d.highlight}
        footer={
          <ShellLink url={d.link} showTool>
            Ouvrir la source
          </ShellLink>
        }
      />
      <Card variant="flat" className="p-4">
        <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold">
          <Building2 className="size-4 text-muted-foreground" />
          Enrichi depuis le back-office
        </div>
        <KeyValues
          items={[
            { label: 'Compte', value: `${d.account} · ACC-002` },
            { label: 'Plan', value: <PlanBadge plan={d.plan} size="md" /> },
            { label: 'ARR', value: d.arr },
            { label: 'AM', value: 'Lucie Ferrand' },
            { label: 'Renouvellement', value: 'le 31 janvier, sous condition d’un correctif daté' },
            { label: 'Usage', value: '41 plannings Gantt, le plus grand à 2 870 tâches' },
          ]}
        />
        <div className="mt-3">
          <ShellLink url="admin.jalon.app/comptes/ACC-002" showTool>
            Voir le compte
          </ShellLink>
        </div>
      </Card>
    </div>
  );
}

export function AValider({ path, go }: { path: string; go: (p: string) => void }) {
  const [, , groupId, itemId] = path.split('/');
  const group = GROUPS.find((g) => g.id === groupId);
  const [validatedGroups, setValidatedGroups] = useState<Set<string>>(
    () => new Set(GROUPS.filter((g) => g.validated).map((g) => g.id)),
  );
  const [validated, setValidated] = useState<Set<string>>(() => new Set());
  const depth: 0 | 1 | 2 = group ? (itemId ? 2 : 1) : 0;

  const toggleGroup = (id: string, v: boolean) => {
    setValidatedGroups((s) => {
      const n = new Set(s);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });
    const g = GROUPS.find((x) => x.id === id);
    if (v && g)
      toast.success('Groupe validé', {
        description: `${g.title} : ${g.total} éléments`,
        action: { label: 'Annuler', onClick: () => toggleGroup(id, false) },
      });
  };
  const toggle = (id: string, v: boolean) =>
    setValidated((s) => {
      const n = new Set(s);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });

  const itemTitle =
    itemId === 'jal-160'
      ? 'JAL-160 · Ouvrir et manipuler vite les grands plannings Gantt'
      : (DRAFTS.find((d) => d.id === itemId)?.subject ??
        `${GANTT_DEMANDS.find((d) => d.id === itemId)?.account ?? 'Demande'} · ${GANTT_DEMANDS.find((d) => d.id === itemId)?.source ?? ''}`);
  const itemEyebrow =
    itemId === 'jal-160'
      ? 'Ticket mis à jour'
      : DRAFTS.some((d) => d.id === itemId)
        ? 'Brouillon de réponse'
        : 'Nouvelle demande';

  return (
    <SidePeek
      depth={depth}
      onEscape={() => go(itemId ? `/a-valider/${groupId}` : '/a-valider')}
      className="min-h-0 flex-1"
    >
      <SidePeekPane>
        <div className="@container px-6 pt-6 pb-8">
          <div className="mb-4" data-peek-compact="hide">
            <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em]">
              À valider
            </h1>
            <p className="mt-0.5 text-[13.5px] text-secondary-foreground">
              Depuis votre dernière validation, ce matin à 9:12 : 4 groupes, 17 éléments.
            </p>
          </div>
          <h1
            className="mb-3 font-display text-[17px] font-semibold tracking-[-0.02em]"
            data-peek-compact="show"
          >
            À valider
          </h1>
          <Tabs defaultValue="maj" className="gap-3" data-peek-compact="hide">
            <TabsList className="w-full max-w-md">
              <TabsTrigger
                value="maj"
                count={4}
                countTone="agent"
                className="flex-1 justify-center px-2"
              >
                Mises à jour
              </TabsTrigger>
              <TabsTrigger value="brouillons" count={4} className="flex-1 justify-center px-2">
                Brouillons<span className="@max-sm:hidden"> de réponse</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="mt-4 space-y-2.5">
            {GROUPS.map((g) => (
              <GroupCard
                key={g.id}
                group={g}
                selected={g.id === groupId}
                validated={validatedGroups.has(g.id)}
                onOpen={() => go(`/a-valider/${g.id}`)}
                onValidate={(v) => toggleGroup(g.id, v)}
              />
            ))}
          </div>
        </div>
      </SidePeekPane>

      <SidePeekPanel
        level={1}
        open={Boolean(group)}
        eyebrow={group ? `Groupe · ${group.category}` : undefined}
        title={group?.title ?? ''}
        subtitle={
          group
            ? `${group.accounts.slice(0, 3).join(', ')}${group.accounts.length > 3 ? '…' : ''}`
            : undefined
        }
        onClose={() => go('/a-valider')}
        backLabel="Retour aux groupes"
        footer={
          group ? (
            <div className="flex flex-wrap items-center gap-3">
              <ValidateGroupButton
                count={group.total}
                flagged={group.flagged}
                validated={validatedGroups.has(group.id)}
                onChange={(v) => toggleGroup(group.id, v)}
              />
              <span className="text-[12px] text-muted-foreground">
                Chaque élément garde sa validation ; un commentaire ne bloque rien.
              </span>
            </div>
          ) : null
        }
      >
        {group ? (
          <GroupPanelBody
            group={group}
            itemId={itemId}
            open={(id) => go(`/a-valider/${group.id}/${id}`)}
            validated={validated}
            toggle={toggle}
          />
        ) : null}
      </SidePeekPanel>

      <SidePeekPanel
        level={2}
        open={Boolean(group && itemId)}
        eyebrow={itemEyebrow}
        title={itemTitle}
        onClose={() => go(`/a-valider/${groupId}`)}
        backLabel="Retour au groupe"
        actions={
          itemId === 'jal-160' ? (
            <Button size="sm" variant="secondary" onClick={() => go('/tickets/JAL-160')}>
              Ouvrir le ticket
            </Button>
          ) : null
        }
        footer={
          itemId ? (
            <div className="flex items-center gap-3">
              <ValidateButton
                size="md"
                validated={validated.has(itemId)}
                onChange={(v) => toggle(itemId, v)}
                label={
                  itemId === 'jal-160'
                    ? 'Valider la mise à jour'
                    : DRAFTS.some((d) => d.id === itemId)
                      ? 'Valider le brouillon'
                      : 'Valider le rattachement'
                }
              />
              <span className="text-[12px] text-muted-foreground">ou commentez dans le groupe</span>
            </div>
          ) : null
        }
      >
        {itemId ? <ItemPanelBody itemId={itemId} /> : null}
      </SidePeekPanel>
    </SidePeek>
  );
}
