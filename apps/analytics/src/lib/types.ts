/** The shapes of the analytics' API, from the Worker's own modules (types only). */
import type { Analytics } from '@popilot/world-data/analytics';
import type {
  accountUsage,
  featureDetail,
  featureList,
  funnelWithRates,
  overview,
  retention,
} from '../../worker/src/views.ts';

export type Feature = ReturnType<typeof featureList>[number];
export type FeatureDetail = NonNullable<ReturnType<typeof featureDetail>>;
export type Funnel = ReturnType<typeof funnelWithRates>;
export type Overview = ReturnType<typeof overview>;
export type Retention = ReturnType<typeof retention>;
export type AccountUsage = NonNullable<ReturnType<typeof accountUsage>>;
export type Week = Analytics['weeks'][number];
export type Metric = Analytics['metrics'][number];
