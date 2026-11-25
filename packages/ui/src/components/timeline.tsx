import { Check, ChevronDown, CircleAlert, LoaderCircle, Minus, ShieldAlert } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { cn } from '../lib/cn.ts';
import { formatDuration, formatUsd } from '../lib/format.ts';
import type { ChannelId } from '../tools.ts';
import { ChannelBadge } from './badge.tsx';

export type StepStatus = 'pending' | 'running' | 'done' | 'skipped' | 'warning' | 'error';

export interface TimelineStepData {
  id: string;
  /** What the step does: « Lecture », « Enrichissement », « Rattachement ». */
  label: string;
  status: StepStatus;
  /** Its result in one line: « 1 demande : SSO SAML obligatoire ». */
  detail?: ReactNode;
  input?: ReactNode;
  output?: ReactNode;
  /** « Haiku », « code » (no model). */
  model?: string;
  durationMs?: number;
  costUsd?: number;
  /** « 14:31:58 ». */
  at?: string;
  /** The log lines, shown when the step is opened. */
  log?: string[];
  /**
   * A model answer replayed from its recording: the replay is free and instant, so the step shows
   * « rejoué » and what the call took when it was recorded (its duration and its price).
   */
  replayed?: { durationMs: number; costUsd: number };
}

export interface TimelineRunData {
  id: string;
  /** The element that arrived: « Ticket #48281 · Navéo Logistique ». */
  title: ReactNode;
  channel?: ChannelId;
  /** Under the title: the customer, the plan, the ARR. */
  meta?: ReactNode;
  at: string;
  status: 'running' | 'done' | 'skipped' | 'warning';
  steps: TimelineStepData[];
  /** On the right of the head: « 5 étapes · 3,1 s · 0,0034 $ ». */
  summary?: ReactNode;
}

const DOT: Record<StepStatus, { className: string; icon: ReactNode; label: string }> = {
  pending: {
    className: 'border-ink-300 bg-card text-transparent dark:border-white/20',
    icon: null,
    label: 'À venir',
  },
  running: {
    className: 'border-agent bg-card text-agent shadow-[0_0_0_4px_var(--agent-soft)]',
    icon: <LoaderCircle className="size-3 animate-spin" strokeWidth={3} />,
    label: 'En cours',
  },
  done: {
    className: 'border-success bg-success text-white',
    icon: <Check className="size-3" strokeWidth={3.25} />,
    label: 'Fait',
  },
  skipped: {
    className: 'border-ink-300 bg-ink-100 text-ink-500 dark:border-white/20 dark:bg-white/10',
    icon: <Minus className="size-3" strokeWidth={3} />,
    label: 'Sans suite',
  },
  warning: {
    className: 'border-warning bg-warning text-ink-950',
    icon: <ShieldAlert className="size-3" strokeWidth={2.5} />,
    label: 'Signalé',
  },
  error: {
    className: 'border-danger bg-danger text-white',
    icon: <CircleAlert className="size-3" strokeWidth={2.5} />,
    label: 'Erreur',
  },
};

/** One step: its dot on the rail, what it did, its model, time and cost, and its log on demand. */
export function TimelineStep({ step, last = false }: { step: TimelineStepData; last?: boolean }) {
  const [open, setOpen] = useState(false);
  const dot = DOT[step.status];
  const hasMore = Boolean(step.input || step.output || step.log?.length);
  return (
    <li className="relative flex gap-3 pb-3.5 last:pb-0">
      {!last ? (
        <span
          aria-hidden
          className={cn(
            'absolute top-5 bottom-0 left-[9px] w-[2px] rounded-full',
            step.status === 'done' ? 'bg-success/35' : 'bg-border',
          )}
        />
      ) : null}
      <span
        className={cn(
          'relative z-[1] mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2',
          dot.className,
        )}
        title={dot.label}
      >
        {dot.icon}
      </span>
      <div
        className={cn(
          'min-w-0 flex-1 rounded-lg',
          step.status === 'running' && 'pp-shimmer -mx-1.5 -my-1 px-1.5 py-1',
        )}
      >
        <div className="flex items-baseline gap-2">
          <button
            type="button"
            disabled={!hasMore}
            onClick={() => setOpen((o) => !o)}
            aria-expanded={hasMore ? open : undefined}
            className={cn(
              'group/s inline-flex min-w-0 items-center gap-1 text-left text-[13px] font-semibold',
              step.status === 'pending' && 'text-muted-foreground',
              step.status === 'skipped' && 'text-secondary-foreground',
              hasMore && 'hover:text-agent-ink',
            )}
          >
            <span className="truncate">{step.label}</span>
            {hasMore ? (
              <ChevronDown
                aria-hidden
                className={cn(
                  'size-3.5 shrink-0 text-muted-foreground transition-transform',
                  open && 'rotate-180',
                )}
              />
            ) : null}
          </button>
          <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[11.5px] tabular-nums text-muted-foreground">
            {[
              step.model ? (
                <span
                  key="model"
                  className="rounded-md bg-muted px-1.5 py-px font-mono text-[10.5px] text-secondary-foreground"
                >
                  {step.model}
                </span>
              ) : null,
              step.replayed ? (
                <span
                  key="replayed"
                  className="rounded-md border border-info-line bg-info-soft px-1.5 py-px text-[10.5px] font-medium text-info-ink"
                  title="Réponse rejouée depuis son enregistrement : 0 $ ; la durée et le prix sont ceux de l’appel d’origine"
                >
                  rejoué
                </span>
              ) : null,
              step.replayed ? (
                <span key="time" title="Durée de l’appel d’origine">
                  {formatDuration(step.replayed.durationMs)}
                </span>
              ) : step.durationMs !== undefined ? (
                <span key="time">{formatDuration(step.durationMs)}</span>
              ) : null,
              step.replayed ? (
                <span key="cost" title="Prix de l’appel d’origine">
                  {formatUsd(step.replayed.costUsd)} d’origine
                </span>
              ) : step.costUsd !== undefined ? (
                <span key="cost">{formatUsd(step.costUsd)}</span>
              ) : null,
              step.at ? (
                <span key="at" className="font-mono text-[10.5px]">
                  {step.at}
                </span>
              ) : null,
            ]
              .filter((el) => el !== null)
              .flatMap((el, n) =>
                n === 0
                  ? [el]
                  : [
                      <span key={`sep-${el.key}`} aria-hidden className="text-ink-300">
                        ·
                      </span>,
                      el,
                    ],
              )}
          </span>
        </div>
        {step.detail ? (
          <div className="mt-0.5 text-[12.5px] leading-snug text-secondary-foreground">
            {step.detail}
          </div>
        ) : null}
        {open ? (
          <div className="mt-2 animate-enter space-y-2">
            {step.input || step.output ? (
              <div className="grid gap-1.5 text-[12px] sm:grid-cols-2">
                {step.input ? (
                  <div className="rounded-lg border border-border bg-muted/50 px-2.5 py-1.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                      Entrée
                    </div>
                    <div className="mt-0.5">{step.input}</div>
                  </div>
                ) : null}
                {step.output ? (
                  <div className="rounded-lg border border-agent-line bg-agent-soft/60 px-2.5 py-1.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-agent-ink">
                      Sortie
                    </div>
                    <div className="mt-0.5">{step.output}</div>
                  </div>
                ) : null}
              </div>
            ) : null}
            {step.log?.length ? (
              <pre className="pp-scroll max-h-40 overflow-auto rounded-lg bg-ink-950 px-3 py-2 font-mono text-[11px] leading-relaxed text-ink-200">
                {step.log.join('\n')}
              </pre>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

const RUN_EDGE: Record<TimelineRunData['status'], string> = {
  running: 'before:bg-agent',
  done: 'before:bg-success',
  skipped: 'before:bg-ink-300',
  warning: 'before:bg-warning',
};

/** An element that arrived and what the agents did with it, step by step. */
export function TimelineRun({ run, defaultOpen }: { run: TimelineRunData; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? run.status === 'running');
  return (
    <article
      className={cn(
        'relative animate-enter overflow-hidden rounded-2xl border bg-card shadow-xs before:absolute before:inset-y-0 before:left-0 before:w-[3px]',
        run.status === 'running' ? 'border-agent-line shadow-card' : 'border-border',
        RUN_EDGE[run.status],
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-ink-50/60 dark:hover:bg-white/[0.02]"
      >
        <span className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
          {run.at}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {run.channel ? <ChannelBadge id={run.channel} size="sm" /> : null}
            <span className="min-w-0 truncate text-[13.5px] font-semibold">{run.title}</span>
          </div>
          {run.meta ? (
            <div className="mt-1 text-[12px] text-muted-foreground">{run.meta}</div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {run.summary ? (
            <span className="hidden text-[11.5px] tabular-nums text-muted-foreground @md:inline sm:inline">
              {run.summary}
            </span>
          ) : null}
          <ChevronDown
            aria-hidden
            className={cn(
              'size-4 text-muted-foreground transition-transform',
              open && 'rotate-180',
            )}
          />
        </div>
      </button>
      {open ? (
        <ol className="border-t border-border/70 px-4 pt-3 pb-3.5">
          {run.steps.map((s, i) => (
            <TimelineStep key={s.id} step={s} last={i === run.steps.length - 1} />
          ))}
        </ol>
      ) : null}
    </article>
  );
}

/** The live feed: the newest element first. */
export function LiveTimeline({ runs, className }: { runs: TimelineRunData[]; className?: string }) {
  return (
    <div className={cn('space-y-2.5', className)}>
      {runs.map((r) => (
        <TimelineRun key={r.id} run={r} />
      ))}
    </div>
  );
}
