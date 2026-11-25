/**
 * The deep links of the brief, in one place: the parameters the pages read
 * (`/feedbacks?fb=FB-0042`, `/besoins?besoin=N-001`, `/priorisation?item=JAL-134` and
 * `?vue=…`, `/stories?story=US-003` and `?item=…`). If a page changes its parameter, this file
 * is the only one to change. Each link has a stable id: the model names a link by its id, the
 * code writes the path.
 */
import type { BriefLink } from './schema.ts';

const q = (value: string) => encodeURIComponent(value);

/** The links of the brief. */
export const briefLinks = {
  feedback: (feedbackId: string): BriefLink => ({
    id: `retour:${feedbackId}`,
    label: 'Voir le retour',
    href: `/feedbacks?fb=${q(feedbackId)}`,
  }),
  feedbacks: (): BriefLink => ({ id: 'vue:feedbacks', label: 'Feedbacks', href: '/feedbacks' }),
  need: (needId: string): BriefLink => ({
    id: `besoin:${needId}`,
    label: 'Voir le besoin',
    href: `/besoins?besoin=${q(needId)}`,
  }),
  needs: (): BriefLink => ({ id: 'vue:besoins', label: 'Besoins', href: '/besoins' }),
  item: (itemId: string): BriefLink => ({
    id: `item:${itemId}`,
    label: 'Voir dans Priorisation',
    href: `/priorisation?item=${q(itemId)}`,
  }),
  ranking: (): BriefLink => ({
    id: 'vue:priorisation',
    label: 'Priorisation',
    href: '/priorisation',
  }),
  moves: (): BriefLink => ({
    id: 'vue:mouvements',
    label: 'Ce qui a bougé',
    href: '/priorisation?vue=mouvements',
  }),
  capacity: (): BriefLink => ({
    id: 'vue:capacite',
    label: 'MoSCoW et capacité',
    href: '/priorisation?vue=moscow',
  }),
  story: (storyId: string): BriefLink => ({
    id: `story:${storyId}`,
    label: 'Voir la story',
    href: `/stories?story=${q(storyId)}`,
  }),
  writeStory: (itemId: string): BriefLink => ({
    id: `rediger:${itemId}`,
    label: 'Rédiger la story',
    href: `/stories?item=${q(itemId)}`,
  }),
  settings: (): BriefLink => ({ id: 'vue:reglages', label: 'Réglages', href: '/reglages' }),
};

/** Where an evidence id leads (`FB-…`, `N-…`, `JAL-…`, `US-…`), or null for an unknown form. */
export function evidenceHref(id: string, itemIds: ReadonlySet<string> = new Set()): string | null {
  if (/^FB-\d{4,}$/.test(id)) return briefLinks.feedback(id).href;
  if (/^US-\d{3,}$/.test(id)) return briefLinks.story(id).href;
  if (itemIds.has(id) || /^JAL-\d+$/.test(id)) return briefLinks.item(id).href;
  if (/^N-\d{3,}$/.test(id)) return briefLinks.need(id).href;
  return null;
}
