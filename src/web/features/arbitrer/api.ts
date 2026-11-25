/**
 * Calls of the « Priorisation » page, validated with the shared schemas: the view, the weights,
 * the PO's corrections, the model's proposal for one item, the photos of the ranking.
 */

import { AiCallMetaSchema } from '@popilot/core/api.ts';
import {
  type OverrideRequest,
  PrioritizationViewSchema,
  PriorityItemSchema,
  RankingSnapshotSchema,
  type WeightsUpdate,
  WeightsUpdateSchema,
} from '@popilot/core/prioritization.ts';
import { z } from 'zod';
import { fetchJson } from '@/lib/api';

const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const ScoredItemSchema = z.object({ data: PriorityItemSchema, ai: z.array(AiCallMetaSchema) });
const SnapshotMetaSchema = z.object({
  id: z.string(),
  takenAt: z.string(),
  trigger: z.string(),
  label: z.string(),
});

export const prioritizationApi = {
  view: () => fetchJson('/api/prioritization', PrioritizationViewSchema),
  saveWeights: (update: WeightsUpdate) =>
    fetchJson('/api/prioritization/weights', WeightsUpdateSchema, jsonBody('PUT', update)),
  override: (itemId: string, request: OverrideRequest) =>
    fetchJson(
      `/api/prioritization/items/${encodeURIComponent(itemId)}/inputs`,
      PriorityItemSchema,
      jsonBody('PUT', request),
    ),
  clearOverride: (itemId: string, input: string, objectiveId: string | null) =>
    fetchJson(
      `/api/prioritization/items/${encodeURIComponent(itemId)}/inputs/${input}${objectiveId ? `?objectiveId=${objectiveId}` : ''}`,
      PriorityItemSchema,
      { method: 'DELETE', headers: { Accept: 'application/json' } },
    ),
  score: (itemId: string, signal?: AbortSignal) =>
    fetchJson(`/api/prioritization/items/${encodeURIComponent(itemId)}/score`, ScoredItemSchema, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      ...(signal ? { signal } : {}),
    }),
  snapshot: (label: string, trigger: 'manual' | 'scoring' | 'import' | 'live' = 'manual') =>
    fetchJson(
      '/api/prioritization/snapshots',
      SnapshotMetaSchema,
      jsonBody('POST', { label, trigger }),
    ),
  snapshotById: (id: string) =>
    fetchJson(`/api/prioritization/snapshots/${encodeURIComponent(id)}`, RankingSnapshotSchema),
};
