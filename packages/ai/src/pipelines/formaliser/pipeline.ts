/**
 * The writing chain of a user story (evaluator-optimizer, one round at most):
 * `write_story` (Opus) → deterministic checks → `critique_story` (Opus, low effort) → revision
 * in the same conversation as the draft, when the review or the checks found something → checks
 * again → story saved as a draft. The code copies the quotes, the reference points and the
 * keywords (the model only names ids), rejects a draft whose structure or references are wrong
 * (one repair try, by `runTask`), and keeps the trace: every call with its cost, every remark of
 * the review and what the revision did with it. Also: rewriting one section on the PO's request.
 */

import type { AiCallMeta } from '@popilot/core/api.ts';
import {
  type RegenerableSection,
  refreshStory,
  SECTION_LABELS,
} from '@popilot/core/stories/assemble.ts';
import { stepFromRole } from '@popilot/core/stories/gherkin.ts';
import type { StoryInput } from '@popilot/core/stories/input.ts';
import {
  checkProblems,
  type StoryCheck,
  type StoryCheckId,
} from '@popilot/core/stories/validators.ts';
import {
  type InvestCheck,
  JUDGED_INVEST_CRITERIA,
  type ReviewFinding,
  type StoryReview,
  type StoryStep,
  type UserStory,
} from '@popilot/core/story.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import type { ModelMessage } from 'ai';
import type { z } from 'zod';
import type { AiClient } from '../../client.ts';
import { itemContext, storyForReview, workspaceContext } from './context.ts';
import {
  CRITIQUE_INSTRUCTIONS,
  REGENERATE_REQUEST,
  REVISE_REQUEST,
  WRITE_INSTRUCTIONS,
} from './prompts.ts';
import { type CritiqueDraft, type StoryDraft, storySchemas } from './schemas.ts';

/** Checks a draft must pass to be accepted at all (else one repair try, then an error). */
export const GENERATION_CHECKS: readonly StoryCheckId[] = [
  'scenario-count',
  'scenario-structure',
  'anchors',
  'anchor-coherence',
  'split',
  'references',
  'backlog-refs',
];

/** Steps of the chain, as the page shows them. */
export type ChainStep = 'write' | 'critique' | 'revise' | 'checks' | 'regenerate';

/** A change of a step, for the progress of the run. */
export interface StepUpdate {
  /** Step. */
  id: ChainStep;
  /** New status. */
  status: 'running' | 'done' | 'skipped';
  /** What happened, in a few words. */
  note?: string;
  /** The model call of the step, when it made one. */
  meta?: AiCallMeta;
}

/** What the chain needs. */
export interface PipelineDeps {
  /** Model layer. */
  ai: AiClient;
  /** Company context. */
  workspace: Workspace;
  /** Texts of the feedbacks, to check the quotes. */
  feedbackTexts: ReadonlyMap<string, string>;
  /** Clock (dates of the story, never sent to the model). */
  now: () => Date;
  /** Progress. */
  onStep?: (update: StepUpdate) => void;
  /** Cancels the calls. */
  abortSignal?: AbortSignal;
}

/** The result of the chain. */
export interface ChainResult {
  /** The story, its derived parts computed. */
  story: UserStory;
  /** Its checks. */
  checks: StoryCheck[];
  /** Model calls made. */
  metas: AiCallMeta[];
}

const TEMPLATE_PREFIX: Record<'asA' | 'iWant' | 'soThat' | 'situation', RegExp> = {
  asA: /^en tant qu(?:e\s+|['’])/iu,
  iWant: /^je (?:veux|voudrais|souhaite)\s+/iu,
  soThat: /^(?:afin (?:de\s+|d['’])|pour que\s+|pour\s+)/iu,
  situation: /^(?:quand|lorsque|lorsqu['’])\s*/iu,
};

/** A sentence part without the template words the model may have repeated, nor a final period. */
function clean(field: keyof typeof TEMPLATE_PREFIX, value: string): string {
  return value
    .trim()
    .replace(TEMPLATE_PREFIX[field], '')
    .replace(/[.\s]+$/u, '')
    .trim();
}

function lines(values: readonly string[]): string[] {
  return values.map((v) => v.trim()).filter((v) => v !== '');
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

/** What a step of the trace keeps of a call. */
function stepOf(
  step: StoryStep['step'],
  meta: AiCallMeta,
  at: Date,
  section: string | null = null,
): StoryStep {
  return {
    step,
    section,
    at: at.toISOString(),
    model: meta.model,
    callId: meta.callId,
    costUsd: meta.costUsd,
    durationMs: meta.durationMs,
    replayed: meta.replayed,
    fallback: meta.fallback,
  };
}

/** Parts of the story the model writes, turned into stored parts (quotes, keywords, points by code). */
type DraftParts = Partial<StoryDraft>;

/** Applies the parts the model wrote onto a story (the rest is kept). */
export function applyDraft(
  story: UserStory,
  draft: DraftParts,
  input: StoryInput,
  ws: Workspace,
): UserStory {
  const next: UserStory = { ...story };
  if (draft.title !== undefined) next.title = draft.title.trim();
  if (draft.personaId !== undefined) next.personaId = draft.personaId;
  if (draft.asA !== undefined) next.asA = clean('asA', draft.asA);
  if (draft.iWant !== undefined) next.iWant = clean('iWant', draft.iWant);
  if (draft.soThat !== undefined) next.soThat = clean('soThat', draft.soThat);
  if (draft.situation !== undefined) next.situation = clean('situation', draft.situation);
  if (draft.context !== undefined) next.context = draft.context.trim();
  if (draft.acceptanceCriteria !== undefined) {
    next.acceptanceCriteria = draft.acceptanceCriteria.map((s) => ({
      title: s.title.trim(),
      kind: s.kind,
      steps: s.steps
        .map((step) => stepFromRole(step.role, step.text))
        .filter((step) => step.text !== ''),
      sourceFeedbackIds: unique(s.sources),
    }));
  }
  if (draft.rules !== undefined) next.rules = lines(draft.rules);
  if (draft.edgeCases !== undefined) next.edgeCases = lines(draft.edgeCases);
  if (draft.outOfScope !== undefined) next.outOfScope = lines(draft.outOfScope);
  if (draft.dependencies !== undefined) next.dependencies = lines(draft.dependencies);
  if (draft.openQuestions !== undefined) next.openQuestions = lines(draft.openQuestions);
  if (draft.estimation !== undefined) {
    const points = new Map(ws.backlog.map((b) => [b.id, b.storyPoints]));
    next.estimation = {
      points: draft.estimation.points,
      // The points of a reference come from the backlog, never from the model.
      anchors: draft.estimation.anchors.map((a) => ({
        backlogId: a.backlogId,
        points: points.get(a.backlogId) ?? draft.estimation?.points ?? 1,
        comparison: a.comparison,
        rationale: a.rationale.trim(),
      })),
      complexityFactors: lines(draft.estimation.complexityFactors),
      confidence: draft.estimation.confidence,
      rationale: draft.estimation.rationale.trim(),
      origin: 'model',
      proposedPoints: null,
    };
  }
  if (draft.split !== undefined) {
    next.split = draft.split
      ? {
          reason: draft.split.reason.trim(),
          pattern: draft.split.pattern,
          stories: draft.split.stories.map((s) => ({
            title: s.title.trim(),
            asA: clean('asA', s.asA),
            iWant: clean('iWant', s.iWant),
            soThat: clean('soThat', s.soThat),
            scope: s.scope.trim(),
            points: s.points,
          })),
          createdStoryIds: [],
        }
      : null;
  }
  // Evidence: the verbatims named, cited in the context, or behind a scenario, with their exact
  // quotes copied from the input (the model never retypes a quote).
  if (
    draft.evidence !== undefined ||
    draft.context !== undefined ||
    draft.acceptanceCriteria !== undefined
  ) {
    const verbatims = new Map(input.verbatims.map((v) => [v.feedbackId, v]));
    const named = unique([
      ...(draft.evidence ?? story.evidence.map((e) => e.feedbackId)),
      ...[...next.context.matchAll(/\bFB-\d{4,}\b/g)].map((m) => m[0]),
      ...next.acceptanceCriteria.flatMap((s) => s.sourceFeedbackIds),
    ]);
    next.evidence = named.flatMap((id) => {
      const v = verbatims.get(id);
      return v
        ? [
            {
              feedbackId: v.feedbackId,
              quote: v.quote,
              channel: v.channel,
              receivedAt: v.receivedAt,
              accountId: v.accountId,
              prospectId: v.prospectId,
              who: v.who,
              plan: v.plan,
            },
          ]
        : [];
    });
  }
  return next;
}

/** An empty story for an item, to apply the first draft onto. */
function blankStory(
  input: StoryInput,
  id: string,
  existing: UserStory | null,
  now: string,
): UserStory {
  return {
    id,
    itemId: input.itemId,
    backlogId: input.backlogItem?.id ?? input.needs[0]?.backlogId ?? null,
    needIds: input.needs.map((n) => n.id),
    area: input.area?.id ?? null,
    parentId: input.slice?.parentId ?? existing?.parentId ?? null,
    title: input.title,
    personaId: '',
    asA: '',
    iWant: '',
    soThat: '',
    situation: '',
    context: '',
    evidence: [],
    acceptanceCriteria: [],
    rules: [],
    edgeCases: [],
    outOfScope: [],
    dependencies: [],
    openQuestions: [],
    estimation: {
      points: 1,
      anchors: [],
      complexityFactors: [],
      confidence: 'low',
      rationale: '',
      origin: 'model',
      proposedPoints: null,
    },
    split: null,
    invest: [],
    definitionOfReady: [],
    status: 'draft',
    version: existing ? existing.version + 1 : 1,
    generation: { steps: [], review: null, knownNumbers: input.knownNumbers, editedByPo: false },
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

/** The INVEST verdicts of the model, as stored (one per judged letter). */
function judgedInvest(entries: CritiqueDraft['invest']): InvestCheck[] {
  return JUDGED_INVEST_CRITERIA.flatMap((criterion) => {
    const e = entries.find((x) => x.criterion === criterion);
    return e ? [{ criterion, ok: e.ok, comment: e.comment.trim(), source: 'model' as const }] : [];
  });
}

/** Problems of an INVEST answer (each judged letter exactly once). */
function investProblems(entries: CritiqueDraft['invest']): string[] {
  return JUDGED_INVEST_CRITERIA.flatMap((c) => {
    const n = entries.filter((e) => e.criterion === c).length;
    return n === 1 ? [] : [`invest : la lettre ${c} doit apparaître une fois (${n} fois)`];
  });
}

function countBy<T extends string>(values: readonly T[]): Map<T, number> {
  const m = new Map<T, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return m;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

/** Writes the story of an item: draft, checks, review, revision (one round at most), checks. */
export async function writeStory(
  deps: PipelineDeps,
  input: StoryInput,
  target: { id: string; existing: UserStory | null },
): Promise<ChainResult> {
  const { ai, workspace: ws } = deps;
  const ctx = { workspace: ws, feedbackTexts: deps.feedbackTexts };
  const schemas = storySchemas({
    personaIds: ws.personas.map((p) => p.id),
    referenceIds: ws.backlog.filter((b) => b.isReference).map((b) => b.id),
    feedbackIds: input.verbatims.map((v) => v.feedbackId),
  });
  const company = workspaceContext(ws);
  const item = itemContext(input, ws);
  const metas: AiCallMeta[] = [];
  const steps: StoryStep[] = [];
  const blank = blankStory(input, target.id, target.existing, deps.now().toISOString());
  const assemble = (draft: StoryDraft) => applyDraft(blank, draft, input, ws);
  const hardProblems = (draft: StoryDraft) =>
    checkProblems(refreshStory(assemble(draft), ctx, null).checks, GENERATION_CHECKS);

  // 1. Draft. No cache mark on the item context: the revision sends another output schema, which
  // invalidates Anthropic's cache anyway (measured 18/11: 15 000 tokens written twice, never read).
  deps.onStep?.({ id: 'write', status: 'running' });
  const first: ModelMessage = {
    role: 'user',
    content: `${item}\n\n# Ta tâche\nRédige la user story de cet item, au format demandé.`,
  };
  const written = await ai.runTask({
    task: 'write_story',
    instructions: `${WRITE_INSTRUCTIONS}${company}`,
    messages: [first],
    schema: schemas.Story,
    check: hardProblems,
    ...(deps.abortSignal ? { abortSignal: deps.abortSignal } : {}),
  });
  metas.push(written.meta);
  steps.push(stepOf('write', written.meta, deps.now()));
  const draft = assemble(written.output);
  const draftChecks = refreshStory(draft, ctx, null).checks;
  const failedDraft = checkProblems(draftChecks);
  deps.onStep?.({
    id: 'write',
    status: 'done',
    note: `${plural(draft.acceptanceCriteria.length, 'scénario', 'scénarios')}, ${plural(draft.estimation.points, 'point', 'points')}`,
    meta: written.meta,
  });

  // 2. Review.
  deps.onStep?.({ id: 'critique', status: 'running' });
  const critique = await ai.runTask({
    task: 'critique_story',
    instructions: `${CRITIQUE_INSTRUCTIONS}${company}`,
    prompt: [
      item,
      '# Brouillon à relire',
      storyForReview(draft),
      '# Contrôles automatiques en échec',
      failedDraft.length > 0 ? failedDraft.map((p) => `- ${p}`).join('\n') : 'Aucun.',
      '# Ta tâche\nRelis ce brouillon et rends ta relecture au format demandé.',
    ].join('\n\n'),
    schema: schemas.Critique,
    check: (c) => investProblems(c.invest),
    ...(deps.abortSignal ? { abortSignal: deps.abortSignal } : {}),
  });
  metas.push(critique.meta);
  steps.push(stepOf('critique', critique.meta, deps.now()));
  const findings: ReviewFinding[] = critique.output.findings.map((f, i) => ({
    id: `R${i + 1}`,
    section: f.section,
    criterion: f.criterion,
    severity: f.severity,
    problem: f.problem.trim(),
    suggestion: f.suggestion.trim(),
    resolution: 'open',
    resolutionNote: '',
  }));
  const bySeverity = countBy(findings.map((f) => f.severity));
  const serious = (bySeverity.get('blocking') ?? 0) + (bySeverity.get('major') ?? 0);
  deps.onStep?.({
    id: 'critique',
    status: 'done',
    note:
      findings.length === 0
        ? 'aucune remarque'
        : `${plural(findings.length, 'remarque', 'remarques')}, dont ${plural(serious, 'importante', 'importantes')}`,
    meta: critique.meta,
  });

  // 3. Revision, when the review or the checks found something.
  let story = draft;
  let judged = judgedInvest(critique.output.invest);
  const needsRevision =
    serious > 0 || critique.output.verdict === 'needs_revision' || failedDraft.length > 0;
  if (needsRevision) {
    deps.onStep?.({ id: 'revise', status: 'running' });
    const remarks = findings.map(
      (f) =>
        `- ${f.id} (${f.severity}, section ${f.section}, ${f.criterion}) : ${f.problem} Suggestion : ${f.suggestion}`,
    );
    const revisionSchema = schemas.revision(findings.map((f) => f.id));
    // Low effort: the remarks say what to change (measured 18/11: 7 500 output tokens at medium).
    const revised = await ai.runTask({
      task: 'write_story',
      effort: 'low',
      instructions: `${WRITE_INSTRUCTIONS}${company}`,
      messages: [
        first,
        { role: 'assistant', content: JSON.stringify(written.output) },
        {
          role: 'user',
          content: [
            `# Relecture de ton brouillon\n${critique.output.summary}`,
            remarks.length > 0 ? remarks.join('\n') : 'Aucune remarque.',
            '# Contrôles automatiques en échec',
            failedDraft.length > 0 ? failedDraft.map((p) => `- ${p}`).join('\n') : 'Aucun.',
            `# Ta tâche\n${REVISE_REQUEST}`,
          ].join('\n\n'),
        },
      ],
      schema: revisionSchema,
      check: (r) => [...hardProblems(r.story), ...investProblems(r.invest)],
      ...(deps.abortSignal ? { abortSignal: deps.abortSignal } : {}),
    });
    metas.push(revised.meta);
    steps.push(stepOf('revise', revised.meta, deps.now()));
    story = assemble(revised.output.story);
    judged = judgedInvest(revised.output.invest);
    for (const finding of findings) {
      const response = revised.output.responses.find((r) => r.findingId === finding.id);
      if (response) {
        finding.resolution = response.action;
        finding.resolutionNote = response.note.trim();
      }
    }
    const fixed = findings.filter((f) => f.resolution === 'fixed').length;
    const declined = findings.filter((f) => f.resolution === 'declined').length;
    deps.onStep?.({
      id: 'revise',
      status: 'done',
      note: `${plural(fixed, 'remarque corrigée', 'remarques corrigées')}${declined > 0 ? `, ${plural(declined, 'maintenue', 'maintenues')}` : ''}`,
      meta: revised.meta,
    });
  } else {
    deps.onStep?.({ id: 'revise', status: 'skipped', note: 'rien d’important à corriger' });
  }

  // 4. Checks of the final story.
  deps.onStep?.({ id: 'checks', status: 'running' });
  const review: StoryReview = {
    version: story.version,
    verdict: critique.output.verdict,
    summary: critique.output.summary.trim(),
    findings,
    revised: needsRevision,
    draftChecks: { passed: draftChecks.filter((c) => c.ok).length, total: draftChecks.length },
  };
  const final = refreshStory(
    { ...story, generation: { ...story.generation, steps, review } },
    ctx,
    judged,
  );
  const passed = final.checks.filter((c) => c.ok).length;
  deps.onStep?.({
    id: 'checks',
    status: 'done',
    note: `${plural(passed, 'contrôle', 'contrôles')} sur ${final.checks.length} ${passed < 2 ? 'réussi' : 'réussis'}`,
  });
  return { story: final.story, checks: final.checks, metas };
}

/** Rewrites one section of a story, on the PO's request (with an optional instruction). */
export async function regenerateSection(
  deps: PipelineDeps,
  input: StoryInput,
  story: UserStory,
  section: RegenerableSection,
  instruction: string | null,
): Promise<ChainResult> {
  const { ai, workspace: ws } = deps;
  const ctx = { workspace: ws, feedbackTexts: deps.feedbackTexts };
  const schemas = storySchemas({
    personaIds: ws.personas.map((p) => p.id),
    referenceIds: ws.backlog.filter((b) => b.isReference).map((b) => b.id),
    feedbackIds: input.verbatims.map((v) => v.feedbackId),
  });
  // The story keeps its verbatims: they stay citable even if the need has new ones since.
  const known = new Set(input.verbatims.map((v) => v.feedbackId));
  const completed: StoryInput = {
    ...input,
    verbatims: [
      ...input.verbatims,
      ...story.evidence
        .filter((e) => !known.has(e.feedbackId))
        .map((e) => ({
          feedbackId: e.feedbackId,
          quote: e.quote,
          statement: '',
          text: deps.feedbackTexts.get(e.feedbackId) ?? e.quote,
          channel: e.channel,
          receivedAt: e.receivedAt,
          accountId: e.accountId,
          prospectId: e.prospectId,
          who: e.who,
          plan: e.plan,
          weightEUR: 0,
          signals: [],
        })),
    ],
  };
  const schema: z.ZodType<DraftParts> = schemas.sections[section];
  const merge = (parts: DraftParts) => applyDraft(story, parts, completed, ws);
  deps.onStep?.({ id: 'regenerate', status: 'running' });
  const result = await ai.runTask({
    task: 'write_story',
    instructions: `${WRITE_INSTRUCTIONS}${workspaceContext(ws)}`,
    prompt: [
      itemContext(completed, ws),
      '# Story actuelle',
      storyForReview(story),
      `# Section à réécrire : ${SECTION_LABELS[section]}`,
      instruction
        ? `Consigne du PO : ${instruction}`
        : 'Pas de consigne particulière : améliore cette section selon les règles.',
      `# Ta tâche\n${REGENERATE_REQUEST}`,
    ].join('\n\n'),
    schema,
    check: (parts) => checkProblems(refreshStory(merge(parts), ctx).checks, GENERATION_CHECKS),
    ...(deps.abortSignal ? { abortSignal: deps.abortSignal } : {}),
  });
  const now = deps.now();
  const merged = merge(result.output);
  const updated: UserStory = {
    ...merged,
    // New text from the model: back to a draft, to be read again by the PO.
    status: story.status === 'sketch' ? 'sketch' : 'draft',
    version: story.version + 1,
    updatedAt: now.toISOString(),
    generation: {
      ...story.generation,
      steps: [...story.generation.steps, stepOf('regenerate', result.meta, now, section)],
    },
  };
  const final = refreshStory(updated, ctx);
  deps.onStep?.({
    id: 'regenerate',
    status: 'done',
    note: SECTION_LABELS[section],
    meta: result.meta,
  });
  return { story: final.story, checks: final.checks, metas: [result.meta] };
}
