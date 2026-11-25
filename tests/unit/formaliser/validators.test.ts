import { refreshStory } from '@popilot/core/stories/assemble.ts';
import {
  checkProblems,
  type StoryCheckId,
  uiWordsIn,
  vagueWordsIn,
  validateStory,
} from '@popilot/core/stories/validators.ts';
import type { UserStory } from '@popilot/core/story.ts';
import { describe, expect, it } from 'vitest';
import { demoWorkspace, feedbackTexts, sampleStory, storyData } from './factory.ts';

const data = storyData();
const ctx = {
  personas: data.workspace.personas,
  backlog: data.workspace.backlog,
  feedbackTexts: feedbackTexts(data),
};

function failing(story: UserStory): StoryCheckId[] {
  return validateStory(story, ctx)
    .filter((c) => !c.ok)
    .map((c) => c.id);
}

describe('contrôles déterministes d’une story', () => {
  it('une story saine passe tout', () => {
    const checks = validateStory(sampleStory(), ctx);
    expect(checks.filter((c) => !c.ok)).toEqual([]);
    expect(checks).toHaveLength(22);
  });

  it('repère un scénario sans Alors, ou un seul scénario', () => {
    const story = sampleStory();
    const [first] = story.acceptanceCriteria;
    if (!first) throw new Error('scénario attendu');
    const broken = { ...first, steps: first.steps.slice(0, 2) };
    expect(failing({ ...story, acceptanceCriteria: [broken] })).toEqual(
      expect.arrayContaining(['scenario-count', 'scenario-structure']),
    );
  });

  it('repère deux actions et un ordre inversé', () => {
    const story = sampleStory();
    const steps = [
      { keyword: 'Étant donné que' as const, text: 'le planning existe' },
      { keyword: 'Quand' as const, text: 'il ouvre le planning' },
      { keyword: 'Et' as const, text: 'il zoome' },
      { keyword: 'Alors' as const, text: 'le planning s’affiche en 5 secondes' },
      { keyword: 'Étant donné que' as const, text: 'un autre contexte' },
    ];
    const criteria = story.acceptanceCriteria.map((s, i) => (i === 0 ? { ...s, steps } : s));
    expect(failing({ ...story, acceptanceCriteria: criteria })).toEqual([
      'step-order',
      'single-action',
    ]);
  });

  it('signale un mot vague sans seuil, pas avec un seuil', () => {
    expect(vagueWordsIn('le planning s’affiche rapidement et correctement')).toEqual([
      'rapidement',
      'correctement',
    ]);
    expect(vagueWordsIn('un fichier propre et rapide (etc.)')).toEqual(['rapide', 'etc.']);
    expect(uiWordsIn('il clique sur le bouton Partager')).toEqual(['clique', 'bouton']);
    const story = sampleStory();
    const vague = story.acceptanceCriteria.map((s, i) =>
      i === 0
        ? {
            ...s,
            steps: s.steps.map((st, j) =>
              j === 2 ? { ...st, text: 'le planning s’affiche rapidement' } : st,
            ),
          }
        : s,
    );
    expect(failing({ ...story, acceptanceCriteria: vague })).toEqual(['vague-words']);
    const measured = story.acceptanceCriteria.map((s, i) =>
      i === 0
        ? {
            ...s,
            steps: s.steps.map((st, j) =>
              j === 2
                ? { ...st, text: 'le planning s’affiche rapidement, en moins de 5 secondes' }
                : st,
            ),
          }
        : s,
    );
    expect(failing({ ...story, acceptanceCriteria: measured })).toEqual([]);
  });

  it('vérifie les ancres : stories de référence, points du backlog, cohérence', () => {
    const story = sampleStory();
    const e = story.estimation;
    expect(
      failing({
        ...story,
        estimation: {
          ...e,
          anchors: [{ ...e.anchors[0], backlogId: 'JAL-118' }] as typeof e.anchors,
        },
      }),
    ).toEqual(['anchors']);
    expect(failing({ ...story, estimation: { ...e, points: 5 } })).toEqual(['anchor-coherence']);
    const wrongPoints = e.anchors.map((a) =>
      a.backlogId === 'JAL-127' ? { ...a, points: 8 as const } : a,
    );
    expect(failing({ ...story, estimation: { ...e, anchors: wrongPoints } })).toEqual(['anchors']);
  });

  it('signale des tranches qui ne totalisent pas l’estimation', () => {
    const story = sampleStory();
    const slice = { title: 'T', asA: 'a', iWant: 'b', soThat: 'c', scope: 'd' };
    const split = (points: Array<1 | 2 | 3 | 5 | 8 | 13>) => ({
      reason: 'r',
      pattern: 'paths' as const,
      stories: points.map((p, i) => ({ ...slice, title: `T${i}`, points: p })),
      createdStoryIds: [],
    });
    expect(failing({ ...story, split: split([5, 3]) })).toEqual([]);
    expect(failing({ ...story, split: split([8, 5, 5]) })).toEqual(['split-sum']);
  });

  it('exige un découpage à 13 points', () => {
    const story = sampleStory();
    const anchors = story.estimation.anchors.map((a) =>
      a.backlogId === 'JAL-127'
        ? { ...a, comparison: 'similar' as const }
        : { ...a, comparison: 'larger' as const },
    );
    expect(failing({ ...story, estimation: { ...story.estimation, points: 13, anchors } })).toEqual(
      ['split'],
    );
  });

  it('vérifie les preuves, les références et les items du backlog cités', () => {
    const story = sampleStory();
    expect(failing({ ...story, context: `${story.context} Voir [FB-9999].` })).toEqual([
      'references',
    ]);
    expect(failing({ ...story, dependencies: ['JAL-999 : un item inventé'] })).toEqual([
      'backlog-refs',
    ]);
    const [ev] = story.evidence;
    if (!ev) throw new Error('preuve attendue');
    expect(
      failing({
        ...story,
        evidence: [{ ...ev, quote: 'une citation inventée' }, ...story.evidence.slice(1)],
      }),
    ).toEqual(['evidence-exact']);
    expect(
      failing({
        ...story,
        evidence: [],
        context: 'Sans preuve.',
        acceptanceCriteria: story.acceptanceCriteria.map((s) => ({ ...s, sourceFeedbackIds: [] })),
      }),
    ).toEqual(['evidence-present']);
  });

  it('distingue les chiffres des sources des chiffres inventés ou proposés', () => {
    const story = sampleStory();
    expect(failing({ ...story, context: 'Les gros plannings bloquent 12 comptes.' })).toEqual([
      'context-figures',
    ]);
    const questions = story.openQuestions.filter((q) => !q.includes('5 secondes'));
    expect(failing({ ...story, openQuestions: questions })).toEqual(['proposed-thresholds']);
  });

  it('rend les problèmes en phrases, pour la révision', () => {
    const story = { ...sampleStory(), personaId: 'astronaute' };
    expect(checkProblems(validateStory(story, ctx))).toEqual([
      'Persona du workspace : persona inconnu : astronaute',
    ]);
  });

  it('INVEST : S et T par le code, E rabaissé par une estimation non ancrée', () => {
    const workspace = demoWorkspace();
    const story = sampleStory();
    const letters = (s: UserStory) =>
      Object.fromEntries(s.invest.map((c) => [c.criterion, [c.ok, c.source]]));
    expect(letters(story)).toEqual({
      independent: [true, 'model'],
      negotiable: [true, 'model'],
      valuable: [true, 'model'],
      estimable: [true, 'model'],
      small: [true, 'code'],
      testable: [true, 'code'],
    });
    const unanchored = refreshStory(
      {
        ...story,
        estimation: { ...story.estimation, anchors: story.estimation.anchors.slice(0, 1) },
      },
      { workspace, feedbackTexts: null },
    ).story;
    expect(letters(unanchored).estimable).toEqual([false, 'code']);
    const big = refreshStory(
      {
        ...story,
        estimation: {
          ...story.estimation,
          points: 13,
          anchors: story.estimation.anchors.map((a) => ({
            ...a,
            comparison: a.points === 13 ? 'similar' : 'larger',
          })),
        },
      },
      { workspace, feedbackTexts: null },
    ).story;
    expect(letters(big).small).toEqual([false, 'code']);
    expect(big.invest.find((c) => c.criterion === 'small')?.comment).toMatch(/50\s%\sd’un sprint/);
  });

  it('Definition of Ready : une aide qui dit ce qui manque', () => {
    const story = sampleStory();
    const items = Object.fromEntries(story.definitionOfReady.map((r) => [r.item, r.ok]));
    expect(items['Questions ouvertes tranchées']).toBe(false);
    expect(items['Relue et validée par le PO']).toBe(false);
    expect(items['Critères d’acceptation testables']).toBe(true);
    expect(items['Estimée par comparaison à deux stories de référence']).toBe(true);
    expect(
      story.definitionOfReady.find((r) => r.item === 'Questions ouvertes tranchées')?.note,
    ).toBe('2 questions à trancher avec l’équipe.');
  });
});
