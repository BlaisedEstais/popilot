/**
 * The annotations of the demo dataset (`data/demo/verite-terrain.json`), exactly as the data
 * contract defines them. Used only by the evals and the tests: the app itself never reads them.
 * Objects are strict, like the workspace.
 */
import { z } from 'zod';
import {
  AccountIdSchema,
  AreaIdSchema,
  BacklogIdSchema,
  ChannelSchema,
  FeedbackTypeSchema,
  firstDuplicate,
  GroundTruthNeedIdSchema,
  LanguageSchema,
  ProspectIdSchema,
  SentimentSchema,
  SignalSchema,
  UrgencySchema,
} from './common.ts';
import type { Workspace } from './workspace.ts';

/** A need hidden in the data, that the consolidation should find. */
export const GroundTruthNeedSchema = z.strictObject({
  /** Need id (`GT-01`). */
  id: GroundTruthNeedIdSchema,
  /** Short name of the need. */
  label: z.string().min(1),
  /** What the need is. */
  description: z.string().min(1),
  /** Product area. */
  area: AreaIdSchema,
  /** Backlog item it should be attached to, or null if it is a new need. */
  backlogId: BacklogIdSchema.nullable(),
  /** Number of the hidden storyline (1 to 8, § 3 of the cahier des charges), or null. */
  storyline: z.number().int().min(1).max(8).nullable(),
});

/** The expected analysis of one source item (one mail, ticket, comment, NPS answer or sales note). */
export const GroundTruthItemSchema = z.strictObject({
  /** Channel of the item. */
  channel: ChannelSchema,
  /** Id of the item in its source (file name of a mail, ticket id, `c-1042`, `nps-0031`, `note-07`). */
  sourceId: z.string().min(1),
  /** True for the items kept for the live part of the demo (`data/demo/live/`). */
  live: z.boolean(),
  /** Language of the item. */
  language: LanguageSchema,
  /** Expected main type. */
  type: FeedbackTypeSchema,
  /** Expected signals. */
  signals: z.array(SignalSchema),
  /** Expected sentiment, from −2 to +2. */
  sentiment: SentimentSchema,
  /** Expected urgency. */
  urgency: UrgencySchema,
  /** Expected product areas. */
  areas: z.array(AreaIdSchema),
  /** Needs the item expresses. */
  needIds: z.array(GroundTruthNeedIdSchema),
  /** Account the item comes from, or null. */
  accountId: AccountIdSchema.nullable(),
  /** Prospect the item comes from, or null. */
  prospectId: ProspectIdSchema.nullable(),
  /** Annotator's note. */
  note: z.string().optional(),
});

/** A scenario assertion the evals check (« the Gantt v2 shows up as emerging »…). */
export const ScenarioAssertionSchema = z.strictObject({
  /** Assertion id (`A1`). */
  id: z.string().regex(/^A\d+$/, 'format A1 attendu'),
  /** What is checked. */
  description: z.string().min(1),
  /** The expected outcome, in words. */
  expected: z.string().min(1),
});

/** The whole ground truth. */
export const GroundTruthSchema = z
  .strictObject({
    /** Format version of the file. */
    version: z.literal(1),
    /** Hidden needs. */
    needs: z.array(GroundTruthNeedSchema),
    /** One entry per source item, live items included. */
    items: z.array(GroundTruthItemSchema),
    /** Scenario assertions. */
    scenarioAssertions: z.array(ScenarioAssertionSchema),
  })
  .superRefine((gt, ctx) => {
    const dupNeed = firstDuplicate(gt.needs.map((n) => n.id));
    if (dupNeed)
      ctx.addIssue({ code: 'custom', path: ['needs'], message: `besoin en double : ${dupNeed}` });
    const dupItem = firstDuplicate(gt.items.map((i) => `${i.channel}:${i.sourceId}`));
    if (dupItem)
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: `item annoté deux fois : ${dupItem}`,
      });
    const dupAssertion = firstDuplicate(gt.scenarioAssertions.map((a) => a.id));
    if (dupAssertion)
      ctx.addIssue({
        code: 'custom',
        path: ['scenarioAssertions'],
        message: `assertion en double : ${dupAssertion}`,
      });
    const needs = new Set(gt.needs.map((n) => n.id));
    gt.items.forEach((item, i) => {
      for (const needId of item.needIds) {
        if (!needs.has(needId))
          ctx.addIssue({
            code: 'custom',
            path: ['items', i, 'needIds'],
            message: `besoin inconnu : ${needId}`,
          });
      }
    });
  });

export type GroundTruth = z.infer<typeof GroundTruthSchema>;
export type GroundTruthNeed = z.infer<typeof GroundTruthNeedSchema>;
export type GroundTruthItem = z.infer<typeof GroundTruthItemSchema>;
export type ScenarioAssertion = z.infer<typeof ScenarioAssertionSchema>;

/** One inconsistency between the ground truth and the workspace. */
export interface DatasetIssue {
  /** Where the problem is (`items[3].accountId`). */
  path: string;
  /** What is wrong, in French. */
  message: string;
}

/**
 * Cross-checks the ground truth against the workspace: every area, account, prospect and
 * backlog item it mentions must exist. Pure; returns an empty list when all is consistent.
 */
export function checkGroundTruthAgainstWorkspace(gt: GroundTruth, ws: Workspace): DatasetIssue[] {
  const issues: DatasetIssue[] = [];
  const areas = new Set(ws.product.areas.map((a) => a.id));
  const accounts = new Set(ws.accounts.map((a) => a.id));
  const prospects = new Set(ws.prospects.map((p) => p.id));
  const backlog = new Set(ws.backlog.map((b) => b.id));
  gt.needs.forEach((need, i) => {
    if (!areas.has(need.area))
      issues.push({ path: `needs[${i}].area`, message: `zone inconnue : ${need.area}` });
    if (need.backlogId !== null && !backlog.has(need.backlogId)) {
      issues.push({
        path: `needs[${i}].backlogId`,
        message: `item du backlog inconnu : ${need.backlogId}`,
      });
    }
  });
  gt.items.forEach((item, i) => {
    for (const area of item.areas) {
      if (!areas.has(area))
        issues.push({ path: `items[${i}].areas`, message: `zone inconnue : ${area}` });
    }
    if (item.accountId !== null && !accounts.has(item.accountId)) {
      issues.push({ path: `items[${i}].accountId`, message: `compte inconnu : ${item.accountId}` });
    }
    if (item.prospectId !== null && !prospects.has(item.prospectId)) {
      issues.push({
        path: `items[${i}].prospectId`,
        message: `prospect inconnu : ${item.prospectId}`,
      });
    }
  });
  return issues;
}
