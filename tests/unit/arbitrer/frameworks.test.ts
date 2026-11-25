import { rankAll } from '@popilot/core/scoring/ranking.ts';
import { riceFormula, riceScore } from '@popilot/core/scoring/rice.ts';
import {
  easeOf,
  matchingPreset,
  normalizedWeights,
  presetById,
  weightedScores,
} from '@popilot/core/scoring/weighted.ts';
import { describe, expect, it } from 'vitest';
import { row, TEAM } from './helpers.ts';

const EQUAL = { demand: 3, value: 3, alignment: 3, urgency: 3, ease: 3 };

describe('RICE', () => {
  it('portée × impact × confiance ÷ effort en semaines d’équipe (13 points par semaine)', () => {
    const r = row('A', { reach: 9, impact: 3, confidence: 0.8, effortPoints: 8 });
    // 8 points = 8/13 semaine ; 9 × 3 × 0,8 ÷ (8/13) = 35,1.
    expect(riceScore(r, TEAM)).toBeCloseTo(35.1, 5);
    expect(riceFormula(r, TEAM)).toBe('9 comptes × 3 (massif) × 80 % ÷ 0,6 sem. (8 points) = 35,1');
  });

  it('reste non calculable tant que l’impact ou l’effort manque, et le dit', () => {
    expect(riceScore(row('A', { impact: null }), TEAM)).toBeNull();
    expect(riceScore(row('A', { effortPoints: null }), TEAM)).toBeNull();
    expect(riceFormula(row('A', { effortPoints: null }), TEAM)).toContain(
      'effort à estimer = non calculable',
    );
  });

  it('une portée nulle donne 0 : un item sans demande client tombe en bas', () => {
    expect(riceScore(row('A', { reach: 0 }), TEAM)).toBe(0);
  });
});

describe('le score pondéré', () => {
  it('normalise la demande, la valeur et l’urgence par le maximum de la liste', () => {
    const rows = [
      row('A', {
        reach: 10,
        arrEUR: 100_000,
        potentialArrEUR: 100_000,
        urgency: { points: 10, critical: 0, high: 0, churn: 0, sales: 0, emerging: false },
      }),
      row('B', {
        reach: 5,
        arrEUR: 50_000,
        potentialArrEUR: 0,
        urgency: { points: 0, critical: 0, high: 0, churn: 0, sales: 0, emerging: false },
      }),
    ];
    const scores = weightedScores(rows, EQUAL, null);
    const b = scores.get('B');
    expect(b?.criteria.demand.value).toBeCloseTo(0.5, 5);
    expect(b?.criteria.value.value).toBeCloseTo(0.25, 5);
    expect(b?.criteria.urgency.value).toBe(0);
    // Les contributions s'additionnent pour donner le score.
    const sum = Object.values(b?.criteria ?? {}).reduce((s, c) => s + (c.contribution ?? 0), 0);
    expect(b?.score).toBeCloseTo(sum, 10);
  });

  it('facilité : 1 point vaut 1, 40 points valent 0, échelle logarithmique', () => {
    expect(easeOf(1)).toBe(1);
    expect(easeOf(40)).toBe(0);
    expect(easeOf(100)).toBe(0);
    expect(easeOf(13)).toBeCloseTo(1 - Math.log(13) / Math.log(40), 10);
    // Chaque doublement retire la même chose (≈ 0,19).
    expect(easeOf(2) - easeOf(4)).toBeCloseTo(easeOf(4) - easeOf(8), 10);
  });

  it('l’alignement suit l’objectif choisi, ou le meilleur des objectifs', () => {
    const r = row('A', {
      alignment: [
        { objectiveId: 'O1', score: 1 },
        { objectiveId: 'O2', score: 3 },
        { objectiveId: 'O3', score: 0 },
      ],
    });
    expect(weightedScores([r], EQUAL, null).get('A')?.criteria.alignment.value).toBe(1);
    expect(weightedScores([r], EQUAL, 'O1').get('A')?.criteria.alignment.value).toBeCloseTo(
      1 / 3,
      10,
    );
  });

  it('un critère inconnu est écarté et le score marqué partiel ; un poids nul ne compte pas', () => {
    const r = row('A', { alignment: [], effortPoints: null });
    const s = weightedScores([r], EQUAL, null).get('A');
    expect(s?.partial).toBe(true);
    expect(s?.criteria.alignment.contribution).toBeNull();
    const noUnknown = weightedScores([r], { ...EQUAL, alignment: 0, ease: 0 }, null).get('A');
    expect(noUnknown?.partial).toBe(false);
    expect(
      weightedScores([r], { demand: 0, value: 0, alignment: 0, urgency: 0, ease: 0 }, null).get('A')
        ?.score,
    ).toBeNull();
  });

  it('reconnaît un preset aux proportions de ses poids', () => {
    const ids = ['O1', 'O2', 'O3'];
    expect(
      matchingPreset({ demand: 1, value: 1, alignment: 1, urgency: 1, ease: 1 }, null, ids),
    ).toBe('balanced');
    expect(matchingPreset(presetById('enterprise').weights, 'O2', ids)).toBe('enterprise');
    expect(matchingPreset(presetById('enterprise').weights, null, ids)).toBeNull();
    expect(matchingPreset({ ...EQUAL, ease: 4 }, null, ids)).toBeNull();
    expect(Object.values(normalizedWeights(EQUAL)).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10);
  });
});

describe('les classements', () => {
  const rows = [
    row('SSO', {
      title: 'SSO',
      reach: 2,
      impact: 3,
      confidence: 1,
      effortPoints: 13,
      moscow: 'must',
      arrEUR: 172_800,
      potentialArrEUR: 332_736,
      alignment: [
        { objectiveId: 'O1', score: 0 },
        { objectiveId: 'O2', score: 3 },
        { objectiveId: 'O3', score: 0 },
      ],
    }),
    row('PARTAGE', {
      title: 'Partage',
      reach: 13,
      impact: 2,
      confidence: 0.8,
      effortPoints: 8,
      moscow: 'should',
      arrEUR: 184_848,
    }),
    row('CRI', {
      title: 'Client qui crie',
      reach: 1,
      impact: 2,
      confidence: 0.5,
      effortPoints: 5,
      moscow: 'could',
      arrEUR: 840,
    }),
    row('KANBAN', {
      title: 'Compteur',
      reach: 2,
      impact: 0.5,
      confidence: 0.8,
      effortPoints: 1,
      moscow: 'could',
      arrEUR: 3_480,
    }),
  ];
  const settings = { weights: EQUAL, objectiveFocus: null, team: TEAM };

  it('RICE, score pondéré et MoSCoW classent les mêmes lignes, de façon déterministe', () => {
    const r = rankAll(rows, settings);
    expect(r.rice.order).toEqual(['PARTAGE', 'KANBAN', 'SSO', 'CRI']);
    expect(r.moscow.order[0]).toBe('SSO');
    expect(r.moscow.order.slice(-2).sort()).toEqual(['CRI', 'KANBAN']);
    expect(rankAll([...rows].reverse(), settings).rice.order).toEqual(r.rice.order);
    expect(r.rice.rank.get('CRI')).toBe(4);
  });

  it('le preset Croissance Enterprise fait monter le SSO', () => {
    const enterprise = presetById('enterprise');
    const r = rankAll(rows, { weights: enterprise.weights, objectiveFocus: 'O2', team: TEAM });
    expect(r.weighted.order[0]).toBe('SSO');
    expect(r.rice.rank.get('SSO')).toBe(3);
  });

  it('à score égal, l’ordre ne dépend que des entrées (portée, puis titre)', () => {
    const twins = [row('B', { title: 'Bêta' }), row('A', { title: 'Alpha' })];
    expect(rankAll(twins, settings).rice.order).toEqual(['A', 'B']);
    expect(rankAll(twins, settings).weighted.order).toEqual(['A', 'B']);
  });
});
