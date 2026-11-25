/**
 * The model of each task. One place to change it: the evals compare models by overriding it
 * (`runTask({ model })`), and the choice that wins is written here with its reason.
 * Defaults of 18/11/2026: Claude Haiku 5.5 for the unit analysis (one call per feedback, fast and
 * cheap; confirmed against Sonnet and Opus by the evals of 20/11/2026), Claude Opus 5.5 for
 * everything that synthesizes or writes (quality first, Blaise's rule); the OpenAI backup only
 * answers after a 402 (Anthropic credits spent).
 */

/** Tasks the app asks a model for. */
export const TASK_NAMES = [
  'analyze_feedback',
  'consolidate_needs',
  'score_item',
  'write_story',
  'critique_story',
  'eval_formaliser',
  'daily_brief',
  'copilot',
  'healthcheck',
  // V2, POpilot's orchestration (23/11/2026): one arrival read, its requests linked to a group,
  // a ticket written or updated, the ranking moved, a draft of reply written, free arrivals.
  'read_arrival',
  'link_requests',
  'write_ticket',
  'update_ticket',
  'reprioritize',
  'write_draft',
  'generate_arrivals',
  // Vague 3 (24/11/2026): the user story of a ticket that enters the cycle without one.
  'write_ticket_story',
] as const;
export type TaskName = (typeof TASK_NAMES)[number];

/** Reasoning effort (mapped to Anthropic's `effort` and OpenAI's `reasoning.effort`). */
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

/** Settings of one task. */
export interface TaskConfig {
  /** What the task does. */
  description: string;
  /** Anthropic model (default provider). */
  model: string;
  /** OpenAI model of the backup, used only after an Anthropic 402. */
  backupModel: string;
  /** Reasoning effort. */
  effort: Effort;
  /** Ceiling of the answer, in tokens (reasoning included). */
  maxOutputTokens: number;
  /** Time limit of one attempt, in milliseconds (non-streamed calls). */
  timeoutMs: number;
  /** Server-side fallback on a refusal (`fallbacks: "default"`, Opus 5.5 and Sonnet 5.5 only). */
  refusalFallbacks: boolean;
}

/** Anthropic models of the project. */
export const MODELS = {
  fast: 'claude-haiku-5-5',
  balanced: 'claude-sonnet-5-5',
  strong: 'claude-opus-5-5',
} as const;

/** OpenAI models of the backup, by tier (prices in `prices.ts`). */
export const BACKUP_MODELS = {
  fast: 'gpt-6-luna',
  strong: 'gpt-6.2-sol',
} as const;

const fast = {
  model: MODELS.fast,
  backupModel: BACKUP_MODELS.fast,
  refusalFallbacks: false,
} as const;
const strong = {
  model: MODELS.strong,
  backupModel: BACKUP_MODELS.strong,
  refusalFallbacks: true,
} as const;

/** The settings of every task. */
export const TASKS: Record<TaskName, TaskConfig> = {
  // Haiku at effort `low`, measured on 20/11/2026 against Sonnet 5.5 and Opus 5.5 (`pnpm eval
  // comprendre`: 40 hard feedbacks of the dev half, then once on the 79 of the test half, prompt
  // analyse-v3; journal of the quality pass of « Comprendre »): no difference beyond the noise on
  // type, urgency, requests or business signals. Opus reads the type slightly better, splits the
  // requests more, and leaves the vague remark of nps-0214 without a request (assertion A7);
  // Sonnet is better on nothing; effort `medium` brings nothing. Opus costs 23 times more per
  // analysis (0.0086 $ against 0.00038 $).
  analyze_feedback: {
    ...fast,
    description:
      'Analyse unitaire d’un feedback (type, sentiment, urgence, zones, demandes et citations).',
    effort: 'low',
    maxOutputTokens: 4_000,
    timeoutMs: 60_000,
  },
  consolidate_needs: {
    ...strong,
    description: 'Regroupement des demandes en besoins et rattachement au backlog.',
    effort: 'medium',
    maxOutputTokens: 16_000,
    timeoutMs: 180_000,
  },
  score_item: {
    ...strong,
    description: 'Impact RICE, MoSCoW et alignement aux objectifs proposés avec justification.',
    effort: 'medium',
    maxOutputTokens: 8_000,
    timeoutMs: 120_000,
  },
  write_story: {
    ...strong,
    description: 'Rédaction d’une user story (Gherkin, estimation par ancres, découpage).',
    effort: 'medium',
    maxOutputTokens: 16_000,
    timeoutMs: 180_000,
  },
  critique_story: {
    ...strong,
    description: 'Critique d’une story (INVEST, testabilité, ambiguïtés) avant révision.',
    effort: 'low',
    maxOutputTokens: 8_000,
    timeoutMs: 120_000,
  },
  // Evals of the « Formaliser » block only: a judge of another model than the writer (Sonnet),
  // and the « generic prompt » baseline (Opus, given by `runTask({ model })`).
  eval_formaliser: {
    model: MODELS.balanced,
    backupModel: BACKUP_MODELS.strong,
    refusalFallbacks: true,
    description: 'Évals du bloc Formaliser : juge (Sonnet) et rédaction par un prompt générique.',
    effort: 'low',
    maxOutputTokens: 12_000,
    timeoutMs: 180_000,
  },
  // Effort `low`, measured on 19/11/2026 (`pnpm eval brief`, three states, journal of the brief):
  // the same expected points as `medium`, no figure outside the facts, no repair, for 0,072 $
  // instead of 0,092 $ a brief and 12 s instead of 20 s.
  daily_brief: {
    ...strong,
    description: 'Rédaction du brief du jour à partir des faits calculés.',
    effort: 'low',
    maxOutputTokens: 8_000,
    timeoutMs: 120_000,
  },
  copilot: {
    ...strong,
    description: 'Copilote conversationnel (outils, réponses sourcées).',
    effort: 'medium',
    maxOutputTokens: 16_000,
    timeoutMs: 180_000,
  },
  healthcheck: {
    ...fast,
    description: 'Appel minuscule pour vérifier la clé et le ledger (`pnpm ai:ping`).',
    effort: 'low',
    maxOutputTokens: 1_000,
    timeoutMs: 30_000,
  },
  // ---- V2, orchestration of POpilot (chantier « orchestration », 23 and 24/11/2026). Each model is
  // measured on the live scenarios against their ground truth (`node scripts/v2/orchestration-eval.ts`,
  // reports `evals/rapports/2026-11-23-orchestration-*.md`, journal of the chantier § Qualité). The
  // consolidation (tickets, reprioritization, drafts) stays on Opus: Sonnet scored the same on S1 and
  // S2 for half the price, but the measures check rules, not writing, and what customers and the
  // team read gets the best model (Blaise's rule).
  read_arrival: {
    ...fast,
    description:
      'Lecture d’un élément arrivé dans un outil : une ou des demandes (mot pour mot), bruit, consigne cachée.',
    effort: 'low',
    maxOutputTokens: 4_000,
    timeoutMs: 60_000,
  },
  // Haiku for the reading and the link, measured on 24/11/2026 against Sonnet 5.5 and Opus 5.5 on
  // the 25 arrivals of S1, S2 and S3 (`node scripts/v2/orchestration-eval.ts`, reports
  // `evals/rapports/2026-11-23-orchestration-lecture-*.md`): after the prompt lecture-v2, Haiku
  // finds 22 requests out of 22, none too many, every noise and every hidden instruction, the right
  // group 22 times out of 22, like Opus; Opus costs about 30 times more (0,031 $ an arrival against
  // 0,0005 $).
  link_requests: {
    ...fast,
    description:
      'Rattachement des demandes d’un élément à un groupe existant ou nouveau, typologie.',
    effort: 'low',
    maxOutputTokens: 4_000,
    timeoutMs: 90_000,
  },
  write_ticket: {
    ...strong,
    description:
      'Rédaction d’un ticket créé par POpilot : user story, critères, découpage V1/V2, priorité, horizon, justification.',
    effort: 'low',
    maxOutputTokens: 10_000,
    timeoutMs: 150_000,
  },
  write_ticket_story: {
    ...strong,
    description:
      'User story et critères d’un ticket qui entre dans le cycle sans story (proposée dans « À valider »).',
    effort: 'low',
    maxOutputTokens: 6_000,
    timeoutMs: 120_000,
  },
  update_ticket: {
    ...strong,
    description: 'Mise à jour d’un ticket par de nouvelles demandes : fait nouveau, justification.',
    effort: 'low',
    maxOutputTokens: 4_000,
    timeoutMs: 90_000,
  },
  reprioritize: {
    ...strong,
    description:
      'Repriorisation des tickets touchés, avec la règle d’équilibre et la capacité du cycle.',
    effort: 'medium',
    maxOutputTokens: 6_000,
    timeoutMs: 150_000,
  },
  write_draft: {
    ...strong,
    description: 'Brouillon de réponse routé (client, AM, collègue, question ouverte).',
    effort: 'low',
    maxOutputTokens: 3_000,
    timeoutMs: 90_000,
  },
  generate_arrivals: {
    ...fast,
    description: 'Génération libre d’arrivées pour un test en direct (non déterministe).',
    effort: 'low',
    maxOutputTokens: 6_000,
    timeoutMs: 90_000,
  },
};

/** Retries on a 429, a 5xx, a timeout or a network error. */
export const RETRY = {
  /** Attempts per provider, the first one included. */
  maxAttempts: 3,
  /** First wait, in milliseconds (doubled at each attempt, with jitter). */
  baseDelayMs: 2_000,
  /** Longest wait, in milliseconds (a longer `retry-after` gives up instead). */
  maxDelayMs: 30_000,
} as const;

/** Anthropic is put on pause this long after a 402, then tried again. */
export const ANTHROPIC_PAUSE_MS = 6 * 60 * 60 * 1000;
