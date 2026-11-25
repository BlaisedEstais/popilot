import { RankingSnapshotSchema } from '@popilot/core/prioritization.ts';
import { buildPriorityItems } from '@popilot/core/scoring/items.ts';
import { diffRankings, makeSnapshot, ownCauses } from '@popilot/core/scoring/snapshot.ts';
import { presetById } from '@popilot/core/scoring/weighted.ts';
import { describe, expect, it } from 'vitest';
import { fixtureContext } from '../../fixtures/arbitrer/jeu.ts';
import { plain, row, TEAM } from './helpers.ts';

const BALANCED = presetById('balanced').weights;
const label = (id: string) => `retour ${id}`;
const options = (framework: 'rice' | 'weighted' = 'weighted') => ({
  framework,
  weights: BALANCED,
  objectiveFocus: null,
  team: TEAM,
  fromSnapshotId: 'P-001',
  toSnapshotId: 'current',
  label,
});

describe('les causes d’un mouvement', () => {
  it('nomme chaque entrée qui a changé, avec les chiffres', () => {
    const before = row('SSO', { reach: 2, potentialArrEUR: 332_736, evidenceIds: ['FB-0001'] });
    const after = row('SSO', {
      reach: 2,
      potentialArrEUR: 577_536,
      evidenceIds: ['FB-0001', 'FB-0099'],
      urgency: { points: 2, critical: 0, high: 1, churn: 0, sales: 1, emerging: false },
    });
    const texts = ownCauses(before, after, label).map((c) => plain(c.text));
    expect(texts).toEqual([
      '+1 retour : FB-0099 (retour FB-0099)',
      'ARR potentiel 332 736 € → 577 536 €',
      'urgence 0 → 2 points (+1 vente bloquée, +1 compte en urgence haute)',
    ]);
  });
});

describe('le diff entre deux classements', () => {
  it('un item qui monte, celui qu’il dépasse, et un nouveau', () => {
    const before = [row('A', { title: 'Alpha', reach: 10 }), row('B', { title: 'Bêta', reach: 5 })];
    const after = [
      row('A', { title: 'Alpha', reach: 10 }),
      row('B', { title: 'Bêta', reach: 20, evidenceIds: ['FB-0007'] }),
      row('C', { title: 'Gamma', reach: 1, evidenceIds: ['FB-0008'] }),
    ];
    const diff = diffRankings(before, after, options('rice'));
    const byId = Object.fromEntries(diff.changes.map((c) => [c.itemId, c]));
    expect(byId.C).toMatchObject({ change: 'new', fromRank: null, toRank: 3 });
    expect(byId.B).toMatchObject({ change: 'up', fromRank: 2, toRank: 1 });
    expect(byId.B?.cause).toContain('portée 5 → 20 comptes');
    expect(byId.A).toMatchObject({ change: 'down', fromRank: 1, toRank: 2 });
    expect(byId.A?.cause).toContain('dépassé par « Bêta » (+1 retour');
    expect(diff.changes[0]?.itemId).toBe('C');
  });

  it('un item qui garde son rang mais dont les entrées changent apparaît, un item inchangé non', () => {
    const before = [row('A', { reach: 10 }), row('B', { reach: 1 })];
    const after = [row('A', { reach: 10, evidenceIds: ['FB-0003'] }), row('B', { reach: 1 })];
    const diff = diffRankings(before, after, options('rice'));
    expect(diff.changes.map((c) => [c.itemId, c.change])).toEqual([['A', 'same']]);
  });

  it('un item qui sort du classement est signalé', () => {
    const diff = diffRankings([row('A'), row('B')], [row('A')], options());
    expect(diff.changes.find((c) => c.itemId === 'B')).toMatchObject({
      change: 'removed',
      toRank: null,
    });
  });

  it('les deux classements sont recalculés avec les mêmes poids : un curseur bougé ne fait pas de faux mouvement', () => {
    const rows = [
      row('A', { reach: 10, effortPoints: 13 }),
      row('B', { reach: 2, effortPoints: 1 }),
    ];
    expect(diffRankings(rows, rows, options()).changes).toEqual([]);
  });

  it('sur le jeu factice : après le direct, le SSO gagne un prospect, le partage un compte, GT-20 apparaît', () => {
    const morning = buildPriorityItems(fixtureContext({ live: false, records: [] })).items;
    const live = buildPriorityItems(fixtureContext({ live: true, records: [] })).items;
    const snapshot = makeSnapshot(
      morning.map((i) => i.row),
      {
        id: 'P-001',
        takenAt: '2026-11-27T09:00:00.000Z',
        trigger: 'live',
        label: 'Avant le courrier du jour',
        weights: BALANCED,
        objectiveFocus: null,
      },
    );
    expect(RankingSnapshotSchema.parse(snapshot).rows).toHaveLength(morning.length);
    const diff = diffRankings(
      snapshot.rows,
      live.map((i) => i.row),
      options(),
    );
    const byId = Object.fromEntries(diff.changes.map((c) => [c.itemId, c]));
    expect(byId['N-020']?.change).toBe('new');
    expect(plain(byId['JAL-134']?.cause)).toContain('ARR potentiel 332 736 € → 577 536 €');
    expect(byId['JAL-118']?.cause).toContain('portée 13 → 14 comptes');
    expect(byId['N-001']?.cause).toContain('+1 client qui menace de partir');
  });
});
