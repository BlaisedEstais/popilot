/**
 * Routes of the « Formaliser » block (`/api/stories…`). Writing a story takes a minute or two
 * (three model calls), so it runs as a long task of the server (`jobs.ts`, shared by the three
 * blocks): `POST /api/stories/drafts` answers at once with the job (`202 { job }`), that the page
 * follows (`GET /api/jobs/:id`) to show each step (rédaction, relecture, révision, contrôles),
 * its note and its cost, and can stop (`POST /api/jobs/:id/cancel`). Jobs live in memory (lost on
 * a restart, the stories are not). The PO's edits are applied section by section (`PATCH`), with
 * the version they start from, so that two edits never overwrite each other silently.
 */

import {
  type PipelineDeps,
  regenerateSection,
  type StepUpdate,
  writeStory,
} from '@popilot/ai/pipelines/formaliser/pipeline.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import { StoryIdSchema } from '@popilot/core/common.ts';
import { isJobActive, type JobView } from '@popilot/core/job.ts';
import type { Store } from '@popilot/core/store.ts';
import {
  DraftRequestSchema,
  RegenerateRequestSchema,
  type RunStepId,
  type StoriesResponse,
} from '@popilot/core/stories/api.ts';
import {
  applyPatch,
  nextStoryId,
  refreshStory,
  StoryPatchSchema,
  sketchesFromSplit,
} from '@popilot/core/stories/assemble.ts';
import { SPLIT_PATTERN_LABELS } from '@popilot/core/stories/estimation.ts';
import {
  buildStoryInput,
  listStoryCandidates,
  type StoryData,
  StoryInputError,
  type StorySliceInput,
} from '@popilot/core/stories/input.ts';
import type { UserStory } from '@popilot/core/story.ts';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import type { AppDeps } from '../app.ts';
import { type JobContext, jobRunnerFor } from '../jobs.ts';

const STEP_LABELS: Record<RunStepId, string> = {
  write: 'Rédaction',
  critique: 'Relecture',
  revise: 'Révision',
  checks: 'Contrôles',
  regenerate: 'Réécriture de la section',
};

/** Kinds of the jobs of the block. */
export const STORY_JOB_KINDS = { draft: 'formaliser.draft', regenerate: 'formaliser.regenerate' };

/** The jobs of the block, newest first (the page shows a writing still going after a reload). */
export function storyJobs(store: Store): JobView[] {
  return jobRunnerFor(store)
    .list()
    .filter((j) => j.kind.startsWith('formaliser.'));
}

async function loadData(store: Store): Promise<StoryData & { stories: UserStory[] }> {
  const [workspace, feedbacks, analyses, needs, stories] = await Promise.all([
    store.get('workspace'),
    store.get('feedbacks'),
    store.get('analyses'),
    store.get('needs'),
    store.get('stories'),
  ]);
  return { workspace, feedbacks, analyses, needs, stories };
}

function notFound(message: string): HTTPException {
  return new HTTPException(404, { message });
}

/** The routes, mounted under `/api`. */
export function formaliserRoutes(deps: AppDeps): Hono {
  const clock = deps.clock ?? (() => new Date());
  const jobs = () => jobRunnerFor(deps.store);
  const app = new Hono();

  /**
   * Starts a writing in the background, as a job with named steps; `work` reports its steps and
   * returns how to save the story. The job's result is `{ storyId }`.
   */
  const startJob = (
    spec: { kind: 'draft' | 'regenerate'; itemId: string; storyId: string | null; label: string },
    steps: RunStepId[],
    work: (
      onStep: (u: StepUpdate) => void,
      ctx: JobContext,
    ) => Promise<{ save: (all: UserStory[]) => UserStory[]; storyId: () => string }>,
  ): JobView =>
    jobs().start({
      kind: STORY_JOB_KINDS[spec.kind],
      label: spec.label,
      lane: `formaliser:${spec.itemId}`,
      ref: spec.storyId ?? spec.itemId,
      total: steps.length,
      steps: steps.map((id) => ({ id, label: STEP_LABELS[id] })),
      run: async (ctx) => {
        const started = new Map<string, number>();
        const onStep = (u: StepUpdate) => {
          if (u.status === 'running') {
            started.set(u.id, clock().getTime());
            ctx.step(`${STEP_LABELS[u.id]} en cours`);
          }
          const patch: Parameters<JobContext['updateStep']>[1] = { status: u.status };
          if (u.note !== undefined) patch.note = u.note;
          if (u.meta) {
            patch.costUsd = u.meta.costUsd;
            patch.durationMs = u.meta.durationMs;
            ctx.addCall(u.meta);
          } else if (u.status === 'done') {
            patch.durationMs = Math.max(
              0,
              clock().getTime() - (started.get(u.id) ?? clock().getTime()),
            );
          }
          ctx.updateStep(u.id, patch);
          if (u.status === 'done' || u.status === 'skipped') ctx.advance(1, STEP_LABELS[u.id]);
        };
        const result = await work(onStep, ctx);
        if (ctx.signal.aborted) return { storyId: null };
        await deps.store.update('stories', result.save);
        return { storyId: result.storyId() };
      },
    });

  const pipelineDeps = (
    data: StoryData,
    onStep: (u: StepUpdate) => void,
    signal: AbortSignal,
  ): PipelineDeps => ({
    ai: deps.ai,
    workspace: data.workspace,
    feedbackTexts: new Map(data.feedbacks.map((f) => [f.id, f.maskedText])),
    now: clock,
    onStep,
    abortSignal: signal,
  });

  const busyFor = (itemId: string, storyId: string | null) =>
    storyJobs(deps.store).find(
      (j) =>
        isJobActive(j) &&
        j.lane === `formaliser:${itemId}` &&
        (storyId === null || j.ref === storyId || j.ref === itemId),
    );

  app.get('/stories', async (c) => {
    const data = await loadData(deps.store);
    const body: StoriesResponse = {
      stories: [...data.stories].sort(
        (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
      ),
      candidates: listStoryCandidates(data, data.stories),
      data: {
        feedbacks: data.feedbacks.length,
        analyses: data.analyses.length,
        needs: data.needs.length,
      },
      jobs: storyJobs(deps.store).slice(0, 10),
    };
    return c.json(body);
  });

  app.get('/stories/:id', async (c) => {
    const id = StoryIdSchema.parse(c.req.param('id'));
    const story = (await deps.store.get('stories')).find((s) => s.id === id);
    if (!story) throw notFound(`Story introuvable : ${id}`);
    return c.json({ data: story, ai: [] as AiCallMeta[] });
  });

  // Writes the story of an item (or of a sketch created by a split), in the background.
  app.post('/stories/drafts', async (c) => {
    const request = DraftRequestSchema.parse(await c.req.json());
    const data = await loadData(deps.store);
    let itemId: string;
    let existing: UserStory | null;
    let slice: StorySliceInput | null = null;
    if ('storyId' in request) {
      const sketch = data.stories.find((s) => s.id === request.storyId);
      if (!sketch) throw notFound(`Story introuvable : ${request.storyId}`);
      const parent = data.stories.find((s) => s.id === sketch.parentId);
      const index = parent?.split?.createdStoryIds.indexOf(sketch.id) ?? -1;
      const proposal = parent?.split;
      const part = proposal?.stories[index];
      if (parent && proposal && part) {
        slice = {
          parentId: parent.id,
          index: index + 1,
          count: proposal.stories.length,
          slice: part,
          pattern: SPLIT_PATTERN_LABELS[proposal.pattern].label.toLowerCase(),
        };
      }
      itemId = sketch.itemId;
      existing = sketch;
    } else {
      itemId = request.itemId;
      existing =
        [...data.stories]
          .filter((s) => s.itemId === itemId && s.parentId === null)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
    }
    if (busyFor(itemId, existing?.id ?? null))
      throw new HTTPException(409, { message: 'Une rédaction est déjà en cours pour cet item.' });
    let input: ReturnType<typeof buildStoryInput>;
    try {
      input = buildStoryInput(data, itemId, { slice });
    } catch (error) {
      if (error instanceof StoryInputError) throw notFound(error.message);
      throw error;
    }
    const provisionalId = existing?.id ?? nextStoryId(data.stories);
    let finalId = provisionalId;
    const title =
      listStoryCandidates(data, data.stories).find((cand) => cand.itemId === itemId)?.title ??
      existing?.title ??
      itemId;
    const job = startJob(
      {
        kind: 'draft',
        itemId,
        storyId: existing?.id ?? null,
        label: `Rédaction de la story « ${title} »`,
      },
      ['write', 'critique', 'revise', 'checks'],
      async (onStep, ctx) => {
        const result = await writeStory(pipelineDeps(data, onStep, ctx.signal), input, {
          id: provisionalId,
          existing,
        });
        return {
          save: (all) => {
            if (existing) return all.map((s) => (s.id === existing.id ? result.story : s));
            // A new id is taken at save time: two runs started together never share one.
            finalId = nextStoryId(all);
            return [...all, { ...result.story, id: finalId }];
          },
          storyId: () => finalId,
        };
      },
    );
    return c.json({ job }, 202);
  });

  // Writes one section again (with the PO's optional instruction), in the background.
  app.post('/stories/:id/regenerate', async (c) => {
    const id = StoryIdSchema.parse(c.req.param('id'));
    const request = RegenerateRequestSchema.parse(await c.req.json());
    const data = await loadData(deps.store);
    const story = data.stories.find((s) => s.id === id);
    if (!story) throw notFound(`Story introuvable : ${id}`);
    if (story.status === 'sketch')
      throw new HTTPException(409, { message: 'Rédigez d’abord cette esquisse en entier.' });
    if (busyFor(story.itemId, id))
      throw new HTTPException(409, {
        message: 'Une rédaction est déjà en cours pour cette story.',
      });
    let input: ReturnType<typeof buildStoryInput>;
    try {
      input = buildStoryInput(data, story.itemId);
    } catch (error) {
      if (error instanceof StoryInputError) throw notFound(error.message);
      throw error;
    }
    const job = startJob(
      {
        kind: 'regenerate',
        itemId: story.itemId,
        storyId: id,
        label: `Réécriture d’une section de ${id}`,
      },
      ['regenerate'],
      async (onStep, ctx) => {
        const result = await regenerateSection(
          pipelineDeps(data, onStep, ctx.signal),
          input,
          story,
          request.section,
          request.instruction,
        );
        return {
          save: (all) =>
            all.map((s) => {
              if (s.id !== id) return s;
              if (s.version !== story.version)
                throw new HTTPException(409, {
                  message: 'La story a changé pendant la réécriture : rechargez-la et relancez.',
                });
              return result.story;
            }),
          storyId: () => id,
        };
      },
    );
    return c.json({ job }, 202);
  });

  // An edit of the PO, on one section, from the version it was made on.
  app.patch('/stories/:id', async (c) => {
    const id = StoryIdSchema.parse(c.req.param('id'));
    const body = z
      .object({ baseVersion: z.number().int().min(1), patch: StoryPatchSchema })
      .parse(await c.req.json());
    const data = await loadData(deps.store);
    const { patch } = body;
    if (patch.section === 'story' && !data.workspace.personas.some((p) => p.id === patch.personaId))
      throw new HTTPException(400, { message: `Persona inconnu : ${patch.personaId}` });
    const ctx = {
      workspace: data.workspace,
      feedbackTexts: new Map(data.feedbacks.map((f) => [f.id, f.maskedText])),
    };
    let saved: UserStory | undefined;
    await deps.store.update('stories', (all) =>
      all.map((s) => {
        if (s.id !== id) return s;
        if (s.version !== body.baseVersion)
          throw new HTTPException(409, {
            message: `La story a changé entre-temps (version ${s.version}) : rechargez-la avant de la modifier.`,
          });
        saved = refreshStory(applyPatch(s, body.patch, clock().toISOString()), ctx).story;
        return saved;
      }),
    );
    if (!saved) throw notFound(`Story introuvable : ${id}`);
    return c.json({ data: saved, ai: [] as AiCallMeta[] });
  });

  // « Créer les stories découpées » : one sketch per slice of the split proposal.
  app.post('/stories/:id/split', async (c) => {
    const id = StoryIdSchema.parse(c.req.param('id'));
    const data = await loadData(deps.store);
    const ctx = {
      workspace: data.workspace,
      feedbackTexts: new Map(data.feedbacks.map((f) => [f.id, f.maskedText])),
    };
    let parent: UserStory | undefined;
    let created: UserStory[] = [];
    await deps.store.update('stories', (all) => {
      const current = all.find((s) => s.id === id);
      if (!current) throw notFound(`Story introuvable : ${id}`);
      if (!current.split)
        throw new HTTPException(409, { message: 'Cette story n’a pas de découpage proposé.' });
      if (current.split.createdStoryIds.length > 0)
        throw new HTTPException(409, { message: 'Les stories découpées existent déjà.' });
      const now = clock().toISOString();
      const ids = current.split.stories.map((_, i) => nextStoryId(all, i));
      created = sketchesFromSplit(current, ids, now).map((s) => refreshStory(s, ctx, null).story);
      parent = refreshStory(
        {
          ...current,
          split: { ...current.split, createdStoryIds: ids },
          version: current.version + 1,
          updatedAt: now,
        },
        ctx,
      ).story;
      const updated = parent;
      return [...all.map((s) => (s.id === id ? updated : s)), ...created];
    });
    if (!parent) throw notFound(`Story introuvable : ${id}`);
    return c.json({ data: { parent, created }, ai: [] as AiCallMeta[] }, 201);
  });

  return app;
}
