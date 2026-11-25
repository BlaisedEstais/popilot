import { readFileSync } from 'node:fs';
import { structuredOutputProblems } from '@popilot/ai/schema-check.ts';
import { buildStoryInput } from '@popilot/core/stories/input.ts';
import { describe, expect, it } from 'vitest';
import {
  callHigh,
  GENERIC_INSTRUCTIONS,
  genericPrompt,
  itemHigh,
  judgePrompt,
  judgeSources,
  judgeSystem,
  measureScenarios,
  restrictOracle,
  scenariosOfMarkdown,
  storyForPairJudge,
  testItems,
} from '../../../evals/formaliser/comparaison.ts';
import {
  agreement,
  combineOrders,
  type PairVerdict,
  PairVerdictSchema,
  sideOf,
  sidesOf,
  signTest,
  tally,
  verdictProblems,
  wilson,
} from '../../../evals/formaliser/paires.ts';
import { loadOracle } from '../../../evals/oracle.ts';
import { sampleStory } from './factory.ts';

describe('comparaison par paires : les ordres et les chiffres', () => {
  it('ramène A et B à l’outil, selon l’ordre de présentation', () => {
    expect(sideOf('A', 'AB')).toBe('boussole');
    expect(sideOf('B', 'AB')).toBe('generique');
    expect(sideOf('A', 'BA')).toBe('generique');
    expect(sideOf('B', 'BA')).toBe('boussole');
    expect(sideOf('egalite', 'BA')).toBe('egalite');
  });

  it('ne compte une victoire que si les deux ordres la donnent (règle prudente)', () => {
    expect(combineOrders('boussole', 'boussole')).toBe('boussole');
    expect(combineOrders('generique', 'generique')).toBe('generique');
    expect(combineOrders('boussole', 'generique')).toBe('egalite');
    expect(combineOrders('boussole', 'egalite')).toBe('egalite');
    expect(tally(['boussole', 'egalite', 'generique', 'boussole'])).toEqual({
      wins: 2,
      ties: 1,
      losses: 1,
    });
  });

  it('donne l’intervalle de Wilson, le test du signe et l’accord entre juges', () => {
    const round = (x: number) => Math.round(x * 100) / 100;
    const ci = wilson(4, 4);
    expect([round(ci.low), round(ci.high)]).toEqual([0.51, 1]);
    const half = wilson(2, 4);
    expect([round(half.low), round(half.high)]).toEqual([0.15, 0.85]);
    expect(signTest(4, 0)).toBeCloseTo(0.125);
    expect(signTest(3, 1)).toBeCloseTo(0.625);
    expect(signTest(0, 0)).toBe(1);
    expect(agreement(['boussole', 'generique'], ['boussole', 'generique'])).toEqual({
      n: 2,
      agree: 1,
      kappa: 1,
    });
    const partial = agreement(
      ['boussole', 'boussole', 'egalite', 'generique'],
      ['boussole', 'egalite', 'egalite', 'boussole'],
    );
    expect(partial.agree).toBe(0.5);
    // Hasard attendu : 0,5 × 0,5 + 0,25 × 0,5 + 0,25 × 0 = 0,375 ; kappa = 0,125 / 0,625.
    expect(partial.kappa).toBeCloseTo(0.2);
  });

  it('a un format de réponse accepté par les sorties structurées, chaque critère une fois', () => {
    expect(structuredOutputProblems(PairVerdictSchema)).toEqual([]);
    const verdict: PairVerdict = {
      criteria: (['G1', 'G2', 'G3', 'G4', 'G5', 'G6'] as const).map((criterion) => ({
        criterion,
        better: 'A' as const,
        why: 'Parce que.',
      })),
      overall: { better: 'B', why: 'Parce que.' },
    };
    expect(verdictProblems(verdict)).toEqual([]);
    expect(sidesOf(verdict, 'BA').ensemble.side).toBe('boussole');
    expect(verdictProblems({ ...verdict, criteria: verdict.criteria.slice(1) })).toEqual([
      'criteria : le critère G1 doit apparaître une fois (0 fois)',
    ]);
  });

  it('estime le coût d’un appel d’après les plus chers déjà vus', () => {
    expect(callHigh('opus', [])).toBe(0.12);
    expect(itemHigh([])).toBe(0.94);
  });
});

// The demo dataset and its oracle, as the comparison reads them.
const oracle = await loadOracle('data/demo');
const tuned = new Set(
  (
    JSON.parse(readFileSync('tests/fixtures/formaliser/jeu.json', 'utf8')) as {
      feedbacks: Array<{ channel: string; sourceId: string }>;
    }
  ).feedbacks.map((f) => `${f.channel}:${f.sourceId}`),
);
const items = testItems(oracle.groundTruth, tuned);
const data = restrictOracle(oracle, oracle.workspace, new Set(items.flatMap((t) => t.keys)));
const ws = oracle.workspace;

describe('comparaison par paires : les items et ce que chacun lit', () => {
  it('prend les items de la règle écrite avant : hors mise au point, moitié « test »', () => {
    expect(items.map((t) => [t.itemId, t.keys.length, t.accounts])).toEqual([
      ['JAL-124', 6, 5],
      ['JAL-140', 3, 3],
      ['JAL-145', 3, 2],
      ['JAL-151', 3, 2],
      ['N-005', 3, 1],
    ]);
    // Aucun retour du jeu de mise au point, aucune des trois histoires de mise au point.
    for (const t of items) for (const key of t.keys) expect(tuned.has(key)).toBe(false);
    expect(items.map((t) => t.gtId)).not.toEqual(expect.arrayContaining(['GT-01']));
  });

  it('donne au générique la même matière brute, sans chiffres calculés ni stories de référence', () => {
    const input = buildStoryInput(data, 'JAL-124');
    const prompt = genericPrompt(input, ws.demoToday);
    for (const v of input.verbatims) expect(prompt).toContain(v.text.slice(0, 80));
    expect(prompt).toContain('JAL-124');
    expect(prompt).not.toMatch(/ARR|Faits calculés|référence/u);
    const reference = ws.backlog.find((b) => b.isReference);
    expect(prompt).not.toContain(reference?.title ?? '§');
    expect(GENERIC_INSTRUCTIONS).toContain('Gherkin');
  });

  it('cache au juge le nom de l’outil : ni « Boussole » ni marque d’IA', () => {
    const input = buildStoryInput(data, 'JAL-140');
    const story = storyForPairJudge(sampleStory());
    const prompt = judgePrompt(judgeSources(input, ws), story, 'Une autre story.');
    for (const text of [judgeSystem(ws), prompt]) {
      expect(text).not.toMatch(/boussole/iu);
      expect(text).not.toMatch(/générée? par (?:l’)?IA/iu);
    }
    expect(prompt).toContain('Faits calculés (exacts) :');
    expect(prompt).toContain('<story id="A">');
  });

  it('mesure les scénarios des deux bras de la même façon', () => {
    const markdown = [
      '```gherkin',
      'Scénario: déplacer une barre',
      '  Étant donné que le planning contient 1 100 tâches',
      '  Quand le conducteur déplace une barre',
      '  Alors la barre reste à la nouvelle date',
      '  Mais si le changement échoue, un message s’affiche',
      '  Sauf si le planning est verrouillé',
      '```',
    ].join('\n');
    const parsed = scenariosOfMarkdown(markdown);
    expect(measureScenarios(parsed.scenarios, parsed.errors.length)).toEqual({
      scenarios: 1,
      unreadable: 1,
      branches: 1,
      multipleActions: 0,
      vagueSteps: 0,
    });
  });
});
