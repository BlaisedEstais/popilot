/**
 * A feedback open beside the list (two thirds of the page): what the customer said, with its score;
 * who said it and for which account; its context (the page of Jalon, the NPS campaign, the form and
 * its answers, the platform and its engagement); the replies already made (POpilot's marked in
 * cyan); and the composer at the bottom, by the channel of the kind.
 */
import { TextBody } from '@popilot/tool-kit/react';
import {
  AgentBadge,
  Avatar,
  Badge,
  Button,
  Card,
  cn,
  formatDay,
  formatInt,
  formatTime,
  Kbd,
  KeyValues,
  Mono,
  PlanBadge,
  ShellLink,
  Skeleton,
  toast,
} from '@popilot/ui';
import {
  AtSign,
  Bell,
  Building2,
  Globe,
  Heart,
  type LucideIcon,
  Mail,
  MessageCircle,
  Repeat2,
  Send,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { type ItemDetail, postReply, type Reply } from './api.ts';
import { authorName, NpsScore, Stars, ToneBadge } from './bits.tsx';

const CHANNEL_ICON: Record<string, LucideIcon> = { in_app: Bell, email: Mail, public: Globe };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

export function ItemBody({ detail }: { detail: ItemDetail | undefined }) {
  if (!detail)
    return (
      <div className="space-y-3 p-6">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-20 w-2/3 rounded-2xl" />
      </div>
    );
  const s = detail.summary;
  const ctx = detail.context;
  return (
    <div className="grid min-h-full grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 space-y-6 px-6 py-5">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-muted/40 px-5 py-3">
            {s.score?.scale === 10 ? (
              <NpsScore value={s.score.value} size="lg" />
            ) : s.score ? (
              <Stars value={s.score.value} className="[&_svg]:size-4.5" />
            ) : null}
            {s.tone ? <ToneBadge tone={s.tone} /> : null}
            <span className="ml-auto text-[12.5px] text-muted-foreground">
              {formatDay(s.at)} à {formatTime(s.at)}
            </span>
          </div>
          <div className="px-5 py-4">
            {s.title ? (
              <div className="mb-1.5 font-display text-[17px] font-semibold tracking-[-0.01em]">
                {s.title}
              </div>
            ) : null}
            <TextBody text={s.text} className="text-[15px] leading-relaxed text-foreground" />
          </div>
        </Card>

        {detail.kind === 'form' && ctx.answers.length > 0 ? (
          <Section title="Réponses au formulaire">
            <Card variant="flat" className="divide-y divide-border">
              {ctx.answers.map((a) => (
                <div
                  key={a.key}
                  className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 px-4 py-2.5"
                >
                  <span className="text-[12.5px] text-muted-foreground">{a.label}</span>
                  <span className="text-[13px] text-foreground">
                    {a.value === null ? (
                      <span className="text-muted-foreground italic">sans réponse</span>
                    ) : a.type === 'rating_1_5' && typeof a.value === 'number' ? (
                      <Stars value={a.value} />
                    ) : (
                      String(a.value).replaceAll('_', ' ')
                    )}
                  </span>
                </div>
              ))}
            </Card>
          </Section>
        ) : null}

        <Section
          title={detail.replies.length > 0 ? `Réponses (${detail.replies.length})` : 'Réponses'}
        >
          {detail.replies.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-3 text-[13px] text-muted-foreground">
              Personne n’a encore répondu. Une réponse partira {detail.replyChannel.via}{' '}
              {replyTarget(detail)} (monde de démo : rien ne part pour de vrai).
            </p>
          ) : (
            <ul className="space-y-2.5">
              {detail.replies.map((r) => (
                <ReplyCard key={r.id} reply={r} />
              ))}
            </ul>
          )}
        </Section>
      </div>

      <aside className="space-y-5 border-t border-border bg-card/60 px-5 py-5 lg:border-t-0 lg:border-l">
        <Section title={detail.kind === 'mention' ? 'Auteur' : 'Client'}>
          <div className="flex items-center gap-2.5">
            <Avatar name={authorName(s)} size="md" />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[13.5px] font-semibold">{authorName(s)}</div>
              <div className="truncate text-[12px] text-muted-foreground">
                {s.author.handle ?? (s.author.name ? s.author.email : null) ?? ''}
              </div>
            </div>
          </div>
          {detail.kind === 'mention' &&
          'author' in detail.record &&
          detail.record.author.headline ? (
            <p className="text-[12.5px] text-secondary-foreground">
              {detail.record.author.headline}
            </p>
          ) : null}
        </Section>

        {ctx.account ? (
          <Section title="Compte">
            <div className="rounded-xl border border-border bg-card p-3 shadow-xs">
              <div className="flex items-center gap-2">
                <Building2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">
                  {ctx.account.name}
                </span>
                <PlanBadge plan={ctx.account.plan} />
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <Mono>{ctx.account.id}</Mono>
                <span className="text-[11px] text-muted-foreground">synchro CRM</span>
              </div>
              <ShellLink
                url={`admin.jalon.app/comptes/${ctx.account.id}`}
                showTool
                className="mt-2 text-[12.5px]"
              >
                Fiche dans le back-office
              </ShellLink>
            </div>
          </Section>
        ) : detail.kind === 'mention' ? (
          <Section title="Compte">
            <p className="rounded-xl border border-dashed border-border px-3 py-2.5 text-[12.5px] text-muted-foreground">
              Une mention publique ne dit pas de quel client elle vient : POpilot cherche le compte.
            </p>
          </Section>
        ) : null}

        <Section title="Contexte">
          <Context detail={detail} />
        </Section>
      </aside>
    </div>
  );
}

function Context({ detail }: { detail: ItemDetail }) {
  const r = detail.record;
  const ctx = detail.context;
  if (detail.kind === 'comment' && 'page' in r) {
    const device = { web: 'Appli web', android: 'Appli Android', ios: 'Appli iOS' }[r.platform];
    return (
      <div className="space-y-2">
        <KeyValues
          items={[
            { label: 'Où', value: device },
            { label: 'Page', value: <Mono className="break-all">{r.page}</Mono> },
            ...(r.projectId ? [{ label: 'Projet', value: <Mono>{r.projectId}</Mono> }] : []),
            { label: 'Via', value: 'Bouton « Votre avis »' },
          ]}
        />
        {r.platform === 'web' && r.page.startsWith('/') ? (
          <ShellLink url={`jalon.app${r.page}`} showTool className="text-[12.5px]">
            Ouvrir la page dans Jalon
          </ShellLink>
        ) : null}
      </div>
    );
  }
  if (detail.kind === 'nps' && ctx.campaign) {
    const c = ctx.campaign;
    return (
      <div className="space-y-2.5">
        <div className="text-[13px] font-semibold">{c.name}</div>
        <KeyValues
          items={[
            { label: 'Envoyée', value: `le ${formatDay(c.sentAt)}` },
            { label: 'Score', value: `${c.npsScore > 0 ? '+' : ''}${c.npsScore}` },
            { label: 'Réponses', value: `${formatInt(c.answered)} sur ${formatInt(c.sent)}` },
          ]}
        />
        <p className="text-[12px] leading-snug text-muted-foreground">{c.audience}</p>
      </div>
    );
  }
  if (detail.kind === 'form' && ctx.form) {
    return (
      <div className="space-y-1.5">
        <div className="text-[13px] font-semibold">{ctx.form.name}</div>
        <p className="text-[12px] leading-snug text-muted-foreground">{ctx.form.placement}</p>
      </div>
    );
  }
  if (detail.kind === 'mention' && 'engagement' in r) {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold">
          <AtSign className="size-3.5 text-muted-foreground" aria-hidden />
          {ctx.platform?.name ?? r.platform}
        </div>
        <div className="flex gap-3 text-[12.5px] text-secondary-foreground">
          <span className="inline-flex items-center gap-1" title="Réactions">
            <Heart className="size-3.5" aria-hidden /> {formatInt(r.engagement.reactions)}
          </span>
          <span className="inline-flex items-center gap-1" title="Réponses">
            <MessageCircle className="size-3.5" aria-hidden /> {formatInt(r.engagement.replies)}
          </span>
          <span className="inline-flex items-center gap-1" title="Partages">
            <Repeat2 className="size-3.5" aria-hidden /> {formatInt(r.engagement.shares)}
          </span>
        </div>
        <p
          className="font-mono text-[11px] break-all text-muted-foreground"
          title="Adresse fictive, hors de la démo"
        >
          {r.url}
        </p>
      </div>
    );
  }
  return null;
}

function ReplyCard({ reply: r }: { reply: Reply }) {
  const Icon = CHANNEL_ICON[r.channel] ?? Send;
  return (
    <li
      className={cn(
        'rounded-2xl border px-4 py-3 shadow-xs',
        r.actor === 'popilot'
          ? 'border-agent-line bg-card'
          : 'border-[color-mix(in_oklch,#6250d6_22%,var(--border))] bg-[color-mix(in_oklch,#6250d6_4%,var(--card))]',
      )}
    >
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <Avatar name={r.author.name} size="sm" />
        <span className="text-[13px] font-semibold">{r.author.name}</span>
        <span className="text-[12px] text-muted-foreground">{r.author.role}</span>
        {r.actor === 'popilot' ? <AgentBadge size="sm">Envoyé par POpilot</AgentBadge> : null}
        {r.actor === 'mcp' ? (
          <Badge tone="violet" size="sm">
            Claude Code (MCP)
          </Badge>
        ) : null}
        <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <Icon className="size-3.5" aria-hidden />
          {r.to} · {formatDay(r.at)} {formatTime(r.at)}
        </span>
      </div>
      <TextBody text={r.body} className="text-[13.5px] text-foreground/90" />
    </li>
  );
}

function replyTarget(detail: ItemDetail): string {
  const s = detail.summary;
  if (detail.replyChannel.id === 'public')
    return `sur ${detail.context.platform?.name ?? 'la plateforme'}`;
  if (detail.replyChannel.id === 'email') return `à ${s.author.email ?? 'l’auteur'}`;
  return `à ${authorName(s)}`;
}

/** The composer, at the bottom of the panel. */
export function Composer({
  detail,
  onSent,
}: {
  detail: ItemDetail;
  onSent: (d: ItemDetail) => void;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const id = detail.summary.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new feedback starts a new draft.
  useEffect(() => setText(''), [id]);
  const Icon = CHANNEL_ICON[detail.replyChannel.id] ?? Send;
  const send = async () => {
    if (text.trim() === '') return;
    setSending(true);
    try {
      onSent(await postReply(id, text.trim()));
      setText('');
      toast.success('Réponse ajoutée', {
        description: `${detail.replyChannel.label} ${replyTarget(detail)}. Monde de démo : rien ne part.`,
      });
    } catch (e) {
      toast.error('Rien n’a été envoyé', { description: e instanceof Error ? e.message : '' });
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="rounded-xl border border-border bg-card shadow-xs focus-within:ring-2 focus-within:ring-pilot-400/20">
      <div className="flex items-center gap-1.5 border-b border-border px-3.5 py-2 text-[12px] text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        <span className="font-medium text-secondary-foreground">{detail.replyChannel.label}</span>
        <span className="truncate">{replyTarget(detail)}</span>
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
        rows={2}
        aria-label="Réponse au client"
        placeholder={
          detail.kind === 'mention'
            ? 'Une réponse publique, courte et utile…'
            : `Répondre à ${authorName(detail.summary)}…`
        }
        className="block max-h-48 min-h-[64px] w-full resize-y bg-transparent px-3.5 py-2.5 text-[13.5px] leading-relaxed outline-none placeholder:text-muted-foreground"
      />
      <div className="flex items-center gap-2 px-2.5 pb-2.5">
        <span className="hidden items-center gap-1 text-[11.5px] text-muted-foreground sm:inline-flex">
          <Kbd>⌘</Kbd>
          <Kbd>Entrée</Kbd>
        </span>
        <Button
          variant="ink"
          size="sm"
          className="ml-auto"
          loading={sending}
          disabled={text.trim() === ''}
          onClick={() => void send()}
        >
          <Send aria-hidden />
          Répondre
        </Button>
      </div>
    </div>
  );
}
