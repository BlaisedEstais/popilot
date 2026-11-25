/**
 * The feedback tool's small marks: where a feedback comes from (its channel badge, its color in
 * the charts), its score (stars or an NPS figure on its scale), its tone, a quiet select.
 */
import { Badge, ChannelBadge, type ChannelId, cn } from '@popilot/ui';
import {
  ChevronDown,
  Gauge,
  type LucideIcon,
  Megaphone,
  MessageSquareText,
  NotebookPen,
  Star,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import type { FeedbackSummary, Kind, Tone } from './api.ts';

/**
 * Each source: its channel (the badge's color is the feedback tool's), its label, and its color in
 * the overview's charts. NPS, forms and social posts share the tool's violet on their badges; a
 * chart that splits them needs four hues, taken from the « Cockpit » series without the agent's color
 * (the agent's): in-app keeps its channel's teal and NPS its violet.
 */
export const SOURCES: Record<
  Kind,
  {
    channel: ChannelId;
    label: string;
    plural: string;
    icon: LucideIcon;
    color: string;
    path: string;
  }
> = {
  comment: {
    channel: 'inapp',
    label: 'Commentaire in-app',
    plural: 'Commentaires in-app',
    icon: MessageSquareText,
    color: '#1baf7a',
    path: 'in-app',
  },
  nps: {
    channel: 'nps',
    label: 'NPS',
    plural: 'Réponses NPS',
    icon: Gauge,
    color: '#6250d6',
    path: 'nps',
  },
  form: {
    channel: 'form',
    label: 'Formulaire',
    plural: 'Formulaires',
    icon: NotebookPen,
    color: '#eda100',
    path: 'formulaires',
  },
  mention: {
    channel: 'social',
    label: 'Réseaux et avis',
    plural: 'Réseaux et avis',
    icon: Megaphone,
    color: '#2a78d6',
    path: 'reseaux',
  },
};

export function SourceBadge({ kind, size = 'sm' }: { kind: Kind; size?: 'sm' | 'md' }) {
  return <ChannelBadge id={SOURCES[kind].channel} size={size} label={SOURCES[kind].label} />;
}

const TONE_TEXT: Record<Tone, string> = {
  negative: 'text-danger-ink',
  neutral: 'text-warning-ink',
  positive: 'text-success-ink',
};

/** Stars out of five. */
export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`${value} sur 5`}
      className={cn('inline-flex items-center gap-px', className)}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          aria-hidden
          className={cn(
            'size-3.5',
            i <= value ? 'fill-[#eda100] text-[#eda100]' : 'fill-transparent text-ink-200',
          )}
          strokeWidth={1.75}
        />
      ))}
    </span>
  );
}

/** An NPS score on its scale: red for a detractor, amber for a passive, green for a promoter. */
export function NpsScore({
  value,
  size = 'sm',
  className,
}: {
  value: number;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const tone: Tone = value <= 6 ? 'negative' : value <= 8 ? 'neutral' : 'positive';
  const bg = {
    negative: 'bg-danger-soft border-danger-line',
    neutral: 'bg-warning-soft border-warning-line',
    positive: 'bg-success-soft border-success-line',
  }[tone];
  return (
    <span
      className={cn(
        'inline-flex items-baseline gap-0.5 rounded-md border font-display font-semibold tabular-nums',
        size === 'lg' ? 'px-2.5 py-1 text-[22px]' : 'px-1.5 py-px text-[13px]',
        bg,
        TONE_TEXT[tone],
        className,
      )}
      title={tone === 'negative' ? 'Détracteur' : tone === 'neutral' ? 'Passif' : 'Promoteur'}
    >
      {value}
      <span
        className={cn(
          'font-sans font-medium opacity-70',
          size === 'lg' ? 'text-[13px]' : 'text-[10.5px]',
        )}
      >
        /10
      </span>
    </span>
  );
}

/** The score of a feedback, whatever its scale. */
export function ScoreMark({ summary }: { summary: FeedbackSummary }) {
  if (!summary.score) return null;
  return summary.score.scale === 10 ? (
    <NpsScore value={summary.score.value} />
  ) : (
    <Stars value={summary.score.value} />
  );
}

export const TONE_LABELS: Record<Tone, string> = {
  negative: 'Négatif',
  neutral: 'Neutre',
  positive: 'Positif',
};

export function ToneBadge({ tone }: { tone: Tone }) {
  return (
    <Badge
      tone={tone === 'negative' ? 'danger' : tone === 'neutral' ? 'warning' : 'success'}
      size="sm"
    >
      {TONE_LABELS[tone]}
    </Badge>
  );
}

/** A native select in the design system's clothes. */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <span className={cn('relative inline-flex', className)}>
      <select
        className="h-7 w-full appearance-none rounded-full border border-border bg-card pr-7 pl-3 text-[12.5px] font-medium text-secondary-foreground shadow-xs outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-pilot-400/30"
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}

/** Who left a feedback, as a line: a name, else an e-mail, else a handle. */
export function authorName(s: FeedbackSummary): string {
  return s.author.name ?? s.author.email ?? s.author.handle ?? 'Anonyme';
}
