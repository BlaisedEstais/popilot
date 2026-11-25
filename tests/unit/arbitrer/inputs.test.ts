import type { ItemRecord, ScoreProposal } from '@popilot/core/prioritization.ts';
import { buildPriorityItems } from '@popilot/core/scoring/items.ts';
import type { UserStory } from '@popilot/core/story.ts';
import { describe, expect, it } from 'vitest';
import { fixtureContext } from '../../fixtures/arbitrer/jeu.ts';

const AT = '2026-11-27T09:00:00.000Z';

function proposal(partial: Partial<ScoreProposal> = {}): ScoreProposal {
  return {
    impact: { value: 2, rationale: 'Gêne forte.', feedbackIds: [] },
    moscow: {
      category: 'should',
      ifNotDone: 'Rien de grave.',
      workaround: 'Excel',
      rule: 'Should : contournement',
    },
    alignment: [
      { objectiveId: 'O1', score: 2, rationale: 'PME.' },
      { objectiveId: 'O2', score: 1, rationale: 'Indirect.' },
      { objectiveId: 'O3', score: 0, rationale: 'Aucun.' },
    ],
    effort: {
      points: 8,
      anchors: [{ backlogId: 'JAL-121', points: 8, comparison: 'similar' }],
      rationale: 'Comme l’import MS Project.',
    },
    reasons: [],
    wouldChangeIf: ['Une estimation de l’équipe.'],
    model: 'claude-opus-5-5',
    at: AT,
    replayed: false,
    costUsd: 0.05,
    evidenceIds: [],
    ...partial,
  };
}

/** Only the fields « Arbitrer » reads (the full story schema belongs to « Formaliser »). */
function story(partial: Partial<UserStory>): UserStory {
  return {
    id: 'US-001',
    itemId: 'N-001',
    backlogId: null,
    needIds: ['N-001'],
    parentId: null,
    title: 'Corriger les lenteurs du Gantt v2',
    personaId: 'conducteur-travaux',
    asA: 'conducteur de travaux',
    iWant: 'ouvrir mon planning en moins de 3 secondes',
    soThat: 'piloter mon chantier',
    context: 'Régression du Gantt v2.',
    evidence: [],
    acceptanceCriteria: [
      {
        title: 'Ouvrir un gros planning',
        steps: [{ keyword: 'Quand', text: 'j’ouvre le planning' }],
      },
    ],
    rules: [],
    edgeCases: [],
    outOfScope: [],
    dependencies: [],
    openQuestions: [],
    estimation: {
      points: 5,
      anchors: [
        { backlogId: 'JAL-115', points: 5, comparison: 'similar', rationale: 'Même ampleur.' },
        { backlogId: 'JAL-121', points: 8, comparison: 'smaller', rationale: 'Plus petit.' },
      ],
      complexityFactors: [],
      confidence: 'medium',
    },
    split: null,
    invest: [],
    definitionOfReady: [],
    status: 'draft',
    version: 1,
    createdAt: AT,
    updatedAt: AT,
    ...partial,
  } as UserStory;
}

const item = (records: ItemRecord[], id: string, stories: UserStory[] = []) => {
  const ctx = { ...fixtureContext({ live: false, records }), stories };
  const found = buildPriorityItems(ctx).items.find((i) => i.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe('l’effort : le PO, puis la story, puis le backlog, puis le modèle', () => {
  it('sans rien, l’effort est à estimer et le RICE attend', () => {
    const gantt = item([], 'N-001');
    expect(gantt.rice.effort).toMatchObject({ value: null, origin: 'pending' });
    expect(gantt.confidenceRule.find((c) => c.criterion === 'estimate')).toMatchObject({
      ok: false,
      detail: 'effort inconnu',
    });
  });

  it('l’estimation du modèle compte, mais n’est pas « fiable » pour la confiance', () => {
    const gantt = item([{ itemId: 'N-001', proposal: proposal(), overrides: [] }], 'N-001');
    expect(gantt.rice.effort).toMatchObject({ value: 8, origin: 'model', ref: 'claude-opus-5-5' });
    expect(gantt.rice.effort.anchors).toHaveLength(1);
    expect(gantt.row.confidence).toBe(0.8);
  });

  it('la story l’emporte sur le modèle ; relue par le PO, elle rend l’estimation fiable', () => {
    const records = [{ itemId: 'N-001', proposal: proposal(), overrides: [] }];
    const draft = item(records, 'N-001', [story({})]);
    expect(draft.rice.effort).toMatchObject({ value: 5, origin: 'story', ref: 'US-001' });
    expect(draft.row.confidence).toBe(0.8);
    const reviewed = item(records, 'N-001', [story({ status: 'reviewed' })]);
    expect(reviewed.row.confidence).toBe(1);
    const accepted = item(records, 'N-001', [story({ status: 'accepted' })]);
    expect(accepted.row.confidence).toBe(1);
  });

  it('une story en brouillon ne remplace pas l’estimation de l’équipe ; relue, elle la remplace', () => {
    const records = [{ itemId: 'JAL-134', proposal: proposal(), overrides: [] }];
    const sso = (status: UserStory['status']) =>
      story({
        itemId: 'JAL-134',
        backlogId: 'JAL-134',
        status,
        estimation: { ...story({}).estimation, points: 8 },
      });
    const draft = item(records, 'JAL-134', [sso('draft')]);
    expect(draft.rice.effort).toMatchObject({ value: 13, origin: 'backlog' });
    expect(draft.confidenceRule.find((c) => c.criterion === 'estimate')?.ok).toBe(true);
    const read = item(records, 'JAL-134', [sso('reviewed')]);
    expect(read.rice.effort).toMatchObject({ value: 8, origin: 'story', ref: 'US-001' });
    expect(read.confidenceRule.find((c) => c.criterion === 'estimate')?.ok).toBe(true);
  });

  it('une esquisse seule ne compte pas ; une story découpée vaut la somme de ses tranches (storyEffortForItem)', () => {
    const records = [{ itemId: 'N-001', proposal: proposal(), overrides: [] }];
    const sketch = item(records, 'N-001', [
      story({ id: 'US-002', status: 'sketch', parentId: 'US-001' }),
    ]);
    expect(sketch.rice.effort).toMatchObject({ value: 8, origin: 'model' });
    const parent = story({
      estimation: { ...story({}).estimation, points: 13 },
      split: {
        reason: 'Trop gros pour un sprint.',
        pattern: 'paths',
        stories: [],
        createdStoryIds: ['US-002', 'US-003'],
      },
    } as Partial<UserStory>);
    const slice = (id: string, points: 3 | 5 | 8, status: UserStory['status']) =>
      story({
        id,
        parentId: 'US-001',
        status,
        estimation: { ...story({}).estimation, points },
      });
    const split = item(records, 'N-001', [
      parent,
      slice('US-002', 5, 'reviewed'),
      slice('US-003', 8, 'sketch'),
    ]);
    expect(split.rice.effort).toMatchObject({ value: 13, origin: 'story', ref: 'US-002, US-003' });
    expect(split.confidenceRule.find((c) => c.criterion === 'estimate')?.ok).toBe(false);
    const read = item(records, 'N-001', [
      parent,
      slice('US-002', 5, 'reviewed'),
      slice('US-003', 3, 'accepted'),
    ]);
    expect(read.rice.effort).toMatchObject({ value: 8, origin: 'story' });
    expect(read.confidenceRule.find((c) => c.criterion === 'estimate')?.ok).toBe(true);
  });

  it('le backlog l’emporte sur le modèle ; le PO l’emporte sur tout, la valeur proposée reste visible', () => {
    const sso = item([{ itemId: 'JAL-134', proposal: proposal(), overrides: [] }], 'JAL-134');
    expect(sso.rice.effort).toMatchObject({ value: 13, origin: 'backlog' });
    const corrected = item(
      [
        {
          itemId: 'JAL-134',
          proposal: proposal(),
          overrides: [
            {
              input: 'effort',
              objectiveId: null,
              value: 20,
              note: 'Entra ID et Okta : deux fournisseurs.',
              at: AT,
            },
          ],
        },
      ],
      'JAL-134',
    );
    expect(corrected.rice.effort).toMatchObject({
      value: 20,
      origin: 'po',
      proposed: 13,
      rationale: 'Entra ID et Okta : deux fournisseurs.',
    });
    expect(corrected.rice.effort.weeks).toBeCloseTo(20 / 13, 5);
  });
});

describe('les autres entrées et leur provenance', () => {
  it('sans proposition : impact, MoSCoW et alignement sont « à proposer »', () => {
    const gantt = item([], 'N-001');
    expect(gantt.rice.impact).toMatchObject({ value: null, origin: 'pending' });
    expect(gantt.moscow).toMatchObject({ category: null, origin: 'pending' });
    expect(gantt.alignment).toEqual([]);
    expect(gantt.proposal).toBeNull();
  });

  it('la proposition du modèle, puis les corrections du PO avec leur note', () => {
    const records: ItemRecord[] = [
      {
        itemId: 'N-001',
        proposal: proposal({ evidenceIds: [] }),
        overrides: [
          {
            input: 'impact',
            objectiveId: null,
            value: 3,
            note: 'Deux grands comptes à l’arrêt.',
            at: AT,
          },
          {
            input: 'moscow',
            objectiveId: null,
            value: 'must',
            note: 'Régression en production.',
            at: AT,
          },
          {
            input: 'alignment',
            objectiveId: 'O2',
            value: 3,
            note: 'Extension Ardanel suspendue.',
            at: AT,
          },
          {
            input: 'reach',
            objectiveId: null,
            value: 12,
            note: 'Le support en compte 12.',
            at: AT,
          },
          {
            input: 'confidence',
            objectiveId: null,
            value: 1,
            note: 'Reproduit en interne.',
            at: AT,
          },
        ],
      },
    ];
    const gantt = item(records, 'N-001');
    expect(gantt.rice.impact).toMatchObject({ value: 3, origin: 'po', proposed: 2 });
    expect(gantt.moscow).toMatchObject({
      category: 'must',
      origin: 'po',
      proposed: 'should',
      rationale: 'Régression en production.',
    });
    expect(gantt.alignment.find((a) => a.objectiveId === 'O2')).toMatchObject({
      score: 3,
      origin: 'po',
      proposed: 1,
    });
    expect(gantt.alignment.find((a) => a.objectiveId === 'O1')).toMatchObject({
      score: 2,
      origin: 'model',
    });
    expect(gantt.rice.reach).toMatchObject({ value: 12, origin: 'po', proposed: 9 });
    expect(gantt.rice.confidence).toMatchObject({ value: 1, origin: 'po', proposed: 0.8 });
    expect(gantt.row).toMatchObject({ reach: 12, impact: 3, confidence: 1, moscow: 'must' });
  });

  it('une proposition faite avant de nouveaux retours le signale', () => {
    const records = [{ itemId: 'N-001', proposal: proposal({ evidenceIds: [] }), overrides: [] }];
    const gantt = item(records, 'N-001');
    expect(gantt.proposal?.newEvidenceIds).toHaveLength(gantt.row.evidenceIds.length);
    const upToDate = item(
      [
        {
          itemId: 'N-001',
          proposal: proposal({ evidenceIds: gantt.row.evidenceIds }),
          overrides: [],
        },
      ],
      'N-001',
    );
    expect(upToDate.proposal?.newEvidenceIds).toEqual([]);
  });

  it('la règle de confiance s’explique critère par critère', () => {
    const shouting = item([], 'N-005');
    expect(shouting.confidenceRule.map((c) => [c.criterion, c.ok])).toEqual([
      ['organisations', false],
      ['channels', true],
      ['recency', true],
      ['estimate', false],
    ]);
    expect(shouting.rice.confidence.rationale).toContain('50 % : 2 critères sur 4');
    expect(shouting.confidenceRule[0]?.detail).toBe('1 organisation (au moins 3)');
  });
});
