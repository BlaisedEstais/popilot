/**
 * The development dataset of « Arbitrer » (built by `generer.ts` from `data/demo`), as the
 * scoring engine reads it: the morning state (sources only) or the state after the live arrivals.
 * The needs' figures come from the function of « Comprendre » (`computeNeedViews`), as in the app.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { FeedbackAnalysisSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { NeedSchema, type NeedView } from '@popilot/core/need.ts';
import { computeNeedViews } from '@popilot/core/needs/stats.ts';
import { type ItemRecord, ItemRecordSchema } from '@popilot/core/prioritization.ts';
import type { ScoringContext } from '@popilot/core/scoring/items.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import { z } from 'zod';

const DIR = path.resolve('tests/fixtures/arbitrer');
const read = (file: string): unknown => JSON.parse(readFileSync(path.join(DIR, file), 'utf8'));

/** The dataset, validated by the domain schemas. */
export function readArbitrerFixture() {
  return {
    workspace: WorkspaceSchema.parse(read('workspace.json')),
    feedbacks: z.array(FeedbackSchema).parse(read('feedbacks.json')),
    analyses: z.array(FeedbackAnalysisSchema).parse(read('analyses.json')),
    needs: z.array(NeedSchema).parse(read('needs.json')),
    /** Need id → ground-truth need id. */
    groundTruthIds: z.record(z.string(), z.string()).parse(read('correspondance.json')),
  };
}

/**
 * Proposals recorded from a real run of `score_item` on this dataset (`pnpm eval arbitrer` with
 * `ARBITRER_SAVE_FIXTURE=1`): the morning ones, or the ones after the live arrivals (the items
 * with new evidence scored again). Empty when absent.
 */
export function readFixtureProposals(moment: 'matin' | 'direct' = 'matin'): ItemRecord[] {
  const file = path.join(
    DIR,
    moment === 'matin' ? 'propositions.json' : 'propositions-direct.json',
  );
  if (!existsSync(file)) return [];
  return z.array(ItemRecordSchema).parse(JSON.parse(readFileSync(file, 'utf8')));
}

/** The scoring context of the morning (`live: false`) or after the live arrivals (`live: true`). */
export function fixtureContext(options: {
  live: boolean;
  records?: ItemRecord[];
}): ScoringContext & {
  groundTruthIds: Record<string, string>;
} {
  const all = readArbitrerFixture();
  const feedbacks = all.feedbacks.filter((f) => options.live || !f.live);
  const kept = new Set(feedbacks.map((f) => f.id));
  const analyses = all.analyses.filter((a) => kept.has(a.feedbackId));
  const needs = all.needs
    .map((n) => ({ ...n, requestIds: n.requestIds.filter((r) => kept.has(r.split(':')[0] ?? '')) }))
    .filter((n) => n.requestIds.length > 0);
  const views: NeedView[] = computeNeedViews(needs, {
    workspace: all.workspace,
    feedbacks,
    analyses,
  });
  return {
    workspace: all.workspace,
    needs: views,
    feedbacks,
    analyses,
    stories: [],
    records: options.records ?? readFixtureProposals(options.live ? 'direct' : 'matin'),
    groundTruthIds: all.groundTruthIds,
  };
}
