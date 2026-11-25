/**
 * A ticket open beside the queue (two thirds of the page): the conversation (the customer, the
 * support's public replies, the internal notes on amber, what POpilot sent marked in the agent's cyan), the
 * ticket's properties, the requester and the organisation with their other tickets, and the
 * composer at the bottom (public reply or internal note, a macro, « Envoyer en tant que »).
 */
import { RelativeTime, TextBody } from '@popilot/tool-kit/react';
import {
  AgentBadge,
  Avatar,
  Badge,
  Button,
  cn,
  formatDay,
  formatTime,
  Kbd,
  Mono,
  ShellLink,
  Skeleton,
  toast,
} from '@popilot/ui';
import {
  Building2,
  Lock,
  MessageSquareText,
  NotebookPen,
  Send,
  Tag,
  UserRound,
  Wand2,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  type Meta,
  patchTicket,
  postMessage,
  type TicketDetail,
  type TicketMessage,
  type TicketPriority,
  type TicketStatus,
  type TicketSummary,
} from './api.ts';
import {
  firstName,
  PRIORITY,
  SatisfactionBadge,
  Select,
  STATUS,
  StatusPill,
  VIA,
  ViaIcon,
} from './bits.tsx';

export function TicketBody({
  detail,
  meta,
  onOpen,
  onChanged,
}: {
  detail: TicketDetail | undefined;
  meta: Meta | undefined;
  onOpen: (id: string) => void;
  onChanged: (d: TicketDetail) => void;
}) {
  if (!detail)
    return (
      <div className="space-y-3 p-6">
        <Skeleton className="h-24 w-3/4 rounded-2xl" />
        <Skeleton className="ml-auto h-20 w-2/3 rounded-2xl" />
        <Skeleton className="h-16 w-1/2 rounded-2xl" />
      </div>
    );
  return <TicketContent detail={detail} meta={meta} onOpen={onOpen} onChanged={onChanged} />;
}

function TicketContent({
  detail,
  meta,
  onOpen,
  onChanged,
}: {
  detail: TicketDetail;
  meta: Meta | undefined;
  onOpen: (id: string) => void;
  onChanged: (d: TicketDetail) => void;
}) {
  const t = detail.ticket;
  // A message added while the ticket is open (a reply, a note, the customer's answer): shown.
  const end = useRef<HTMLDivElement>(null);
  const seen = useRef({ id: t.id, count: t.messages.length });
  useEffect(() => {
    const before = seen.current;
    seen.current = { id: t.id, count: t.messages.length };
    if (before.id === t.id && t.messages.length > before.count)
      end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [t.id, t.messages.length]);
  return (
    <div className="grid min-h-full grid-cols-1 lg:grid-cols-[minmax(0,1fr)_272px]">
      <div className="min-w-0 space-y-3.5 px-6 py-5">
        {t.messages.map((m, i) => (
          <MessageCard
            key={m.id}
            message={m}
            first={i === 0}
            actor={detail.actors[m.id]}
            viewerId={meta?.viewer.agentId}
          />
        ))}
        {t.satisfaction ? (
          <div className="flex items-center justify-center gap-2 py-1 text-[12.5px] text-muted-foreground">
            <SatisfactionBadge rating={t.satisfaction.rating} />
            <span>
              Note du client, le {formatDay(t.satisfaction.at)} à {formatTime(t.satisfaction.at)}
            </span>
          </div>
        ) : null}
        <div ref={end} />
      </div>
      <Properties detail={detail} meta={meta} onOpen={onOpen} onChanged={onChanged} />
    </div>
  );
}

function MessageCard({
  message: m,
  first,
  actor,
  viewerId,
}: {
  message: TicketMessage;
  first: boolean;
  actor: string | undefined;
  viewerId: string | undefined;
}) {
  const customer = m.author.kind === 'customer';
  const note = !m.public;
  const byPopilot = actor === 'popilot';
  const byMcp = actor === 'mcp';
  return (
    <article
      className={cn(
        'rounded-2xl border px-4.5 py-3.5 shadow-xs',
        note
          ? 'border-warning-line bg-warning-soft/70'
          : customer
            ? 'border-border bg-card'
            : byPopilot
              ? 'border-agent-line bg-card'
              : 'border-[color-mix(in_oklch,#eb6834_22%,var(--border))] bg-[color-mix(in_oklch,#eb6834_4%,var(--card))]',
      )}
    >
      <header className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <Avatar name={m.author.name} size="sm" />
        <span className="text-[13.5px] font-semibold text-foreground">{m.author.name}</span>
        {customer ? (
          <span className="text-[12px] text-muted-foreground">client</span>
        ) : m.author.kind === 'agent' && m.author.agentId === viewerId ? (
          <span className="text-[12px] text-muted-foreground">Product Owner</span>
        ) : (
          <span className="text-[12px] text-muted-foreground">support</span>
        )}
        {note ? (
          <Badge tone="warning" size="sm" icon={Lock}>
            Note interne
          </Badge>
        ) : null}
        {byPopilot ? <AgentBadge size="sm">Envoyé par POpilot</AgentBadge> : null}
        {byMcp ? (
          <Badge tone="violet" size="sm">
            Claude Code (MCP)
          </Badge>
        ) : null}
        {first ? (
          <Badge tone="outline" size="sm">
            Demande initiale
          </Badge>
        ) : null}
        <span className="ml-auto flex items-center gap-1.5 text-[12px] text-muted-foreground">
          {m.channel !== 'internal' ? <ViaIcon via={m.channel} className="size-3" /> : null}
          <time dateTime={m.at} title={formatDay(m.at)}>
            {formatDay(m.at)} · {formatTime(m.at)}
          </time>
        </span>
      </header>
      <TextBody text={m.body} className="text-[13.5px] text-foreground/90" />
    </article>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
        {label}
      </div>
      {children}
    </div>
  );
}

function Properties({
  detail,
  meta,
  onOpen,
  onChanged,
}: {
  detail: TicketDetail;
  meta: Meta | undefined;
  onOpen: (id: string) => void;
  onChanged: (d: TicketDetail) => void;
}) {
  const t = detail.ticket;
  const [saving, setSaving] = useState(false);
  const closed = t.status === 'closed';
  const change = async (patch: Parameters<typeof patchTicket>[1], done: string) => {
    setSaving(true);
    try {
      onChanged(await patchTicket(t.id, patch));
      toast.success(done);
    } catch (e) {
      toast.error('Modification refusée', { description: e instanceof Error ? e.message : '' });
    } finally {
      setSaving(false);
    }
  };
  const followers = t.followerIds.map((id) => meta?.lightAgents[id]).filter(Boolean);
  const others = [...detail.related.requester, ...detail.related.organization];
  return (
    <aside className="space-y-5 border-t border-border bg-card/60 px-5 py-5 lg:border-t-0 lg:border-l">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
        <Field label="Statut">
          <Select
            value={t.status}
            disabled={saving || closed}
            aria-label="Statut du ticket"
            onChange={(e) =>
              change(
                { status: e.target.value as TicketStatus },
                `Statut : ${STATUS[e.target.value as TicketStatus].label}`,
              )
            }
          >
            {(Object.keys(STATUS) as TicketStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS[s].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priorité">
          <Select
            value={t.priority}
            disabled={saving || closed}
            aria-label="Priorité du ticket"
            onChange={(e) =>
              change(
                { priority: e.target.value as TicketPriority },
                `Priorité : ${PRIORITY[e.target.value as TicketPriority].label}`,
              )
            }
          >
            {(Object.keys(PRIORITY) as TicketPriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY[p].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Assigné à">
          <Select
            value={t.assigneeId ?? ''}
            disabled={saving || closed}
            aria-label="Agent assigné"
            onChange={(e) =>
              change(
                { assigneeId: e.target.value === '' ? null : e.target.value },
                'Ticket réassigné',
              )
            }
          >
            <option value="">Personne</option>
            {meta?.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
            {meta ? <option value={meta.viewer.agentId}>{meta.viewer.name} (moi)</option> : null}
          </Select>
        </Field>
        <Field label="Groupe">
          <Select
            value={t.groupId}
            disabled={saving || closed}
            aria-label="Groupe"
            onChange={(e) => change({ groupId: e.target.value }, 'Groupe changé')}
          >
            {meta?.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="space-y-2 text-[12.5px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">Canal</span>
          <span className="flex items-center gap-1.5">
            <ViaIcon via={t.via} />
            {VIA[t.via].label}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">Créé</span>
          <span>
            {formatDay(t.createdAt)} · {formatTime(t.createdAt)}
          </span>
        </div>
        {t.satisfaction ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Satisfaction</span>
            <SatisfactionBadge rating={t.satisfaction.rating} />
          </div>
        ) : null}
      </div>

      {t.tags.length > 0 ? (
        <Field label="Étiquettes">
          <div className="flex flex-wrap gap-1">
            {t.tags.map((tag) => (
              <Badge key={tag} tone="outline" size="sm" icon={Tag}>
                {tag}
              </Badge>
            ))}
          </div>
        </Field>
      ) : null}

      <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
          <UserRound className="size-3.5" aria-hidden /> Demandeur
        </div>
        <div className="flex items-center gap-2.5">
          <Avatar name={t.requester.name ?? t.requester.email} size="md" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13.5px] font-semibold">{t.requester.name ?? '—'}</div>
            <div className="truncate text-[12px] text-muted-foreground">{t.requester.email}</div>
          </div>
        </div>
        <div className="mt-3 mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
          <Building2 className="size-3.5" aria-hidden /> Organisation
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[13.5px] font-semibold">{t.organization.name}</span>
          <Mono>{t.organization.accountId}</Mono>
        </div>
        <ShellLink
          url={`admin.jalon.app/comptes/${t.organization.accountId}`}
          showTool
          className="mt-2 text-[12.5px]"
        >
          Fiche dans le back-office
        </ShellLink>
      </div>

      {followers.length > 0 ? (
        <Field label="En copie">
          <ul className="space-y-1.5">
            {followers.map((f) =>
              f ? (
                <li key={f.name} className="flex items-center gap-2 text-[12.5px]">
                  <Avatar name={f.name} size="xs" />
                  <span className="font-medium">{f.name}</span>
                  <span className="text-muted-foreground">{f.role}</span>
                </li>
              ) : null,
            )}
          </ul>
        </Field>
      ) : null}

      {t.linkedTicketIds.length > 0 ? (
        <Field label="Tickets liés">
          <div className="flex flex-wrap gap-1.5">
            {t.linkedTicketIds.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onOpen(id)}
                className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[12px] hover:border-border-strong hover:bg-accent"
              >
                #{id}
              </button>
            ))}
          </div>
        </Field>
      ) : null}

      {others.length > 0 ? (
        <Field label={`Autres tickets de ${t.organization.name}`}>
          <ul className="space-y-1">
            {others.slice(0, 6).map((o) => (
              <OtherTicket key={o.id} ticket={o} clock={detail.clock} onOpen={onOpen} />
            ))}
          </ul>
        </Field>
      ) : null}
    </aside>
  );
}

function OtherTicket({
  ticket: o,
  clock,
  onOpen,
}: {
  ticket: TicketSummary;
  clock: string;
  onOpen: (id: string) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(o.id)}
        className="w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent"
      >
        <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
          <span aria-hidden className={cn('size-1.5 rounded-full', STATUS[o.status].dot)} />
          <span className="font-mono">#{o.id}</span>
          <RelativeTime at={o.updatedAt} now={clock} className="ml-auto" />
        </div>
        <div className="truncate text-[12.5px] font-medium text-foreground">{o.subject}</div>
      </button>
    </li>
  );
}

const SEND_AS: TicketStatus[] = ['open', 'pending', 'hold', 'solved'];

/** The composer, at the bottom of the panel. */
export function Composer({
  detail,
  meta,
  onSent,
}: {
  detail: TicketDetail;
  meta: Meta | undefined;
  onSent: (d: TicketDetail) => void;
}) {
  const t = detail.ticket;
  const [mode, setMode] = useState<'public' | 'note'>('public');
  const [text, setText] = useState('');
  const [macroId, setMacroId] = useState<string | undefined>(undefined);
  const [sendAs, setSendAs] = useState<TicketStatus>('pending');
  const [sending, setSending] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new ticket starts a new draft.
  useEffect(() => {
    setText('');
    setMacroId(undefined);
    setMode('public');
    setSendAs(t.status === 'hold' ? 'hold' : 'pending');
  }, [t.id]);
  if (t.status === 'closed')
    return (
      <p className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
        <Lock className="size-3.5" aria-hidden /> Ticket clos : on n’y répond plus (un nouveau
        message du client ouvrirait un ticket de suivi).
      </p>
    );
  const applyMacro = (id: string) => {
    const macro = meta?.macros.find((m) => m.id === id);
    if (!macro) return;
    setMacroId(id);
    setMode('public');
    setText(macro.body.replaceAll('{{prenom}}', firstName(t.requester.name) || 'Madame, Monsieur'));
  };
  const send = async () => {
    if (text.trim() === '') return;
    setSending(true);
    try {
      const out = await postMessage(t.id, {
        body: text.trim(),
        public: mode === 'public',
        status: mode === 'public' ? sendAs : undefined,
        macroId,
      });
      onSent(out);
      setText('');
      setMacroId(undefined);
      toast.success(mode === 'public' ? 'Réponse ajoutée au ticket' : 'Note interne ajoutée', {
        description:
          mode === 'public'
            ? `Statut : ${STATUS[out.ticket.status].label}. Monde de démo : aucun mail ne part.`
            : 'Visible de l’équipe seulement.',
      });
    } catch (e) {
      toast.error('Rien n’a été ajouté', { description: e instanceof Error ? e.message : '' });
    } finally {
      setSending(false);
    }
  };
  const note = mode === 'note';
  return (
    <div
      className={cn(
        'rounded-xl border shadow-xs transition-colors focus-within:ring-2',
        note
          ? 'border-warning-line bg-warning-soft/60 focus-within:ring-warning/25'
          : 'border-border bg-card focus-within:ring-pilot-400/20',
      )}
    >
      <div className="flex items-center gap-1 border-b border-inherit px-2 pt-1.5">
        <ModeTab active={!note} onClick={() => setMode('public')} icon={MessageSquareText}>
          Réponse publique
        </ModeTab>
        <ModeTab active={note} onClick={() => setMode('note')} icon={NotebookPen}>
          Note interne
        </ModeTab>
        <span className="ml-auto hidden truncate pr-1 text-[11.5px] text-muted-foreground sm:inline">
          {note ? 'Visible de l’équipe seulement' : `À ${t.requester.name ?? t.requester.email}`}
        </span>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void send();
          }
        }}
        rows={3}
        aria-label={note ? 'Note interne' : 'Réponse au client'}
        placeholder={
          note
            ? 'Une note pour l’équipe : contexte, ticket produit, prochaine étape…'
            : `Répondre à ${firstName(t.requester.name) || 'au client'}…`
        }
        className="block max-h-52 min-h-[76px] w-full resize-y bg-transparent px-3.5 py-2.5 text-[13.5px] leading-relaxed outline-none placeholder:text-muted-foreground"
      />
      <div className="flex flex-wrap items-center gap-2 px-2.5 pb-2.5">
        <span className="relative inline-flex items-center">
          <Wand2
            aria-hidden
            className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground"
          />
          <select
            value=""
            onChange={(e) => applyMacro(e.target.value)}
            aria-label="Appliquer une macro"
            className="h-8 appearance-none rounded-lg border border-transparent bg-transparent pr-2 pl-7 text-[12.5px] text-secondary-foreground hover:border-border hover:bg-card"
          >
            <option value="" disabled>
              Macro…
            </option>
            {meta?.macros.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </span>
        <span className="hidden items-center gap-1 text-[11.5px] text-muted-foreground sm:inline-flex">
          <Kbd>⌘</Kbd>
          <Kbd>Entrée</Kbd>
        </span>
        <div className="ml-auto flex items-center gap-2">
          {!note ? (
            <>
              <span className="text-[12px] text-muted-foreground">Puis</span>
              <Select
                value={sendAs}
                onChange={(e) => setSendAs(e.target.value as TicketStatus)}
                aria-label="Statut après l’envoi"
                className="w-[128px]"
              >
                {SEND_AS.map((s) => (
                  <option key={s} value={s}>
                    {STATUS[s].label}
                  </option>
                ))}
              </Select>
            </>
          ) : null}
          <Button
            variant={note ? 'secondary' : 'ink'}
            size="sm"
            loading={sending}
            disabled={text.trim() === ''}
            onClick={() => void send()}
          >
            {note ? <NotebookPen aria-hidden /> : <Send aria-hidden />}
            {note ? 'Ajouter la note' : 'Envoyer'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ModeTab({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Send;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        '-mb-px inline-flex h-8 items-center gap-1.5 whitespace-nowrap border-b-2 px-2 text-[12.5px] font-medium transition-colors',
        active
          ? 'border-foreground text-foreground'
          : 'border-transparent text-muted-foreground hover:text-foreground',
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {children}
    </button>
  );
}

export { StatusPill };
