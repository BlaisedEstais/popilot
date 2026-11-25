/**
 * The deterministic split of the annotated source items into two halves:
 * - **dev** : the prompts are tuned on it (we may look at its errors as much as we want);
 * - **test** : measured only, never used to tune (its errors are read only after the last change);
 * - the arrivals of the live part (`live: true`) are in neither: they never serve to tune anything.
 * Stratified so that each half sees every hidden need: the items are grouped by their first
 * expected need (or by their type when they have none), sorted within a group by a fixed hash of
 * their key, then dealt alternately to dev and test (the first one of a group to the half that
 * has fewer items so far, so that the halves stay even). Same input, same split, on every machine.
 * Used by the evals of the three blocks (B and C import it, they do not copy it).
 */
import type { GroundTruthItem } from '@popilot/core/ground-truth.ts';

/** Name of a half. */
export type SplitName = 'dev' | 'test';

/** Changing it changes the split: never change it once prompts have been tuned. */
export const SPLIT_SEED = 'boussole-split-2026-11-18';

/** FNV-1a, 32 bits: a small, stable hash (no dependency, same result everywhere). */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Key of an item (`email:mail-017.eml`). */
export function itemKey(item: Pick<GroundTruthItem, 'channel' | 'sourceId'>): string {
  return `${item.channel}:${item.sourceId}`;
}

/** The half of every source item, by key (live items are left out). */
export function splitItems(items: readonly GroundTruthItem[]): Map<string, SplitName> {
  const groups = new Map<string, GroundTruthItem[]>();
  for (const item of items) {
    if (item.live) continue;
    const group = item.needIds[0] ?? `type:${item.type}`;
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  const split = new Map<string, SplitName>();
  const counts: Record<SplitName, number> = { dev: 0, test: 0 };
  for (const group of [...groups.keys()].sort()) {
    const members = [...(groups.get(group) ?? [])].sort(
      (a, b) =>
        fnv1a(`${SPLIT_SEED}:${itemKey(a)}`) - fnv1a(`${SPLIT_SEED}:${itemKey(b)}`) ||
        itemKey(a).localeCompare(itemKey(b)),
    );
    const first: SplitName = counts.dev <= counts.test ? 'dev' : 'test';
    const second: SplitName = first === 'dev' ? 'test' : 'dev';
    members.forEach((item, i) => {
      const half = i % 2 === 0 ? first : second;
      split.set(itemKey(item), half);
      counts[half] += 1;
    });
  }
  return split;
}

/** The items of one half (or of both). */
export function itemsOf(
  items: readonly GroundTruthItem[],
  which: SplitName | 'all',
): GroundTruthItem[] {
  if (which === 'all') return items.filter((i) => !i.live);
  const split = splitItems(items);
  return items.filter((i) => split.get(itemKey(i)) === which);
}
