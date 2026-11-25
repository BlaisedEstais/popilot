/**
 * `analyze_feedback` (Claude Haiku 5.5): the unit analysis of one feedback, then the checks of
 * the code. The model sees the masked text only, inside an untrusted-data tag. The code then:
 * - keeps a quote only if it is found in the text (exact span; see `locateQuote`), and only if
 *   the span does not cut a masking token; one repair round is asked for the quotes not found,
 *   then those still not found are dropped into `rejectedQuotes` (never shown as verbatims);
 * - adds the injection signal when its own patterns find one (`detectInjection`), and records
 *   who saw it (model, code or both);
 * - numbers the requests (`FB-0042:r1`).
 * Pure apart from the model call; idempotence and incrementality are handled by the caller.
 */

import type { AiCallMeta } from '@popilot/core/api.ts';
import type { Channel } from '@popilot/core/common.ts';
import {
  type ExtractedRequest,
  type Feedback,
  type FeedbackAnalysis,
  FeedbackAnalysisDraftSchema,
  type InjectionDetector,
  locateQuote,
  requestIdOf,
} from '@popilot/core/feedback.ts';
import { parisDayOf } from '@popilot/core/needs/dates.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { detectInjection } from '@popilot/ingest/injection.ts';
import { z } from 'zod';
import type { AiClient } from '../../client.ts';
import type { Effort } from '../../config.ts';
import { untrusted } from '../../prompt.ts';
import { ANALYSIS_PROMPT_VERSION, analysisInstructions } from './prompts.ts';

/** French name of each channel, as the model reads it. */
export const CHANNEL_NAMES: Record<Channel, string> = {
  email: 'mail',
  ticket: 'ticket de support',
  comment: 'commentaire dans l’appli',
  nps: 'réponse à l’enquête NPS',
  sales_note: 'note commerciale (CRM)',
};

/** The schema given to the model: the draft, with the areas restricted to the workspace's. */
export function analysisSchema(workspace: Workspace) {
  const areaIds = workspace.product.areas.map((a) => a.id) as [string, ...string[]];
  return FeedbackAnalysisDraftSchema.extend({
    areas: z
      .array(z.enum(areaIds))
      .describe('Zones produit concernées, uniquement parmi les identifiants fournis.'),
  });
}

/** What the model is told about the feedback besides its text (no personal data). */
function contextLines(feedback: Feedback, workspace: Workspace): string[] {
  const lines = [
    `Canal : ${CHANNEL_NAMES[feedback.channel]}.`,
    `Reçu le ${parisDayOf(feedback.receivedAt)}.`,
  ];
  switch (feedback.channel) {
    case 'email':
      if (feedback.meta.autoSubmitted)
        lines.push(
          `En-tête Auto-Submitted : ${feedback.meta.autoSubmitted} (message automatique).`,
        );
      if (feedback.author.role === 'internal')
        lines.push(
          `Mail interne : un collègue de ${workspace.company.name} transfère le message d’un client.`,
        );
      if (feedback.meta.isReply && feedback.quotedText)
        lines.push('Réponse à un message précédent : l’historique cité a été retiré.');
      break;
    case 'ticket':
      lines.push(`Ouvert par : ${feedback.meta.via}.`);
      if (feedback.meta.tags.length > 0)
        lines.push(`Étiquettes : ${feedback.meta.tags.join(', ')}.`);
      break;
    case 'comment':
      if (feedback.meta.page) lines.push(`Page de l’appli : ${feedback.meta.page}.`);
      if (feedback.meta.rating !== null) lines.push(`Note donnée : ${feedback.meta.rating} sur 5.`);
      break;
    case 'nps':
      lines.push(`Note NPS : ${feedback.meta.score} sur 10.`);
      break;
    case 'sales_note':
      lines.push(
        `Écrite par : ${feedback.meta.authorRole === 'csm' ? 'un chargé de clientèle (CSM)' : 'un commercial'} de ${workspace.company.name}.`,
      );
      break;
  }
  return lines;
}

/** The user turn: the context, then the masked text as untrusted data. */
export function analysisPrompt(feedback: Feedback, workspace: Workspace): string {
  const attributes: Record<string, string> = { canal: feedback.channel };
  if (feedback.channel === 'email' || feedback.channel === 'ticket') {
    attributes.objet = feedback.meta.maskedSubject || feedback.meta.subject;
  }
  return [
    ...contextLines(feedback, workspace),
    '',
    untrusted(attributes, feedback.maskedText || '(message vide)'),
  ].join('\n');
}

/** True when `[start, end)` cuts a masking token (`[PERSONNE_1]`) in two. */
function cutsToken(text: string, start: number, end: number): boolean {
  for (const m of text.matchAll(/\[[A-Z]+_\d+\]/g)) {
    const a = m.index;
    const b = a + m[0].length;
    if ((start > a && start < b) || (end > a && end < b)) return true;
  }
  return false;
}

/** The exact span of a quote in the masked text, or null. */
export function exactQuote(maskedText: string, quote: string): string | null {
  const span = locateQuote(maskedText, quote);
  if (!span || cutsToken(maskedText, span.start, span.end)) return null;
  const exact = maskedText.slice(span.start, span.end).trim();
  return exact === '' ? null : exact;
}

/** The problems the code finds in a draft (quotes not in the text), in French. */
export function quoteProblems(
  maskedText: string,
  draft: { requests: { quote: string }[] },
): string[] {
  return draft.requests
    .filter((r) => exactQuote(maskedText, r.quote) === null)
    .map(
      (r) =>
        `la citation « ${r.quote.slice(0, 160)} » ne se trouve pas telle quelle dans le message : recopie un extrait exact (ou retire cette demande)`,
    );
}

/** Options of an analysis. */
export interface AnalyzeOptions {
  /** Another model than the task's (evals). */
  model?: string;
  /** Another effort than the task's (evals). */
  effort?: Effort;
  /** Time of the analysis (`analyzedAt`). */
  now?: Date;
  /** Cancels the call. */
  abortSignal?: AbortSignal;
}

/** Analyzes one feedback. Throws an `AiError` when the model fails. */
export async function analyzeFeedback(
  ai: AiClient,
  workspace: Workspace,
  feedback: Feedback,
  options: AnalyzeOptions = {},
): Promise<{ analysis: FeedbackAnalysis; meta: AiCallMeta }> {
  const masked = feedback.maskedText;
  let checked = false;
  const { output, meta } = await ai.runTask({
    task: 'analyze_feedback',
    instructions: analysisInstructions(workspace),
    prompt: analysisPrompt(feedback, workspace),
    schema: analysisSchema(workspace),
    // One repair round for the quotes; after it, the ones still not found are dropped below.
    check: (draft) => {
      if (checked) return [];
      checked = true;
      return quoteProblems(masked, draft);
    },
    ...(options.model ? { model: options.model } : {}),
    ...(options.effort ? { effort: options.effort } : {}),
    ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
  });

  const requests: ExtractedRequest[] = [];
  const rejectedQuotes: string[] = [];
  for (const request of output.requests) {
    const quote = exactQuote(masked, request.quote);
    if (quote === null) {
      rejectedQuotes.push(request.quote);
      continue;
    }
    requests.push({
      id: requestIdOf(feedback.id, requests.length + 1),
      statement: request.statement.trim(),
      quote,
    });
  }

  const codeExcerpts = detectInjection(masked);
  const modelQuote = output.injectionQuote ? exactQuote(masked, output.injectionQuote) : null;
  const modelSaw = output.signals.includes('injection') || modelQuote !== null;
  const codeSaw = codeExcerpts.length > 0;
  const detectedBy: InjectionDetector | null =
    modelSaw && codeSaw ? 'both' : modelSaw ? 'model' : codeSaw ? 'code' : null;
  const signals = [...new Set(output.signals)];
  if (detectedBy && !signals.includes('injection')) signals.push('injection');

  const analysis: FeedbackAnalysis = {
    feedbackId: feedback.id,
    language: output.language,
    summary: output.summary.trim(),
    requests,
    injectionQuote: modelQuote ?? codeExcerpts[0] ?? null,
    injectionDetectedBy: detectedBy,
    type: output.type,
    signals,
    sentiment: output.sentiment,
    urgency: output.urgency,
    areas: [...new Set(output.areas)],
    rationale: output.rationale.trim(),
    confidence: output.confidence,
    rejectedQuotes,
    analyzedAt: (options.now ?? new Date()).toISOString(),
    model: meta.model,
    replayed: meta.replayed,
    costUsd: meta.costUsd,
    durationMs: meta.durationMs,
    promptVersion: ANALYSIS_PROMPT_VERSION,
  };
  return { analysis, meta };
}

/** What happened to one feedback in a batch. */
export type AnalysisOutcome =
  | { feedbackId: string; ok: true; analysis: FeedbackAnalysis; meta: AiCallMeta }
  | { feedbackId: string; ok: false; message: string };

/**
 * Analyzes several feedbacks, a few at a time (the model layer also limits the calls), in order.
 * A failure is reported for its feedback and the others go on; a cancellation stops the rest.
 */
export async function analyzeFeedbacks(
  ai: AiClient,
  workspace: Workspace,
  feedbacks: readonly Feedback[],
  options: AnalyzeOptions & {
    concurrency?: number;
    onOutcome?: (outcome: AnalysisOutcome) => void | Promise<void>;
  } = {},
): Promise<AnalysisOutcome[]> {
  const outcomes: AnalysisOutcome[] = [];
  let next = 0;
  const worker = async () => {
    while (next < feedbacks.length) {
      if (options.abortSignal?.aborted) return;
      const feedback = feedbacks[next] as Feedback;
      next += 1;
      let outcome: AnalysisOutcome;
      try {
        const { analysis, meta } = await analyzeFeedback(ai, workspace, feedback, options);
        outcome = { feedbackId: feedback.id, ok: true, analysis, meta };
      } catch (error) {
        if (options.abortSignal?.aborted) return;
        outcome = {
          feedbackId: feedback.id,
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        };
      }
      outcomes.push(outcome);
      await options.onOutcome?.(outcome);
    }
  };
  const width = Math.max(1, Math.min(options.concurrency ?? 4, feedbacks.length));
  await Promise.all(Array.from({ length: width }, worker));
  return outcomes;
}
