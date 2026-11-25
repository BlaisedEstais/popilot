/**
 * Life of a stored story, by pure functions: its derived parts recomputed at every save (checks,
 * INVEST, Definition of Ready), the next id, the PO's edits section by section, and the sketches
 * created from a split proposal. The server calls them; the browser uses the same ones to show
 * the checks live while the PO edits.
 */
import { z } from 'zod';
import { StoryPointsSchema } from '../common.ts';
import {
  GherkinScenarioSchema,
  type InvestCheck,
  StorySectionSchema,
  type UserStory,
} from '../story.ts';
import type { Workspace } from '../workspace.ts';
import { computeInvest, computeReadiness } from './assess.ts';
import { SPLIT_PATTERN_LABELS } from './estimation.ts';
import { type StoryCheck, validateStory } from './validators.ts';

/** What the derived parts need. */
export interface StoryContext {
  /** Company context (personas, backlog, team). */
  workspace: Pick<Workspace, 'personas' | 'backlog' | 'team'>;
  /** Texts of the feedbacks, to check the quotes (server side), or null to skip that check. */
  feedbackTexts: ReadonlyMap<string, string> | null;
}

/**
 * The story with its INVEST and Definition of Ready recomputed, and its checks. `judged` gives
 * the review's verdicts for I, N, V, E; by default the ones already in the story are kept.
 */
export function refreshStory(
  story: UserStory,
  ctx: StoryContext,
  judged?: readonly InvestCheck[] | null,
): { story: UserStory; checks: StoryCheck[] } {
  const checks = validateStory(story, {
    personas: ctx.workspace.personas,
    backlog: ctx.workspace.backlog,
    feedbackTexts: ctx.feedbackTexts,
  });
  const kept = judged === undefined ? story.invest.filter((c) => c.source === 'model') : judged;
  const invest = computeInvest(story, checks, kept, ctx.workspace.team);
  const definitionOfReady = computeReadiness(story, checks, invest);
  return { story: { ...story, invest, definitionOfReady }, checks };
}

/** The next free story id (`US-001`, `US-002`…). */
export function nextStoryId(stories: readonly Pick<UserStory, 'id'>[], offset = 0): string {
  const max = stories.reduce((m, s) => Math.max(m, Number(s.id.slice(3)) || 0), 0);
  return `US-${String(max + 1 + offset).padStart(3, '0')}`;
}

const text = z.string().trim();
const lines = z.array(z.string().trim().min(1)).max(30);

/** One edit of the PO, section by section (the regeneration rewrites the same sections). */
export const StoryPatchSchema = z.discriminatedUnion('section', [
  z.object({
    section: z.literal('story'),
    title: text.min(1).max(255),
    personaId: z.string().min(1),
    asA: text.min(1),
    iWant: text.min(1),
    soThat: text.min(1),
    situation: text,
  }),
  z.object({ section: z.literal('context'), context: text }),
  z.object({
    section: z.literal('criteria'),
    acceptanceCriteria: z.array(GherkinScenarioSchema).max(20),
  }),
  z.object({ section: z.literal('rules'), rules: lines, edgeCases: lines }),
  z.object({ section: z.literal('scope'), outOfScope: lines, dependencies: lines }),
  z.object({ section: z.literal('questions'), openQuestions: lines }),
  z.object({ section: z.literal('estimation'), points: StoryPointsSchema }),
  z.object({ section: z.literal('status'), status: z.enum(['draft', 'reviewed', 'accepted']) }),
]);
export type StoryPatch = z.infer<typeof StoryPatchSchema>;

/** Sections the PO may ask Boussole to write again. */
export const REGENERABLE_SECTIONS = StorySectionSchema.exclude(['split']);
export type RegenerableSection = z.infer<typeof REGENERABLE_SECTIONS>;

/** French name of each section, on screen. */
export const SECTION_LABELS: Record<z.infer<typeof StorySectionSchema>, string> = {
  story: 'La story',
  context: 'Contexte',
  criteria: 'Critères d’acceptation',
  rules: 'Règles et cas limites',
  scope: 'Hors périmètre et dépendances',
  questions: 'Questions pour l’équipe',
  estimation: 'Estimation',
  split: 'Découpage',
};

/** Applies one edit of the PO (the derived parts are recomputed by `refreshStory` afterwards). */
export function applyPatch(story: UserStory, patch: StoryPatch, now: string): UserStory {
  const base = { ...story, version: story.version + 1, updatedAt: now };
  // An edit by the PO makes a draft « read by the PO » (an accepted story stays accepted).
  const edited: UserStory = {
    ...base,
    status: story.status === 'draft' ? 'reviewed' : story.status,
    generation: { ...story.generation, editedByPo: true },
  };
  switch (patch.section) {
    case 'story': {
      const { section: _s, ...fields } = patch;
      return { ...edited, ...fields };
    }
    case 'context':
      return { ...edited, context: patch.context };
    case 'criteria':
      return { ...edited, acceptanceCriteria: patch.acceptanceCriteria };
    case 'rules':
      return { ...edited, rules: patch.rules, edgeCases: patch.edgeCases };
    case 'scope':
      return { ...edited, outOfScope: patch.outOfScope, dependencies: patch.dependencies };
    case 'questions':
      return { ...edited, openQuestions: patch.openQuestions };
    case 'estimation': {
      if (patch.points === story.estimation.points) return story;
      const proposed = story.estimation.proposedPoints ?? story.estimation.points;
      return {
        ...edited,
        estimation: {
          ...story.estimation,
          points: patch.points,
          origin: 'po',
          proposedPoints: patch.points === proposed ? null : proposed,
        },
      };
    }
    case 'status':
      return { ...base, status: patch.status };
  }
}

/**
 * The sketches created from a story's split proposal: one per slice, with its sentence and its
 * estimate, linked to the parent, to be written by « Rédiger » (status `sketch`).
 */
export function sketchesFromSplit(
  parent: UserStory,
  ids: readonly string[],
  now: string,
): UserStory[] {
  const split = parent.split;
  if (!split) return [];
  const pattern = SPLIT_PATTERN_LABELS[split.pattern].label.toLowerCase();
  return split.stories.map(
    (slice, i): UserStory => ({
      id: ids[i] ?? `${parent.id}-${i + 1}`,
      itemId: parent.itemId,
      backlogId: parent.backlogId,
      needIds: parent.needIds,
      area: parent.area,
      parentId: parent.id,
      title: slice.title,
      personaId: parent.personaId,
      asA: slice.asA,
      iWant: slice.iWant,
      soThat: slice.soThat,
      situation: parent.situation,
      context: `Tranche ${i + 1} sur ${split.stories.length} du découpage de ${parent.id} (motif : ${pattern}). ${slice.scope}`,
      evidence: parent.evidence,
      acceptanceCriteria: [],
      rules: [],
      edgeCases: [],
      outOfScope: [],
      dependencies: i > 0 ? [`Tranche précédente du découpage de ${parent.id}`] : [],
      openQuestions: [],
      estimation: {
        points: slice.points,
        anchors: [],
        complexityFactors: [],
        confidence: 'low',
        rationale: `Estimation de la tranche proposée avec le découpage de ${parent.id}, à affiner en rédigeant la story.`,
        origin: 'model',
        proposedPoints: null,
      },
      split: null,
      invest: [],
      definitionOfReady: [],
      status: 'sketch',
      version: 1,
      generation: {
        steps: [],
        review: null,
        knownNumbers: parent.generation.knownNumbers,
        editedByPo: false,
      },
      createdAt: now,
      updatedAt: now,
    }),
  );
}
