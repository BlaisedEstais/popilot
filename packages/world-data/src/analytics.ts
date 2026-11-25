/**
 * Analytics: usage by feature and by week over the ten weeks of the dataset (whole customer base,
 * about 1 060 accounts), a few product metrics (Gantt opening time, Android reconnections…) and three
 * funnels. Deterministic (formulas, not a random generator). Never changed by the demo.
 */
import { z } from 'zod';
import featuresJson from '../data/analytics/features.json' with { type: 'json' };
import funnelsJson from '../data/analytics/funnels.json' with { type: 'json' };
import metricsJson from '../data/analytics/metrics.json' with { type: 'json' };
import usageJson from '../data/analytics/usage-weekly.json' with { type: 'json' };
import weeksJson from '../data/analytics/weeks.json' with { type: 'json' };
import { AreaIdSchema, IsoDateSchema, ObjectiveIdSchema, PlanIdSchema } from './common.ts';

export const FeatureKeySchema = z.enum([
  'kanban',
  'liste',
  'gantt',
  'temps',
  'charge',
  'rapports',
  'mobile',
  'invites',
  'slack',
  'import',
  'export',
  'api',
  'recherche',
  'notifications',
  'ia',
]);

export const AnalyticsFeatureSchema = z.strictObject({
  key: FeatureKeySchema,
  label: z.string().min(1),
  area: AreaIdSchema,
  plans: z.array(PlanIdSchema).min(1),
  since: IsoDateSchema,
  keyEvent: z.string().min(1),
});

/** A week, by its Monday; the last one is partial (the demo is on Friday 27/11 in the morning). */
export const WeekSchema = z.strictObject({
  week: IsoDateSchema,
  partial: z.string().min(1).nullable(),
});

export const UsageRowSchema = z.strictObject({
  week: IsoDateSchema,
  feature: FeatureKeySchema,
  activeAccounts: z.number().int().min(0),
  activeUsers: z.number().int().min(0),
  events: z.number().int().min(0),
});

export const MetricSchema = z.strictObject({
  key: z.string().regex(/^[a-z]+(\.[A-Za-z0-9]+)+$/),
  label: z.string().min(1),
  unit: z.enum(['s', 'nombre', '%']),
  /** Week (Monday) → value. */
  values: z.record(IsoDateSchema, z.number().min(0)),
  note: z.string().min(1).optional(),
});

export const FunnelSchema = z.strictObject({
  id: z.string().regex(/^FUN-[A-Z-]+$/),
  name: z.string().min(1),
  objectiveId: ObjectiveIdSchema.nullable(),
  period: z.strictObject({ start: IsoDateSchema, end: IsoDateSchema }),
  segments: z
    .array(
      z.strictObject({
        label: z.string().min(1),
        steps: z
          .array(z.strictObject({ label: z.string().min(1), count: z.number().int().min(0) }))
          .min(2),
      }),
    )
    .min(1),
  note: z.string().min(1).optional(),
});

export const AnalyticsSchema = z.strictObject({
  features: z.array(AnalyticsFeatureSchema),
  weeks: z.array(WeekSchema),
  usage: z.array(UsageRowSchema),
  metrics: z.array(MetricSchema),
  funnels: z.array(FunnelSchema),
});
export type Analytics = z.infer<typeof AnalyticsSchema>;

/** The analytics « avant », validated. */
export const analytics: Analytics = AnalyticsSchema.parse({
  features: featuresJson,
  weeks: weeksJson,
  usage: usageJson,
  metrics: metricsJson,
  funnels: funnelsJson,
});
