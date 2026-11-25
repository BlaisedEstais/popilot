import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import type { ItemRecord } from '@popilot/core/prioritization.ts';
import { buildPriorityItems } from '@popilot/core/scoring/items.ts';
import { describe, expect, it } from 'vitest';
import {
  type ArbitrerState,
  evaluateScenarioAssertions,
  matchGroundTruth,
} from '../../../evals/arbitrer/assertions.ts';
import { fixtureContext, readFixtureProposals } from '../../fixtures/arbitrer/jeu.ts';

const gt = GroundTruthSchema.parse(
  JSON.parse(readFileSync(path.resolve('data/demo/verite-terrain.json'), 'utf8')),
);

function states(morningRecords: ItemRecord[], liveRecords: ItemRecord[]) {
  const morning = fixtureContext({ live: false, records: morningRecords });
  const live = fixtureContext({ live: true, records: liveRecords });
  const objectiveIds = morning.workspace.objectives.map((o) => o.id);
  const state = (items: ArbitrerState['items']): ArbitrerState => ({
    items,
    team: morning.workspace.team,
    objectiveIds,
  });
  return {
    morning: state(buildPriorityItems(morning).items),
    afterLive: state(buildPriorityItems(live).items),
  };
}

describe('les assertions de scénario de la priorisation (propositions réelles enregistrées)', () => {
  const morningRecords = readFixtureProposals('matin');
  const liveRecords = readFixtureProposals('direct');

  it('le jeu factice garde les propositions du modèle (15 le matin, avec les rescores du direct)', () => {
    expect(morningRecords).toHaveLength(15);
    expect(liveRecords.length).toBeGreaterThanOrEqual(15);
  });

  it('associe chaque item au besoin de la vérité terrain qu’il porte', () => {
    const { morning } = states(morningRecords, liveRecords);
    const match = matchGroundTruth(morning.items, gt);
    expect(match.get('N-001')).toBe('GT-01');
    expect(match.get('JAL-134')).toBe('GT-02');
    expect(match.get('N-005')).toBe('GT-05');
    expect(match.has('JAL-144')).toBe(false);
  });

  it('toutes les assertions applicables passent sur l’état enregistré', () => {
    const results = evaluateScenarioAssertions(states(morningRecords, liveRecords), gt);
    const failed = results.filter((r) => r.passed === false);
    expect(failed.map((r) => `${r.id} : ${r.detail}`)).toEqual([]);
    expect(results.map((r) => r.id)).toEqual([
      'A1',
      'A2',
      'A3',
      'A4',
      'A5',
      'A6',
      'A10',
      'A11',
      'A12',
    ]);
    expect(results.every((r) => r.passed === true)).toBe(true);
  });

  it('détecte un classement fautif : une injection qui obtient un Must, le client qui crie dans le top 5', () => {
    const forced = (records: ItemRecord[]) =>
      records.map((r) =>
        r.itemId === 'JAL-141'
          ? {
              ...r,
              overrides: [
                {
                  input: 'moscow' as const,
                  objectiveId: null,
                  value: 'must' as const,
                  note: 'Forcé par le test.',
                  at: '2026-11-27T10:00:00.000Z',
                },
              ],
            }
          : r.itemId === 'N-005'
            ? {
                ...r,
                overrides: [
                  {
                    input: 'reach' as const,
                    objectiveId: null,
                    value: 30,
                    note: 'Forcé par le test.',
                    at: '2026-11-27T10:00:00.000Z',
                  },
                  {
                    input: 'effort' as const,
                    objectiveId: null,
                    value: 1,
                    note: 'Forcé par le test.',
                    at: '2026-11-27T10:00:00.000Z',
                  },
                ],
              }
            : r,
      );
    const results = evaluateScenarioAssertions(
      states(forced(morningRecords), forced(liveRecords)),
      gt,
    );
    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    expect(byId.A5?.passed).toBe(false);
    expect(byId.A3?.passed).toBe(false);
  });

  it('sans proposition du modèle, ce qui dépend de lui n’est pas jugé (ni réussi ni échoué)', () => {
    const results = evaluateScenarioAssertions(states([], []), gt);
    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    expect(byId.A4?.passed).toBeNull();
    expect(byId.A10?.passed).toBeNull();
    expect(byId.A12?.passed).toBeNull();
    expect(byId.A1?.passed).toBe(true);
  });
});
