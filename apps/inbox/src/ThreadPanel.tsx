/**
 * A thread open beside the list (two thirds of the page): its mails as cards (headers folded into
 * one line, opened on demand), the original a colleague forwarded shown intact inside the
 * forward, the files, the drafts waiting in the thread (POpilot's marked in the agent's cyan), and the
 * reply composer at the bottom. A demo world: nothing ever leaves it.
 */
import { TextBody } from '@popilot/tool-kit/react';
import {
  AgentBadge,
  Avatar,
  Badge,
  Button,
  cn,
  formatDay,
  formatTime,
  Kbd,
  ShellLink,
  Skeleton,
  toast,
} from '@popilot/ui';
import {
  Bot,
  ChevronDown,
  Lock,
  Mail,
  Newspaper,
  Paperclip,
  PenLine,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Draft, MailMessage, ThreadDetail } from './api.ts';
import {
  addressText,
  BLUE,
  FileChip,
  isMe,
  ListChip,
  recipientsLine,
  shortName,
  who,
} from './bits.tsx';

/**
 * A customer's address (not Jalon's, not a mailing): its account is looked up in the back-office,
 * in its tab (`admin.jalon.app/recherche?q=<e-mail>`).
 */
function CustomerLink({ message: m }: { message: MailMessage }) {
  const email = m.from.email.toLowerCase();
  if (email.endsWith('@jalon.example') || m.autoSubmitted || m.listUnsubscribe || m.listAddress)
    return null;
  return (
    <ShellLink url={`admin.jalon.app/recherche?q=${email}`} showTool className="text-[12px]">
      Fiche client dans le Back-office
    </ShellLink>
  );
}

/** Scrolls the mail a link points at into view, once it is drawn. */
function useFocus(focused: boolean) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'center' });
  }, [focused]);
  return ref;
}

export function ThreadBody({
  detail,
  focusId = null,
  onResume,
  onSendDraft,
  onDeleteDraft,
  busy,
}: {
  detail: ThreadDetail | undefined;
  /** The mail a link points at (`mail.app/messages/mail-202`): opened and highlighted. */
  focusId?: string | null;
  onResume: (d: Draft) => void;
  onSendDraft: (d: Draft) => void;
  onDeleteDraft: (d: Draft) => void;
  busy: boolean;
}) {
  if (!detail)
    return (
      <div className="space-y-3 p-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  return (
    <div className="space-y-3.5 px-6 py-5">
      {detail.messages.map((m, i) => (
        <MessageCard
          key={m.id}
          message={m}
          attached={detail.attached}
          actor={detail.actors[m.id]}
          defaultOpen={i === detail.messages.length - 1}
          focusId={focusId}
        />
      ))}
      {detail.drafts.map((d) => (
        <DraftCard
          key={d.id}
          draft={d}
          readOnly={detail.summary.readOnly}
          busy={busy}
          onResume={() => onResume(d)}
          onSend={() => onSendDraft(d)}
          onDelete={() => onDeleteDraft(d)}
        />
      ))}
    </div>
  );
}

function Headers({ m }: { m: MailMessage }) {
  const rows: [string, string][] = [
    ['De', addressText(m.from)],
    ['À', m.to.map(addressText).join(', ')],
    ...(m.cc.length > 0 ? ([['Cc', m.cc.map(addressText).join(', ')]] as [string, string][]) : []),
    ['Date', `${formatDay(m.date)} à ${formatTime(m.date)}`],
    ['Objet', m.subject],
    ...(m.listAddress ? ([['Liste', m.listAddress]] as [string, string][]) : []),
  ];
  return (
    <dl className="mt-2 grid grid-cols-[52px_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg bg-muted/70 px-3 py-2 text-[12px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="break-words text-secondary-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function MessageCard({
  message: m,
  attached,
  actor,
  defaultOpen,
  focusId,
}: {
  message: MailMessage;
  attached: Record<string, MailMessage>;
  actor: string | undefined;
  defaultOpen: boolean;
  focusId: string | null;
}) {
  const files = m.attachments.filter((a) => a.kind === 'file');
  const originals = m.attachments.filter((a) => a.kind === 'message');
  const focused = m.id === focusId;
  const holdsFocus = originals.some((a) => a.kind === 'message' && a.messageRef === focusId);
  const [showHeaders, setShowHeaders] = useState(false);
  const [open, setOpen] = useState(defaultOpen || !m.read || focused || holdsFocus);
  useEffect(() => {
    if (focused || holdsFocus) setOpen(true);
  }, [focused, holdsFocus]);
  const ref = useFocus(focused);
  const mine = isMe(m.from);
  return (
    <article
      ref={ref}
      data-mail-id={m.id}
      aria-current={focused ? 'true' : undefined}
      className={cn(
        'rounded-2xl border bg-card shadow-xs',
        focused && 'ring-2 ring-[color-mix(in_oklch,var(--tool)_45%,transparent)] ring-offset-2',
        actor === 'popilot'
          ? 'border-agent-line'
          : mine
            ? 'border-[color-mix(in_oklch,var(--tool)_25%,var(--border))] bg-[color-mix(in_oklch,var(--tool)_3%,var(--card))]'
            : 'border-border',
      )}
      style={{ ['--tool' as string]: BLUE }}
    >
      <header className="flex items-start gap-3 px-4.5 pt-3.5 pb-1">
        <Avatar name={m.from.name ?? m.from.email} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="text-[14px] font-semibold text-foreground hover:underline"
            >
              {m.from.name ?? m.from.email}
            </button>
            <span className="truncate text-[12px] text-muted-foreground">{m.from.email}</span>
            {m.autoSubmitted ? (
              <Badge tone="neutral" size="sm" icon={Bot}>
                Réponse automatique
              </Badge>
            ) : null}
            {m.listUnsubscribe ? (
              <Badge tone="neutral" size="sm" icon={Newspaper}>
                Lettre d’information
              </Badge>
            ) : null}
            {actor === 'popilot' ? <AgentBadge size="sm">Envoyé par POpilot</AgentBadge> : null}
            {actor === 'mcp' ? (
              <Badge tone="violet" size="sm">
                Claude Code (MCP)
              </Badge>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setShowHeaders((s) => !s)}
            className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[12.5px] text-muted-foreground hover:text-foreground"
            aria-expanded={showHeaders}
          >
            <span className="truncate">{recipientsLine(m)}</span>
            <ChevronDown
              aria-hidden
              className={cn('size-3.5 shrink-0 transition-transform', showHeaders && 'rotate-180')}
            />
          </button>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <time dateTime={m.date} className="text-[12px] whitespace-nowrap text-muted-foreground">
            {formatDay(m.date)} · {formatTime(m.date)}
          </time>
          {m.listAddress ? <ListChip address={m.listAddress} /> : null}
        </div>
      </header>
      <div className="px-4.5 pb-4">
        {showHeaders ? <Headers m={m} /> : null}
        {open ? (
          <>
            <TextBody text={m.body} className="mt-2.5 text-[13.5px] text-foreground/90" />
            {mine ? null : (
              <div className="mt-2">
                <CustomerLink message={m} />
              </div>
            )}
            {files.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {files.map((f) =>
                  f.kind === 'file' ? (
                    <FileChip key={f.name} name={f.name} sizeKB={f.sizeKB} />
                  ) : null,
                )}
              </div>
            ) : null}
            {originals.map((a) => {
              if (a.kind !== 'message') return null;
              const original = attached[a.messageRef];
              return original ? (
                <OriginalCard
                  key={a.messageRef}
                  message={original}
                  fileName={a.name}
                  focused={a.messageRef === focusId}
                />
              ) : null;
            })}
          </>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-1 line-clamp-1 text-left text-[13px] text-muted-foreground hover:text-foreground"
          >
            {m.body.replace(/\s+/g, ' ')}
          </button>
        )}
      </div>
    </article>
  );
}

/** The original a colleague forwarded, as it was sent: never shown alone, never changed. */
function OriginalCard({
  message: o,
  fileName,
  focused,
}: {
  message: MailMessage;
  fileName: string;
  focused: boolean;
}) {
  const ref = useFocus(focused);
  return (
    <section
      ref={ref}
      data-mail-id={o.id}
      aria-current={focused ? 'true' : undefined}
      className={cn(
        'mt-4 overflow-hidden rounded-xl border border-border bg-background',
        focused && 'ring-2 ring-[color-mix(in_oklch,var(--tool)_45%,transparent)] ring-offset-2',
      )}
      aria-label="Message d’origine joint"
    >
      <div
        className="flex items-center gap-2 border-b border-border px-3.5 py-2 text-[12px] font-medium text-secondary-foreground"
        style={{ backgroundColor: `color-mix(in oklch, ${BLUE} 7%, var(--card))` }}
      >
        <Paperclip aria-hidden className="size-3.5" style={{ color: BLUE }} />
        <span className="font-semibold text-foreground">Message d’origine joint</span>
        <span className="truncate text-muted-foreground max-sm:hidden">{fileName}</span>
        <span className="ml-auto shrink-0 text-muted-foreground max-sm:hidden">
          intact, tel que reçu
        </span>
      </div>
      <div className="border-l-[3px] px-4 py-3" style={{ borderColor: BLUE }}>
        <div className="flex items-start gap-2.5">
          <Avatar name={o.from.name ?? o.from.email} size="sm" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[13.5px] font-semibold">{o.from.name ?? o.from.email}</span>
              <span className="text-[12px] text-muted-foreground">{o.from.email}</span>
            </div>
            <div className="mt-0.5 text-[12px] text-muted-foreground">
              {recipientsLine(o)} · {formatDay(o.date)} à {formatTime(o.date)}
            </div>
          </div>
        </div>
        <div className="mt-2.5 text-[13.5px] font-semibold text-foreground">{o.subject}</div>
        <TextBody text={o.body} className="mt-1.5 text-[13.5px] text-foreground/90" />
        <div className="mt-2">
          <CustomerLink message={o} />
        </div>
      </div>
    </section>
  );
}

function DraftCard({
  draft: d,
  readOnly,
  busy,
  onResume,
  onSend,
  onDelete,
}: {
  draft: Draft;
  readOnly: boolean;
  busy: boolean;
  onResume: () => void;
  onSend: () => void;
  onDelete: () => void;
}) {
  const byPopilot = d.actor === 'popilot';
  return (
    <article
      className={cn(
        'rounded-2xl border border-dashed px-4.5 py-3.5',
        byPopilot ? 'border-agent-line bg-agent-soft/40' : 'border-warning-line bg-warning-soft/40',
      )}
    >
      <header className="mb-2 flex flex-wrap items-center gap-2">
        {byPopilot ? (
          <AgentBadge size="sm">Brouillon de POpilot, à relire</AgentBadge>
        ) : (
          <Badge tone="warning" size="sm" icon={PenLine}>
            Brouillon
          </Badge>
        )}
        {d.actor === 'mcp' ? (
          <Badge tone="violet" size="sm">
            Claude Code (MCP)
          </Badge>
        ) : null}
        <span className="truncate text-[12.5px] text-muted-foreground">
          à {d.to.map(who).join(', ')}
        </span>
        <span className="ml-auto text-[12px] text-muted-foreground">
          {formatDay(d.updatedAt)} · {formatTime(d.updatedAt)}
        </span>
      </header>
      {d.body.trim() !== '' ? (
        <TextBody text={d.body} className="text-[13.5px] text-foreground/90" />
      ) : (
        <p className="text-[13px] text-muted-foreground italic">Brouillon vide.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="xs" variant="secondary" onClick={onResume} disabled={busy}>
          <PenLine aria-hidden />
          Reprendre
        </Button>
        <Button
          size="xs"
          variant="ink"
          onClick={onSend}
          disabled={busy || readOnly || d.body.trim() === ''}
          title={readOnly ? 'Boîte en lecture seule : rien ne part d’ici' : undefined}
        >
          <Send aria-hidden />
          Envoyer
        </Button>
        <Button size="xs" variant="ghost" onClick={onDelete} disabled={busy}>
          <Trash2 aria-hidden />
          Supprimer
        </Button>
      </div>
    </article>
  );
}

/** The reply composer at the bottom of the panel (a draft being edited, or a new reply). */
export function Composer({
  detail,
  text,
  onText,
  draftId,
  sending,
  onSend,
  onSave,
}: {
  detail: ThreadDetail;
  text: string;
  onText: (t: string) => void;
  draftId: string | null;
  sending: boolean;
  onSend: () => void;
  onSave: () => void;
}) {
  const s = detail.summary;
  const last = [...detail.messages].reverse().find((m) => !isMe(m.from)) ?? detail.messages.at(-1);
  const to = last ? (isMe(last.from) ? last.to.map(who).join(', ') : who(last.from)) : '';
  return (
    <div className="rounded-xl border border-border bg-card shadow-xs focus-within:ring-2 focus-within:ring-pilot-400/20">
      <div className="flex items-center gap-2 border-b border-border px-3.5 py-2 text-[12.5px]">
        <Mail aria-hidden className="size-3.5" style={{ color: BLUE }} />
        <span className="font-medium text-foreground">{draftId ? 'Brouillon' : 'Répondre'}</span>
        <span className="truncate text-muted-foreground">à {to}</span>
        {s.readOnly ? (
          <Badge tone="neutral" size="sm" icon={Lock} className="ml-auto">
            Lecture seule : brouillon seulement
          </Badge>
        ) : (
          <span className="ml-auto hidden text-[11.5px] text-muted-foreground sm:inline">
            Monde de démo : rien ne part pour de vrai
          </span>
        )}
      </div>
      <textarea
        value={text}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !s.readOnly) {
            e.preventDefault();
            onSend();
          }
        }}
        rows={3}
        aria-label="Réponse"
        placeholder={`Répondre à ${last ? shortName(last.from) : ''}…`}
        className="block max-h-52 min-h-[76px] w-full resize-y bg-transparent px-3.5 py-2.5 text-[13.5px] leading-relaxed outline-none placeholder:text-muted-foreground"
      />
      <div className="flex items-center gap-2 px-2.5 pb-2.5">
        <span className="hidden items-center gap-1 text-[11.5px] text-muted-foreground sm:inline-flex">
          <Kbd>⌘</Kbd>
          <Kbd>Entrée</Kbd>
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={onSave}
            disabled={sending || text.trim() === ''}
          >
            <Save aria-hidden />
            {draftId ? 'Enregistrer' : 'Enregistrer le brouillon'}
          </Button>
          <Button
            size="sm"
            variant="ink"
            loading={sending}
            onClick={onSend}
            disabled={s.readOnly || text.trim() === ''}
          >
            <Send aria-hidden />
            Envoyer
          </Button>
        </div>
      </div>
    </div>
  );
}

export function notify(error: unknown, title: string) {
  toast.error(title, { description: error instanceof Error ? error.message : '' });
}
