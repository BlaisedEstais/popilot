/** French words of the « Stories » page. */
import type { StoryStatus } from '@popilot/core/story.ts';

export const STATUS_LABELS: Record<StoryStatus, string> = {
  sketch: 'Esquisse',
  draft: 'Brouillon IA',
  reviewed: 'Relue par le PO',
  accepted: 'Validée par le PO',
};

export const SEVERITY_LABELS = {
  blocking: 'bloquant',
  major: 'important',
  minor: 'mineur',
} as const;

export const CRITERION_LABELS: Record<string, string> = {
  independent: 'indépendance',
  negotiable: 'négociabilité',
  valuable: 'valeur',
  estimable: 'estimation',
  small: 'taille',
  testable: 'testabilité',
  evidence: 'preuves',
  clarity: 'clarté',
  scope: 'périmètre',
  consistency: 'cohérence',
};

export const CHANNEL_LABELS = {
  email: 'mail',
  ticket: 'ticket',
  comment: 'commentaire',
  nps: 'NPS',
  sales_note: 'note commerciale',
} as const;

export const PLAN_LABELS = {
  free: 'Free',
  pro: 'Pro',
  business: 'Business',
  enterprise: 'Enterprise',
} as const;

export const STEP_NAMES = {
  write: 'Rédaction',
  critique: 'Relecture',
  revise: 'Révision',
  regenerate: 'Réécriture',
} as const;

/** What a run does at each step, said while it runs. */
export const STEP_HINTS = {
  write: 'Claude Opus rédige la story à partir des verbatims et des stories de référence.',
  critique: 'Une seconde passe relit le brouillon : INVEST, testabilité, fidélité aux verbatims.',
  revise: 'Le rédacteur corrige ce que la relecture et les contrôles ont trouvé.',
  checks: 'Le code vérifie la structure Gherkin, les ancres, les citations et les chiffres.',
  regenerate: 'Claude réécrit la section demandée.',
} as const;
