/**
 * The copilot's panel: questions the cockpit does not answer at a glance, answered from the data
 * (tools visible, references checked by code, cards the PO applies). Docked beside the page on a
 * wide screen, so that a reference opens the cockpit next to the conversation; a sheet on a small
 * one. The conversation lasts for the session; each question carries the page it was asked from.
 */
import { useChat } from '@ai-sdk/react';
import { plural } from '@popilot/core/scoring/format.ts';
import { CHAT_LIMITS } from '@popilot/core/tools/chat.ts';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Loader2, RotateCcw, ShieldCheck, Sparkles, Square, X } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { queryKeys } from '@/lib/queries';
import { useCopilotInfo } from '../features/copilot/api.ts';
import { chatErrorMessage, copilotChat, onAnswerFinished } from '../features/copilot/chat.ts';
import { AssistantMessage, UserMessage } from '../features/copilot/message-view.tsx';
import { ALL_PAGES } from './navigation.ts';

/** The page the PO is on (path and query string). */
function usePage() {
  const location = useLocation();
  return { path: location.pathname, search: location.search };
}

/** What the copilot can do, and questions to start with. */
function EmptyState({ onAsk }: { onAsk: (text: string) => void }) {
  const page = usePage();
  const info = useCopilotInfo(page, true);
  return (
    <div className="space-y-4 px-1 py-2 text-sm">
      <div className="space-y-2">
        <p className="font-medium">Une question que le cockpit ne règle pas d’un coup d’œil ?</p>
        <ul className="space-y-1.5 text-muted-foreground">
          <li>Je lis les retours, les besoins et le classement avec des outils, visibles ici.</li>
          <li>Chaque référence, chaque chiffre et chaque citation est vérifié par le code.</li>
          <li>Je propose des actions ; vous les appliquez, ou non, d’un clic.</li>
        </ul>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Pour commencer
        </p>
        {info.isPending ? (
          <div className="space-y-1.5">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-5/6" />
            <Skeleton className="h-8 w-4/6" />
          </div>
        ) : info.isError ? (
          <p className="text-muted-foreground">Suggestions indisponibles : {info.error.message}</p>
        ) : (
          <div className="flex flex-col items-start gap-1.5">
            {info.data.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onAsk(s)}
                className="rounded-lg border bg-background px-2.5 py-1.5 text-left text-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      {info.data ? (
        <p className="text-xs text-muted-foreground">
          Données lisibles : {plural(info.data.data.feedbacks, 'retour')},{' '}
          {plural(info.data.data.needs, 'besoin')},{' '}
          {plural(info.data.data.items, 'item classé', 'items classés')}. Outils :{' '}
          {info.data.tools.map((t) => t.label.toLowerCase()).join(', ')}.
        </p>
      ) : null}
    </div>
  );
}

/** « Priorisation · JAL-134 », the page the next question is asked from. */
function PageHint() {
  const page = usePage();
  const title = ALL_PAGES.find((p) => p.path === page.path)?.title ?? 'Brief du jour';
  const params = new URLSearchParams(page.search);
  const open =
    params.get('item') ?? params.get('fb') ?? params.get('besoin') ?? params.get('story');
  return (
    <span className="truncate">
      Contexte : {title}
      {open ? ` · ${open}` : ''}
    </span>
  );
}

/** The panel. */
export function CopilotPanel({ onClose }: { onClose: () => void }) {
  const { messages, sendMessage, status, stop, error, regenerate, setMessages, clearError } =
    useChat({ chat: copilotChat, throttle: 50 });
  const client = useQueryClient();
  const page = usePage();
  const [input, setInput] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const busy = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    onAnswerFinished(() => void client.invalidateQueries({ queryKey: queryKeys.ledger }));
  }, [client]);

  // Follow the answer while it streams, unless the PO scrolled up to read; a new question
  // always brings the bottom back.
  const follow = useRef(true);
  const onScroll = () => {
    const el = scroller.current;
    if (el) follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };
  const progress = `${messages.length}:${JSON.stringify(messages.at(-1)?.parts ?? []).length}`;
  useEffect(() => {
    const el = scroller.current;
    if (el && progress !== '0:2' && follow.current) el.scrollTop = el.scrollHeight;
  }, [progress]);

  const ask = (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    clearError();
    follow.current = true;
    void sendMessage({ text: question, metadata: { page } });
    setInput('');
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    ask(input);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      ask(input);
    }
  };
  const errorText = chatErrorMessage(error);
  const tooLong = input.length > CHAT_LIMITS.maxQuestionChars;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background" data-testid="copilot-panel">
      <div className="flex items-start gap-2 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-heading font-semibold">
            <Sparkles className="size-4 text-primary" aria-hidden />
            Copilote
          </h2>
          <p className="text-xs text-muted-foreground">
            Généré par l’IA à partir des données de Boussole. Il propose, vous décidez.
          </p>
        </div>
        {messages.length > 0 ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Nouvelle conversation"
            title="Nouvelle conversation"
            disabled={busy}
            onClick={() => {
              clearError();
              setMessages([]);
            }}
          >
            <RotateCcw aria-hidden />
          </Button>
        ) : null}
        <Button variant="ghost" size="icon-sm" aria-label="Fermer le copilote" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>

      <div
        ref={scroller}
        onScroll={onScroll}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3"
      >
        {messages.length === 0 ? <EmptyState onAsk={ask} /> : null}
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
        {status === 'submitted' && messages.at(-1)?.role === 'user' ? (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Le copilote lit la question…
          </p>
        ) : null}
        {errorText ? (
          <div
            className="space-y-2 rounded-lg border border-destructive/40 p-3 text-sm"
            role="alert"
          >
            <p>{errorText}</p>
            <Button variant="outline" size="sm" onClick={() => void regenerate()}>
              <RotateCcw aria-hidden />
              Réessayer
            </Button>
          </div>
        ) : null}
      </div>

      <form onSubmit={onSubmit} className="space-y-1.5 border-t px-4 py-3">
        <div className="relative">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            rows={2}
            aria-label="Votre question au copilote"
            placeholder="Par exemple : pourquoi le correctif du Gantt passe-t-il avant le SSO ?"
            className="max-h-40 min-h-16 resize-none pr-11 text-sm"
          />
          {busy ? (
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="absolute right-2 bottom-2"
              aria-label="Arrêter la réponse"
              onClick={() => void stop()}
            >
              <Square aria-hidden />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon-sm"
              className="absolute right-2 bottom-2"
              aria-label="Envoyer la question"
              disabled={input.trim() === '' || tooLong}
            >
              <ArrowUp aria-hidden />
            </Button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 text-[0.68rem] text-muted-foreground">
          <PageHint />
          <span className="inline-flex shrink-0 items-center gap-1">
            <ShieldCheck className="size-3" aria-hidden />
            {tooLong
              ? `${input.length} / ${CHAT_LIMITS.maxQuestionChars} caractères`
              : 'Ne modifie rien sans vous'}
          </span>
        </div>
      </form>
    </div>
  );
}

export default CopilotPanel;
