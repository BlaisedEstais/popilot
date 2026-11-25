/**
 * The copilot of the V2: a conversation about what POpilot sees now (the requests word for word,
 * the groups, the tickets and their Claude cost, the roadmap, the arrivals of a live test, the
 * Back-office's accounts, « À valider »). The PO asks on the right; the agent answers on the left
 * with its mark, shows each tool it called as a sentence (« Recherche dans les demandes qui
 * signalent un risque de départ », never the raw parameters: revue jury n8) with what it read, its
 * text with references that open their element (in POpilot, or in the tool it comes from), and the
 * result of the code's checks. One conversation per session (`Chat` kept per API client), so it
 * survives leaving the page. In the demo dataset, the copilot answers the suggested questions
 * without any model, and the page says so.
 */
import { Chat, useChat } from '@ai-sdk/react';
import {
  COPILOT_CITATION,
  type CopilotMessage,
  type CopilotOverview,
  copilotRefsIn,
  copilotRefUrl,
  copilotResultSummary,
  describeCopilotCall,
  modelName,
  type PopilotApi,
} from '@popilot/popilot-api';
import type { AnswerChecks } from '@popilot/popilot-api/v1';
import {
  Avatar,
  Badge,
  Button,
  Card,
  cn,
  formatDuration,
  formatInt,
  formatUsd,
  IconChip,
  Kbd,
  LogoMark,
  Skeleton,
  Tip,
} from '@popilot/ui';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUp,
  Bot,
  Building2,
  Check,
  ChevronRight,
  CircleAlert,
  Database,
  FileText,
  FlaskConical,
  Inbox,
  KeyRound,
  Layers,
  ListChecks,
  LoaderCircle,
  type LucideIcon,
  MessageSquarePlus,
  MessageSquareText,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  SquareKanban,
  TriangleAlert,
} from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useApi } from '../api.ts';
import { accessWording } from '../components/labels.ts';
import { SmartLink } from '../components/links.tsx';
import { Markdown } from '../components/markdown.tsx';

/** The page the questions are asked from (the copilot knows what is open). */
const PAGE = { path: '/copilote', search: '' } as const;

/** One conversation per API client, for the whole session. */
const chats = new WeakMap<PopilotApi, Chat<CopilotMessage>>();

function chatOf(api: PopilotApi): Chat<CopilotMessage> {
  let chat = chats.get(api);
  if (!chat) {
    chat = new Chat<CopilotMessage>({ id: 'copilote', transport: api.copilotTransport() });
    chats.set(api, chat);
  }
  return chat;
}

/** The French message of an error of the chat (the API answers `{ error: { message } }`). */
function errorMessage(error: Error | undefined): string | null {
  if (!error) return null;
  try {
    const body = JSON.parse(error.message) as { error?: { message?: string } };
    if (body.error?.message) return accessWording(body.error.message);
  } catch {
    // Not JSON: the stream's own message, already in French.
  }
  if (/fetch|network|Failed to/i.test(error.message))
    return 'POpilot ne répond pas. Vérifiez la connexion, puis réessayez.';
  return accessWording(error.message) || 'Le copilote n’a pas pu répondre.';
}

const TOOL_ICONS: Record<string, LucideIcon> = {
  search_requests: Search,
  list_groups: Layers,
  read_group: Layers,
  read_request: MessageSquareText,
  list_tickets: SquareKanban,
  read_ticket: SquareKanban,
  read_priorities: Scale,
  list_arrivals: Inbox,
  list_accounts: Building2,
  read_account: Building2,
  list_review: ListChecks,
};

/** A tool part of a message, as the AI SDK gives it. */
interface ToolPart {
  type: string;
  toolCallId: string;
  toolName?: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}

function toolNameOf(part: ToolPart): string {
  if (part.type === 'dynamic-tool') return part.toolName ?? 'outil';
  return part.type.slice('tool-'.length);
}

/** What the code found for each citation (after the answer): an unknown one is not a link. */
type RefStatus = ReadonlyMap<string, AnswerChecks['citations'][number]>;

/**
 * The copilot cites its references in brackets (`[D-0127, #48279]`). Each one becomes a link to
 * the page it opens: a request, a group, a ticket or a group of « À valider » in POpilot, an
 * account in the Back-office's tab, a ticket, a mail or a comment in its tool's tab. A reference
 * the code could not find in the world stays as code (the badge says why).
 */
function withReferences(text: string, status: RefStatus): string {
  return text.replace(COPILOT_CITATION, (_, group: string) =>
    group
      .split(/\s*[,;]\s*/)
      .map((id) => {
        const url = copilotRefUrl(id);
        return url && status.get(id)?.status !== 'unknown' ? `[${id}](${url})` : `\`${id}\``;
      })
      .join(' '),
  );
}

/** The references a tool's result holds (what the copilot read), the first ones. */
function refsOf(output: unknown, max = 12): string[] {
  return copilotRefsIn(JSON.stringify(output ?? null)).slice(0, max);
}

function ToolStep({ part }: { part: ToolPart }) {
  const name = toolNameOf(part);
  const Icon = TOOL_ICONS[name] ?? Database;
  const running = part.state === 'input-streaming' || part.state === 'input-available';
  const failed = part.state === 'output-error' || part.state === 'output-denied';
  const sentence = describeCopilotCall(name, part.input);
  const summary = part.state === 'output-available' ? copilotResultSummary(part.output) : null;
  const refs = part.state === 'output-available' ? refsOf(part.output) : [];
  return (
    <details
      className="group/tool overflow-hidden rounded-xl border border-border bg-card text-[12.5px] shadow-xs open:shadow-card"
      data-tool={name}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2 hover:bg-accent/60 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-3.5 shrink-0 text-muted-foreground transition-transform group-open/tool:rotate-90"
          aria-hidden
        />
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-agent-soft text-agent-ink">
          <Icon className="size-3.5" aria-hidden />
        </span>
        <span
          className="min-w-0 flex-1 truncate font-medium text-foreground"
          data-testid="tool-sentence"
        >
          {sentence}
        </span>
        {running ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            en cours
          </span>
        ) : failed ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-warning-ink">
            <TriangleAlert className="size-3.5" aria-hidden />
            refusé
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 text-success-ink">
            <Check className="size-3.5" aria-hidden />
            lu
          </span>
        )}
      </summary>
      <div className="space-y-2 border-t border-border bg-muted/50 px-3 py-2.5 leading-relaxed">
        {failed ? (
          <p className="text-warning-ink">{part.errorText ?? 'L’outil a refusé cette demande.'}</p>
        ) : running ? (
          <p className="text-muted-foreground">Lecture en cours…</p>
        ) : (
          <>
            <p className="text-secondary-foreground">
              <FileText
                className="mr-1 inline size-3.5 align-[-2px] text-muted-foreground"
                aria-hidden
              />
              {summary ?? 'Lu.'}
            </p>
            {refs.length > 0 ? (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                <span>Ce qu’il a lu :</span>
                {refs.map((id) => {
                  const url = copilotRefUrl(id);
                  return url ? (
                    <SmartLink key={id} url={url} className="font-mono text-[11.5px]">
                      {id}
                    </SmartLink>
                  ) : (
                    <code key={id}>{id}</code>
                  );
                })}
              </p>
            ) : null}
          </>
        )}
      </div>
    </details>
  );
}

/** The code's checks of an answer: a badge, the detail on hover. */
function ChecksBadge({ checks }: { checks: AnswerChecks }) {
  const unknown = checks.citations.filter((c) => c.status === 'unknown').length;
  const unread = checks.citations.filter((c) => c.status === 'unread').length;
  const attributions = checks.attributions ?? { checked: 0, misattributed: [] };
  const issues = [
    unknown > 0 &&
      `${formatInt(unknown)} référence${unknown > 1 ? 's' : ''} inconnue${unknown > 1 ? 's' : ''}`,
    unread > 0 &&
      `${formatInt(unread)} référence${unread > 1 ? 's' : ''} non lue${unread > 1 ? 's' : ''}`,
    attributions.misattributed.length > 0 &&
      `${attributions.misattributed.length} mal attribuée${attributions.misattributed.length > 1 ? 's' : ''}`,
    checks.figures.unknown.length > 0 &&
      `${checks.figures.unknown.length} chiffre${checks.figures.unknown.length > 1 ? 's' : ''} absent${checks.figures.unknown.length > 1 ? 's' : ''} des données`,
    checks.quotes.unfound.length > 0 &&
      `${checks.quotes.unfound.length} citation${checks.quotes.unfound.length > 1 ? 's' : ''} introuvable${checks.quotes.unfound.length > 1 ? 's' : ''}`,
  ].filter((x): x is string => typeof x === 'string');
  const refs = checks.citations.length;
  const detail = `Vérifié par le code à la fin de la réponse : chaque référence existe dans ce monde et a été lue avec un outil (${refs}), chaque chiffre figure dans les données lues (${checks.figures.checked}), chaque citation entre guillemets s’y trouve mot pour mot (${checks.quotes.checked}), chaque demande citée avec un client vient de ce client (${attributions.checked}).`;
  return (
    <Tip content={detail}>
      <button
        type="button"
        className="cursor-help"
        data-testid="copilot-checks"
        data-ok={checks.ok}
      >
        {checks.ok ? (
          <Badge tone="success" size="sm" icon={ShieldCheck}>
            {refs + checks.figures.checked > 0
              ? `Références vérifiées · ${refs} réf., ${checks.figures.checked} chiffre${checks.figures.checked > 1 ? 's' : ''}`
              : 'Références vérifiées · aucune citée'}
          </Badge>
        ) : (
          <Badge tone="warning" size="sm" icon={TriangleAlert}>
            {issues.join(' · ')}
          </Badge>
        )}
      </button>
    </Tip>
  );
}

function UserMessage({ message }: { message: CopilotMessage }) {
  const text = message.parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])).join('\n');
  return (
    <div className="flex justify-end gap-2.5 animate-enter">
      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-ink-900 px-3.5 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap text-white shadow-card sm:max-w-[75%] dark:bg-ink-700">
        {text}
      </div>
      <Avatar name="Camille Martin" size="md" className="mt-0.5 hidden sm:inline-flex" />
    </div>
  );
}

function AssistantMessage({ message, streaming }: { message: CopilotMessage; streaming: boolean }) {
  const parts = message.parts as unknown as Array<{ type: string } & Record<string, unknown>>;
  const tools = parts.filter(
    (p) => p.type.startsWith('tool-') || p.type === 'dynamic-tool',
  ) as unknown as ToolPart[];
  const text = parts
    .flatMap((p) => (p.type === 'text' ? [String(p.text ?? '')] : []))
    .join('\n\n')
    .trim();
  const checks =
    (parts.find((p) => p.type === 'data-checks')?.data as AnswerChecks | undefined) ?? null;
  const ai = message.metadata?.ai;
  const status: RefStatus = new Map((checks?.citations ?? []).map((c) => [c.id, c]));
  return (
    <div className="flex gap-3 animate-enter" data-testid="copilot-answer">
      <Avatar name="POpilot" agent size="md" className="mt-0.5" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-center gap-2 text-[12.5px]">
          <span className="font-semibold text-agent-ink">Copilote</span>
          {streaming ? (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Sparkles className="size-3 animate-pulse text-agent" aria-hidden />
              {text ? 'écrit…' : tools.length ? 'lit les données…' : 'réfléchit…'}
            </span>
          ) : null}
        </div>
        {tools.length > 0 ? (
          <div className="space-y-1.5">
            {tools.map((t) => (
              <ToolStep key={t.toolCallId} part={t} />
            ))}
          </div>
        ) : null}
        {text ? (
          <div className="rounded-2xl rounded-tl-md border border-agent-line/70 bg-card px-4 py-3 shadow-card">
            <Markdown
              text={withReferences(text, status)}
              className="text-[14.5px] [&_a]:whitespace-nowrap"
            />
          </div>
        ) : streaming ? (
          <div className="space-y-2 rounded-2xl rounded-tl-md border border-border bg-card px-4 py-3.5 shadow-xs">
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        ) : null}
        {!streaming && (ai || checks) ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="size-3 text-agent" aria-hidden />
              Généré par l’IA
              {ai ? ` · ${modelName(ai.model)}${ai.fallback ? ' (secours)' : ''}` : ''}
            </span>
            {ai ? (
              <span className="tabular-nums" data-testid="copilot-cost">
                {ai.replayed
                  ? `rejoué, 0 $${ai.original ? ` (${formatUsd(ai.original.costUsd)} et ${formatDuration(ai.original.durationMs)} à l’origine)` : ''}`
                  : `${formatUsd(ai.costUsd)} · ${formatDuration(ai.durationMs)}`}
              </span>
            ) : null}
            {checks ? <ChecksBadge checks={checks} /> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** « 132 demandes · 23 groupes · 37 tickets · 6 nouveaux retours · 53 comptes · 17 à valider ». */
function readsLine(d: CopilotOverview['data']): string {
  return [
    `${formatInt(d.requests)} demandes`,
    `${formatInt(d.groups)} groupes`,
    `${formatInt(d.tickets)} tickets`,
    d.arrivals > 0 ? `${formatInt(d.arrivals)} nouveaux retours` : null,
    `${formatInt(d.accounts)} comptes`,
    d.review > 0 ? `${formatInt(d.review)} éléments à valider` : null,
  ]
    .filter((x): x is string => x !== null)
    .join(' · ');
}

/** Before the first question: what the copilot does, and where to start. */
function Welcome({
  info,
  suggestions,
  freeAsk,
  loading,
  onAsk,
  demo,
}: {
  info: CopilotOverview | undefined;
  /** Only the questions whose answer is recorded (they replay at 0 $ without the code, 💣 2). */
  suggestions: string[] | undefined;
  /** How to ask another question (the access code), when this browser cannot yet. */
  freeAsk: string | null;
  loading: boolean;
  onAsk: (question: string) => void;
  demo: boolean;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 py-6 md:py-10">
      <div className="flex flex-col items-center text-center">
        <div className="relative">
          <div
            aria-hidden
            className="absolute -inset-5 rounded-full bg-[radial-gradient(closest-side,var(--color-pilot-200),transparent)] opacity-70 blur-md dark:opacity-30"
          />
          <LogoMark size={56} className="relative" />
        </div>
        <h2 className="mt-5 font-display text-[24px] font-semibold tracking-[-0.025em] md:text-[28px]">
          Que voulez-vous savoir sur votre backlog ?
        </h2>
        <p className="mt-2 max-w-xl text-[14.5px] leading-relaxed text-secondary-foreground">
          Le copilote lit ce que POpilot voit à l’instant, test en direct compris : les demandes mot
          pour mot, les groupes, les tickets et leur coût Claude, la roadmap, les comptes du
          Back-office et ce qui attend dans « À valider ». Il croise ces sources et cite chacune ;
          le code vérifie chaque référence, chaque chiffre et chaque citation de sa réponse.
        </p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2" data-testid="copilot-suggestions">
        {loading && !suggestions
          ? ['a', 'b', 'c', 'd'].map((k) => <Skeleton key={k} className="h-[74px] rounded-2xl" />)
          : (suggestions ?? []).map((q) => (
              <Card
                key={q}
                interactive
                className="group/s p-0"
                onClick={() => onAsk(q)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onAsk(q);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <div className="flex items-start gap-3 p-3.5">
                  <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-agent-soft text-agent-ink">
                    <MessageSquarePlus className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-[14px] leading-snug font-medium text-foreground">
                    {q}
                  </span>
                  <ArrowUp
                    className="mt-0.5 size-4 shrink-0 rotate-45 text-muted-foreground opacity-0 transition-opacity group-hover/s:opacity-100"
                    aria-hidden
                  />
                </div>
              </Card>
            ))}
      </div>
      {freeAsk ? (
        <p
          className="flex items-start justify-center gap-2 text-center text-[12.5px] text-muted-foreground"
          data-testid="copilot-free-ask"
        >
          <KeyRound className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {freeAsk}
        </p>
      ) : null}

      {info ? (
        <Card variant="muted" className="p-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex items-center gap-2.5">
              <IconChip icon={Database} hue="ink" size="sm" />
              <div className="text-[13px] leading-tight">
                <div className="font-semibold text-foreground">Ce qu’il peut lire</div>
                <div className="text-muted-foreground" data-testid="copilot-data">
                  {formatInt(info.data.requests)} demandes · {formatInt(info.data.groups)} groupes ·{' '}
                  {formatInt(info.data.tickets)} tickets · {formatInt(info.data.accounts)} comptes
                  {info.data.arrivals > 0
                    ? ` · ${formatInt(info.data.arrivals)} nouveaux retours`
                    : ''}
                  {info.data.review > 0
                    ? ` · ${formatInt(info.data.review)} éléments à valider`
                    : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <IconChip icon={Bot} hue="pilot" size="sm" />
              <div className="text-[13px] leading-tight">
                <div className="font-semibold text-foreground">Modèle</div>
                <div className="text-muted-foreground">{info.modelLabel}</div>
              </div>
            </div>
          </div>
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {info.tools.map((t) => {
              const Icon = TOOL_ICONS[t.name] ?? Database;
              return (
                <Badge key={t.name} tone="outline" icon={Icon} size="md">
                  {t.label}
                </Badge>
              );
            })}
          </div>
          <p className="mt-3 text-[12.5px] text-muted-foreground">
            {demo
              ? 'Jeu de démonstration : le copilote répond aux questions proposées sans appeler de modèle, à partir des données de la démo.'
              : 'Il ne modifie rien : il lit, croise et cite. Les décisions restent les vôtres, dans « À valider ».'}
          </p>
        </Card>
      ) : null}
    </div>
  );
}

function Composer({
  busy,
  onSend,
  onStop,
}: {
  busy: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  // Grows with the text, up to about eight lines.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  });
  const submit = () => {
    const q = text.trim();
    if (!q || busy) return;
    onSend(q);
    setText('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };
  return (
    <div className="border-t border-border bg-background/85 px-4 pt-3 pb-4 backdrop-blur md:px-8">
      <form
        className="mx-auto w-full max-w-3xl"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex items-end gap-2 rounded-2xl border border-border bg-card p-2 pl-3.5 shadow-card transition-[border-color,box-shadow] focus-within:border-pilot-300 focus-within:shadow-raised">
          <textarea
            ref={ref}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={2000}
            placeholder="Posez votre question…"
            aria-label="Votre question au copilote"
            className="max-h-[200px] min-h-9 flex-1 resize-none bg-transparent py-2 text-[14.5px] leading-snug text-foreground outline-none placeholder:text-muted-foreground"
            data-testid="copilot-input"
          />
          {busy ? (
            <Button variant="secondary" onClick={onStop} data-testid="copilot-stop">
              <Square className="fill-current" />
              Arrêter
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              size="icon"
              disabled={!text.trim()}
              aria-label="Envoyer"
              data-testid="copilot-send"
            >
              <ArrowUp />
            </Button>
          )}
        </div>
        <p className="mt-1.5 hidden items-center gap-1.5 px-1 text-[11.5px] text-muted-foreground sm:flex">
          <Kbd>Entrée</Kbd>
          <span>envoie</span>
          <span aria-hidden className="px-1">
            ·
          </span>
          <Kbd>Maj</Kbd>
          <span>+</span>
          <Kbd>Entrée</Kbd>
          <span>passe à la ligne</span>
        </p>
      </form>
    </div>
  );
}

export function Copilote() {
  const api = useApi();
  const [chat] = useState(() => chatOf(api));
  const { messages, sendMessage, status, stop, error, setMessages, clearError } = useChat({
    chat,
    throttle: 50,
  });
  // What it reads now, and the questions that replay in this world as it is (0 $ without the
  // code): both read again each time the page opens (a live test or a validation changes them).
  const info = useQuery({
    queryKey: ['copilot-info'],
    queryFn: () => api.copilotInfo(),
    staleTime: 5_000,
    refetchOnMount: 'always',
  });
  const recorded = useQuery({
    queryKey: ['copilot-questions'],
    queryFn: () => api.copilotQuestions(),
    staleTime: 5_000,
    refetchOnMount: 'always',
    retry: false,
  });
  const suggestions = recorded.data
    ? recorded.data.questions.map((q) => q.question)
    : recorded.isError
      ? []
      : undefined;
  const freeAsk =
    recorded.data && !recorded.data.freeAsk.open ? recorded.data.freeAsk.message : null;
  const busy = status === 'submitted' || status === 'streaming';
  const demo = api.kind === 'demo';

  const scroller = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);
  const content = useRef<HTMLDivElement>(null);
  // Follows the answer as it grows (its text, its tools, then its footer: model, cost, checks,
  // which come when the stream ends), unless the PO scrolled up to read. The content is watched,
  // not the message: the footer once stayed under the composer (25/11).
  const stick = useRef(true);
  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!el || !inner) return;
    const onScroll = () => {
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    };
    const observer = new ResizeObserver(() => {
      if (stick.current) el.scrollTo({ top: el.scrollHeight });
    });
    el.addEventListener('scroll', onScroll, { passive: true });
    observer.observe(inner);
    return () => {
      el.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, []);
  // A new question always brings the bottom into view.
  useEffect(() => {
    const el = scroller.current;
    if (el && messages.length) {
      stick.current = true;
      el.scrollTo({ top: el.scrollHeight });
    }
  }, [messages.length]);

  const ask = (question: string) => {
    clearError();
    void sendMessage({ text: question, metadata: { page: PAGE } });
  };
  const reset = () => {
    if (busy) void stop();
    clearError();
    setMessages([]);
  };
  const problem = errorMessage(error);

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="copilote">
      {/* One line (Blaise, 25/11: the header took a third of the page): the name, what it is
          for, what it reads in a tooltip, the actions. */}
      <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-border px-4 py-2.5 md:px-8">
        <Bot className="size-[18px] shrink-0 text-pilot-600" aria-hidden />
        <h1 className="shrink-0 font-display text-[18px] font-semibold tracking-[-0.02em]">
          Copilote
        </h1>
        <p className="min-w-0 flex-1 truncate text-[13px] text-secondary-foreground max-sm:hidden">
          Vos questions sur les demandes, les tickets, les comptes et « À valider », avec les
          sources.
        </p>
        {info.data ? (
          <Tip content={`Il lit ce monde : ${readsLine(info.data.data)}`}>
            <span
              className="inline-flex shrink-0 items-center gap-1.5 text-[12.5px] text-muted-foreground max-lg:hidden"
              data-testid="copilot-reads"
            >
              <Database className="size-3.5" aria-hidden />
              Ce qu’il lit
            </span>
          </Tip>
        ) : null}
        <div className="flex shrink-0 items-center gap-2 max-sm:ml-auto">
          {demo ? (
            <Tip content="Dans ce jeu de démonstration, le copilote répond aux questions proposées à partir des données, sans appeler de modèle. Branché sur POpilot, il appelle Claude.">
              <span>
                <Badge tone="warning" icon={FlaskConical}>
                  Démo sans modèle
                </Badge>
              </span>
            </Tip>
          ) : null}
          {messages.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={reset} data-testid="copilot-new">
              <MessageSquarePlus />
              Nouvelle conversation
            </Button>
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        <div ref={scroller} className="pp-scroll min-h-0 flex-1 overflow-y-auto px-4 md:px-8">
          <div ref={content}>
            {messages.length === 0 ? (
              <Welcome
                info={info.data}
                suggestions={suggestions}
                freeAsk={freeAsk}
                loading={info.isLoading || recorded.isLoading}
                onAsk={ask}
                demo={demo}
              />
            ) : (
              <div className="mx-auto w-full max-w-3xl space-y-6 py-6">
                {messages.map((m, i) =>
                  m.role === 'user' ? (
                    <UserMessage key={m.id} message={m} />
                  ) : (
                    <AssistantMessage
                      key={m.id}
                      message={m}
                      streaming={busy && i === messages.length - 1}
                    />
                  ),
                )}
                {status === 'submitted' && last?.role === 'user' ? (
                  <div className="flex gap-3">
                    <Avatar name="POpilot" agent size="md" />
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
                      <Sparkles className="size-3.5 animate-pulse text-agent" aria-hidden />
                      Le copilote réfléchit…
                    </span>
                  </div>
                ) : null}
                {problem ? (
                  <div
                    className={cn(
                      'flex items-start gap-2.5 rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger-ink',
                    )}
                    role="alert"
                  >
                    <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">{problem}</span>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
        <Composer busy={busy} onSend={ask} onStop={() => void stop()} />
      </div>
    </div>
  );
}
