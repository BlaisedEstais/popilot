import { existsSync } from 'node:fs';
import path from 'node:path';
import type { RequestNote } from '@popilot/core/comprendre.ts';
import {
  type Feedback,
  type FeedbackAnalysis,
  feedbackIdOfRequest,
  locateQuote,
  unmaskText,
} from '@popilot/core/feedback.ts';
import type { Need } from '@popilot/core/need.ts';
import { NeedStatsSchema } from '@popilot/core/need.ts';
import {
  applyConsolidation,
  changeNeed,
  computeNeedStats,
  consolidationProblems,
  detachFeedback,
  indexNeedContext,
  keyVerbatims,
  mergeNeeds,
  needEvidence,
  nextNeedId,
  pendingRequestIds,
  trendOf,
  weeklySeries,
} from '@popilot/core/needs/index.ts';
import { describe, expect, it } from 'vitest';
import { loadOracle } from '../../../evals/oracle.ts';
import { itemKey, splitItems } from '../../../evals/split.ts';
import { DEMO_DIR, FIXTURE_DIR, workspaceOf } from './helpers.ts';

describe('citations : retrouver une citation dans sa source', () => {
  const source = 'L’appli « plante » sur les gros plannings ! Nous avons 2 400 tâches.';

  it('trouve une sous-chaîne exacte, et pardonne apostrophes, guillemets, espaces et casse', () => {
    expect(locateQuote(source, 'sur les gros plannings')).toEqual({ start: 19, end: 41 });
    const span = locateQuote(source, 'l\'appli "plante" sur les gros plannings !');
    expect(span && source.slice(span.start, span.end)).toBe(
      'L’appli « plante » sur les gros plannings !',
    );
    expect(locateQuote(source, '« Nous avons 2 400 tâches. »')).not.toBeNull();
  });

  it('refuse une citation reformulée ou coupée par « … »', () => {
    expect(locateQuote(source, 'L’appli plante sur les gros plannings')).toBeNull();
    expect(locateQuote(source, 'L’appli … plannings')).toBeNull();
    expect(locateQuote(source, '   ')).toBeNull();
  });

  it('démasque un texte à l’identique', () => {
    const entities = [{ token: '[PERSONNE_1]', kind: 'person' as const, value: 'Régis' }];
    expect(unmaskText('Signé [PERSONNE_1], [PERSONNE_9]', entities)).toBe(
      'Signé Régis, [PERSONNE_9]',
    );
    expect(feedbackIdOfRequest('FB-0042:r2')).toBe('FB-0042');
  });
});

describe('série hebdomadaire et tendance', () => {
  const today = '2026-11-27';

  it('les fenêtres de 7 jours finissent sur demoToday', () => {
    const series = weeklySeries(['2026-11-27', '2026-11-21', '2026-11-20', '2026-09-18'], today);
    expect(series).toHaveLength(10);
    expect(series.at(-1)).toEqual({ weekStart: '2026-11-21', count: 2 });
    expect(series.at(-2)).toEqual({ weekStart: '2026-11-14', count: 1 });
    expect(series[0]).toEqual({ weekStart: '2026-09-19', count: 0 });
  });

  it('émergent : au moins 3 sur 7 jours et au moins 2 fois la moyenne d’avant', () => {
    const three = ['2026-11-25', '2026-11-26', '2026-11-27'];
    expect(trendOf(three, today).trend).toBe('emerging');
    // 3 récents contre 2 par semaine avant : moins du double, donc stable.
    const before = [
      '2026-10-25',
      '2026-10-26',
      '2026-11-01',
      '2026-11-02',
      '2026-11-08',
      '2026-11-09',
      '2026-11-15',
      '2026-11-16',
    ];
    const flat = trendOf([...before, ...three], today);
    expect(flat.trend).toBe('stable');
    expect(flat.figures).toMatchObject({
      last7Days: 3,
      previousWeeklyMean: 2,
      windowStart: '2026-11-21',
    });
    expect(trendOf(['2026-11-26', '2026-11-27'], today).trend).toBe('stable');
  });

  it('en baisse : plus rien depuis 21 jours après au moins 4 occurrences', () => {
    const peak = ['2026-10-20', '2026-10-24', '2026-10-28', '2026-11-02', '2026-11-05'];
    const declining = trendOf(peak, today);
    expect(declining.trend).toBe('declining');
    expect(declining.explanation).toContain('aucune occurrence depuis 21 jours');
    expect(trendOf([...peak, '2026-11-10'], today).trend).toBe('stable');
  });

  it('l’explication donne la règle et les chiffres', () => {
    const t = trendOf(['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-01'], today);
    expect(t.explanation).toBe(
      'Émergent : 3 occurrences du 21 nov. au 27 nov., contre 0,25 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant.',
    );
    expect(trendOf([], today).explanation).toBe('Stable : aucune occurrence pour l’instant.');
  });
});

function feedback(
  id: string,
  receivedAt: string,
  accountId: string | null,
  channel: Feedback['channel'] = 'comment',
): Feedback {
  return {
    id,
    sourceId: id,
    channel,
    receivedAt,
    live: false,
    author: { name: null, email: null, role: 'customer' },
    accountId,
    prospectId: null,
    accountMatch: accountId ? 'explicit' : 'none',
    accountMatchDetail: '',
    text: `Texte ${id}`,
    quotedText: '',
    maskedText: `Texte ${id}`,
    masking: { entities: [] },
    meta: { page: '/', rating: null },
  } as Feedback;
}

function analysis(feedbackId: string, overrides: Partial<FeedbackAnalysis> = {}): FeedbackAnalysis {
  return {
    feedbackId,
    language: 'fr',
    summary: 's',
    requests: [
      { id: `${feedbackId}:r1`, statement: 'Exporter en PDF', quote: `Texte ${feedbackId}` },
    ],
    injectionQuote: null,
    injectionDetectedBy: null,
    type: 'feature_request',
    signals: [],
    sentiment: -1,
    urgency: 'medium',
    areas: ['rapports'],
    rationale: 'r',
    confidence: 0.9,
    rejectedQuotes: [],
    analyzedAt: '2026-11-27T08:00:00Z',
    model: 'test',
    replayed: false,
    costUsd: 0,
    durationMs: 0,
    promptVersion: 'test',
    ...overrides,
  };
}

function need(id: string, requestIds: string[], overrides: Partial<Need> = {}): Need {
  return {
    id,
    label: `Besoin ${id}`,
    description: 'd',
    area: 'rapports',
    requestIds,
    backlogId: null,
    backlogRationale: '',
    status: 'proposed',
    mergedInto: null,
    createdAt: '2026-11-27T08:00:00Z',
    updatedAt: '2026-11-27T08:00:00Z',
    ...overrides,
  };
}

describe('chiffres d’un besoin', () => {
  const workspace = workspaceOf(FIXTURE_DIR);
  const feedbacks = [
    feedback('FB-0001', '2026-11-20T10:00:00+01:00', 'ACC-001'),
    feedback('FB-0002', '2026-11-26T10:00:00+01:00', 'ACC-002', 'email'),
    feedback('FB-0003', '2026-11-27T09:00:00+01:00', 'ACC-001', 'ticket'),
  ];
  const analyses = [
    analysis('FB-0001'),
    analysis('FB-0002', { signals: ['churn_risk'], urgency: 'high', sentiment: -2 }),
    analysis('FB-0003', { urgency: 'critical', sentiment: 0 }),
  ];
  const index = indexNeedContext({ workspace, feedbacks, analyses });

  it('compte les feedbacks, les comptes distincts, l’ARR, les sièges, les canaux et les signaux', () => {
    const stats = computeNeedStats(
      need('N-001', ['FB-0001:r1', 'FB-0002:r1', 'FB-0003:r1', 'FB-0003:r2']),
      index,
    );
    NeedStatsSchema.parse(stats);
    const acc = (id: string) => workspace.accounts.find((a) => a.id === id);
    expect(stats.feedbackIds).toEqual(['FB-0001', 'FB-0002', 'FB-0003']);
    expect(new Set(stats.accountIds)).toEqual(new Set(['ACC-001', 'ACC-002']));
    expect(stats.arrEUR).toBe((acc('ACC-001')?.arrEUR ?? 0) + (acc('ACC-002')?.arrEUR ?? 0));
    expect(stats.seats).toBe((acc('ACC-001')?.seats ?? 0) + (acc('ACC-002')?.seats ?? 0));
    expect(stats.channels).toEqual(['email', 'ticket', 'comment']);
    expect(stats.signalCounts.churn_risk).toBe(1);
    expect(stats.urgencyCounts).toEqual({ low: 0, medium: 1, high: 1, critical: 1 });
    expect(stats.maxUrgency).toBe('critical');
    expect(stats.meanSentiment).toBe(-1);
    expect(stats.firstSeenAt).toBe('2026-11-20T10:00:00+01:00');
    expect(stats.lastSeenAt).toBe('2026-11-27T09:00:00+01:00');
    expect(stats.weekly.at(-1)?.count).toBe(2);
    expect(stats.trend).toBe('stable');
  });

  it('un besoin sans preuve garde des chiffres valides', () => {
    const stats = computeNeedStats(need('N-002', []), index);
    expect(stats).toMatchObject({
      feedbackIds: [],
      arrEUR: 0,
      trend: 'stable',
      maxUrgency: null,
      meanSentiment: null,
    });
    expect(stats.firstSeenAt).toBe('2026-11-27T08:00:00Z');
  });

  it('les preuves d’un besoin et quelques verbatims clés, un par compte', () => {
    const evidence = needEvidence(need('N-001', ['FB-0003:r1', 'FB-0001:r1', 'FB-0002:r1']), index);
    expect(evidence.map((e) => e.feedbackId)).toEqual(['FB-0001', 'FB-0002', 'FB-0003']);
    expect(evidence[0]).toMatchObject({
      quote: 'Texte FB-0001',
      quoteDisplay: 'Texte FB-0001',
      channel: 'comment',
    });
    const key = keyVerbatims(evidence, index, 5);
    expect(key).toHaveLength(2);
    expect(key.find((e) => e.accountId === 'ACC-001')?.feedbackId).toBe('FB-0003');
  });
});

describe('opérations sur les besoins', () => {
  const now = '2026-11-27T10:00:00Z';
  const analyses = [analysis('FB-0001'), analysis('FB-0002'), analysis('FB-0003')];

  it('applique une décision de regroupement et en vérifie la cohérence', () => {
    const needs = [need('N-001', ['FB-0001:r1'])];
    const decision = {
      newNeeds: [
        {
          key: 'nouveau-1',
          label: 'Nouveau',
          description: 'd',
          area: 'gantt',
          backlogId: null,
          backlogRationale: 'aucun',
        },
      ],
      assignments: [
        {
          requestId: 'FB-0002:r1',
          decision: 'existing' as const,
          needRef: 'N-001',
          rationale: 'même sujet',
        },
        {
          requestId: 'FB-0003:r1',
          decision: 'new' as const,
          needRef: 'nouveau-1',
          rationale: 'autre sujet',
        },
      ],
    };
    expect(consolidationProblems(decision, needs, ['FB-0002:r1', 'FB-0003:r1'])).toEqual([]);
    const result = applyConsolidation(needs, [], decision, now);
    expect(result.created).toEqual(['N-002']);
    expect(result.needs.map((n) => n.requestIds)).toEqual([
      ['FB-0001:r1', 'FB-0002:r1'],
      ['FB-0003:r1'],
    ]);
    expect(result.notes.map((n) => [n.requestId, n.needId, n.decision])).toEqual([
      ['FB-0002:r1', 'N-001', 'existing'],
      ['FB-0003:r1', 'N-002', 'new'],
    ]);
    expect(pendingRequestIds(analyses, result.needs, result.notes)).toEqual([]);
  });

  it('dit en français ce qui ne va pas dans une décision', () => {
    const problems = consolidationProblems(
      {
        newNeeds: [
          {
            key: 'nouveau-1',
            label: 'x',
            description: 'd',
            area: 'gantt',
            backlogId: null,
            backlogRationale: 'a',
          },
        ],
        assignments: [
          { requestId: 'FB-0002:r1', decision: 'existing', needRef: 'N-404', rationale: 'r' },
          { requestId: 'FB-0002:r1', decision: 'ignore', needRef: null, rationale: 'r' },
          { requestId: 'FB-0009:r1', decision: 'ignore', needRef: null, rationale: 'r' },
        ],
      },
      [need('N-001', [])],
      ['FB-0002:r1', 'FB-0003:r1'],
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('besoin existant inconnu « N-404 »'),
        expect.stringContaining('placée deux fois'),
        expect.stringContaining('demande inconnue : FB-0009:r1'),
        expect.stringContaining('FB-0003:r1 n’est placée nulle part'),
        expect.stringContaining('« nouveau-1 » n’a aucune demande'),
      ]),
    );
  });

  it('une demande écartée n’attend plus le regroupement', () => {
    const notes: RequestNote[] = [
      {
        requestId: 'FB-0002:r1',
        needId: null,
        decision: 'ignore',
        rationale: 'facturation',
        at: now,
      },
    ];
    expect(pendingRequestIds(analyses, [need('N-001', ['FB-0001:r1'])], notes)).toEqual([
      'FB-0003:r1',
    ]);
  });

  it('le PO renomme, rejette, change le rattachement au backlog', () => {
    const needs = [need('N-001', ['FB-0001:r1'])];
    const renamed = changeNeed(
      needs,
      'N-001',
      { label: 'Partager avec les clients', status: 'accepted', backlogId: 'JAL-103' },
      now,
      new Set(['JAL-103']),
    );
    expect(renamed[0]).toMatchObject({
      label: 'Partager avec les clients',
      status: 'accepted',
      backlogId: 'JAL-103',
      updatedAt: now,
    });
    expect(renamed[0]?.backlogRationale).toContain('par le PO');
    expect(() =>
      changeNeed(needs, 'N-001', { backlogId: 'JAL-999' }, now, new Set(['JAL-103'])),
    ).toThrow(/backlog inconnu/);
    expect(() => changeNeed(needs, 'N-404', { label: 'x' }, now)).toThrow(/introuvable/);
  });

  it('fusionne deux besoins sans doublon et refuse les fusions absurdes', () => {
    const needs = [
      need('N-001', ['FB-0001:r1', 'FB-0002:r1']),
      need('N-002', ['FB-0002:r1', 'FB-0003:r1']),
    ];
    const merged = mergeNeeds(needs, 'N-002', 'N-001', now);
    expect(merged[0]?.requestIds).toEqual(['FB-0001:r1', 'FB-0002:r1', 'FB-0003:r1']);
    expect(merged[1]).toMatchObject({ status: 'merged', mergedInto: 'N-001', requestIds: [] });
    expect(() => mergeNeeds(needs, 'N-001', 'N-001', now)).toThrow(/lui-même/);
    expect(() => mergeNeeds(merged, 'N-002', 'N-001', now)).toThrow(/déjà fusionné/);
    expect(() => mergeNeeds(merged, 'N-001', 'N-002', now)).toThrow(/lui-même fusionné/);
  });

  it('détache les anciennes demandes d’un feedback analysé à nouveau', () => {
    const notes: RequestNote[] = [
      { requestId: 'FB-0002:r1', needId: 'N-001', decision: 'existing', rationale: 'r', at: now },
    ];
    const result = detachFeedback(
      [need('N-001', ['FB-0001:r1', 'FB-0002:r1'])],
      notes,
      'FB-0002',
      now,
    );
    expect(result.needs[0]?.requestIds).toEqual(['FB-0001:r1']);
    expect(result.notes).toEqual([]);
    expect(nextNeedId([need('N-009', []), need('N-012', [])])).toBe('N-013');
  });
});

describe.skipIf(!existsSync(path.join(DEMO_DIR, 'workspace.json')))(
  'l’oracle et le découpage sur le jeu de démo',
  () => {
    it('retrouve les chiffres du README des données (Gantt v2, SSO, partage, client qui crie)', async () => {
      const oracle = await loadOracle(DEMO_DIR);
      const stats = (gt: string) =>
        oracle.views.find((v) => v.id === oracle.needIdOfGt.get(gt))?.stats;
      expect(stats('GT-01')).toMatchObject({ trend: 'emerging', channels: expect.any(Array) });
      expect(stats('GT-01')?.feedbackIds).toHaveLength(15);
      expect(stats('GT-01')?.accountIds).toHaveLength(9);
      expect(stats('GT-01')?.weekly.map((w) => w.count)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 4, 11]);
      expect(stats('GT-01')?.trendFigures).toMatchObject({ last7Days: 11, previousWeeklyMean: 1 });
      expect(stats('GT-02')).toMatchObject({ potentialArrEUR: 332_736 });
      expect(stats('GT-02')?.accountIds).toHaveLength(2);
      expect(stats('GT-04')?.feedbackIds).toHaveLength(15);
      expect(stats('GT-04')?.accountIds).toHaveLength(13);
      expect(stats('GT-05')).toMatchObject({ arrEUR: 840 });
      expect(stats('GT-05')?.feedbackIds).toHaveLength(6);
      expect(oracle.views.filter((v) => v.stats.trend === 'emerging').map((v) => v.id)).toEqual([
        'N-001',
      ]);
      expect(oracle.views.filter((v) => v.stats.trend === 'declining').map((v) => v.id)).toEqual([
        'N-019',
      ]);
    });

    it('après le direct : SSO à 577 536 € d’ARR potentiel, partage à 14 comptes, Gantt seul émergent', async () => {
      const oracle = await loadOracle(DEMO_DIR, { includeLive: true });
      const stats = (gt: string) =>
        oracle.views.find((v) => v.id === oracle.needIdOfGt.get(gt))?.stats;
      expect(stats('GT-02')?.potentialArrEUR).toBe(577_536);
      expect(stats('GT-04')?.accountIds).toHaveLength(14);
      expect(stats('GT-20')?.feedbackIds).toHaveLength(1);
      expect(oracle.views.filter((v) => v.stats.trend === 'emerging').map((v) => v.id)).toEqual([
        'N-001',
      ]);
    });

    it('le découpage dev / test est stable, équilibré, et laisse le direct de côté', async () => {
      const oracle = await loadOracle(DEMO_DIR);
      const split = splitItems(oracle.groundTruth.items);
      expect(split.size).toBe(159);
      const counts = { dev: 0, test: 0 };
      for (const half of split.values()) counts[half] += 1;
      expect(Math.abs(counts.dev - counts.test)).toBeLessThanOrEqual(2);
      for (const item of oracle.groundTruth.items.filter((i) => i.live))
        expect(split.has(itemKey(item))).toBe(false);
      // Every hidden need with two occurrences or more is seen in both halves.
      const halves = new Map<string, Set<string>>();
      for (const item of oracle.groundTruth.items) {
        const half = split.get(itemKey(item));
        if (!half) continue;
        for (const id of item.needIds) halves.set(id, new Set([...(halves.get(id) ?? []), half]));
      }
      for (const [id, seen] of halves) expect(seen.size, id).toBe(2);
      expect(splitItems(oracle.groundTruth.items)).toEqual(split);
    });
  },
);
