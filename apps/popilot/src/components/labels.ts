/**
 * The French words of the contract's enums, one place for every screen.
 */
import type {
  DraftMode,
  Group,
  Horizon,
  Priority,
  Request,
  ReviewTone,
  SourceRef,
  TicketSummary,
} from '@popilot/popilot-api';
import { claudeCodeEur } from '@popilot/popilot-api';
import {
  formatEur,
  formatEurShort,
  formatTime,
  formatUsd,
  formatWeekday,
  plural,
} from '@popilot/ui';

export const GROUP_KIND: Record<Group['kind'], string> = {
  bug: 'Bug',
  feature: 'Fonction',
  improvement: 'Amélioration',
  to_clarify: 'À préciser',
};

export const TICKET_TYPE: Record<TicketSummary['type'], string> = {
  feature: 'Fonction',
  bug: 'Bug',
  improvement: 'Amélioration',
  tech_debt: 'Dette technique',
};

export const TICKET_STATUS: Record<TicketSummary['status'], string> = {
  idea: 'Idée',
  ready: 'Prêt',
  in_progress: 'En cours',
  done: 'Livré',
  merged: 'Fusionné',
  dropped: 'Abandonné',
};

export const HORIZON: Record<Horizon, string> = {
  short: 'Court terme',
  medium: 'Moyen terme',
  long: 'Long terme',
};

export const HORIZON_PERIOD: Record<Horizon, string> = {
  short: 'cycle d’hiver',
  medium: 'T1 2027',
  long: 'à partir du T2',
};

export const PRIORITY: Record<Priority, string> = {
  4: '4 💣 Bloquant',
  3: '3 🔥 Urgent',
  2: '2 ✢ Important',
  1: '1 — Pour plus tard',
};

export const PRIORITY_TONE: Record<Priority, 'danger' | 'warning' | 'info' | 'neutral'> = {
  4: 'danger',
  3: 'warning',
  2: 'info',
  1: 'neutral',
};

export const URGENCY: Record<Request['urgency'], string> = {
  low: 'Faible',
  medium: 'Moyenne',
  high: 'Haute',
  critical: 'Critique',
};

export const FEEDBACK_TYPE: Record<Request['type'], string> = {
  bug: 'Bug',
  feature_request: 'Fonction demandée',
  improvement: 'Amélioration',
  question: 'Question',
  praise: 'Éloge',
  complaint: 'Plainte',
  noise: 'Bruit',
};

export const SIGNAL: Record<Request['signals'][number], string> = {
  churn_risk: 'Risque de départ',
  sales_blocker: 'Bloque une vente',
  quantified: 'Chiffré',
  injection: 'Consigne cachée',
};

export const AREA: Record<Group['area'], string> = {
  kanban: 'Kanban',
  gantt: 'Gantt',
  'projets-taches': 'Projets et tâches',
  temps: 'Temps',
  charge: 'Charge',
  // The typology the model is given (`AREAS` of the orchestration's prompts) and the product's
  // documentation: CSV and MS Project exports are integrations (seconde revue, n10).
  rapports: 'Rapports et partage',
  integrations: 'Intégrations, imports et exports',
  mobile: 'Mobile',
  notifications: 'Notifications',
  'admin-securite': 'Admin et sécurité',
  facturation: 'Facturation',
  api: 'API',
  plateforme: 'Plateforme',
};

export const TREND: Record<Group['trend'], string> = {
  emerging: 'Émergent',
  rising: 'En hausse',
  stable: 'Stable',
  falling: 'En baisse',
};

export const DRAFT_MODE: Record<DraftMode, string> = {
  colleague: 'Au collègue',
  am: 'À l’AM',
  support: 'Au support',
  customer: 'Réponse directe',
  question: 'Question ouverte',
  public: 'Réponse publique',
};

/** The stripe and the badge of a review category. */
export const TONE_STRIPE: Record<ReviewTone, string> = {
  rose: 'before:bg-rose-500',
  violet: 'before:bg-violet-500',
  teal: 'before:bg-teal-500',
  amber: 'before:bg-amber-500',
  sky: 'before:bg-sky-500',
  orange: 'before:bg-orange-500',
  slate: 'before:bg-slate-400',
};

export const TONE_BADGE: Record<ReviewTone, string> = {
  rose: 'border-rose-200 bg-rose-50 text-rose-700',
  violet: 'border-violet-200 bg-violet-50 text-violet-700',
  teal: 'border-teal-200 bg-teal-50 text-teal-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  sky: 'border-sky-200 bg-sky-50 text-sky-700',
  orange: 'border-orange-200 bg-orange-50 text-orange-700',
  slate: 'border-slate-200 bg-slate-50 text-slate-700',
};

/** « 14:32 » for today, « ven. 20 nov., 14:32 » before. */
export function when(iso: string, today: string): string {
  if (iso.startsWith(today)) return formatTime(iso);
  return `${formatWeekday(iso).replace(/ \d{4}$/, '')}, ${formatTime(iso)}`;
}

/**
 * Euros, short where it reads well: « 117 k€ », « 5,2 M€ », but a small account keeps its amount,
 * « 1 560 € » (seconde revue, n4: 1 560 € and 1 920 € both showed « 2 k€ »).
 */
export function eurShort(n: number): string {
  return Math.abs(n) < 10_000 ? formatEur(n) : formatEurShort(n);
}

/**
 * The cost of building a ticket or a version (Blaise, 25/11): in euros via Claude Code (the plan's
 * rate, `claudeCodeEur` of `@popilot/popilot-api`), with the API-equivalent dollars of the estimate.
 * « 0,94 € » and « 43,50 $ »: cents kept, a version costs less than a euro on the plan.
 */
export function claudeCost(usd: number): { eur: string; usd: string } {
  const eur = new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(claudeCodeEur(usd));
  return { eur, usd: formatUsd(usd) };
}

/**
 * The estimates the Worker writes in its texts (« environ 4,50 $ avec Claude Code »: a created
 * ticket, a version's « après »), shown with both numbers at display time: « environ 0,10 € via
 * Claude Code (4,50 $ via l’API Claude) ». The text itself (and what the prompts receive) is
 * unchanged.
 */
export function withClaudeEur(text: string): string {
  const usdOf = (amount: string) =>
    Number(amount.replace(/[\u202f\u00a0 ]/g, '').replace(',', '.'));
  return text
    .replace(
      /environ ((?:\d[\d\u202f\u00a0 ]*)?\d(?:,\d+)?)[ \u00a0]\$ avec Claude Code/g,
      (whole, amount: string) => {
        const usd = usdOf(amount);
        return Number.isFinite(usd) ? `environ ${claudeCostLine(usd)}` : whole;
      },
    )
    .replace(
      // The estimate of a story (« Coût Claude estimé : 13,50 $ »).
      /(Coût Claude estimé[ \u00a0\u202f]*:[ \u00a0\u202f]*)((?:\d[\d\u202f\u00a0 ]*)?\d(?:,\d+)?)[ \u00a0]\$/g,
      (whole, head: string, amount: string) => {
        const usd = usdOf(amount);
        return Number.isFinite(usd) ? `${head}${claudeCostLine(usd)}` : whole;
      },
    );
}

/** « 0,94 € via Claude Code (43,50 $ via l’API Claude) ». */
export function claudeCostLine(usd: number): string {
  const c = claudeCost(usd);
  return `${c.eur} via Claude Code (${c.usd} via l’API Claude)`;
}

/** « 117 k€ » for an account, « 196 k€ potentiels » for a prospect, « 1 560 € » for a small one. */
export function arrLabel(arrEur: number, prospect: boolean): string {
  return prospect ? `${eurShort(arrEur)} potentiels` : eurShort(arrEur);
}

/**
 * A source as the PO reads it: « Ticket #48279 » keeps its number (the support's own), but a mail,
 * a comment or a form loses the internal id the label may carry (« Mail mail-201 » → « Mail »).
 */
export function sourceLabel(source: SourceRef): string {
  if (source.kind === 'ticket') return source.label;
  const suffix = ` ${source.id}`;
  return source.label.endsWith(suffix) ? source.label.slice(0, -suffix.length) : source.label;
}

/**
 * The old wording of a missing recording (« passez en Hybride (Réglages) ») points to a setting
 * that no longer exists: Réglages offers an access code. Said right, whatever layer wrote it.
 */
export function accessWording(text: string): string {
  return text.replace(
    /passez en (?:mode )?Hybride(?: \(Réglages\))?/gi,
    'saisissez le code d’accès (Réglages)',
  );
}

/** Who a group or a ticket concerns: customers (their ARR) and prospects (their potential) apart. */
export interface Reach {
  accountCount: number;
  arrEur: number;
  prospectCount: number;
  prospectArrEur: number;
}

/**
 * One definition everywhere (revue du 24/11, 🔥 4): « 2 clients · 174 k€ + 3 prospects · 333 k€
 * potentiels ». The ARR of the customers is « l’ARR concerné »; a prospect's is only potential.
 */
export function reachLabel(r: Reach): string {
  const parts: string[] = [];
  if (r.accountCount) parts.push(`${plural(r.accountCount, 'client')} · ${eurShort(r.arrEur)}`);
  if (r.prospectCount) parts.push(prospectsLabel(r));
  return parts.join(' + ') || 'aucun compte';
}

/** « 3 prospects · 333 k€ potentiels ». */
export function prospectsLabel(r: Pick<Reach, 'prospectCount' | 'prospectArrEur'>): string {
  return `${plural(r.prospectCount, 'prospect')} · ${eurShort(r.prospectArrEur)} potentiels`;
}

/**
 * A model's name for a reader: `claude-haiku-5-5` → « Claude Haiku 5.5 », `claude-opus` → « Claude
 * Opus » (seconde revue du 25/11, m3: the ids showed as they are in LLMOps and Coûts); else as it is.
 */
export function modelName(id: string): string {
  const m = /^claude-([a-z]+)(?:-(\d+)(?:-(\d{1,2}))?)?(?:-\d{8})?$/.exec(id);
  if (!m) return id;
  const [, family = '', major, minor] = m;
  const name = `Claude ${family.charAt(0).toUpperCase()}${family.slice(1)}`;
  return major ? `${name} ${minor === undefined ? major : `${major}.${minor}`}` : name;
}

/**
 * The tasks of the model, in French (the ledger keeps their technical name): POpilot's (V2), then
 * the V1's that its copilot and its scores still use (seconde revue du 25/11, m3: « write_draft »).
 */
export const TASK_LABEL: Record<string, string> = {
  read_arrival: 'Lecture d’une arrivée',
  link_requests: 'Rattachement à un groupe',
  write_ticket: 'Ticket créé',
  update_ticket: 'Mise à jour d’un ticket',
  reprioritize: 'Repriorisation',
  write_ticket_story: 'User story d’un ticket',
  write_draft: 'Brouillon de réponse',
  generate_arrivals: 'Arrivées générées',
  analyze_feedback: 'Analyse d’un retour (V1)',
  consolidate_needs: 'Regroupement en besoins (V1)',
  score_item: 'Score d’un élément (V1)',
  write_story: 'Rédaction d’une story (V1)',
  critique_story: 'Relecture d’une story (V1)',
  eval_formaliser: 'Évals des stories (V1)',
  daily_brief: 'Brief du jour (V1)',
  copilot: 'Copilote',
  healthcheck: 'Vérification de la clé',
};

/** A task of the model in words, or its id when unknown (« write_draft » → « Brouillon de réponse »). */
export function taskName(id: string): string {
  return TASK_LABEL[id] ?? id.replaceAll('_', ' ');
}

/** « 1 pt », « 0,5 pt », « 13 pts », « 38,4 pts » (seconde revue, m1: « 1 pts »). */
export function pts(n: number): string {
  return `${n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${n >= 2 ? 'pts' : 'pt'}`;
}

/** « 0 compte », « 1 compte », « 12 comptes ». */
export function accounts(n: number): string {
  return `${n.toLocaleString('fr-FR')} ${n >= 2 ? 'comptes' : 'compte'}`;
}
