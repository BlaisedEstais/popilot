/**
 * « À valider », the PO's validation page (cahier V2, § 6): the groups of updates since the last
 * validation, a group opened beside the list (1/3, 2/3), one of its elements beside it
 * (1/5, 2/5, 2/5). Validate an element or a whole group, comment (a comment becomes a follow-up
 * and never blocks), edit a draft before validating it. Two families: the updates (requests
 * joined, tickets created or updated, before / after explained) and the drafts of reply.
 * The path says what is open: /a-valider/<group>/<element>.
 */
import { flagKind, type ReviewGroup, type ReviewItem } from '@popilot/popilot-api';
import {
  AgentBadge,
  Badge,
  Button,
  Card,
  CommentComposer,
  type CommentData,
  CommentThread,
  cn,
  DiffSummary,
  DiffView,
  EmptyState,
  formatEur,
  formatTime,
  KeyValues,
  PlanBadge,
  PriorityBadge,
  plural,
  SegmentedProgress,
  ShellLink,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
  uniqueKeys,
  ValidateButton,
  ValidateGroupButton,
  Verbatim,
  Why,
} from '@popilot/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  CircleAlert,
  FilePenLine,
  FileText,
  Inbox,
  Info,
  ListChecks,
  MessageSquareText,
  PenLine,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Undo2,
  X,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { keys, useApi } from '../api.ts';
import { ChannelIcon } from '../components/channel-icon.tsx';
import {
  arrLabel,
  DRAFT_MODE,
  HORIZON,
  PRIORITY,
  sourceLabel,
  TONE_BADGE,
  TONE_STRIPE,
  when,
  withClaudeEur,
} from '../components/labels.ts';
import { SmartLink } from '../components/links.tsx';
import { Markdown, unbreakable } from '../components/markdown.tsx';
import { ErrorState, Loading } from '../components/states.tsx';
import { useNavigate } from '../nav.ts';

const DEMO_DAY = '2026-11-27';
const dec1 = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** One capacity warning at a time, removed as soon as the cycle fits again. */
const CAPACITY_TOAST = 'capacity-over';

function itemTitle(item: ReviewItem): string {
  if (item.kind === 'request')
    return `${item.request.account?.name ?? item.request.author.name} · ${sourceLabel(item.request.source)}`;
  if (item.kind === 'ticket') return `${item.ticketId} · ${item.title}`;
  return item.draft.subject;
}

function itemEyebrow(item: ReviewItem): string {
  if (item.kind === 'request')
    return item.joined.isNewGroup ? 'Demande · nouveau groupe' : 'Nouvelle demande';
  if (item.kind === 'ticket')
    return item.action === 'created' ? 'Ticket créé' : 'Ticket mis à jour';
  return `Brouillon de réponse · ${DRAFT_MODE[item.draft.mode]}`;
}

function validateLabel(item: ReviewItem): string {
  if (item.kind === 'request') return 'Valider le rattachement';
  if (item.kind === 'ticket')
    return item.action === 'created' ? 'Valider le ticket' : 'Valider la mise à jour';
  return 'Valider le brouillon';
}

function toComment(c: ReviewGroup['comments'][number]): CommentData {
  return {
    id: c.id,
    author: c.author,
    role: c.role ?? undefined,
    agent: c.agent,
    when: formatTime(c.at),
    body: c.body,
    followUp: c.followUp ? (
      c.followUp.ticketId ? (
        <SmartLink url={`popilot.app/tickets/${c.followUp.ticketId}`}>{c.followUp.label}</SmartLink>
      ) : (
        c.followUp.label
      )
    ) : undefined,
  };
}

/**
 * « Refuser » (revue du 24/11, m19): the PO's no, with an optional word of why. Refused, the change
 * is undone (a ticket back to its state before, a draft never posted); « Reprendre » takes it back.
 */
function RefuseControl({
  rejected,
  onChange,
  label = 'Refuser',
  testId,
}: {
  rejected: boolean;
  onChange: (rejected: boolean, comment: string | null) => void;
  label?: string;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  if (rejected)
    return (
      <Button
        size="md"
        variant="secondary"
        onClick={() => onChange(false, null)}
        className="border-danger-line bg-danger-soft text-danger-ink hover:bg-danger-soft"
        data-testid={testId ? `${testId}-undo` : undefined}
      >
        <X />
        Refusé
        <span className="ml-1 inline-flex items-center gap-1 border-l border-danger-line pl-2 text-[12px] font-medium opacity-80">
          <Undo2 className="size-3.5!" aria-hidden />
          Reprendre
        </span>
      </Button>
    );
  if (!open)
    return (
      <Button size="md" variant="secondary" onClick={() => setOpen(true)} data-testid={testId}>
        <X />
        {label}
      </Button>
    );
  return (
    <div
      className="flex w-full flex-wrap items-center gap-2"
      data-testid={testId ? `${testId}-form` : undefined}
    >
      <input
        // biome-ignore lint/a11y/noAutofocus: the field the PO just asked for
        autoFocus
        value={why}
        onChange={(e) => setWhy(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            onChange(true, why.trim() || null);
            setOpen(false);
          }
          if (e.key === 'Escape') setOpen(false);
        }}
        placeholder="Pourquoi ? (facultatif, devient un commentaire)"
        aria-label="Pourquoi refuser"
        className="h-9 min-w-56 flex-1 rounded-lg border border-input bg-card px-3 text-[13px] outline-none focus:border-pilot-300"
      />
      <Button
        size="md"
        variant="danger"
        onClick={() => {
          onChange(true, why.trim() || null);
          setOpen(false);
        }}
      >
        {label}
      </Button>
      <Button size="md" variant="ghost" onClick={() => setOpen(false)}>
        Annuler
      </Button>
    </div>
  );
}

/** « Clients : Keralis, Hestia · 174 k€ d’ARR · prospects : Varenne… · 333 k€ potentiels ». */
function whoLine(s: ReviewGroup['stats']): string {
  const parts: string[] = [];
  if (s.accounts.length)
    parts.push(
      `${s.accounts.length > 1 ? 'Clients' : 'Client'} : ${s.accounts.join(', ')} · ${formatEur(s.arrEur)} d’ARR`,
    );
  if (s.prospects.length)
    parts.push(
      `${s.prospects.length > 1 ? 'prospects' : 'prospect'} : ${s.prospects.join(', ')} · ${formatEur(s.prospectArrEur)} potentiels`,
    );
  return parts.join(' ; ');
}

/** The elements still to decide that the agent asks to look at (`flagKind` `look`). */
function lookCount(group: ReviewGroup): number {
  return group.items.filter((i) => flagKind(i.flag) === 'look' && !i.validated && !i.rejected)
    .length;
}

/** « Brouillon dans le fil de Julien » → « Mail envoyé dans le fil de Julien », for a mail that left. */
function sentLabel(label: string): string {
  return label
    .replace(/^Brouillon de mail à /, 'Mail envoyé à ')
    .replace(/^Brouillon dans le fil de /, 'Mail envoyé dans le fil de ');
}

/** An internal mail sent on its own at the consolidation (`autoSend`): nothing to decide. */
function isAutoSent(item: ReviewItem): boolean {
  return item.kind === 'draft' && item.draft.auto;
}

/** The badge of an element's flag: amber to look at, grey for a neutralized instruction, blue to know. */
function FlagBadge({ flag }: { flag: string | null }) {
  const kind = flagKind(flag);
  if (!kind || !flag) return null;
  return (
    <Badge
      size="sm"
      tone={kind === 'look' ? 'warning' : kind === 'security' ? 'neutral' : 'info'}
      icon={kind === 'look' ? CircleAlert : kind === 'security' ? ShieldCheck : Info}
    >
      {flag}
    </Badge>
  );
}

function GroupCard({
  group,
  selected,
  onOpen,
  onValidate,
}: {
  group: ReviewGroup;
  selected: boolean;
  onOpen: () => void;
  onValidate: (v: boolean) => void;
}) {
  const done = group.items.filter((i) => i.validated).length;
  const refused = group.items.filter((i) => i.rejected).length;
  // One rule for the badge, the button and the order (seconde revue, N2): only what the PO must
  // decide is « à regarder »; a hidden instruction, neutralized, is a security note.
  const flagged = lookCount(group);
  const neutralized = group.items.filter((i) => flagKind(i.flag) === 'security').length;
  const s = group.stats;
  return (
    <article
      aria-current={selected || undefined}
      data-testid={`review-group-${group.id}`}
      className={cn(
        'group/card relative overflow-hidden rounded-2xl border bg-card py-3.5 pr-3.5 pl-4.5 transition-[box-shadow,border-color] duration-200 before:absolute before:inset-y-0 before:left-0 before:w-[4px] focus-within:ring-2 focus-within:ring-pilot-300',
        TONE_STRIPE[group.tone],
        selected
          ? 'border-pilot-300 shadow-raised ring-1 ring-pilot-200'
          : 'border-border shadow-xs hover:border-border-strong hover:shadow-card',
      )}
    >
      <div
        className={cn('transition-opacity', (group.validated || group.rejected) && 'opacity-55')}
      >
        <div className="flex flex-wrap items-center gap-1.5" data-peek-compact="hide">
          <span
            className={cn(
              'inline-flex h-5 items-center rounded-md border px-1.5 text-[11px] font-medium',
              TONE_BADGE[group.tone],
            )}
          >
            {group.category}
          </span>
          {group.isNew ? (
            <Badge tone="agent" size="sm" icon={Sparkles}>
              Nouveau
            </Badge>
          ) : null}
          {flagged ? (
            <Badge tone="warning" size="sm" icon={CircleAlert}>
              {flagged} à regarder
            </Badge>
          ) : null}
          {neutralized ? (
            <Badge
              tone="neutral"
              size="sm"
              icon={ShieldCheck}
              title="Une consigne cachée dans un message a été lue comme du texte : sans effet sur la priorité, le rang ni le brouillon."
            >
              Consigne cachée neutralisée
            </Badge>
          ) : null}
          <span className="ml-auto text-[11.5px] text-muted-foreground">
            {formatTime(group.updatedAt)}
          </span>
        </div>
        <h3 className="mt-1.5 font-display text-[15px] font-semibold leading-snug tracking-[-0.01em]">
          <button
            type="button"
            onClick={onOpen}
            className="text-left outline-none after:absolute after:inset-0 after:content-['']"
          >
            {group.title}
          </button>
        </h3>
        <p
          className="mt-1 text-[13px] leading-snug text-secondary-foreground"
          data-peek-compact="hide"
        >
          {group.summary}
        </p>
        {group.stake ? (
          // Why it is here in the list: sorted by stake, not by time (🔥 9).
          <p
            className="mt-1.5 flex items-start gap-1.5 text-[12px] leading-snug text-muted-foreground"
            data-peek-compact="hide"
            data-testid="stake"
          >
            <Target className="mt-px size-3.5 shrink-0" aria-hidden />
            {unbreakable(group.stake.reason)}
          </p>
        ) : null}
        <div
          className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground"
          data-peek-compact="hide"
        >
          {s.requests ? (
            <span className="inline-flex items-center gap-1">
              <MessageSquareText className="size-3.5" />
              {s.requests} {s.requests > 1 ? 'demandes' : 'demande'}
            </span>
          ) : null}
          {s.ticketsCreated ? (
            <span className="inline-flex items-center gap-1">
              <Plus className="size-3.5" />
              {s.ticketsCreated} ticket créé
            </span>
          ) : null}
          {s.ticketsUpdated ? (
            <span className="inline-flex items-center gap-1">
              <FilePenLine className="size-3.5" />
              {s.ticketsUpdated} {s.ticketsUpdated > 1 ? 'tickets mis à jour' : 'ticket mis à jour'}
            </span>
          ) : null}
          {s.drafts ? (
            <span className="inline-flex items-center gap-1">
              <Send className="size-3.5" />
              {s.drafts} {s.drafts > 1 ? 'brouillons' : 'brouillon'}
            </span>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2.5">
        <SegmentedProgress
          className="max-w-40 flex-1"
          segments={[
            // The bar fills as the PO decides (green validated, amber refused): empty at « 0 sur 3 ».
            { value: done, tone: 'success', label: 'validés' },
            { value: refused, tone: 'warning', label: 'refusés' },
            { value: group.items.length - done - refused, tone: 'muted', label: 'à décider' },
          ]}
        />
        <span className="text-[11.5px] tabular-nums text-muted-foreground">
          {done + refused} sur {group.items.length}
        </span>
        <span className="relative z-[1] ml-auto" data-peek-compact="hide">
          {group.rejected ? (
            <Badge size="sm" tone="danger" icon={X}>
              Refusé
            </Badge>
          ) : (
            <ValidateButton
              validated={group.validated}
              onChange={onValidate}
              size="xs"
              label="Valider tout"
            />
          )}
        </span>
      </div>
    </article>
  );
}

/**
 * A row of an element. In the list at 1/5 (an element open beside its group), only what fits
 * stays: the title on two lines and `compact`, a small badge; the icon, the details and the
 * button go (`data-peek-compact`).
 */
function Row({
  icon,
  title,
  meta,
  selected,
  onOpen,
  aside,
  children,
  compact,
  testId,
}: {
  icon: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  selected?: boolean;
  onOpen: () => void;
  aside?: ReactNode;
  children?: ReactNode;
  compact?: ReactNode;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'relative flex items-start gap-3 rounded-xl border bg-card p-3 transition-[border-color,box-shadow] focus-within:ring-2 focus-within:ring-pilot-300',
        selected
          ? 'border-pilot-300 shadow-card ring-1 ring-pilot-200'
          : 'border-border hover:border-border-strong hover:shadow-xs',
      )}
    >
      <span className="shrink-0" data-peek-compact="hide">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          data-peek-compact="clamp"
          className="block text-left text-[13.5px] font-semibold leading-snug outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
        >
          {title}
        </button>
        {meta ? (
          <div className="mt-0.5 text-[12px] text-muted-foreground" data-peek-compact="hide">
            {meta}
          </div>
        ) : null}
        {children ? <div data-peek-compact="hide">{children}</div> : null}
        {compact ? (
          <div className="mt-1.5" data-peek-compact="show">
            {compact}
          </div>
        ) : null}
      </div>
      {aside ? (
        <div className="relative z-[1] shrink-0" data-peek-compact="hide">
          {aside}
        </div>
      ) : null}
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

function ItemRow({
  item,
  selected,
  onOpen,
  onValidate,
}: {
  item: ReviewItem;
  selected: boolean;
  onOpen: () => void;
  onValidate: (v: boolean) => void;
}) {
  const aside = item.rejected ? (
    <Badge size="sm" tone="danger" icon={X}>
      Refusé
    </Badge>
  ) : isAutoSent(item) ? (
    // An internal mail sent on its own (envoi d'office, 25/11): shown, nothing to decide.
    <Badge size="sm" tone="info" icon={Send}>
      Envoyé
    </Badge>
  ) : (
    <ValidateButton size="xs" validated={item.validated} onChange={onValidate} />
  );
  if (item.kind === 'request') {
    const r = item.request;
    return (
      <Row
        testId={`item-${item.id}`}
        selected={selected}
        onOpen={onOpen}
        aside={aside}
        icon={<ChannelIcon id={r.channel} className="mt-0.5" />}
        title={
          <span className="flex flex-wrap items-center gap-1.5">
            {r.account?.name ?? r.author.name}
            {r.account ? <PlanBadge plan={r.account.plan} /> : null}
            {r.account?.prospect ? (
              <Badge size="sm" tone="info">
                Prospect
              </Badge>
            ) : null}
          </span>
        }
        meta={`${sourceLabel(r.source)} · ${r.account ? `${arrLabel(r.account.arrEur, r.account.prospect)} · ` : ''}${when(r.receivedAt, DEMO_DAY)}`}
      >
        <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug text-secondary-foreground">
          « {r.quote} »
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge
            size="sm"
            tone={item.joined.isNewGroup ? 'agent' : 'violet'}
            icon={ArrowRight}
            className="overflow-hidden"
            title={item.joined.groupTitle}
          >
            <span className="truncate">
              {item.joined.isNewGroup
                ? `Nouveau groupe : ${item.joined.groupTitle}`
                : `${item.joined.groupTitle} (${item.joined.before} → ${item.joined.before + 1})`}
            </span>
          </Badge>
          <FlagBadge flag={item.flag} />
        </div>
      </Row>
    );
  }
  if (item.kind === 'ticket')
    return (
      <Row
        testId={`item-${item.id}`}
        selected={selected}
        onOpen={onOpen}
        aside={aside}
        icon={
          <span
            className={cn(
              'mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg',
              item.action === 'created'
                ? 'bg-agent-soft text-agent-ink'
                : 'bg-info-soft text-info-ink',
            )}
          >
            {item.action === 'created' ? (
              <Plus className="size-4" />
            ) : (
              <FileText className="size-4" />
            )}
          </span>
        }
        title={
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[12px] font-medium text-muted-foreground">
              {item.ticketId}
            </span>
            {item.title}
          </span>
        }
      >
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {item.moscow.before && item.moscow.before !== item.moscow.after ? (
            <>
              <PriorityBadge
                value={item.moscow.before}
                size="sm"
                className="line-through decoration-1 opacity-60"
              />
              <ArrowRight className="size-3.5 text-muted-foreground" />
            </>
          ) : null}
          {item.moscow.after ? (
            <PriorityBadge
              value={item.moscow.after}
              size="sm"
              trend={
                item.moscow.before && item.moscow.before !== item.moscow.after ? 'up' : undefined
              }
            />
          ) : null}
          {item.priority.after && item.priority.before !== item.priority.after ? (
            <Badge size="sm" tone="warning" icon={TrendingUp}>
              {item.priority.before ? `${PRIORITY[item.priority.before]} → ` : ''}
              {PRIORITY[item.priority.after]}
            </Badge>
          ) : null}
          {item.horizon.after && item.horizon.before !== item.horizon.after ? (
            <Badge size="sm" tone="info">
              {item.horizon.before ? `${HORIZON[item.horizon.before]} → ` : ''}
              {HORIZON[item.horizon.after]}
            </Badge>
          ) : null}
          {item.changes.some((c) => c.kind === 'added' && c.field.startsWith('Critères')) ? (
            <Badge size="sm" tone="success" icon={Plus}>
              1 scénario
            </Badge>
          ) : null}
          <FlagBadge flag={item.flag} />
        </div>
      </Row>
    );
  return (
    <Row
      testId={`item-${item.id}`}
      selected={selected}
      onOpen={onOpen}
      aside={aside}
      icon={
        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-agent-soft text-agent-ink">
          <Send className="size-4" />
        </span>
      }
      title={item.draft.subject}
      meta={`${DRAFT_MODE[item.draft.mode]} · à ${item.draft.to.name}${item.draft.to.role ? `, ${item.draft.to.role}` : ''}`}
      compact={
        item.draft.auto ? (
          <Badge size="sm" tone="info">
            Envoyé d’office
          </Badge>
        ) : item.validated ? (
          <Badge size="sm" tone="success">
            Validé
          </Badge>
        ) : (
          <Badge size="sm" tone="agent">
            {DRAFT_MODE[item.draft.mode]}
          </Badge>
        )
      }
    >
      {item.draft.delivery.state === 'delivered' ? (
        <div className="mt-1.5 text-[12px] font-medium text-success-ink">
          {item.draft.delivery.label}
        </div>
      ) : null}
    </Row>
  );
}

function GroupBody({
  group,
  itemId,
  open,
  onValidateItem,
  onComment,
}: {
  group: ReviewGroup;
  itemId?: string;
  open: (id: string) => void;
  onValidateItem: (id: string, v: boolean) => void;
  onComment: (text: string, itemId: string | null) => void;
}) {
  const requests = group.items.filter((i) => i.kind === 'request');
  const tickets = group.items.filter((i) => i.kind === 'ticket');
  const drafts = group.items.filter((i) => i.kind === 'draft' && !isAutoSent(i));
  const sentAlone = group.items.filter(isAutoSent);
  const s = group.stats;
  const moved = tickets.find(
    (t) => t.kind === 'ticket' && t.priority.before !== t.priority.after && t.priority.before,
  );
  return (
    <div className="space-y-6 px-5 py-5">
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="text-[12.5px] text-muted-foreground">
          Depuis votre dernière validation, ce matin à {formatTime(group.since)}
        </div>
        <DiffSummary
          className="mt-2"
          items={[
            ...(s.requests
              ? [
                  {
                    label: `+${s.requests} ${s.requests > 1 ? 'demandes' : 'demande'}`,
                    tone: 'agent' as const,
                    icon: Plus,
                  },
                ]
              : []),
            ...tickets.map((t) => ({
              label:
                t.kind === 'ticket'
                  ? `${t.ticketId} ${t.action === 'created' ? 'créé' : 'mis à jour'}`
                  : '',
              tone: 'info' as const,
              icon: t.kind === 'ticket' && t.action === 'created' ? Plus : FilePenLine,
            })),
            ...(moved && moved.kind === 'ticket' && moved.priority.before && moved.priority.after
              ? [
                  {
                    label: `${PRIORITY[moved.priority.before].split(' ').slice(0, 2).join(' ')} → ${PRIORITY[moved.priority.after].split(' ').slice(0, 2).join(' ')}`,
                    tone: 'warning' as const,
                    icon: TrendingUp,
                  },
                ]
              : []),
            ...(s.drafts
              ? [
                  {
                    label: `${s.drafts} ${s.drafts > 1 ? 'brouillons' : 'brouillon'}`,
                    tone: 'neutral' as const,
                    icon: Send,
                  },
                ]
              : []),
          ]}
        />
        <Markdown text={group.explanation} className="mt-3.5 text-[14px]" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <AgentBadge size="sm">Rédigé par l’agent, à valider</AgentBadge>
          {s.accounts.length || s.prospects.length ? (
            <span className="text-[12px] text-muted-foreground">{whoLine(s)}</span>
          ) : null}
        </div>
      </div>

      {requests.length ? (
        <section>
          <SectionTitle count={requests.length}>Nouvelles demandes</SectionTitle>
          <div className="space-y-2">
            {requests.map((i) => (
              <ItemRow
                key={i.id}
                item={i}
                selected={itemId === i.id}
                onOpen={() => open(i.id)}
                onValidate={(v) => onValidateItem(i.id, v)}
              />
            ))}
          </div>
        </section>
      ) : null}
      {tickets.length ? (
        <section>
          <SectionTitle count={tickets.length}>Tickets</SectionTitle>
          <div className="space-y-2">
            {tickets.map((i) => (
              <ItemRow
                key={i.id}
                item={i}
                selected={itemId === i.id}
                onOpen={() => open(i.id)}
                onValidate={(v) => onValidateItem(i.id, v)}
              />
            ))}
          </div>
        </section>
      ) : null}
      {drafts.length ? (
        <section>
          <SectionTitle count={drafts.length}>Brouillons de réponse</SectionTitle>
          <div className="space-y-2">
            {drafts.map((i) => (
              <ItemRow
                key={i.id}
                item={i}
                selected={itemId === i.id}
                onOpen={() => open(i.id)}
                onValidate={(v) => onValidateItem(i.id, v)}
              />
            ))}
          </div>
        </section>
      ) : null}
      {sentAlone.length ? (
        <section>
          <SectionTitle count={sentAlone.length}>Envoyés d’office, pour information</SectionTitle>
          <div className="space-y-2">
            {sentAlone.map((i) => (
              <ItemRow
                key={i.id}
                item={i}
                selected={itemId === i.id}
                onOpen={() => open(i.id)}
                onValidate={(v) => onValidateItem(i.id, v)}
              />
            ))}
          </div>
        </section>
      ) : null}
      <section data-testid="group-comments">
        <SectionTitle>Commentaires et suites</SectionTitle>
        <CommentThread
          comments={group.comments.filter((c) => c.itemId === null).map(toComment)}
          onSubmit={(text) => onComment(text, null)}
        />
      </section>
    </div>
  );
}

function DraftBody({
  item,
  onSave,
}: {
  item: Extract<ReviewItem, { kind: 'draft' }>;
  onSave: (subject: string, body: string) => void;
}) {
  const d = item.draft;
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(d.subject);
  const [body, setBody] = useState(d.body);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="agent" size="md">
          {DRAFT_MODE[d.mode]}
        </Badge>
        <span className="text-[12.5px] text-secondary-foreground">{d.rule}</span>
      </div>
      <Card variant="flat" className="overflow-hidden">
        <div className="space-y-1.5 border-b border-border px-4 py-3 text-[13px]">
          <div>
            <span className="text-muted-foreground">À </span>
            <span className="font-medium">{d.to.name}</span>
            {d.to.role ? <span className="text-muted-foreground"> · {d.to.role}</span> : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Objet </span>
            {editing ? (
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-8 flex-1 rounded-lg border border-input bg-card px-2 text-[13px] outline-none focus:border-pilot-300"
                aria-label="Objet"
              />
            ) : (
              <span className="font-medium">{d.subject}</span>
            )}
          </div>
          <div>
            <span className="text-muted-foreground">Par </span>
            <ShellLink url={d.via.url} showTool>
              {d.auto ? sentLabel(d.via.label) : d.via.label}
            </ShellLink>
          </div>
        </div>
        {editing ? (
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-label="Texte du brouillon"
            className="block min-h-72 w-full resize-y bg-transparent px-4 py-3.5 text-[14px] leading-relaxed outline-none"
          />
        ) : (
          <p
            className="whitespace-pre-line px-4 py-3.5 text-[14px] leading-relaxed"
            data-testid="draft-body"
          >
            {d.body}
          </p>
        )}
      </Card>
      <div className="flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                // Nothing changed: nothing to save, nothing marked « Retouché par vous » (25/11).
                if (subject !== d.subject || body !== d.body) onSave(subject, body);
                setEditing(false);
              }}
            >
              Enregistrer
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSubject(d.subject);
                setBody(d.body);
                setEditing(false);
              }}
            >
              Annuler
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setEditing(true)}
            disabled={item.validated}
          >
            <PenLine />
            Modifier
          </Button>
        )}
        {d.edited ? <Badge size="sm">Retouché par vous</Badge> : null}
      </div>
      {d.hypotheses.length ? (
        <Card variant="muted" className="p-4">
          <div className="mb-2 text-[13px] font-semibold">
            Les besoins possibles derrière la demande
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] text-secondary-foreground">
            {uniqueKeys(d.hypotheses).map((k, i) => (
              <li key={k}>{d.hypotheses[i]}</li>
            ))}
          </ol>
        </Card>
      ) : null}
      <p className="text-[12px] text-muted-foreground">
        {d.delivery.state === 'delivered'
          ? d.delivery.label
          : 'Rien ne part sans votre validation ; dans la démo, rien ne part pour de vrai.'}
      </p>
    </div>
  );
}

/**
 * The order a ticket's changes show in: the priority, the versions' places and the rank (what the
 * arbitration moves) first, then the rest as the agent wrote it (evidence, context, questions…).
 * Display only: the recorded changes keep their order.
 */
function displayOrder<T extends { field: string }>(changes: readonly T[]): T[] {
  const rank = (field: string) =>
    field === 'priorité'
      ? 0
      : field.startsWith('version ')
        ? 1
        : field === 'rang de la version'
          ? 2
          : 3;
  return changes
    .map((c, i) => ({ c, i }))
    .sort((a, b) => rank(a.c.field) - rank(b.c.field) || a.i - b.i)
    .map(({ c }) => c);
}

function ItemBody({
  group,
  item,
  onSave,
  onComment,
}: {
  group: ReviewGroup;
  item: ReviewItem;
  onSave: (subject: string, body: string) => void;
  onComment: (text: string, itemId: string | null) => void;
}) {
  const comments = group.comments.filter((c) => c.itemId === item.id).map(toComment);
  let body: ReactNode;
  if (item.kind === 'ticket') {
    // One reason for the ticket, said once at the top; a field keeps its own « why » only when it
    // says something else (the same sentence was repeated after every field, 💣 3), and a « why »
    // shared by several fields shows under the first of them only (JAL-135's additions, 25/11).
    // The arbitration's changes come first, the priority before all: they are what the PO decides.
    const reason = item.reason;
    const said = new Set(reason ? [reason] : []);
    const changes = displayOrder(item.changes).map((c) => {
      const why = c.why && !said.has(c.why) ? c.why : undefined;
      if (c.why) said.add(c.why);
      return { ...c, why };
    });
    body = (
      <div className="space-y-4">
        {reason ? (
          <Why>
            <Markdown text={reason} className="inline text-[14px] [&>p]:inline" />
          </Why>
        ) : null}
        <DiffView
          title={
            item.action === 'created'
              ? 'Le ticket que l’agent crée, et pourquoi'
              : 'Ce que l’agent change, et pourquoi'
          }
          changes={changes.map((c) => ({
            field: c.field,
            kind: c.kind,
            before: c.before ? withClaudeEur(c.before) : undefined,
            after: c.after ? withClaudeEur(c.after) : undefined,
            why: c.why,
          }))}
        />
      </div>
    );
  } else if (item.kind === 'draft') body = <DraftBody item={item} onSave={onSave} />;
  else {
    const r = item.request;
    const e = item.enrichment;
    body = (
      <div className="space-y-5">
        <Verbatim
          channel={r.channel}
          source={sourceLabel(r.source)}
          account={r.account?.name ?? r.author.name}
          plan={r.account?.plan}
          arr={r.account ? arrLabel(r.account.arrEur, r.account.prospect) : undefined}
          when={when(r.receivedAt, DEMO_DAY)}
          text={item.sourceText}
          highlight={r.quote}
          footer={
            <ShellLink url={r.source.url} showTool>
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
              ...(e.account
                ? [{ label: 'Compte', value: `${e.account.name} · ${e.account.id}` }]
                : []),
              ...e.facts,
              ...e.usage.map((u) => ({ label: `Usage ${u.label}`, value: u.value })),
            ]}
          />
          {e.account ? (
            <div className="mt-3">
              <ShellLink url={e.account.url} showTool>
                Voir {e.account.prospect ? 'le prospect' : 'le compte'}
              </ShellLink>
            </div>
          ) : null}
        </Card>
        <Card variant="flat" className="p-4 text-[13px]">
          <div className="mb-2 font-semibold">Rattachement</div>
          <p className="text-secondary-foreground">
            {item.joined.isNewGroup
              ? 'Aucun groupe existant ne disait le même besoin : l’agent ouvre un groupe.'
              : `Rejoint un groupe de ${plural(item.joined.before, 'demande')} : `}
            <SmartLink url={`popilot.app/groupes/${item.joined.groupId}`}>
              {item.joined.groupTitle}
            </SmartLink>
          </p>
          <p className="mt-1 text-muted-foreground">« {r.statement} »</p>
        </Card>
      </div>
    );
  }
  return (
    <div className="space-y-6 px-5 py-5">
      {body}
      <section>
        <SectionTitle>Commenter cet élément</SectionTitle>
        <div className="space-y-3">
          {comments.length ? <CommentThread comments={comments} composer={false} /> : null}
          <CommentComposer
            onSubmit={(text) => onComment(text, item.id)}
            placeholder="Une remarque : elle devient une suite, sans bloquer la validation"
          />
        </div>
      </section>
    </div>
  );
}

export function AValider({ groupId, itemId }: { groupId?: string; itemId?: string }) {
  const api = useApi();
  const client = useQueryClient();
  const go = useNavigate();
  const [tab, setTab] = useState('maj');
  const review = useQuery({ queryKey: keys.review, queryFn: () => api.review() });
  const replace = (group: ReviewGroup) => {
    client.setQueryData(keys.review, (old: typeof review.data) =>
      old ? { ...old, groups: old.groups.map((g) => (g.id === group.id ? group : g)) } : old,
    );
    void client.invalidateQueries({ queryKey: keys.dashboard });
    void client.invalidateQueries({ queryKey: keys.tickets });
    void client.invalidateQueries({ queryKey: keys.priorities });
  };
  /** What goes over the cycle's capacity now (empty when it fits; null when unknown). */
  const capacityOver = async (): Promise<string[] | null> => {
    const p = await client
      .fetchQuery({ queryKey: keys.priorities, queryFn: () => api.priorities() })
      .catch(() => null);
    if (!p) return null;
    const c = p.cycle;
    const total = c.load.must + c.load.should + c.load.could;
    return [
      total > c.capacityPoints ? `${dec1(total)} / ${dec1(c.capacityPoints)} points` : null,
      c.load.must > c.mustCapPoints ? `Must ${dec1(c.load.must)} / ${dec1(c.mustCapPoints)}` : null,
      c.load.must + c.load.should > c.mustShouldCapPoints
        ? `Must + Should ${dec1(c.load.must + c.load.should)} / ${dec1(c.mustShouldCapPoints)}`
        : null,
    ].filter((x): x is string => x !== null);
  };
  const capacityHolds = async () => (await capacityOver())?.length === 0;
  /** A validation can take a refusal back (n2): the warning goes if the cycle fits again. */
  const recheckCapacity = () =>
    void capacityHolds().then((holds) => holds && toast.dismiss(CAPACITY_TOAST));
  const validateGroup = useMutation({
    mutationFn: ({ id, v }: { id: string; v: boolean }) => api.validateGroup(id, v),
    onSuccess: (group, { v }) => {
      replace(group);
      recheckCapacity();
      if (v)
        toast.success('Groupe validé', {
          description: `${group.title} : ${plural(group.items.length, 'élément')}`,
          action: {
            label: 'Annuler',
            onClick: () => validateGroup.mutate({ id: group.id, v: false }),
          },
        });
    },
    onError: (e) => toast.error('Validation impossible', { description: e.message }),
  });
  const validateItem = useMutation({
    mutationFn: ({ id, v }: { id: string; v: boolean }) => api.validateItem(id, v),
    onSuccess: (group) => {
      replace(group);
      recheckCapacity();
    },
    onError: (e) => toast.error('Validation impossible', { description: e.message }),
  });
  const reject = useMutation({
    mutationFn: ({
      id,
      level,
      rejected,
      comment,
    }: {
      id: string;
      level: 'group' | 'item';
      rejected: boolean;
      comment: string | null;
    }) =>
      level === 'group'
        ? api.rejectGroup(id, { rejected, comment })
        : api.rejectItem(id, { rejected, comment }),
    onSuccess: async (group, { id, level, rejected }) => {
      replace(group);
      void client.invalidateQueries({ queryKey: keys.prioritization });
      await client.invalidateQueries({ queryKey: keys.priorities });
      // The capacity warning says what is true now: a refusal taken back (the change is applied
      // again) removes it at once (25/11: it stayed some ten seconds after « Reprendre »).
      if (!rejected) {
        // The refusal's own toast goes too: it said « le changement est défait ».
        toast.dismiss(`refused-${id}`);
        recheckCapacity();
        return;
      }
      toast.success(level === 'group' ? 'Groupe refusé' : 'Refusé', {
        id: `refused-${id}`,
        description:
          'Le changement est défait : rien ne part, le ticket revient à son état d’avant.',
        action: {
          label: 'Reprendre',
          onClick: () => reject.mutate({ id, level, rejected: false, comment: null }),
        },
      });
      // A refused move can put the cycle over its capacity (seconde revue, n1): say it at once, and
      // offer to refuse the ticket that entered the cycle in the same group.
      const over = await capacityOver();
      if (!over) return;
      if (over.length === 0) {
        toast.dismiss(CAPACITY_TOAST);
        return;
      }
      const entered = group.items.find(
        (i): i is Extract<ReviewItem, { kind: 'ticket' }> =>
          i.kind === 'ticket' &&
          !i.rejected &&
          i.horizon.after === 'short' &&
          i.horizon.before !== 'short',
      );
      toast.warning('Le cycle dépasse sa capacité', {
        id: CAPACITY_TOAST,
        description: `${over.join(' ; ')} : plafond DSDM dépassé.${entered ? ` ${entered.ticketId} était entré dans le cycle avec ce déplacement.` : ' Voyez Priorisation.'}`,
        duration: 12_000,
        action: entered
          ? {
              label: `Refuser aussi ${entered.ticketId}`,
              onClick: () => void refuseEntered(entered),
            }
          : { label: 'Priorisation', onClick: () => go('/priorisation') },
      });
    },
    onError: (e) => toast.error('Refus impossible', { description: e.message }),
  });
  /** Refuses the ticket that entered the cycle (its validation taken back first, if any): n1. */
  const refuseEntered = async (item: Extract<ReviewItem, { kind: 'ticket' }>) => {
    try {
      if (item.validated) await api.validateItem(item.id, false);
      reject.mutate({
        id: item.id,
        level: 'item',
        rejected: true,
        comment:
          'Refusé avec le déplacement qui lui faisait place : le cycle dépassait sa capacité.',
      });
    } catch (e) {
      toast.error('Refus impossible', { description: (e as Error).message });
    }
  };
  const comment = useMutation({
    mutationFn: ({ group, body, item }: { group: string; body: string; item: string | null }) =>
      api.comment(group, { body, itemId: item }),
    onSuccess: (group) => {
      replace(group);
      const last = group.comments.at(-1);
      toast.success('Suite notée', { description: last?.followUp?.label ?? 'Liée au groupe.' });
    },
    onError: (e) => toast.error('Commentaire non enregistré', { description: e.message }),
  });
  const edit = useMutation({
    mutationFn: ({ id, subject, body }: { id: string; subject: string; body: string }) =>
      api.editDraft(id, { subject, body }),
    onSuccess: (group) => {
      replace(group);
      toast.success('Brouillon retouché');
    },
    onError: (e) => toast.error('Brouillon non enregistré', { description: e.message }),
  });

  if (review.isPending) return <Loading />;
  if (review.isError)
    return <ErrorState error={review.error} retry={() => void review.refetch()} />;
  const groups = review.data.groups;
  const group = groups.find((g) => g.id === groupId);
  const item = group?.items.find((i) => i.id === itemId);
  const depth: 0 | 1 | 2 = group ? (item ? 2 : 1) : 0;
  const all = groups.flatMap((g) => g.items);
  const pending = all.filter((i) => !i.validated && !i.rejected).length;
  const drafts = all.filter((i) => i.kind === 'draft');
  // The tab counts what waits for the PO, as the dashboard (« 3 brouillons »): the internal mails
  // sent on their own are listed apart, for information (25/11: the tab said 5).
  const replies = drafts.filter((i) => !isAutoSent(i));
  const sentAlone = drafts.filter(isAutoSent);
  const waitingReplies = replies.filter((i) => !i.validated && !i.rejected).length;

  return (
    <SidePeek
      depth={depth}
      onEscape={() => go(item ? `/a-valider/${groupId}` : '/a-valider')}
      className="min-h-0 flex-1"
    >
      <SidePeekPane>
        <div className="@container px-4 pt-6 pb-8 md:px-6">
          <div className="mb-4" data-peek-compact="hide">
            <h1 className="font-display text-[24px] font-semibold tracking-[-0.025em]">
              À valider
            </h1>
            <p className="mt-0.5 text-[13.5px] text-secondary-foreground">
              Depuis votre dernière validation, ce matin à{' '}
              {formatTime(review.data.lastValidationAt)} :{' '}
              {groups.length
                ? `${plural(groups.length, 'groupe')}, ${plural(all.length, 'élément')}, ${pending} à valider.`
                : 'rien de neuf.'}
            </p>
          </div>
          <h1
            className="mb-3 font-display text-[17px] font-semibold tracking-[-0.02em]"
            data-peek-compact="show"
          >
            À valider
          </h1>
          {groups.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              hue="emerald"
              title="Tout est validé"
              description="L’agent n’a rien changé depuis votre dernière validation. Lancez un test en direct : les mises à jour et les brouillons arriveront ici, groupés et expliqués."
              action={
                <Button variant="secondary" onClick={() => go('/tableau-de-bord')}>
                  Aller au tableau de bord
                  <ArrowRight />
                </Button>
              }
            />
          ) : (
            <>
              <Tabs value={tab} onValueChange={setTab} className="gap-3" data-peek-compact="hide">
                <TabsList className="w-full max-w-md">
                  <TabsTrigger
                    value="maj"
                    count={groups.length}
                    countTone="agent"
                    className="flex-1 justify-center px-2"
                  >
                    Mises à jour
                  </TabsTrigger>
                  <TabsTrigger
                    value="brouillons"
                    count={waitingReplies}
                    className="flex-1 justify-center px-2"
                  >
                    Brouillons<span className="@max-sm:hidden"> de réponse</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <div className="mt-4 space-y-2.5">
                {tab === 'maj'
                  ? groups.map((g) => (
                      <GroupCard
                        key={g.id}
                        group={g}
                        selected={g.id === groupId}
                        onOpen={() => go(`/a-valider/${g.id}`)}
                        onValidate={(v) => validateGroup.mutate({ id: g.id, v })}
                      />
                    ))
                  : replies.map((d) => (
                      <ItemRow
                        key={d.id}
                        item={d}
                        selected={d.id === itemId}
                        onOpen={() => go(`/a-valider/${d.groupId}/${d.id}`)}
                        onValidate={(v) => validateItem.mutate({ id: d.id, v })}
                      />
                    ))}
              </div>
              {tab === 'brouillons' && sentAlone.length ? (
                <section className="mt-6" data-testid="auto-sent-list">
                  <SectionTitle count={sentAlone.length}>
                    Envoyés d’office, pour information
                  </SectionTitle>
                  <div className="space-y-2.5">
                    {sentAlone.map((d) => (
                      <ItemRow
                        key={d.id}
                        item={d}
                        selected={d.id === itemId}
                        onOpen={() => go(`/a-valider/${d.groupId}/${d.id}`)}
                        onValidate={(v) => validateItem.mutate({ id: d.id, v })}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      </SidePeekPane>

      <SidePeekPanel
        level={1}
        open={Boolean(group)}
        eyebrow={group ? `Groupe · ${group.category}` : undefined}
        title={group?.title ?? ''}
        subtitle={
          group
            ? [...group.stats.accounts, ...group.stats.prospects].slice(0, 3).join(', ') ||
              undefined
            : undefined
        }
        onClose={() => go('/a-valider')}
        backLabel="Retour aux groupes"
        footer={
          group ? (
            <div className="flex flex-wrap items-center gap-3">
              {group.rejected ? null : (
                <ValidateGroupButton
                  count={group.items.filter((i) => !i.rejected).length}
                  done={group.items.filter((i) => i.validated).length}
                  flagged={lookCount(group)}
                  validated={group.validated}
                  onChange={(v) => validateGroup.mutate({ id: group.id, v })}
                />
              )}
              {group.validated ? null : (
                <RefuseControl
                  key={group.id}
                  rejected={group.rejected}
                  label="Tout refuser"
                  testId="refuse-group"
                  onChange={(rejected, why) =>
                    reject.mutate({ id: group.id, level: 'group', rejected, comment: why })
                  }
                />
              )}
              <span className="text-[12px] text-muted-foreground">
                Chaque élément garde sa décision ; un commentaire ne bloque rien.
              </span>
            </div>
          ) : null
        }
      >
        {group ? (
          <GroupBody
            key={group.id}
            group={group}
            itemId={itemId}
            open={(id) => go(`/a-valider/${group.id}/${id}`)}
            onValidateItem={(id, v) => validateItem.mutate({ id, v })}
            onComment={(body, it) => comment.mutate({ group: group.id, body, item: it })}
          />
        ) : null}
      </SidePeekPanel>

      <SidePeekPanel
        level={2}
        open={Boolean(item)}
        eyebrow={item ? itemEyebrow(item) : undefined}
        title={item ? itemTitle(item) : ''}
        onClose={() => go(`/a-valider/${groupId}`)}
        backLabel="Retour au groupe"
        actions={
          item?.kind === 'ticket' ? (
            <Button size="sm" variant="secondary" onClick={() => go(`/tickets/${item.ticketId}`)}>
              Ouvrir le ticket
            </Button>
          ) : item?.kind === 'request' ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => go(`/demandes/${item.request.id}`)}
            >
              <Inbox />
              {item.request.id}
            </Button>
          ) : null
        }
        footer={
          item ? (
            <div className="flex flex-wrap items-center gap-3">
              {isAutoSent(item) ? (
                <span className="text-[13px] text-muted-foreground" data-testid="auto-sent">
                  Mail interne envoyé d’office à la consolidation : rien à valider.
                </span>
              ) : item.rejected ? null : (
                <ValidateButton
                  size="md"
                  validated={item.validated}
                  onChange={(v) => validateItem.mutate({ id: item.id, v })}
                  label={validateLabel(item)}
                />
              )}
              {item.validated || isAutoSent(item) ? null : (
                <RefuseControl
                  key={item.id}
                  rejected={item.rejected}
                  testId="refuse-item"
                  onChange={(rejected, why) =>
                    reject.mutate({ id: item.id, level: 'item', rejected, comment: why })
                  }
                />
              )}
              <span className="text-[12px] text-muted-foreground">ou commentez-le ci-dessus</span>
            </div>
          ) : null
        }
      >
        {group && item ? (
          // One body per element: moving to another ticket starts afresh (its changes, its draft
          // being edited, its open refusal), never with the previous one's (seconde revue, N1).
          <ItemBody
            key={item.id}
            group={group}
            item={item}
            onSave={(subject, body) => edit.mutate({ id: item.id, subject, body })}
            onComment={(body, it) => comment.mutate({ group: group.id, body, item: it })}
          />
        ) : null}
      </SidePeekPanel>
    </SidePeek>
  );
}
