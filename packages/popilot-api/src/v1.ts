/**
 * The V1 views POpilot keeps (Priorisation, the ledger, the copilot): they keep the core's types
 * and computations (`docs/chantiers/v2-vague-2.md`, « Les vues de la V1 … gardent les types du
 * cœur »), served by the V1 API under `/popilot/api` (portage chantier).
 *
 * The single place where the V2 front reaches the V1 core (`@popilot/core`, since the portage).
 */

export {
  type AiCallMeta,
  AiCallMetaSchema,
  type LedgerResponse,
  LedgerResponseSchema,
} from '@popilot/core/api.ts';
export type { LedgerEntry, LedgerSummary } from '@popilot/core/ledger.ts';
export {
  CRITERIA,
  type Criterion,
  type Divergence,
  type Framework,
  MOSCOW_LIMITS,
  type PrioritizationView,
  PrioritizationViewSchema,
  type PriorityItem,
  PriorityItemSchema,
  type RankChange,
  type RankExplanation,
  type RankingDiff,
  type RankingSnapshot,
  RankingSnapshotSchema,
  type ScoringRow,
  type WeightPresetId,
  type Weights,
  type WeightsUpdate,
  WeightsUpdateSchema,
} from '@popilot/core/prioritization.ts';
export {
  allDivergences,
  type ExplainContext,
  explainRank,
} from '@popilot/core/scoring/explain.ts';
export { IMPACT_LABEL, MOSCOW_LABEL } from '@popilot/core/scoring/format.ts';
export { changedCount, splitMoves } from '@popilot/core/scoring/highlights.ts';
export { type CapacityCheck, capacityCheck } from '@popilot/core/scoring/moscow.ts';
export { type RankingSettings, type Rankings, rankAll } from '@popilot/core/scoring/ranking.ts';
export { diffRankings } from '@popilot/core/scoring/snapshot.ts';
export {
  CRITERION_HELP,
  CRITERION_LABEL,
  matchingPreset,
  WEIGHT_MAX,
  WEIGHT_PRESETS,
  type WeightedScore,
} from '@popilot/core/scoring/weighted.ts';
export {
  type CopilotInfo,
  CopilotInfoSchema,
  type CopilotMetadata,
} from '@popilot/core/tools/chat.ts';
export type { PageContext } from '@popilot/core/tools/page.ts';
export type { ToolTypes } from '@popilot/core/tools/registry.ts';
export type { AnswerChecks } from '@popilot/core/tools/verify.ts';
export type { Team } from '@popilot/core/workspace.ts';
