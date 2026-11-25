/**
 * The deck in the doc tab (`/popilot/docs/#/presentation/<n>`), three ways:
 *
 * - **the reader** (in the tab): the slide, the speaker's notes under it, the plan with each
 *   part's time, and the buttons to present;
 * - **the slide alone** (`?vue=diapo`): the window is the slide, letterboxed, for the projector
 *   (and for the captures at 1920 × 1080); F for full screen;
 * - **the speaker's view** (`?vue=orateur`, opened in its own window): the current slide, the next
 *   one, the notes, the sources and a timer against the planned time.
 *
 * Every view moves with the keyboard (arrows, Page up / down, space, Home / End, a number then
 * Enter) and the views of one browser follow each other (`BroadcastChannel`): the speaker moves
 * on his laptop, the projector follows. In the fake browser, the tab is a frame that may not go
 * full screen: the reader then covers the frame, and offers to open the slide in its own window.
 */
import { Badge, Button, Card, cn, Kbd, Logo } from '@popilot/ui';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  ExternalLink,
  Maximize,
  MonitorPlay,
  NotebookText,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  X,
} from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { param, segments } from '../../router.ts';
import { preloadCaptures } from './captures.ts';
import { pendingFigures } from './figures.ts';
import { formatClock, formatSeconds, PARTS, SlideFrame, STAGE_H, STAGE_W } from './kit.tsx';
import {
  clampSlide,
  contextOf,
  MAIN_SECONDS,
  PART_ORDER,
  partSeconds,
  plannedStart,
  SLIDES,
} from './slides.ts';

export const DECK = 'presentation';

export type DeckView = 'diapo' | 'orateur';

export function deckPath(n: number, view?: DeckView): string {
  return `/${DECK}/${clampSlide(n)}${view ? `?vue=${view}` : ''}`;
}

/** The slide number of a deck path (`/presentation/7` → 7). */
export function slideOf(path: string): number {
  const [, raw] = segments(path);
  return clampSlide(raw ? Number.parseInt(raw, 10) : 1);
}

export function viewOf(path: string): DeckView | null {
  const v = param(path, 'vue');
  return v === 'diapo' || v === 'orateur' ? v : null;
}

/** The address of a deck path in a window of its own (the projector, the speaker's view). */
function windowUrl(path: string): string {
  return `${window.location.pathname}${window.location.search}#${path}`;
}

// ── A slide, scaled to its box ───────────────────────────────────────────────

export function ScaledSlide({ index, className }: { index: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const slide = SLIDES[index];
  const scale = box.w && box.h ? Math.min(box.w / STAGE_W, box.h / STAGE_H) : 0;
  return (
    <div ref={ref} className={cn('relative overflow-hidden', className)}>
      {slide && scale > 0 ? (
        <div
          data-testid="slide-stage"
          style={{
            position: 'absolute',
            width: STAGE_W,
            height: STAGE_H,
            left: (box.w - STAGE_W * scale) / 2,
            top: (box.h - STAGE_H * scale) / 2,
            transform: `scale(${scale})`,
            transformOrigin: '0 0',
          }}
        >
          <SlideFrame slide={slide} ctx={contextOf(index)} />
        </div>
      ) : null}
    </div>
  );
}

/** Plan C without network: every capture is fetched when the deck opens (`captures.ts`). */
function usePreloadedCaptures() {
  useEffect(() => preloadCaptures(), []);
}

// ── Keyboard and sync ────────────────────────────────────────────────────────

interface KeyHandlers {
  n: number;
  goTo: (n: number) => void;
  onFull?: () => void;
  onPresenter?: () => void;
  onNotes?: () => void;
  onExit?: () => void;
}

/** Arrows, Page up / down, space, Home / End, a number then Enter; F, P, N, Escape if given. */
function useDeckKeys(handlers: KeyHandlers) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  useEffect(() => {
    let typed = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const h = ref.current;
      if (/^[0-9]$/.test(e.key)) {
        typed = (typed + e.key).slice(-3);
        clearTimeout(timer);
        timer = setTimeout(() => {
          typed = '';
        }, 2500);
        e.preventDefault();
        return;
      }
      if (e.key === 'Enter' && typed) {
        h.goTo(Number(typed));
        typed = '';
        e.preventDefault();
        return;
      }
      const onControl = !!target?.closest('button, a');
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
          h.goTo(h.n + 1);
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          h.goTo(h.n - 1);
          break;
        case ' ':
          if (onControl) return;
          h.goTo(e.shiftKey ? h.n - 1 : h.n + 1);
          break;
        case 'Home':
          h.goTo(1);
          break;
        case 'End':
          h.goTo(SLIDES.length);
          break;
        case 'f':
        case 'F':
          if (!h.onFull) return;
          h.onFull();
          break;
        case 'p':
        case 'P':
          if (!h.onPresenter) return;
          h.onPresenter();
          break;
        case 'n':
        case 'N':
          if (!h.onNotes) return;
          h.onNotes();
          break;
        case 'Escape':
          if (!h.onExit) return;
          h.onExit();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, []);
}

/** The views of one browser follow each other: a slide change here is sent to the others. */
function useDeckSync(n: number, goTo: (n: number) => void) {
  const shown = useRef(n);
  const follow = useRef(goTo);
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    follow.current = goTo;
  });
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const c = new BroadcastChannel('popilot-deck');
    channel.current = c;
    c.onmessage = (e: MessageEvent) => {
      const m = e.data as { type?: string; n?: number } | null;
      if (m?.type !== 'goto' || typeof m.n !== 'number' || m.n === shown.current) return;
      shown.current = m.n;
      follow.current(m.n);
    };
    return () => {
      c.close();
      channel.current = null;
    };
  }, []);
  useEffect(() => {
    if (n === shown.current) return;
    shown.current = n;
    channel.current?.postMessage({ type: 'goto', n });
  }, [n]);
}

/** Two invisible halves over a full-screen slide: the left one goes back, the right one on. */
function ClickZones({ n, goTo }: { n: number; goTo: (n: number) => void }) {
  return (
    <>
      <button
        type="button"
        aria-label="Diapositive précédente"
        className="absolute inset-y-0 left-0 w-1/3 cursor-w-resize opacity-0"
        onClick={() => goTo(n - 1)}
      />
      <button
        type="button"
        aria-label="Diapositive suivante"
        className="absolute inset-y-0 right-0 w-2/3 cursor-e-resize opacity-0"
        onClick={() => goTo(n + 1)}
      />
    </>
  );
}

// ── The notes ────────────────────────────────────────────────────────────────

function Notes({ index, large = false }: { index: number; large?: boolean }) {
  const slide = SLIDES[index];
  if (!slide) return null;
  return (
    <div data-testid="speaker-notes">
      <div
        className={cn(
          'space-y-2.5 leading-relaxed [&_p]:text-pretty',
          large ? 'text-[17px] text-white/90' : 'text-[14.5px] text-foreground',
        )}
      >
        {slide.notes}
      </div>
      {slide.sources?.length ? (
        <div className={cn('mt-4 border-t pt-3', large ? 'border-white/10' : 'border-border')}>
          <div
            className={cn(
              'text-[11px] font-semibold tracking-[0.08em] uppercase',
              large ? 'text-white/45' : 'text-muted-foreground',
            )}
          >
            Preuves
          </div>
          <ul
            className={cn(
              'mt-1.5 space-y-1 font-mono text-[11.5px] leading-snug',
              large ? 'text-white/60' : 'text-secondary-foreground',
            )}
          >
            {slide.sources.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// ── The plan ─────────────────────────────────────────────────────────────────

function Plan({ index, goTo }: { index: number; goTo: (n: number) => void }) {
  return (
    <nav aria-label="Plan de la présentation" className="space-y-4">
      {PART_ORDER.map((part) => {
        const slides = SLIDES.map((s, i) => ({ s, i })).filter(({ s }) => s.part === part);
        if (!slides.length) return null;
        const p = PARTS[part];
        const seconds = partSeconds(part);
        return (
          <div key={part}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[12px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                {p.label}
              </span>
              <span className="text-[11.5px] text-muted-foreground">
                {p.main ? formatSeconds(seconds) : (p.hint ?? '')}
              </span>
            </div>
            <ul className="mt-1.5 space-y-0.5">
              {slides.map(({ s, i }) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => goTo(i + 1)}
                    aria-current={i === index ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors',
                      i === index
                        ? 'bg-sidebar-active font-semibold text-sidebar-active-foreground'
                        : 'text-secondary-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <span className="w-6 shrink-0 font-mono text-[11.5px] tabular-nums opacity-70">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{s.label}</span>
                    {p.main && s.seconds ? (
                      <span className="shrink-0 text-[11px] font-normal text-muted-foreground">
                        {formatSeconds(s.seconds)}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

// ── The reader, in the tab ───────────────────────────────────────────────────

export function DeckReader({ path, go }: { path: string; go: (p: string) => void }) {
  const n = slideOf(path);
  const index = n - 1;
  const slide = SLIDES[index];
  const goTo = useCallback((m: number) => go(deckPath(m)), [go]);
  usePreloadedCaptures();
  const [showNotes, setShowNotes] = useState(true);
  const [cover, setCover] = useState(false);
  const [full, setFull] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onChange = () => setFull(!!stage.current && document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const present = useCallback(() => {
    const el = stage.current;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (el && document.fullscreenEnabled) {
      el.requestFullscreen().catch(() => setCover(true));
    } else {
      setCover(true);
    }
  }, []);
  const openSpeaker = useCallback(() => {
    window.open(
      windowUrl(deckPath(n, 'orateur')),
      'popilot-orateur',
      'popup,width=1360,height=860',
    );
  }, [n]);
  const openSlide = useCallback(() => {
    window.open(windowUrl(deckPath(n, 'diapo')), 'popilot-diapo', 'popup,width=1280,height=760');
  }, [n]);

  useDeckSync(n, goTo);
  useDeckKeys({
    n,
    goTo,
    onFull: present,
    onPresenter: openSpeaker,
    onNotes: () => setShowNotes((v) => !v),
    onExit: () => setCover(false),
  });

  const pending = pendingFigures().length;
  const part = slide ? PARTS[slide.part] : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-14 md:px-8 md:pt-8" data-testid="deck">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground">
            <Presentation className="size-3.5" aria-hidden />
            Présentation
          </div>
          <h1 className="mt-2 font-display text-[28px] leading-tight font-semibold tracking-[-0.03em] md:text-[32px]">
            La restitution, en vingt minutes
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Badge tone="outline" size="sm" icon={Clock}>
              {formatSeconds(MAIN_SECONDS)} de présentation, puis 10 min de questions
            </Badge>
            <Badge tone="outline" size="sm">
              {SLIDES.length} diapositives, plan C et réserve compris
            </Badge>
            {pending ? (
              <Badge tone="warning" size="sm">
                {pending} chiffres ⟨à confirmer⟩
              </Badge>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={openSpeaker}>
            <NotebookText />
            Vue orateur
          </Button>
          <Button variant="secondary" onClick={openSlide}>
            <ExternalLink />
            Diapo seule
          </Button>
          <Button variant="primary" onClick={present} data-testid="present">
            <Maximize />
            Présenter
          </Button>
        </div>
      </header>

      <div
        ref={stage}
        className={cn(
          'relative w-full overflow-hidden rounded-2xl border border-border bg-ink-950 shadow-raised',
          'aspect-video [&:fullscreen]:aspect-auto [&:fullscreen]:rounded-none [&:fullscreen]:border-0 [&:fullscreen]:bg-black',
        )}
      >
        <ScaledSlide index={index} className="absolute inset-0" />
        {full ? <ClickZones n={n} goTo={goTo} /> : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          onClick={() => goTo(n - 1)}
          disabled={n <= 1}
          aria-label="Diapositive précédente"
        >
          <ArrowLeft />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          onClick={() => goTo(n + 1)}
          disabled={n >= SLIDES.length}
          aria-label="Diapositive suivante"
        >
          <ArrowRight />
        </Button>
        <span className="ml-1 font-mono text-[13px] tabular-nums" data-testid="deck-position">
          {n} / {SLIDES.length}
        </span>
        {part ? (
          <span className="text-[13px] text-muted-foreground">
            · {part.label}
            {slide?.seconds && part.main ? ` · ${formatSeconds(slide.seconds)}` : ''}
          </span>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={() => setShowNotes((v) => !v)}
          aria-pressed={showNotes}
        >
          <NotebookText />
          {showNotes ? 'Masquer les notes' : 'Afficher les notes'}
        </Button>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          {showNotes ? (
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-display text-[16px] font-semibold tracking-[-0.01em]">
                  Notes de l’orateur
                </h2>
                <span className="text-[12px] text-muted-foreground">
                  Ce que je dis ; le public ne les voit pas
                </span>
              </div>
              <Notes index={index} />
            </Card>
          ) : null}
          <Card
            variant="muted"
            className="p-4 text-[13px] leading-relaxed text-secondary-foreground"
          >
            <div className="font-semibold text-foreground">Pour présenter</div>
            <p className="mt-1">
              <Kbd>←</Kbd> <Kbd>→</Kbd>, <Kbd>Espace</Kbd> ou une télécommande : diapositive
              précédente ou suivante ; un numéro puis <Kbd>Entrée</Kbd> : aller à cette diapositive
              ; <Kbd>F</Kbd> : plein écran ; <Kbd>P</Kbd> : vue orateur (notes, diapositive
              suivante, chronomètre) ; <Kbd>N</Kbd> : notes.
            </p>
            <p className="mt-1.5">
              Pour la salle : ouvrir « Diapo seule » sur l’écran projeté, et la vue orateur sur le
              portable ; elles se suivent. Dans le navigateur de la démo, l’onglet ne peut pas
              toujours passer en plein écran : la diapositive couvre alors l’onglet.
            </p>
          </Card>
        </div>
        <Card variant="flat" className="h-fit p-4">
          <Plan index={index} goTo={goTo} />
        </Card>
      </div>

      {cover ? (
        <div className="fixed inset-0 z-[70] bg-black" data-testid="deck-cover">
          <ScaledSlide index={index} className="absolute inset-0" />
          <ClickZones n={n} goTo={goTo} />
          <div className="absolute top-3 right-3 flex gap-2 opacity-30 transition-opacity hover:opacity-100">
            <Button variant="secondary" size="sm" onClick={openSlide}>
              <ExternalLink />
              Ouvrir dans sa fenêtre
            </Button>
            <Button
              variant="secondary"
              size="icon-sm"
              onClick={() => setCover(false)}
              aria-label="Quitter la présentation"
            >
              <X />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ── The slide alone, and the speaker's view (windows of their own) ───────────

function SlideWindow({ n, go }: { n: number; go: (p: string) => void }) {
  const goTo = useCallback((m: number) => go(deckPath(m, 'diapo')), [go]);
  const [hint, setHint] = useState(false);
  useDeckSync(n, goTo);
  useDeckKeys({
    n,
    goTo,
    onFull: () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen().catch(() => undefined);
    },
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMove = () => {
      setHint(true);
      clearTimeout(timer);
      timer = setTimeout(() => setHint(false), 2200);
    };
    window.addEventListener('mousemove', onMove);
    return () => {
      window.removeEventListener('mousemove', onMove);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className="fixed inset-0 bg-black" data-testid="deck-slide-window">
      <ScaledSlide index={n - 1} className="absolute inset-0" />
      <ClickZones n={n} goTo={goTo} />
      <div
        className={cn(
          'pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-4 py-1.5 text-[12.5px] text-white/80 transition-opacity',
          hint ? 'opacity-100' : 'opacity-0',
        )}
      >
        F : plein écran · ← → : diapositives · un numéro puis Entrée
      </div>
    </div>
  );
}

function useTimer() {
  const [start, setStart] = useState<number | null>(null);
  const [banked, setBanked] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (start === null) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [start]);
  const elapsed = Math.floor((banked + (start === null ? 0 : now - start)) / 1000);
  return {
    elapsed,
    running: start !== null,
    toggle: () => {
      if (start === null) {
        setNow(Date.now());
        setStart(Date.now());
      } else {
        setBanked((b) => b + Date.now() - start);
        setStart(null);
      }
    },
    reset: () => {
      setStart(null);
      setBanked(0);
    },
  };
}

function SpeakerWindow({ n, go }: { n: number; go: (p: string) => void }) {
  const index = n - 1;
  const slide = SLIDES[index];
  const goTo = useCallback((m: number) => go(deckPath(m, 'orateur')), [go]);
  const timer = useTimer();
  useDeckSync(n, goTo);
  useDeckKeys({ n, goTo });
  const planned = plannedStart(index);
  const late = planned === null ? 0 : timer.elapsed - planned;
  const part = slide ? PARTS[slide.part] : null;
  const openSlide = () =>
    window.open(windowUrl(deckPath(n, 'diapo')), 'popilot-diapo', 'popup,width=1280,height=760');

  let pace: ReactNode = null;
  if (planned === null) {
    pace = <span className="text-white/55">hors du fil des 20 minutes</span>;
  } else if (timer.elapsed > 0) {
    pace =
      late > 30 ? (
        <span className="text-warning">en retard de {formatClock(late)}</span>
      ) : late < -30 ? (
        <span className="text-white/70">en avance de {formatClock(-late)}</span>
      ) : (
        <span className="text-success">dans le temps</span>
      );
  }

  return (
    <div
      className="flex h-dvh flex-col bg-ink-950 text-white [color-scheme:dark]"
      data-testid="deck-speaker-window"
    >
      <header className="dark flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/10 px-5 py-3">
        <Logo size="sm" inverse />
        <span className="text-[13px] text-white/60">Vue orateur</span>
        <span className="font-mono text-[14px] tabular-nums">
          {n} / {SLIDES.length}
        </span>
        {part ? <span className="text-[13px] text-white/70">{part.label}</span> : null}
        <div className="ml-auto flex items-center gap-3">
          <span className="font-mono text-[22px] tabular-nums" data-testid="speaker-timer">
            {formatClock(timer.elapsed)}
          </span>
          <span className="text-[12.5px] text-white/60">
            {planned === null ? null : <>prévu ici : {formatClock(planned)}</>}
            {planned !== null && pace ? ' · ' : null}
            {pace}
          </span>
          <Button variant="secondary" size="sm" onClick={timer.toggle}>
            {timer.running ? <Pause /> : <Play />}
            {timer.running ? 'Pause' : 'Démarrer'}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={timer.reset}
            aria-label="Remettre le chronomètre à zéro"
          >
            <RotateCcw />
          </Button>
          <Button variant="secondary" size="sm" onClick={openSlide}>
            <MonitorPlay />
            Diapo seule
          </Button>
        </div>
      </header>
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-5 p-5">
        <div className="flex min-h-0 flex-col gap-3">
          <ScaledSlide
            index={index}
            className="aspect-video w-full rounded-xl border border-white/10"
          />
          <div className="dark flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              onClick={() => goTo(n - 1)}
              disabled={n <= 1}
              aria-label="Diapositive précédente"
            >
              <ArrowLeft />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => goTo(n + 1)}
              disabled={n >= SLIDES.length}
              aria-label="Diapositive suivante"
            >
              <ArrowRight />
            </Button>
            <span className="text-[13px] text-white/60">
              {slide?.label}
              {slide?.seconds && part?.main ? ` · ${formatSeconds(slide.seconds)}` : ''}
            </span>
          </div>
        </div>
        <div className="flex min-h-0 flex-col gap-4">
          <div>
            <div className="mb-1.5 text-[11.5px] font-semibold tracking-[0.08em] text-white/45 uppercase">
              Ensuite
            </div>
            {n < SLIDES.length ? (
              <ScaledSlide
                index={index + 1}
                className="aspect-video w-full rounded-lg border border-white/10 opacity-90"
              />
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-lg border border-white/10 text-[13px] text-white/45">
                Fin de la présentation
              </div>
            )}
          </div>
          <div className="dark pp-scroll min-h-0 flex-1 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <Notes index={index} large />
          </div>
        </div>
      </main>
    </div>
  );
}

/** `?vue=diapo` or `?vue=orateur`: the window is the deck's, without the doc's sidebar. */
export function DeckWindow({
  path,
  go,
  view,
}: {
  path: string;
  go: (p: string) => void;
  view: DeckView;
}) {
  const n = slideOf(path);
  usePreloadedCaptures();
  return view === 'diapo' ? <SlideWindow n={n} go={go} /> : <SpeakerWindow n={n} go={go} />;
}
