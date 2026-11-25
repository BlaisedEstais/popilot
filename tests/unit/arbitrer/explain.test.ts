import type {
  ItemRecord,
  Moscow,
  RiceImpact,
  ScoreProposal,
} from '@popilot/core/prioritization.ts';
import {
  allDivergences,
  type ExplainContext,
  explainRank,
  itemDivergences,
} from '@popilot/core/scoring/explain.ts';
import { buildPriorityItems } from '@popilot/core/scoring/items.ts';
import { rankAll } from '@popilot/core/scoring/ranking.ts';
import { presetById } from '@popilot/core/scoring/weighted.ts';
import { describe, expect, it } from 'vitest';
import { fixtureContext } from '../../fixtures/arbitrer/jeu.ts';
import { plain } from './helpers.ts';

/** Hand-written proposals, plausible, to exercise the explanations (not the model's). */
function proposal(
  impact: RiceImpact,
  moscow: Moscow,
  align: [number, number, number],
  effort: number | null,
  workaround: string | null = null,
): ScoreProposal {
  return {
    impact: { value: impact, rationale: 'Proposition écrite pour le test.', feedbackIds: [] },
    moscow: {
      category: moscow,
      ifNotDone: 'Ce qui arrive sans lui.',
      workaround,
      rule: `${moscow} : règle de test`,
    },
    alignment: [
      { objectiveId: 'O1', score: align[0], rationale: 'Test.' },
      { objectiveId: 'O2', score: align[1], rationale: 'Test.' },
      { objectiveId: 'O3', score: align[2], rationale: 'Test.' },
    ],
    effort: effort === null ? null : { points: effort as 8, anchors: [], rationale: 'Test.' },
    reasons: [{ text: 'Raison du modèle.', feedbackIds: [] }],
    wouldChangeIf: ['Une estimation de l’équipe.'],
    model: 'test',
    at: '2026-11-27T09:00:00.000Z',
    replayed: false,
    costUsd: 0,
    evidenceIds: [],
  };
}

const RECORDS: ItemRecord[] = [
  ['N-001', proposal(3, 'must', [2, 2, 0], 8)],
  ['JAL-134', proposal(3, 'must', [0, 3, 0], null)],
  ['JAL-135', proposal(2, 'should', [0, 3, 0], 8, 'Exports manuels des connexions')],
  ['JAL-118', proposal(2, 'should', [2, 1, 1], 8, 'Captures d’écran')],
  ['N-005', proposal(2, 'could', [1, 0, 0], 5, 'Import XML puis export manuel')],
  ['JAL-145', proposal(2, 'should', [3, 0, 0], 8, 'Excel')],
  ['JAL-124', proposal(2, 'could', [2, 1, 0], 20, 'Carnet papier puis ressaisie')],
  ['JAL-140', proposal(0.5, 'could', [1, 0, 1], null, 'Filtres de messagerie')],
  ['JAL-141', proposal(1, 'could', [1, 1, 0], 8, 'Slack ou e-mail')],
  ['JAL-143', proposal(1, 'should', [1, 0, 2], null, 'Dupliquer un projet')],
  ['N-015', proposal(1, 'should', [3, 0, 0], 5, 'Retraitement Excel')],
  ['JAL-151', proposal(2, 'should', [2, 0, 0], null, 'Se reconnecter')],
  ['JAL-153', proposal(0.25, 'could', [0, 0, 0], null, 'Compter à la main')],
  ['JAL-144', proposal(1, 'should', [0, 0, 3], null, 'Accompagnement par le support')],
  ['JAL-150', proposal(0.5, 'could', [0, 0, 0], null, 'Garder l’ancienne bibliothèque')],
].map(([itemId, p]) => ({ itemId: itemId as string, proposal: p as ScoreProposal, overrides: [] }));

function explainContext(
  weights = presetById('balanced').weights,
  focus: string | null = null,
): ExplainContext {
  const ctx = fixtureContext({ live: false, records: RECORDS });
  const { items } = buildPriorityItems(ctx);
  const settings = { weights, objectiveFocus: focus, team: ctx.workspace.team };
  return {
    items,
    rankings: rankAll(
      items.map((i) => i.row),
      settings,
    ),
    settings,
    objectives: ctx.workspace.objectives.map((o) => ({ id: o.id, label: o.label })),
  };
}

const get = (ctx: ExplainContext, id: string) => {
  const item = ctx.items.find((i) => i.id === id);
  if (!item) throw new Error(id);
  return item;
};

describe('pourquoi les frameworks divergent (règles écrites, chiffres à l’appui)', () => {
  it('le SSO : bas en RICE (peu de comptes, effort élevé), haut avec le preset Enterprise, et RICE ne voit pas l’ARR potentiel', () => {
    const enterprise = presetById('enterprise');
    const ctx = explainContext(enterprise.weights, 'O2');
    const sso = get(ctx, 'JAL-134');
    const divergences = itemDivergences(sso, ctx);
    const riceWeighted = divergences.find((d) => d.pair === 'rice_weighted');
    expect(riceWeighted?.text).toMatch(
      /^RICE le classe \d+e \(peu de comptes \(2\) et effort élevé \(13 points\)\)/,
    );
    expect(plain(riceWeighted?.text)).toContain(
      'RICE ne voit pas 332 736 € d’ARR potentiel chez 3 prospects',
    );
    expect(ctx.rankings.weighted.rank.get('JAL-134')).toBeLessThanOrEqual(3);
  });

  it('un Must mal classé en RICE, un Could bien classé en RICE : la divergence s’explique', () => {
    const ctx = explainContext();
    const texts = allDivergences(ctx).map((d) => d.text);
    expect(
      texts.some((t) => t.startsWith('Must (') && t.includes('alors que RICE le classe')),
    ).toBe(true);
    const offline = itemDivergences(get(ctx, 'JAL-124'), ctx);
    for (const d of offline) expect(d.text).not.toContain('undefined');
  });

  it('un item sans demande client : RICE ne voit pas l’objectif où il est décisif', () => {
    const ctx = explainContext();
    const sample = get(ctx, 'JAL-144');
    const d = itemDivergences(sample, ctx).find((x) => x.pair === 'rice_weighted');
    if (d) expect(d.text).toContain('aucun compte client ne l’a demandé');
    expect(ctx.rankings.riceScores.get('JAL-144')).toBe(0);
  });
});

describe('pourquoi ce rang', () => {
  it('donne la formule, les faits calculés, les raisons du modèle et ce qui ferait bouger le rang', () => {
    const ctx = explainContext();
    const gantt = explainRank(get(ctx, 'N-001'), 'rice', ctx);
    expect(gantt.formula).toBe('9 comptes × 3 (massif) × 80 % ÷ 0,6 sem. (8 points) = 35,1');
    expect(gantt.facts[0]).toBe(
      '9 comptes clients sur 90 jours, dont 2 Enterprise (Groupe Ardanel, Solvane Industries), soit 985 utilisateurs.',
    );
    expect(
      gantt.facts.some((f) =>
        f.startsWith('Bloqués maintenant (urgence critique) : Groupe Ardanel, Solvane Industries'),
      ),
    ).toBe(true);
    expect(gantt.facts.some((f) => f.startsWith('Émergent : 11 occurrences du 21 nov.'))).toBe(
      true,
    );
    expect(gantt.reasons).toEqual([{ text: 'Raison du modèle.', evidence: [] }]);
    expect(gantt.sensitivity.at(-1)).toMatch(
      /^Rang selon les presets : Équilibré \d+e?r?, Rétention/,
    );
  });

  it('calcule le seuil qui ferait passer un item devant celui qui le précède en RICE', () => {
    const ctx = explainContext();
    const second = ctx.rankings.rice.order[1] as string;
    const e = explainRank(get(ctx, second), 'rice', ctx);
    expect(e.sensitivity[0]).toMatch(/^Passerait devant « .+ » \(1er en RICE\) avec /);
    expect(e.sensitivity[0]).toMatch(/ ou [^,]+\.$/);
  });

  it('le score pondéré se lit critère par critère', () => {
    const ctx = explainContext();
    const e = explainRank(get(ctx, 'JAL-134'), 'weighted', ctx);
    expect(e.formula).toMatch(/^\d+\/100 = \(demande 0,\d\d × 3 \+ valeur /);
    expect(e.formula).toContain('÷ 15');
  });
});
