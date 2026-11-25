import {
  applyPatch,
  nextStoryId,
  refreshStory,
  StoryPatchSchema,
  sketchesFromSplit,
} from '@popilot/core/stories/assemble.ts';
import { storyEffortForItem } from '@popilot/core/stories/effort.ts';
import { describeTeamTime, teamTime } from '@popilot/core/stories/estimation.ts';
import type { UserStory } from '@popilot/core/story.ts';
import { describe, expect, it } from 'vitest';
import { demoWorkspace, sampleStory } from './factory.ts';

const workspace = demoWorkspace();
const NOW = '2026-11-27T10:00:00.000Z';

const split: NonNullable<UserStory['split']> = {
  reason: 'Trop gros pour un sprint.',
  pattern: 'paths',
  stories: [
    {
      title: 'Lien en lecture seule',
      asA: 'chef de projet',
      iWant: 'partager un lien',
      soThat: 'informer le client',
      scope: 'Le lien.',
      points: 5,
    },
    {
      title: 'PDF du planning',
      asA: 'chef de projet',
      iWant: 'exporter le planning',
      soThat: 'l’imprimer',
      scope: 'Le PDF.',
      points: 3,
    },
  ],
  createdStoryIds: [],
};

describe('modifications du PO', () => {
  it('une section à la fois, version +1, marquée modifiée par le PO', () => {
    const story = sampleStory();
    const edited = applyPatch(
      story,
      { section: 'questions', openQuestions: ['Une seule question ?'] },
      NOW,
    );
    expect(edited).toMatchObject({
      version: 2,
      updatedAt: NOW,
      openQuestions: ['Une seule question ?'],
      status: 'reviewed',
    });
    expect(edited.generation.editedByPo).toBe(true);
  });

  it('les points fixés par le PO gardent la proposition du modèle', () => {
    const story = sampleStory();
    const edited = applyPatch(story, { section: 'estimation', points: 5 }, NOW);
    expect(edited.estimation).toMatchObject({ points: 5, origin: 'po', proposedPoints: 8 });
    const back = applyPatch(edited, { section: 'estimation', points: 8 }, NOW);
    expect(back.estimation).toMatchObject({ points: 8, origin: 'po', proposedPoints: null });
    // Rien ne change si les points sont les mêmes.
    expect(applyPatch(story, { section: 'estimation', points: 8 }, NOW)).toBe(story);
  });

  it('valider la story ne la marque pas comme réécrite', () => {
    const accepted = refreshStory(
      applyPatch(sampleStory(), { section: 'status', status: 'accepted' }, NOW),
      {
        workspace,
        feedbackTexts: null,
      },
    ).story;
    expect(accepted.status).toBe('accepted');
    expect(accepted.generation.editedByPo).toBe(false);
    expect(
      accepted.definitionOfReady.find((r) => r.item === 'Relue et validée par le PO')?.ok,
    ).toBe(true);
  });

  it('refuse une modification mal formée', () => {
    expect(StoryPatchSchema.safeParse({ section: 'estimation', points: 4 }).success).toBe(false);
    expect(StoryPatchSchema.safeParse({ section: 'context' }).success).toBe(false);
    expect(
      StoryPatchSchema.safeParse({ section: 'rules', rules: [''], edgeCases: [] }).success,
    ).toBe(false);
  });
});

describe('ids, découpage et effort', () => {
  it('prend le prochain id libre', () => {
    expect(nextStoryId([])).toBe('US-001');
    expect(nextStoryId([{ id: 'US-001' }, { id: 'US-007' }])).toBe('US-008');
    expect(nextStoryId([{ id: 'US-001' }], 2)).toBe('US-004');
  });

  it('crée une esquisse par tranche, rattachée à la story découpée', () => {
    const parent = sampleStory({ split });
    const sketches = sketchesFromSplit(parent, ['US-002', 'US-003'], NOW);
    expect(
      sketches.map((s) => [
        s.id,
        s.status,
        s.parentId,
        s.estimation.points,
        s.acceptanceCriteria.length,
      ]),
    ).toEqual([
      ['US-002', 'sketch', 'US-001', 5, 0],
      ['US-003', 'sketch', 'US-001', 3, 0],
    ]);
    expect(sketches[0]?.context).toMatch(
      /^Tranche 1 sur 2 du découpage de US-001 \(motif : chemins\)/,
    );
    expect(sketches[1]?.dependencies).toEqual(['Tranche précédente du découpage de US-001']);
  });

  it('donne l’effort d’un item : la story, ou la somme des stories découpées', () => {
    const parent = sampleStory();
    expect(storyEffortForItem([parent], 'N-901')).toMatchObject({
      points: 8,
      storyIds: ['US-001'],
      setByPo: false,
    });
    expect(storyEffortForItem([parent], 'JAL-999')).toBeNull();
    const withSplit = sampleStory({ split: { ...split, createdStoryIds: ['US-002', 'US-003'] } });
    const sketches = sketchesFromSplit(withSplit, ['US-002', 'US-003'], NOW);
    expect(storyEffortForItem([withSplit, ...sketches], 'N-901')).toMatchObject({
      points: 8,
      storyIds: ['US-002', 'US-003'],
    });
    const byPo = applyPatch(parent, { section: 'estimation', points: 13 }, NOW);
    expect(storyEffortForItem([byPo], 'N-901')).toMatchObject({ points: 13, setByPo: true });
  });

  it('convertit les points en temps d’équipe par la vélocité', () => {
    expect(teamTime(13, workspace.team)).toEqual({
      sprintShare: 0.5,
      teamWeeks: 1,
      cycleShare: 13 / 64,
    });
    expect(describeTeamTime(8, workspace.team)).toMatch(
      /^8 points ≈ 31\s%\sd’un sprint, soit 0,6 semaine d’équipe \(vélocité 26 points par sprint de 2 semaines\) et 13\s%\sde la capacité du cycle hiver\.$/,
    );
  });
});
