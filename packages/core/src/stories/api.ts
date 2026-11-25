/**
 * Shapes of the « Formaliser » routes (`/api/stories…`), shared by the server and the browser,
 * which validates what it receives. A route that calls the model answers `{ data, ai }`, like the
 * others (`src/core/api.ts`); the writing chain runs in the background as a long task of the
 * server (`src/core/job.ts`), followed by the page.
 */
import { z } from 'zod';
import { AiCallMetaSchema } from '../api.ts';
import { JobResponseSchema, JobViewSchema } from '../job.ts';
import { UserStorySchema } from '../story.ts';
import { BacklogStatusSchema } from '../workspace.ts';
import { REGENERABLE_SECTIONS } from './assemble.ts';

/** An item a story can be written from (see `listStoryCandidates`). */
export const StoryCandidateSchema = z.object({
  itemId: z.string().min(1),
  kind: z.enum(['backlog', 'need']),
  title: z.string().min(1),
  area: z.string(),
  backlogStatus: BacklogStatusSchema.nullable(),
  backlogPoints: z.number().nullable(),
  needIds: z.array(z.string()),
  feedbackCount: z.number().int().min(0),
  accountCount: z.number().int().min(0),
  storyId: z.string().nullable(),
});
export type StoryCandidateView = z.infer<typeof StoryCandidateSchema>;

/** `POST /api/stories/drafts`: write the story of an item, or a sketch from a split. */
export const DraftRequestSchema = z.union([
  z.object({ itemId: z.string().min(1) }),
  z.object({ storyId: z.string().regex(/^US-\d{3,}$/) }),
]);
export type DraftRequest = z.infer<typeof DraftRequestSchema>;

/** `POST /api/stories/:id/regenerate`: write one section again, with an optional instruction. */
export const RegenerateRequestSchema = z.object({
  section: REGENERABLE_SECTIONS,
  instruction: z.string().trim().max(500).nullable(),
});
export type RegenerateRequest = z.infer<typeof RegenerateRequestSchema>;

/** Steps of a run, in order. */
export const RUN_STEPS = ['write', 'critique', 'revise', 'checks'] as const;
export const RunStepIdSchema = z.enum([...RUN_STEPS, 'regenerate']);
export type RunStepId = z.infer<typeof RunStepIdSchema>;

/**
 * A writing chain is a long task of the server (`jobs.ts`, kinds `formaliser.draft` and
 * `formaliser.regenerate`), with one named step per stage (`RUN_STEPS`, or `regenerate`): the
 * page follows it with `GET /api/jobs/:id`; its result is `{ storyId }`.
 */
export const StoryJobResultSchema = z.object({ storyId: z.string().nullable() });
export type StoryJobResult = z.infer<typeof StoryJobResultSchema>;

/** `GET /api/stories`: the stories, the items they can be written from, and what the data holds. */
export const StoriesResponseSchema = z.object({
  /** Stories, most recent first. */
  stories: z.array(UserStorySchema),
  /** Items a story can be written from, most supported first. */
  candidates: z.array(StoryCandidateSchema),
  /** Counts of the analyzed data (the verbatims come from the « Comprendre » block). */
  data: z.object({
    feedbacks: z.number().int().min(0),
    analyses: z.number().int().min(0),
    needs: z.number().int().min(0),
  }),
  /** Latest writing jobs, newest first (a writing still going after a reload of the page). */
  jobs: z.array(JobViewSchema),
});
export type StoriesResponse = z.infer<typeof StoriesResponseSchema>;

/** `POST /api/stories/drafts` and `…/regenerate`: the job started (`202`). */
export const RunStartedSchema = JobResponseSchema;

/** A route that answers one story. */
export const StoryResponseSchema = z.object({
  data: UserStorySchema,
  ai: z.array(AiCallMetaSchema),
});
export type StoryResponse = z.infer<typeof StoryResponseSchema>;

/** `POST /api/stories/:id/split`: the sketches created, and the parent. */
export const SplitResponseSchema = z.object({
  data: z.object({ parent: UserStorySchema, created: z.array(UserStorySchema) }),
  ai: z.array(AiCallMetaSchema),
});
