/**
 * Task `daily_brief` (Claude Opus 5.5): the brief of the day, written from the facts computed by
 * code, then checked by code (`checkBriefDraft`: figures, ids, evidence, links, required facts),
 * with one repair try (`runTask`). When the model cannot give a brief that passes (an error, the
 * credits, a replay without recording, two answers that fail the checks), the brief is written by
 * the template from the same facts: the home page never breaks, and the reason is shown.
 */
import { createHash } from 'node:crypto';
import type { AiCallMeta } from '@popilot/core/api.ts';
import { type BriefDraft, checkBriefDraft } from '@popilot/core/brief/check.ts';
import { factsForModel } from '@popilot/core/brief/facts.ts';
import { renderFacts } from '@popilot/core/brief/render.ts';
import type { Brief, BriefFact, BriefTrigger } from '@popilot/core/brief/schema.ts';
import { assembleBrief, templateDraft } from '@popilot/core/brief/template.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import type { AiClient } from '../../client.ts';
import type { Effort } from '../../config.ts';
import { AiError, isAbort } from '../../errors.ts';
import { briefInstructions, briefPrompt } from './prompt.ts';
import { briefDraftSchema } from './schema.ts';

/** What the brief is written from. */
export interface BriefRequest {
  workspace: Workspace;
  facts: readonly BriefFact[];
}

/** Options of a writing. */
export interface WriteBriefOptions {
  /** Id of the brief (`B-001`). */
  id: string;
  trigger: BriefTrigger;
  now: () => Date;
  /** Another model than the task's (evals). */
  model?: string;
  /** Another effort than the task's (evals). */
  effort?: Effort;
  abortSignal?: AbortSignal;
  /** Writes with the template only (no model call). */
  templateOnly?: boolean;
  /** Why the template is used when `templateOnly` (shown on screen). */
  templateReason?: string;
}

/** The text the model reads, and its key: the same facts give the same key. */
export function briefMaterial(request: BriefRequest): {
  instructions: string;
  prompt: string;
  factsKey: string;
} {
  const factsText = renderFacts(request.facts, request.workspace.demoToday);
  return {
    instructions: briefInstructions(request.workspace),
    prompt: briefPrompt(factsText),
    factsKey: createHash('sha256').update(factsText).digest('hex').slice(0, 16),
  };
}

/** Why the template replaced the model, in French. */
export function failureText(error: unknown): string {
  if (error instanceof AiError) {
    switch (error.kind) {
      case 'replay_miss':
        return 'Mode rejeu : aucune réponse enregistrée pour ces faits.';
      case 'invalid_output':
        return `La rédaction de l’IA n’a pas passé les contrôles du code, même après une relance (${error.message.replace(/^.*?:\s*/, '')}).`;
      default:
        return error.message;
    }
  }
  return `Erreur inattendue pendant la rédaction : ${error instanceof Error ? error.message : String(error)}.`;
}

/** The brief written by the template from the facts (no model call). */
export function templateBrief(
  request: BriefRequest,
  options: Pick<WriteBriefOptions, 'id' | 'trigger' | 'now'> & { failure: string | null },
): Brief {
  const { instructions, prompt, factsKey } = briefMaterial(request);
  const draft = templateDraft(request.facts);
  const check = checkBriefDraft(draft, request.facts, `${instructions}\n${prompt}`);
  return assembleBrief({
    id: options.id,
    factsKey,
    source: 'template',
    createdAt: options.now().toISOString(),
    trigger: options.trigger,
    demoToday: request.workspace.demoToday,
    draft,
    facts: request.facts,
    ai: null,
    failure: options.failure,
    verification: { figures: check.figures, ids: check.ids, links: check.links, repairs: [] },
  });
}

/**
 * Writes the brief: the model, checked by code; the template when the model fails.
 * `meta` is the model call when it answered (null for the template).
 */
export async function writeBrief(
  ai: AiClient,
  request: BriefRequest,
  options: WriteBriefOptions,
): Promise<{ brief: Brief; meta: AiCallMeta | null }> {
  if (options.templateOnly || factsForModel(request.facts).length === 0)
    return {
      brief: templateBrief(request, {
        ...options,
        failure: options.templateReason ?? 'Aucun fait à rédiger.',
      }),
      meta: null,
    };
  const { instructions, prompt, factsKey } = briefMaterial(request);
  const source = `${instructions}\n${prompt}`;
  const rounds: Array<ReturnType<typeof checkBriefDraft>> = [];
  try {
    const { output, meta } = await ai.runTask<BriefDraft>({
      task: 'daily_brief',
      instructions,
      prompt,
      schema: briefDraftSchema(request.facts),
      check: (draft) => {
        const result = checkBriefDraft(draft, request.facts, source);
        rounds.push(result);
        return result.problems;
      },
      // The effort of the task (`low`, `src/ai/config.ts`), unless an eval asks for another one.
      ...(options.effort ? { effort: options.effort } : {}),
      ...(options.model ? { model: options.model } : {}),
      ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
    });
    const last = rounds.at(-1);
    const brief = assembleBrief({
      id: options.id,
      factsKey,
      source: 'ai',
      createdAt: options.now().toISOString(),
      trigger: options.trigger,
      demoToday: request.workspace.demoToday,
      draft: output,
      facts: request.facts,
      ai: meta,
      failure: null,
      verification: {
        figures: last?.figures ?? 0,
        ids: last?.ids ?? 0,
        links: last?.links ?? 0,
        repairs: rounds.slice(0, -1).flatMap((r) => r.problems),
      },
    });
    return { brief, meta };
  } catch (error) {
    if (isAbort(error) || options.abortSignal?.aborted) throw error;
    return {
      brief: templateBrief(request, { ...options, failure: failureText(error) }),
      meta: null,
    };
  }
}
