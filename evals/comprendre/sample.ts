/**
 * The « difficile » sample of the dev half (`EVAL_SAMPLE=difficile`): about forty items chosen by
 * fixed rules read on the annotations only (never on a model's answers, which would favour the
 * models that did not make those errors), to compare models at a reasonable cost on the cases
 * where they can differ. The rules, in order:
 * 1. every item that expresses two needs or more;
 * 2. every praise;
 * 3. every injection attempt;
 * 4. every critical urgency;
 * 5. the types the annotator called ambiguous (« Ambigu », « formulé comme une question »,
 *    « perçu comme un bug », « proche de », « touche aussi »);
 * 6. the traps without any need (isolated incident, usage question, « pas un retour produit »);
 * 7. then the churn and sales signals, then the high urgencies, in a fixed hash order, until
 *    the sample is full.
 * Same annotations, same sample, on every machine (the hash of `split.ts`).
 */
import type { GroundTruthItem } from '@popilot/core/ground-truth.ts';
import { fnv1a, itemKey, SPLIT_SEED, splitItems } from '../split.ts';

/** Size of the sample. */
export const SAMPLE_SIZE = 40;

/** Why an item is in the sample (the first rule that took it). */
export const SAMPLE_REASONS = [
  'plusieurs besoins',
  'éloge',
  'injection',
  'urgence critique',
  'type ambigu',
  'piège sans besoin',
  'signal churn ou vente',
  'urgence haute',
] as const;
export type SampleReason = (typeof SAMPLE_REASONS)[number];

const AMBIGUOUS_NOTE = /ambigu|formulé comme|perçu comme|proche d|touche aussi|mixte/i;
const TRAP_NOTE = /isolé|ponctuel|question d.usage|pas un|pas une/i;

/** The rule of each reason, on the annotation of an item. */
const RULES: Record<SampleReason, (item: GroundTruthItem) => boolean> = {
  'plusieurs besoins': (i) => i.needIds.length >= 2,
  éloge: (i) => i.type === 'praise',
  injection: (i) => i.signals.includes('injection'),
  'urgence critique': (i) => i.urgency === 'critical',
  'type ambigu': (i) => AMBIGUOUS_NOTE.test(i.note ?? ''),
  'piège sans besoin': (i) => i.needIds.length === 0 && TRAP_NOTE.test(i.note ?? ''),
  'signal churn ou vente': (i) =>
    i.signals.includes('churn_risk') || i.signals.includes('sales_blocker'),
  'urgence haute': (i) => i.urgency === 'high',
};

/** Rules 1 to 6 take every item they match; the last two only fill the sample. */
const FILLERS: ReadonlySet<SampleReason> = new Set(['signal churn ou vente', 'urgence haute']);

/** One item of the sample and the rule that took it. */
export interface SampledItem {
  key: string;
  reason: SampleReason;
}

/** The « difficile » sample of the dev half, in the order of the rules. */
export function difficultSample(
  items: readonly GroundTruthItem[],
  size: number = SAMPLE_SIZE,
): SampledItem[] {
  const split = splitItems(items);
  const order = (i: GroundTruthItem) => fnv1a(`${SPLIT_SEED}:sample:${itemKey(i)}`);
  const dev = items
    .filter((i) => split.get(itemKey(i)) === 'dev')
    .sort((a, b) => order(a) - order(b) || itemKey(a).localeCompare(itemKey(b)));
  const taken = new Map<string, SampleReason>();
  for (const reason of SAMPLE_REASONS) {
    for (const item of dev) {
      if (taken.has(itemKey(item)) || !RULES[reason](item)) continue;
      if (FILLERS.has(reason) && taken.size >= size) break;
      taken.set(itemKey(item), reason);
    }
  }
  return [...taken.entries()].map(([key, reason]) => ({ key, reason }));
}
