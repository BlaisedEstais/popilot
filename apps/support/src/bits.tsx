/**
 * The help desk's small marks: a ticket's status (each its word, its color and its icon), its
 * priority, the channel it came by, the customer's satisfaction, and a quiet select.
 */
import { Badge, type BadgeProps, cn } from '@popilot/ui';
import {
  ChevronDown,
  CircleCheck,
  CircleDot,
  CirclePause,
  Clock3,
  Flame,
  Globe,
  Lock,
  type LucideIcon,
  Mail,
  MessageCircle,
  Phone,
  Sparkle,
  ThumbsDown,
  ThumbsUp,
  TriangleAlert,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import type { SupportTicket, TicketPriority, TicketStatus } from './api.ts';

export const STATUS: Record<
  TicketStatus,
  { label: string; tone: NonNullable<BadgeProps['tone']>; icon: LucideIcon; dot: string }
> = {
  new: { label: 'Nouveau', tone: 'warning', icon: Sparkle, dot: 'bg-warning' },
  open: { label: 'Ouvert', tone: 'danger', icon: CircleDot, dot: 'bg-danger' },
  pending: { label: 'En attente', tone: 'info', icon: Clock3, dot: 'bg-info' },
  hold: { label: 'En pause', tone: 'ink', icon: CirclePause, dot: 'bg-ink-800' },
  solved: { label: 'Résolu', tone: 'neutral', icon: CircleCheck, dot: 'bg-ink-300' },
  closed: { label: 'Clos', tone: 'outline', icon: Lock, dot: 'bg-ink-200' },
};

export function StatusPill({
  status,
  size = 'sm',
  className,
}: {
  status: TicketStatus;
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

export const PRIORITY: Record<TicketPriority, { label: string; short: string }> = {
  urgent: { label: 'Urgente', short: 'Urgente' },
  high: { label: 'Haute', short: 'Haute' },
  normal: { label: 'Normale', short: 'Normale' },
  low: { label: 'Basse', short: 'Basse' },
};

export function PriorityPill({
  priority,
  className,
}: {
  priority: TicketPriority;
  className?: string;
}) {
  if (priority === 'urgent')
    return (
      <Badge tone="danger" size="sm" icon={Flame} className={cn('font-semibold', className)}>
        Urgente
      </Badge>
    );
  if (priority === 'high')
    return (
      <Badge tone="warning" size="sm" icon={TriangleAlert} className={className}>
        Haute
      </Badge>
    );
  return (
    <span className={cn('text-[12px] text-muted-foreground', className)}>
      {PRIORITY[priority].label}
    </span>
  );
}

export const VIA: Record<SupportTicket['via'], { label: string; icon: LucideIcon }> = {
  web: { label: 'Formulaire web', icon: Globe },
  email: { label: 'E-mail', icon: Mail },
  chat: { label: 'Chat', icon: MessageCircle },
  phone: { label: 'Téléphone', icon: Phone },
};

export function ViaIcon({ via, className }: { via: SupportTicket['via']; className?: string }) {
  const Icon = VIA[via].icon;
  return (
    <Icon aria-label={VIA[via].label} className={cn('size-3.5 text-muted-foreground', className)} />
  );
}

export function SatisfactionBadge({ rating }: { rating: 'good' | 'bad' }) {
  return rating === 'good' ? (
    <Badge tone="success" size="sm" icon={ThumbsUp}>
      Satisfait
    </Badge>
  ) : (
    <Badge tone="danger" size="sm" icon={ThumbsDown}>
      Insatisfait
    </Badge>
  );
}

/** A native select in the design system's clothes (keyboard and screen readers for free). */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <span className={cn('relative inline-flex w-full', className)}>
      <select
        className="h-8 w-full appearance-none rounded-lg border border-border bg-card pr-7 pl-2.5 text-[13px] text-foreground shadow-xs outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-pilot-400/30 disabled:opacity-50"
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}

/** The first name of a person (« Bonjour Pauline »). */
export function firstName(name: string | null | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? '';
}
