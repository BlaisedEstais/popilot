import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type GroundTruth, GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import type { Need } from '@popilot/core/need.ts';
import { describe, expect, it } from 'vitest';
import {
  type AnalysisPair,
  analysisMetrics,
  groupingMetrics,
  signTestP,
} from '../../../evals/comprendre/metrics.ts';
import { difficultSample, SAMPLE_SIZE } from '../../../evals/comprendre/sample.ts';
import { itemKey, splitItems } from '../../../evals/split.ts';
import { DEMO_DIR } from './helpers.ts';

/** A pair with only what the measures read (the rest of the objects does not matter here). */
function pair(
  id: string,
  expected: { type?: string; needIds?: string[] },
  actual: { requests?: number; replayed?: boolean; costUsd?: number; durationMs?: number },
): AnalysisPair {
  return {
    feedback: { id, sourceId: `src-${id}`, channel: 'comment' },
    expected: {
      type: expected.type ?? 'feature_request',
      needIds: expected.needIds ?? [],
      signals: [],
      urgency: 'low',
      sentiment: 0,
      areas: [],
      language: 'fr',
    },
    actual: {
      feedbackId: id,
      type: expected.type ?? 'feature_request',
      urgency: 'low',
      sentiment: 0,
      signals: [],
      areas: [],
      language: 'fr',
      requests: Array.from({ length: actual.requests ?? 0 }, (_, i) => ({
        id: `${id}:r${i + 1}`,
        statement: 's',
        quote: 'q',
      })),
      rejectedQuotes: [],
      injectionDetectedBy: null,
      replayed: actual.replayed ?? false,
      costUsd: actual.costUsd ?? 0,
      durationMs: actual.durationMs ?? 0,
    },
  } as unknown as AnalysisPair;
}

describe('évals de Comprendre : mesures ajoutées', () => {
  it('compte les besoins couverts au nombre, à part les messages à plusieurs besoins', () => {
    const m = analysisMetrics([
      pair('A', { needIds: ['GT-01', 'GT-02'] }, { requests: 1 }),
      pair('B', { needIds: ['GT-03'] }, { requests: 2 }),
      pair('C', { needIds: [] }, { requests: 1 }),
    ]);
    expect(m.needRecall).toMatchObject({ hits: 2, total: 3 });
    expect(m.multiNeedRecall).toMatchObject({ hits: 1, total: 2 });
    // B a une demande de trop, C une demande pour rien : 2 sur 4 demandes.
    expect(m.extraRequests).toMatchObject({ hits: 2, total: 4 });
  });

  it('les éloges sans demande, et le coût et la durée des seuls appels faits', () => {
    const m = analysisMetrics([
      pair('A', { type: 'praise' }, { requests: 0, costUsd: 0.001, durationMs: 1000 }),
      pair('B', { type: 'praise' }, { requests: 1, costUsd: 0.003, durationMs: 3000 }),
      pair('C', { type: 'praise', needIds: ['GT-16'] }, { requests: 1, replayed: true }),
    ]);
    expect(m.praiseWithoutRequest).toMatchObject({ hits: 1, total: 2 });
    expect(m.costPerItemUsd).toBeCloseTo(0.002, 6);
    expect(m.durationMs).toEqual({ median: 3000, p90: 3000 });
    expect(analysisMetrics([pair('D', {}, { replayed: true })]).costPerItemUsd).toBeNull();
  });

  it('le test des signes : exact et symétrique', () => {
    expect(signTestP(0, 0)).toBe(1);
    expect(signTestP(4, 0)).toBeCloseTo(0.125, 10);
    expect(signTestP(0, 4)).toBeCloseTo(0.125, 10);
    expect(signTestP(3, 3)).toBe(1);
    expect(signTestP(10, 1)).toBeCloseTo(0.01171875, 8);
  });

  it('un message à deux besoins : chacun doit tomber dans son besoin', () => {
    const groundTruth = {
      needs: [
        { id: 'GT-01', backlogId: null, area: 'gantt' },
        { id: 'GT-02', backlogId: null, area: 'mobile' },
      ],
    } as unknown as GroundTruth;
    const pairs = [
      pair('FB-1', { needIds: ['GT-01', 'GT-02'] }, { requests: 2 }),
      pair('FB-2', { needIds: ['GT-01'] }, { requests: 1 }),
      pair('FB-3', { needIds: ['GT-02'] }, { requests: 1 }),
    ];
    const need = (id: string, requestIds: string[]) =>
      ({ id, status: 'proposed', requestIds, area: 'gantt', backlogId: null, label: id }) as Need;
    // FB-1:r2 est rangé avec le besoin du Gantt : le besoin mobile ne le voit pas.
    const g = groupingMetrics(
      pairs,
      [need('N-1', ['FB-1:r1', 'FB-1:r2', 'FB-2:r1']), need('N-2', ['FB-3:r1'])],
      groundTruth,
    );
    expect(g.multiNeedPlaced).toMatchObject({ hits: 1, total: 2, misses: ['src-FB-1 GT-02'] });
    const ok = groupingMetrics(
      pairs,
      [need('N-1', ['FB-1:r1', 'FB-2:r1']), need('N-2', ['FB-1:r2', 'FB-3:r1'])],
      groundTruth,
    );
    expect(ok.multiNeedPlaced).toMatchObject({ hits: 2, total: 2, misses: [] });
  });
});

describe.skipIf(!existsSync(path.join(DEMO_DIR, 'verite-terrain.json')))(
  'évals de Comprendre : l’échantillon « difficile »',
  () => {
    const groundTruth = GroundTruthSchema.parse(
      JSON.parse(readFileSync(path.join(DEMO_DIR, 'verite-terrain.json'), 'utf8')),
    );

    it('prend 40 éléments de la moitié dev, par des règles fixes, sur tous les canaux', () => {
      const sample = difficultSample(groundTruth.items);
      expect(sample).toHaveLength(SAMPLE_SIZE);
      expect(new Set(sample.map((s) => s.key)).size).toBe(SAMPLE_SIZE);
      const split = splitItems(groundTruth.items);
      for (const s of sample) expect(split.get(s.key), s.key).toBe('dev');
      const keys = new Set(sample.map((s) => s.key));
      const dev = groundTruth.items.filter((i) => split.get(itemKey(i)) === 'dev');
      // Every hard case of the dev half is in: several needs, praises, injections, critical urgencies.
      for (const item of dev.filter(
        (i) =>
          i.needIds.length >= 2 ||
          i.type === 'praise' ||
          i.signals.includes('injection') ||
          i.urgency === 'critical',
      ))
        expect(keys.has(itemKey(item)), itemKey(item)).toBe(true);
      expect(new Set(sample.map((s) => s.key.split(':')[0])).size).toBe(5);
      expect(difficultSample(groundTruth.items)).toEqual(sample);
    });
  },
);
