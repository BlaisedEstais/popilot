import { ArrowLeft, X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { cn } from '../lib/cn.ts';

/**
 * The side peek by levels (cahier V2, § 1): a list, then an element opened
 * beside it (the list a third, the element two thirds), then a sub-element beside that one
 * (1/5, 2/5, 2/5). The layout follows the peek's own width (container queries in `theme.css`):
 * between 640 and 1000 px the sub-element comes over its parent, under 640 px each level takes
 * the whole width with « ← ». Nothing moves in the list when a panel opens.
 *
 *   <SidePeek depth={item ? 2 : group ? 1 : 0} onEscape={closeDeepest}>
 *     <SidePeekPane>…the list…</SidePeekPane>
 *     <SidePeekPanel level={1} open={!!group} title="…" onClose={…}>…</SidePeekPanel>
 *     <SidePeekPanel level={2} open={!!item} title="…" onClose={…}>…</SidePeekPanel>
 *   </SidePeek>
 */
export function SidePeek({
  depth,
  onEscape,
  className,
  children,
}: {
  /** How many panels are open: 0, 1 or 2. */
  depth: 0 | 1 | 2;
  /** Escape closes the deepest panel. */
  onEscape?: () => void;
  className?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!onEscape || depth === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onEscape();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [depth, onEscape]);
  return (
    <div className={cn('pp-peek', className)} data-depth={depth}>
      <div className="pp-peek-layout">{children}</div>
    </div>
  );
}

/** The list, level 0: it scrolls on its own. */
export function SidePeekPane({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className="pp-peek-pane">
      <div className={cn('pp-scroll min-h-0 flex-1 overflow-y-auto', className)}>{children}</div>
    </section>
  );
}

const headButton =
  'size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-[18px]';

/** A panel, level 1 or 2: its head (← or ×, title, actions), its body, an optional foot. */
export function SidePeekPanel({
  level,
  open,
  eyebrow,
  title,
  subtitle,
  actions,
  footer,
  onClose,
  onBack,
  backLabel = 'Retour',
  className,
  children,
}: {
  level: 1 | 2;
  open: boolean;
  /** A word above the title (« Groupe », « Demande »). */
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Stays at the bottom (the validation of this element). */
  footer?: ReactNode;
  onClose: () => void;
  /** « ← » when the panel covers its parent; closes it by default. */
  onBack?: () => void;
  backLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (open) head.current?.focus({ preventScroll: true });
  }, [open]);
  return (
    <section
      className="pp-peek-panel"
      data-level={level}
      data-open={open}
      aria-hidden={!open}
      aria-label={typeof title === 'string' ? title : undefined}
    >
      {open ? (
        <>
          <header className="flex items-start gap-2 border-b border-border bg-card/90 px-4 pt-3.5 pb-3 backdrop-blur">
            <button
              type="button"
              className={cn('pp-peek-back -ml-1 mt-0.5', headButton)}
              onClick={onBack ?? onClose}
              aria-label={backLabel}
              title={backLabel}
            >
              <ArrowLeft aria-hidden />
            </button>
            <div className="min-w-0 flex-1 pt-0.5">
              {eyebrow ? (
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                  {eyebrow}
                </div>
              ) : null}
              <h2
                ref={head}
                tabIndex={-1}
                className="font-display text-[17px] font-semibold leading-snug tracking-[-0.015em] outline-none"
              >
                {title}
              </h2>
              {subtitle ? (
                <div className="mt-1 text-[13px] text-muted-foreground">{subtitle}</div>
              ) : null}
            </div>
            {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
            <button
              type="button"
              className={cn('pp-peek-close -mr-1', headButton)}
              onClick={onClose}
              aria-label="Fermer"
              title="Fermer (Échap)"
            >
              <X aria-hidden />
            </button>
          </header>
          <div className={cn('pp-scroll min-h-0 flex-1 overflow-y-auto', className)}>
            {children}
          </div>
          {footer ? (
            <footer className="border-t border-border bg-card px-4 py-3">{footer}</footer>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
