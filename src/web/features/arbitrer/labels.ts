/** French names, colours and small formats of the « Priorisation » page. */

import type { Channel } from '@popilot/core/common.ts';
import type {
  Criterion,
  InputOrigin,
  Moscow,
  PrioritizationView,
} from '@popilot/core/prioritization.ts';
import type { Team } from '@popilot/core/workspace.ts';
import { formatDate, formatDateTime } from '@/lib/format';

/** The team of the view, in the shape of the workspace (for the pure functions). */
export function teamOf(view: PrioritizationView): Team {
  return {
    velocityPointsPerSprint: view.team.velocityPointsPerSprint,
    sprintWeeks: view.team.sprintWeeks,
    cycle: {
      label: view.team.cycleLabel,
      sprints: view.team.sprints,
      capacityPoints: view.team.capacityPoints,
    },
  };
}

/** Where a value comes from, in words. */
export const ORIGIN_LABEL: Record<InputOrigin, string> = {
  computed: 'Calculé',
  model: 'Proposé par l’IA',
  po: 'Corrigé par le PO',
  backlog: 'Estimé par l’équipe',
  story: 'Estimé par la story',
  pending: 'À proposer',
};

/** Colour of each criterion (bars, dots): the chart tokens of the theme. */
export const CRITERION_COLOR: Record<Criterion, string> = {
  demand: 'var(--chart-1)',
  value: 'var(--chart-4)',
  alignment: 'var(--chart-2)',
  urgency: 'var(--chart-5)',
  ease: 'var(--chart-3)',
};

/** MoSCoW badges. */
export const MOSCOW_STYLE: Record<Moscow, string> = {
  must: 'bg-destructive/10 text-destructive border-destructive/20',
  should: 'bg-amber-500/10 text-amber-700 border-amber-500/20',
  could: 'bg-primary/10 text-primary border-primary/20',
  wont: 'bg-muted text-muted-foreground border-border',
};

/** MoSCoW colours for charts. */
export const MOSCOW_COLOR: Record<Moscow | 'none', string> = {
  must: 'oklch(0.577 0.245 27.325)',
  should: 'oklch(0.7 0.15 70)',
  could: 'var(--chart-1)',
  wont: 'oklch(0.7 0 0)',
  none: 'oklch(0.85 0 0)',
};

/** Channels. */
export const CHANNEL_LABEL: Record<Channel, string> = {
  email: 'Mail',
  ticket: 'Ticket',
  comment: 'Commentaire',
  nps: 'NPS',
  sales_note: 'Note commerciale',
};

/** Plans. */
export const PLAN_LABEL: Record<string, string> = {
  free: 'Free',
  pro: 'Pro',
  business: 'Business',
  enterprise: 'Enterprise',
};

const euroFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const kFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** « 332 736 € ». */
export function eur(amount: number): string {
  return `${euroFormat.format(amount)} €`;
}

/** « 333 k€ », for the narrow columns (the exact amount goes in the tooltip). */
export function keur(amount: number): string {
  if (amount === 0) return '0 €';
  if (amount < 1000) return `${euroFormat.format(amount)} €`;
  return `${kFormat.format(amount / 1000)} k€`;
}

/** « 27 nov., 10:02 » (the one date format of the app). */
export function shortDateTime(iso: string): string {
  return formatDateTime(iso);
}

/** « 20 nov. ». */
export function shortDay(iso: string): string {
  return formatDate(iso);
}

/** Score of the weighted framework on 100. */
export function on100(score: number | null): string {
  return score === null ? '—' : String(Math.round(score * 100));
}
