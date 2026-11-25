import { ArrowRight, Minus, Navigation2, Plus } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { cn } from '../lib/cn.ts';
import { uniqueKeys } from '../lib/unique-keys.ts';
import { wordDiff } from '../lib/word-diff.ts';
import { Badge } from './badge.tsx';

/** Text with its removed words struck on red and its added words on green. */
export function InlineDiff({
  before,
  after,
  className,
}: {
  before: string;
  after: string;
  className?: string;
}) {
  // Each part keyed by where it starts in the two texts: stable, unique.
  let atBefore = 0;
  let atAfter = 0;
  const parts = wordDiff(before, after).map((p) => {
    const key = `${p.op}:${atBefore}:${atAfter}`;
    if (p.op !== 'insert') atBefore += p.text.length;
    if (p.op !== 'delete') atAfter += p.text.length;
    return { ...p, key };
  });
  return (
    <p className={cn('whitespace-pre-wrap text-[14px] leading-relaxed', className)}>
      {parts.map((p) =>
        p.op === 'equal' ? (
          <span key={p.key}>{p.text}</span>
        ) : p.op === 'delete' ? (
          <del
            key={p.key}
            className="rounded-[4px] bg-danger-soft px-0.5 text-danger-ink decoration-danger/60 decoration-[1.5px]"
          >
            {p.text}
          </del>
        ) : (
          <ins
            key={p.key}
            className="rounded-[4px] bg-success-soft px-0.5 text-success-ink no-underline shadow-[inset_0_-1.5px_0_var(--success-line)]"
          >
            {p.text}
          </ins>
        ),
      )}
    </p>
  );
}

export interface DiffChange {
  /** The field that changed: « Priorité », « Critères d'acceptation ». */
  field: string;
  kind?: 'changed' | 'added' | 'removed';
  before?: ReactNode;
  after?: ReactNode;
  /** Why the agent proposes it, in a sentence or two, with the facts. */
  why?: ReactNode;
  /** The sources of the change (links to the demands, feedback, accounts). */
  sources?: ReactNode;
}

const KIND = {
  changed: { label: 'Modifié', tone: 'info' as const, icon: ArrowRight },
  added: { label: 'Ajouté', tone: 'success' as const, icon: Plus },
  removed: { label: 'Retiré', tone: 'danger' as const, icon: Minus },
};

function Side({
  label,
  tone,
  children,
}: {
  label: string;
  tone: 'before' | 'after';
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-xl border px-3.5 py-2.5',
        tone === 'before'
          ? 'border-border bg-muted/60 text-secondary-foreground'
          : 'border-agent-line bg-agent-soft/60 text-foreground',
      )}
    >
      <div
        className={cn(
          'mb-1 text-[10.5px] font-semibold uppercase tracking-[0.07em]',
          tone === 'before' ? 'text-muted-foreground' : 'text-agent-ink',
        )}
      >
        {label}
      </div>
      <div className="text-[14px] leading-relaxed">{children}</div>
    </div>
  );
}

/** The agent's explanation of a change: cyan edge, the pilot's arrow, the sources under it. */
export function Why({ children, sources }: { children: ReactNode; sources?: ReactNode }) {
  return (
    <div className="mt-3 rounded-xl border-l-[3px] border-agent bg-agent-soft/50 py-2.5 pr-3 pl-3.5">
      <div className="flex gap-2">
        <Navigation2
          className="mt-[3px] size-3.5 shrink-0 rotate-45 fill-agent text-agent"
          aria-hidden
        />
        <div className="min-w-0 text-[13.5px] leading-relaxed text-foreground">
          <span className="font-semibold text-agent-ink">Pourquoi : </span>
          {children}
        </div>
      </div>
      {sources ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-5.5 text-[12px] text-muted-foreground">
          <span>Sources</span>
          {sources}
        </div>
      ) : null}
    </div>
  );
}

/**
 * « Before / after, explained »: each change of a ticket or a group, its old and new value side by
 * side (or, for a text, the words struck and added), then why, with its sources. Centered on what
 * is new, put back in its context (cahier V2, § 6).
 */
export function DiffView({
  changes,
  title,
  defaultMode = 'inline',
  className,
}: {
  changes: DiffChange[];
  title?: ReactNode;
  /** How a changed text shows: its words struck and added (`inline`), or old and new side by side. */
  defaultMode?: 'split' | 'inline';
  className?: string;
}) {
  const [mode, setMode] = useState(defaultMode);
  const keys = uniqueKeys(changes.map((c) => c.field));
  return (
    <div className={cn('@container space-y-3', className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 font-display text-[15px] font-semibold tracking-[-0.01em]">
            {title}
          </div>
          <div className="inline-flex shrink-0 rounded-lg bg-muted p-0.5 text-[12px] font-medium">
            {(['split', 'inline'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={cn(
                  'rounded-md px-2.5 py-1 transition-colors',
                  mode === m
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {m === 'split' ? 'Côte à côte' : 'Mots changés'}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {changes.map((c, i) => {
        const kind = KIND[c.kind ?? 'changed'];
        const bothText = typeof c.before === 'string' && typeof c.after === 'string';
        // A short value (a priority, a horizon) always reads best as two boxes side by side.
        const short = bothText && String(c.before).length <= 40 && String(c.after).length <= 40;
        return (
          // A field may come back several times (four « Question ouverte »): keyed by the field
          // alone, React kept the previous ticket's changes on screen (seconde revue, N1).
          <article key={keys[i]} className="rounded-2xl border border-border bg-card p-4 shadow-xs">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-secondary-foreground">
                {c.field}
              </h4>
              <Badge tone={kind.tone} size="sm" icon={kind.icon}>
                {kind.label}
              </Badge>
            </div>
            {c.kind === 'added' ? (
              <div className="rounded-xl border border-success-line bg-success-soft/60 px-3.5 py-2.5 text-[14px] leading-relaxed">
                {c.after}
              </div>
            ) : c.kind === 'removed' ? (
              <div className="rounded-xl border border-danger-line bg-danger-soft/60 px-3.5 py-2.5 text-[14px] leading-relaxed text-secondary-foreground line-through decoration-danger/50">
                {c.before}
              </div>
            ) : mode === 'inline' && bothText && !short ? (
              <div className="rounded-xl border border-border bg-muted/40 px-3.5 py-2.5">
                <InlineDiff before={c.before as string} after={c.after as string} />
              </div>
            ) : (
              <div
                className={cn(
                  'grid items-center gap-2',
                  short
                    ? 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'
                    : 'grid-cols-1 @xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]',
                )}
              >
                <Side label="Avant" tone="before">
                  {c.before}
                </Side>
                <ArrowRight
                  className={cn(
                    'size-4 text-muted-foreground',
                    !short && 'mx-auto rotate-90 @xl:rotate-0',
                  )}
                  aria-hidden
                />
                <Side label="Après" tone="after">
                  {c.after}
                </Side>
              </div>
            )}
            {c.why ? <Why sources={c.sources}>{c.why}</Why> : null}
          </article>
        );
      })}
    </div>
  );
}

/** The counts of an update, as chips: « +3 demandes », « 1 ticket créé », « priorité ↑ ». */
export function DiffSummary({
  items,
  className,
}: {
  items: {
    label: string;
    tone?: 'agent' | 'success' | 'info' | 'warning' | 'neutral';
    icon?: typeof Plus;
  }[];
  className?: string;
}) {
  const keys = uniqueKeys(items.map((it) => it.label));
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {items.map((it, i) => (
        <Badge key={keys[i]} tone={it.tone ?? 'neutral'} icon={it.icon}>
          {it.label}
        </Badge>
      ))}
    </div>
  );
}
