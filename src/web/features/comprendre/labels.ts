/** French words and colours of the « Comprendre » screens (channels, types, urgencies…). */

import type { Channel, FeedbackType, PlanId, Signal, Urgency } from '@popilot/core/common.ts';
import type { NeedStatus, Trend } from '@popilot/core/need.ts';
import { formatDate, formatDateTime } from '@/lib/format';

export const CHANNEL_LABEL: Record<Channel, string> = {
  email: 'Mail',
  ticket: 'Ticket',
  comment: 'Commentaire',
  nps: 'NPS',
  sales_note: 'Note commerciale',
};

export const TYPE_LABEL: Record<FeedbackType, string> = {
  bug: 'Bug',
  feature_request: 'Demande',
  improvement: 'Amélioration',
  question: 'Question',
  praise: 'Éloge',
  complaint: 'Plainte',
  noise: 'Bruit',
};

/** Classes of the type badge (one accent colour, greys, red only for what hurts). */
export const TYPE_CLASS: Record<FeedbackType, string> = {
  bug: 'border-red-200 bg-red-50 text-red-800',
  feature_request: 'border-blue-200 bg-blue-50 text-blue-800',
  improvement: 'border-sky-200 bg-sky-50 text-sky-800',
  question: 'border-violet-200 bg-violet-50 text-violet-800',
  praise: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  complaint: 'border-amber-200 bg-amber-50 text-amber-800',
  noise: 'border-border bg-muted text-muted-foreground',
};

export const URGENCY_LABEL: Record<Urgency, string> = {
  low: 'Faible',
  medium: 'Moyenne',
  high: 'Haute',
  critical: 'Critique',
};

export const URGENCY_CLASS: Record<Urgency, string> = {
  low: 'text-muted-foreground',
  medium: 'text-foreground',
  high: 'text-amber-700 font-medium',
  critical: 'text-red-700 font-semibold',
};

export const SIGNAL_LABEL: Record<Signal, string> = {
  churn_risk: 'Risque de départ',
  sales_blocker: 'Bloque une vente',
  quantified: 'Chiffré',
  injection: 'Consigne ignorée',
};

export const SENTIMENT_LABEL: Record<string, string> = {
  '-2': 'Furieux',
  '-1': 'Mécontent',
  '0': 'Neutre',
  '1': 'Satisfait',
  '2': 'Enthousiaste',
};

export const SENTIMENT_CLASS: Record<string, string> = {
  '-2': 'text-red-700',
  '-1': 'text-amber-700',
  '0': 'text-muted-foreground',
  '1': 'text-emerald-700',
  '2': 'text-emerald-700',
};

export const PLAN_LABEL: Record<PlanId, string> = {
  free: 'Free',
  pro: 'Pro',
  business: 'Business',
  enterprise: 'Enterprise',
};

export const TREND_LABEL: Record<Trend, string> = {
  emerging: 'Émergent',
  stable: 'Stable',
  declining: 'En baisse',
};

export const STATUS_LABEL: Record<NeedStatus, string> = {
  proposed: 'Proposé',
  accepted: 'Accepté',
  merged: 'Fusionné',
  rejected: 'Rejeté',
};

/** « 1 feedback », « 3 feedbacks ». */
export function plural(n: number, word: string, pluralWord = `${word}s`): string {
  return `${n.toLocaleString('fr-FR')} ${n >= 2 ? pluralWord : word}`;
}

const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

/** « 332 736 € ». */
export function formatEur(n: number): string {
  return euros.format(n);
}

/** « 299 k€ » for big amounts, euros below. */
export function formatEurShort(n: number): string {
  if (n >= 10_000) return `${Math.round(n / 1000).toLocaleString('fr-FR')} k€`;
  return euros.format(n);
}

/** « 24 nov., 22:47 » (Paris time, as the company reads it: the one date format of the app). */
export function formatReceived(iso: string): string {
  return formatDateTime(iso);
}

/** « 24 nov. ». */
export function formatDay(iso: string): string {
  return formatDate(iso);
}
