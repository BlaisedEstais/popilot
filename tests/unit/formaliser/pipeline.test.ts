import {
  regenerateSection,
  type StepUpdate,
  writeStory,
} from '@popilot/ai/pipelines/formaliser/pipeline.ts';
import { storySchemas } from '@popilot/ai/pipelines/formaliser/schemas.ts';
import { asSeenByModel } from '@popilot/ai/prompt.ts';
import { structuredOutputProblems } from '@popilot/ai/schema-check.ts';
import { buildStoryInput } from '@popilot/core/stories/input.ts';
import { GHERKIN_KEYWORDS } from '@popilot/core/story.ts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { answers, createTestAi, jsonResult } from '../../helpers/ai.ts';
import { feedbackTexts, ganttCritique, ganttDraft, ganttRevision, storyData } from './factory.ts';

const data = storyData();
const input = buildStoryInput(data, 'N-901');
const ids = {
  personaIds: data.workspace.personas.map((p) => p.id),
  referenceIds: data.workspace.backlog.filter((b) => b.isReference).map((b) => b.id),
  feedbackIds: input.verbatims.map((v) => v.feedbackId),
};

function deps(ai: ReturnType<typeof createTestAi>['ai'], updates: StepUpdate[] = []) {
  return {
    ai,
    workspace: data.workspace,
    feedbackTexts: feedbackTexts(data),
    now: () => new Date('2026-11-27T09:30:00.000Z'),
    onStep: (u: StepUpdate) => updates.push(u),
  };
}

/** JSON Schema of a zod schema, as sent to the model. */
function jsonSchema(schema: z.ZodType): string {
  return JSON.stringify(z.toJSONSchema(schema, { io: 'output' }));
}

describe('schémas donnés au modèle', () => {
  const schemas = storySchemas(ids);

  it('conviennent aux sorties structurées (champs requis, pas d’objet ouvert)', () => {
    expect(structuredOutputProblems(schemas.Story)).toEqual([]);
    expect(structuredOutputProblems(schemas.Critique)).toEqual([]);
    expect(structuredOutputProblems(schemas.revision(['R1', 'R2']))).toEqual([]);
    for (const section of Object.values(schemas.sections))
      expect(structuredOutputProblems(section)).toEqual([]);
  });

  it('restent sous les limites d’Anthropic (16 unions, 24 champs facultatifs)', () => {
    const unions = (s: string) => (s.match(/"anyOf"/g) ?? []).length;
    expect(unions(jsonSchema(schemas.Story))).toBeLessThanOrEqual(2);
    expect(unions(jsonSchema(schemas.revision(['R1'])))).toBeLessThanOrEqual(2);
  });

  it('n’offrent que les personas, verbatims et stories de référence existants', () => {
    const story = jsonSchema(schemas.Story);
    expect(story).toContain('"conducteur-travaux"');
    expect(story).toContain('"FB-9015"');
    expect(story).toContain('"JAL-131"');
    expect(story).not.toContain('"JAL-134"');
  });
});

describe('chaîne de rédaction', () => {
  it('rédige, relit, révise, contrôle ; le code recopie citations, points et mots-clés', async () => {
    const anthropic = answers(
      jsonResult(ganttDraft(), { input: 4_000, output: 3_000 }, 'claude-opus-5-5'),
      jsonResult(ganttCritique(), { input: 5_000, output: 800 }, 'claude-opus-5-5'),
      jsonResult(
        ganttRevision(),
        { input: 6_000, output: 3_500, cacheRead: 3_000 },
        'claude-opus-5-5',
      ),
    );
    const t = createTestAi({ anthropic });
    const updates: StepUpdate[] = [];
    const { story, checks, metas } = await writeStory(deps(t.ai, updates), input, {
      id: 'US-001',
      existing: null,
    });

    // Trois appels : rédaction, relecture, révision (dans la même conversation que le brouillon).
    expect(metas.map((m) => m.task)).toEqual(['write_story', 'critique_story', 'write_story']);
    const third = anthropic.doGenerateCalls[2];
    expect(third?.prompt.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(JSON.stringify(third?.prompt[3])).toContain('R1 (major');
    // La révision tourne en effort bas : la relecture dit quoi changer.
    expect(anthropic.doGenerateCalls.map((c) => c.reasoning)).toEqual(['medium', 'low', 'low']);
    // Les verbatims passent comme données non fiables.
    expect(JSON.stringify(anthropic.doGenerateCalls[0]?.prompt[1])).toContain(
      '<feedback id=\\"FB-9002\\"',
    );

    expect(story.status).toBe('draft');
    expect(story.acceptanceCriteria).toHaveLength(4);
    for (const scenario of story.acceptanceCriteria)
      for (const step of scenario.steps) expect(GHERKIN_KEYWORDS).toContain(step.keyword);
    expect(story.acceptanceCriteria[1]?.steps[0]).toEqual({
      keyword: "Étant donné qu'",
      text: 'un planning de 1 500 tâches est ouvert',
    });
    // Citations exactes, recopiées par le code depuis les verbatims.
    const texts = feedbackTexts(data);
    for (const ev of story.evidence)
      expect(asSeenByModel(texts.get(ev.feedbackId) ?? '')).toContain(ev.quote);
    expect(story.evidence.map((e) => e.feedbackId)).toEqual([
      'FB-9002',
      'FB-9004',
      'FB-9005',
      'FB-9008',
      'FB-9015',
    ]);
    // Points des ancres : ceux du backlog.
    expect(story.estimation.anchors.map((a) => [a.backlogId, a.points])).toEqual([
      ['JAL-131', 8],
      ['JAL-127', 13],
    ]);
    expect(story.split?.pattern).toBe('data');

    // La relecture et ce que la révision en a fait.
    expect(story.generation.review).toMatchObject({
      verdict: 'needs_revision',
      revised: true,
      version: 1,
    });
    expect(story.generation.review?.findings.map((f) => [f.id, f.resolution])).toEqual([
      ['R1', 'fixed'],
      ['R2', 'declined'],
    ]);
    expect(story.generation.steps.map((s) => s.step)).toEqual(['write', 'critique', 'revise']);
    // INVEST : la révision a levé l’alerte sur E ; S (13 points) reste une alerte du code.
    const invest = Object.fromEntries(story.invest.map((c) => [c.criterion, [c.ok, c.source]]));
    expect(invest.estimable).toEqual([true, 'model']);
    expect(invest.small).toEqual([false, 'code']);
    expect(checks.filter((c) => c.severity === 'error' && !c.ok)).toEqual([]);

    expect(updates.filter((u) => u.status !== 'running').map((u) => [u.id, u.status])).toEqual([
      ['write', 'done'],
      ['critique', 'done'],
      ['revise', 'done'],
      ['checks', 'done'],
    ]);
    expect(updates.find((u) => u.id === 'revise' && u.status === 'done')?.note).toBe(
      '1 remarque corrigée, 1 maintenue',
    );
  });

  it('saute la révision quand la relecture et les contrôles n’ont rien trouvé', async () => {
    const draft = ganttRevision().story;
    const critique = { ...ganttCritique(), findings: [], verdict: 'ready' as const };
    const t = createTestAi({ anthropic: answers(jsonResult(draft), jsonResult(critique)) });
    const updates: StepUpdate[] = [];
    const { story, metas } = await writeStory(deps(t.ai, updates), input, {
      id: 'US-001',
      existing: null,
    });
    expect(metas).toHaveLength(2);
    expect(updates.find((u) => u.id === 'revise')).toMatchObject({ status: 'skipped' });
    expect(story.generation.review?.revised).toBe(false);
    // Sans révision, INVEST reprend le jugement de la relecture.
    expect(story.invest.find((c) => c.criterion === 'estimable')?.ok).toBe(false);
  });

  it('relance une fois un brouillon incohérent (ancres), avec la liste des problèmes', async () => {
    const bad = ganttDraft();
    bad.estimation.anchors = bad.estimation.anchors.map((a) => ({
      ...a,
      comparison: 'smaller' as const,
    }));
    const anthropic = answers(
      jsonResult(bad),
      jsonResult(ganttDraft()),
      jsonResult({ ...ganttCritique(), findings: [], verdict: 'ready' }),
      jsonResult(ganttRevision()),
    );
    const t = createTestAi({ anthropic });
    const { story } = await writeStory(deps(t.ai), input, { id: 'US-001', existing: null });
    const repair = JSON.stringify(anthropic.doGenerateCalls[1]?.prompt.at(-1));
    expect(repair).toContain('Points cohérents avec les comparaisons');
    expect(story.estimation.anchors[0]?.comparison).toBe('larger');
  });

  it('remplace une story existante : même id, version suivante, date de création gardée', async () => {
    const first = await writeStory(
      deps(
        createTestAi({
          anthropic: answers(
            jsonResult(ganttRevision().story),
            jsonResult({ ...ganttCritique(), findings: [], verdict: 'ready' }),
          ),
        }).ai,
      ),
      input,
      { id: 'US-004', existing: null },
    );
    const again = await writeStory(
      deps(
        createTestAi({
          anthropic: answers(
            jsonResult(ganttRevision().story),
            jsonResult({ ...ganttCritique(), findings: [], verdict: 'ready' }),
          ),
        }).ai,
      ),
      input,
      { id: 'US-004', existing: { ...first.story, createdAt: '2026-11-20T08:00:00.000Z' } },
    );
    expect(again.story).toMatchObject({
      id: 'US-004',
      version: 2,
      createdAt: '2026-11-20T08:00:00.000Z',
    });
  });

  it('réécrit une seule section, à la demande du PO', async () => {
    const base = await writeStory(
      deps(
        createTestAi({
          anthropic: answers(
            jsonResult(ganttRevision().story),
            jsonResult({ ...ganttCritique(), findings: [], verdict: 'ready' }),
          ),
        }).ai,
      ),
      input,
      { id: 'US-001', existing: null },
    );
    const anthropic = answers(
      jsonResult({ openQuestions: ['Quel seuil d’ouverture pour 3 000 tâches ?'] }),
    );
    const t = createTestAi({ anthropic });
    const { story } = await regenerateSection(
      deps(t.ai),
      input,
      base.story,
      'questions',
      'Une seule question.',
    );
    expect(story.openQuestions).toEqual(['Quel seuil d’ouverture pour 3 000 tâches ?']);
    expect(story.acceptanceCriteria).toEqual(base.story.acceptanceCriteria);
    expect(story.version).toBe(2);
    expect(story.generation.steps.at(-1)).toMatchObject({
      step: 'regenerate',
      section: 'questions',
    });
    expect(JSON.stringify(anthropic.doGenerateCalls[0]?.prompt)).toContain(
      'Consigne du PO : Une seule question.',
    );
  });
});

describe('prompt générique de l’éval', () => {
  it('relit le Gherkin d’une réponse en Markdown', async () => {
    const { gherkinOf } = await import('../../../evals/formaliser/suite.ts');
    const answer = [
      '## Critères',
      '```gherkin',
      'Scénario: ouvrir',
      '  Étant donné que le planning existe',
      '  Quand il ouvre le planning',
      '  Alors le planning s’affiche rapidement',
      '```',
    ].join('\n');
    expect(gherkinOf(answer)).toEqual({ scenarios: 1, parseErrors: 0, vagueSteps: 1 });
  });
});
