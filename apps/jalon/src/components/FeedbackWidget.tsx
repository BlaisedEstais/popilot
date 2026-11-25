/**
 * The « Votre avis » widget (`feedback-widget.json`): a button at the bottom right of every page;
 * a short form (the idea or the problem, how the page is liked) with what it captures shown
 * (page, account, user, platform); sent to the feedback tool through its public API
 * (`sendFeedbackComment`), always as the session's user (jury review of 24/11/2026, m17). A comment
 * needs a customer account and the demo organisation is not a customer: signed in as Camille, the
 * widget offers to sign in as one of the demo's customers, and the sidebar then shows that user.
 */
import { Badge, Button, cn, PlanBadge, ShellLink } from '@popilot/ui';
import { CircleCheck, MessageSquareHeart, Send, Star, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useJalon } from '../App.tsx';
import { commentDraft, PERSONAS, type SentComment, sendFeedbackComment } from '../lib/feedback.ts';

const RATINGS = [
  { value: 1, label: 'Très mal' },
  { value: 2, label: 'Mal' },
  { value: 3, label: 'Correct' },
  { value: 4, label: 'Bien' },
  { value: 5, label: 'Très bien' },
];

export function FeedbackWidget({ page }: { page: string }) {
  const { data, user: who, signInAs } = useJalon();
  const widget = data.feedbackWidget;
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [text, setText] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<SentComment | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const textLabel =
    widget.fields.find((f) => f.key === 'text')?.label ?? 'Une idée, un problème ? Écrivez-nous';
  const ratingLabel =
    widget.fields.find((f) => f.key === 'rating')?.label ?? 'Comment trouvez-vous cette page ?';

  useEffect(() => {
    if (open && !sent && who) area.current?.focus();
  }, [open, sent, who]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function submit() {
    if (!who || text.trim().length === 0) return;
    setSending(true);
    setError(null);
    try {
      setSent(await sendFeedbackComment(commentDraft(who, page, text, rating)));
      setText('');
      setRating(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="pointer-events-none fixed right-5 bottom-5 z-40 flex flex-col items-end gap-3">
      {open ? (
        <section
          aria-label="Votre avis"
          data-testid="feedback-panel"
          className="pointer-events-auto w-[380px] max-w-[calc(100vw-40px)] origin-bottom-right animate-enter overflow-hidden rounded-2xl border border-border bg-popover shadow-pop"
        >
          <header className="flex items-start gap-3 bg-gradient-to-br from-pilot-600 to-pilot-800 px-4.5 pt-4 pb-3.5 text-white">
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20 ring-inset">
              <MessageSquareHeart className="size-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[16px] font-semibold tracking-[-0.01em]">
                Votre avis
              </h2>
              <p className="text-[12.5px] text-white/75">Lu par l’équipe produit de Jalon</p>
            </div>
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setOpen(false)}
              className="inline-flex size-7 items-center justify-center rounded-md text-white/80 hover:bg-white/15 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </header>
          {sent ? (
            <div className="px-5 py-6 text-center" data-testid="feedback-sent">
              <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-success-soft text-success ring-1 ring-success-line ring-inset">
                <CircleCheck className="size-6" />
              </span>
              <h3 className="mt-3 font-display text-[16px] font-semibold">Merci, c’est envoyé</h3>
              <p className="mx-auto mt-1 max-w-[290px] text-[13px] text-muted-foreground">
                Votre avis est arrivé dans l’outil de retours de Jalon, avec la page et votre
                compte.
              </p>
              <p className="mt-2 font-mono text-[12px] text-secondary-foreground">{sent.id}</p>
              <div className="mt-4 flex justify-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setSent(null)}>
                  Écrire un autre avis
                </Button>
                <ShellLink
                  url={`retours.app/jalon/retours/${sent.id}`}
                  className="inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-medium text-pilot-700 hover:bg-accent"
                >
                  Voir dans Retours clients
                </ShellLink>
              </div>
            </div>
          ) : (
            <form
              className="space-y-4 px-4.5 pt-4 pb-4.5"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              {who && !choosing ? (
                <div
                  className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2"
                  data-testid="feedback-author"
                >
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                      Vous écrivez en tant que
                    </span>
                    <span className="block truncate text-[13px] font-semibold">{who.name}</span>
                    <span className="block truncate text-[11.5px] text-muted-foreground">
                      {who.role} · {who.accountName}
                    </span>
                  </span>
                  <PlanBadge plan={who.plan} />
                  <button
                    type="button"
                    onClick={() => setChoosing(true)}
                    className="shrink-0 rounded-md px-1.5 py-1 text-[12px] font-medium text-pilot-700 hover:bg-accent"
                  >
                    Changer
                  </button>
                </div>
              ) : (
                <div>
                  <p className="mb-1.5 text-[12.5px] leading-snug text-muted-foreground">
                    {who
                      ? 'Démo · se connecter en tant que :'
                      : 'Votre avis part au nom de l’utilisateur connecté, client de Jalon. Démo : connectez-vous en tant que l’un de ces clients.'}
                  </p>
                  <div className="grid gap-1.5" role="radiogroup" aria-label="Client connecté">
                    {PERSONAS.map((p) => (
                      <label
                        key={p.key}
                        className={cn(
                          'flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors',
                          p.key === who?.key
                            ? 'border-pilot-300 bg-pilot-50'
                            : 'border-border hover:bg-accent',
                        )}
                      >
                        <input
                          type="radio"
                          name="persona"
                          value={p.key}
                          checked={p.key === who?.key}
                          onChange={() => {
                            signInAs(p.key);
                            setChoosing(false);
                          }}
                          className="accent-[var(--color-pilot-600)]"
                        />
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-[13px] font-semibold">{p.name}</span>
                          <span className="block truncate text-[11.5px] text-muted-foreground">
                            {p.role} · {p.accountName}
                          </span>
                        </span>
                        <PlanBadge plan={p.plan} />
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">{textLabel}</span>
                <textarea
                  ref={area}
                  required
                  rows={4}
                  maxLength={2000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Ce qui vous gêne, ce qui vous manque, ce qui vous plaît…"
                  className="w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-[13.5px] shadow-inset outline-none transition-colors placeholder:text-muted-foreground focus:border-pilot-400 focus:ring-2 focus:ring-pilot-200"
                />
              </label>
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-semibold">
                  {ratingLabel}{' '}
                  <span className="font-normal text-muted-foreground">(facultatif)</span>
                </legend>
                <div className="flex gap-1">
                  {RATINGS.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      aria-label={`${r.value} sur 5 : ${r.label}`}
                      aria-pressed={rating === r.value}
                      onClick={() => setRating(rating === r.value ? null : r.value)}
                      className="inline-flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent"
                    >
                      <Star
                        className={cn(
                          'size-5',
                          rating !== null && r.value <= rating
                            ? 'fill-warning text-warning'
                            : 'text-ink-300',
                        )}
                      />
                    </button>
                  ))}
                </div>
              </fieldset>
              <p className="sr-only">Ce qui est joint à votre avis :</p>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="outline" size="sm">
                  Page <span className="font-mono">{page}</span>
                </Badge>
                {who ? (
                  <>
                    <Badge tone="outline" size="sm">
                      {who.accountName}
                    </Badge>
                    <Badge tone="outline" size="sm">
                      {who.name}
                    </Badge>
                  </>
                ) : null}
                <Badge tone="outline" size="sm">
                  Web
                </Badge>
              </div>
              {error ? (
                <p
                  role="alert"
                  className="rounded-lg bg-danger-soft px-3 py-2 text-[12.5px] text-danger-ink"
                >
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={sending}
                disabled={!who || text.trim().length === 0}
              >
                <Send />
                Envoyer mon avis
              </Button>
            </form>
          )}
        </section>
      ) : null}
      <button
        type="button"
        data-testid="feedback-button"
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full bg-ink-900 pr-4 pl-3 text-[13px] font-semibold text-white shadow-pop transition-transform hover:-translate-y-px hover:bg-ink-800"
      >
        <MessageSquareHeart className="size-[18px] text-pilot-300" />
        Votre avis
      </button>
    </div>
  );
}
