import { cva, type VariantProps } from 'class-variance-authority';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Ban,
  Check,
  CircleDashed,
  Clock,
  type LucideIcon,
  Navigation2,
  PenLine,
  Send,
  Sparkle,
} from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { type ChannelId, channel } from '../tools.ts';

/**
 * Badges: a short word on a soft tint. A status never relies on its color alone: each one has
 * its word, and the statuses that matter have their icon (dataviz rule, « status = icon + label »).
 */
export const badgeVariants = cva(
  'inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap border font-medium leading-none [&_svg]:size-3 [&_svg]:shrink-0',
  {
    variants: {
      tone: {
        neutral: 'border-border bg-muted text-secondary-foreground',
        outline: 'border-border bg-card text-secondary-foreground',
        agent: 'border-agent-line bg-agent-soft text-agent-ink',
        success: 'border-success-line bg-success-soft text-success-ink',
        warning: 'border-warning-line bg-warning-soft text-warning-ink',
        danger: 'border-danger-line bg-danger-soft text-danger-ink',
        info: 'border-info-line bg-info-soft text-info-ink',
        violet:
          'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/12 dark:text-violet-200',
        teal: 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/30 dark:bg-teal-400/12 dark:text-teal-200',
        ink: 'border-ink-900 bg-ink-900 text-white dark:border-white dark:bg-white dark:text-ink-900',
      },
      size: {
        sm: 'h-5 rounded-md px-1.5 text-[11px]',
        md: 'h-6 rounded-md px-2 text-xs',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md' },
  },
);

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {
  icon?: LucideIcon;
}

export function Badge({ className, tone, size, icon: Icon, children, ...props }: BadgeProps) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ tone, size }), className)} {...props}>
      {Icon ? <Icon aria-hidden /> : null}
      {children}
    </span>
  );
}

/** A small colored dot; `live` makes it breathe (something is running). */
export function Dot({
  className,
  live = false,
  tone = 'success',
}: {
  className?: string;
  live?: boolean;
  tone?: 'success' | 'agent' | 'warning' | 'danger' | 'neutral' | 'info';
}) {
  const color = {
    success: 'bg-success text-success',
    agent: 'bg-agent text-agent',
    warning: 'bg-warning text-warning',
    danger: 'bg-danger text-danger',
    neutral: 'bg-ink-400 text-ink-400',
    info: 'bg-info text-info',
  }[tone];
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block size-2 shrink-0 rounded-full',
        color,
        live && 'animate-live-dot',
        className,
      )}
    />
  );
}

/** The mark of what the agent did: « Proposé par l'agent », in cyan with the pilot's arrow. */
export function AgentBadge({
  children = 'Proposé par l’agent',
  size = 'md',
  className,
}: {
  children?: ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <Badge tone="agent" size={size} className={className}>
      <Navigation2 aria-hidden className="fill-current" />
      {children}
    </Badge>
  );
}

export type ItemStatus =
  | 'nouveau'
  | 'rattache'
  | 'a-valider'
  | 'valide'
  | 'brouillon'
  | 'envoye'
  | 'en-cours'
  | 'ignore';

const STATUS: Record<
  ItemStatus,
  { label: string; tone: NonNullable<BadgeProps['tone']>; icon: LucideIcon }
> = {
  nouveau: { label: 'Nouveau', tone: 'info', icon: Sparkle },
  rattache: { label: 'Rattaché', tone: 'violet', icon: ArrowRight },
  'a-valider': { label: 'À valider', tone: 'warning', icon: Clock },
  valide: { label: 'Validé', tone: 'success', icon: Check },
  brouillon: { label: 'Brouillon', tone: 'outline', icon: PenLine },
  envoye: { label: 'Envoyé', tone: 'teal', icon: Send },
  'en-cours': { label: 'En cours', tone: 'agent', icon: CircleDashed },
  ignore: { label: 'Ignoré', tone: 'neutral', icon: Ban },
};

/** The status of a feedback, a demand, a ticket or a draft, always the same word and color. */
export function StatusBadge({
  status,
  size,
  className,
}: {
  status: ItemStatus;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const s = STATUS[status];
  return (
    <Badge tone={s.tone} size={size} icon={s.icon} className={className}>
      {s.label}
    </Badge>
  );
}

export type Moscow = 'must' | 'should' | 'could' | 'wont';

const MOSCOW: Record<Moscow, { label: string; className: string }> = {
  must: { label: 'Must', className: 'border-info bg-info text-white' },
  should: { label: 'Should', className: 'border-info-line bg-info-soft text-info-ink' },
  could: { label: 'Could', className: 'border-border bg-card text-secondary-foreground' },
  wont: {
    label: 'Won’t',
    className: 'border-border bg-muted text-muted-foreground line-through decoration-1',
  },
};

/**
 * A MoSCoW priority, an ordinal scale in one hue (blue, never the agent's cyan): Must solid,
 * Should tinted, Could outlined, Won't struck.
 */
export function PriorityBadge({
  value,
  size,
  className,
  trend,
}: {
  value: Moscow;
  size?: 'sm' | 'md';
  className?: string;
  /** An arrow when the priority just moved. */
  trend?: 'up' | 'down';
}) {
  const p = MOSCOW[value];
  return (
    <span className={cn(badgeVariants({ size }), 'font-semibold', p.className, className)}>
      {p.label}
      {trend === 'up' ? <ArrowUp aria-label="en hausse" /> : null}
      {trend === 'down' ? <ArrowDown aria-label="en baisse" /> : null}
    </span>
  );
}

export type Plan = 'free' | 'pro' | 'business' | 'enterprise';

const PLAN: Record<Plan, { label: string; className: string }> = {
  free: { label: 'Free', className: 'border-border bg-card text-muted-foreground' },
  pro: { label: 'Pro', className: 'border-info-line bg-info-soft text-info-ink' },
  business: {
    label: 'Business',
    className:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/12 dark:text-violet-200',
  },
  enterprise: {
    label: 'Enterprise',
    className:
      'border-ink-900 bg-ink-900 text-white dark:border-white dark:bg-white dark:text-ink-900',
  },
};

/** A customer's plan, from Free (quiet) to Enterprise (ink). */
export function PlanBadge({
  plan,
  size = 'sm',
  className,
}: {
  plan: Plan;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const p = PLAN[plan];
  return <span className={cn(badgeVariants({ size }), p.className, className)}>{p.label}</span>;
}

/** Where a feedback came from, with its tool's color (the same as the browser tab's favicon). */
export function ChannelBadge({
  id,
  size = 'md',
  className,
  label,
}: {
  id: ChannelId;
  size?: 'sm' | 'md';
  className?: string;
  /** Replaces the channel's name (« Ticket #48262 »). */
  label?: ReactNode;
}) {
  const c = channel(id);
  const Icon = c.icon;
  return (
    <span
      className={cn(badgeVariants({ tone: 'outline', size }), 'gap-1.5 text-foreground', className)}
    >
      <span
        aria-hidden
        className="inline-flex size-3.5 items-center justify-center rounded-[4px]"
        style={{ backgroundColor: c.color }}
      >
        <Icon className="size-2.5! text-white" strokeWidth={2.5} />
      </span>
      {label ?? c.label}
    </span>
  );
}
