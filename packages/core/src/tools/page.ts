/**
 * What the copilot knows of the screen the PO is on (« il sait quelle page est ouverte »): the
 * page and the feedback, need, item or story open in it, described in one French sentence from
 * the data, and a few questions to start with, built from the data too (the top item, the open
 * one). Pure.
 */
import { z } from 'zod';
import { parisDayOf } from '../needs/dates.ts';
import { dayMonth, ordinal } from '../scoring/format.ts';
import { CHANNEL_LABEL, type ToolIndex } from './context.ts';
import { orgName } from './read.ts';

/** The page sent with a question: its path and its query string. */
export const PageContextSchema = z.object({
  path: z.string().max(200),
  search: z.string().max(500),
});
export type PageContext = z.infer<typeof PageContextSchema>;

const TABS: Record<string, string> = {
  pondere: 'score pondéré',
  rice: 'RICE',
  moscow: 'MoSCoW et capacité',
  comparaison: 'comparaison des cadres',
  matrice: 'matrice impact / effort',
  mouvements: 'ce qui a bougé',
};

/** The page and what is open in it, in one sentence (« Page ouverte : Priorisation ; … »). */
export function describePage(index: ToolIndex, page: PageContext): string {
  const params = new URLSearchParams(page.search);
  const rank = (id: string) => {
    const r = index.rankings.weighted.rank.get(id);
    return r === undefined ? '' : `, ${ordinal(r)} au score pondéré`;
  };
  switch (page.path) {
    case '/feedbacks': {
      const f = index.feedbackById.get(params.get('fb') ?? '');
      if (!f) return 'Page ouverte : Feedbacks (la liste des retours).';
      return `Page ouverte : Feedbacks ; le retour ${f.id} est ouvert (${CHANNEL_LABEL[f.channel]}, ${orgName(index, f.accountId, f.prospectId)}, ${dayMonth(parisDayOf(f.receivedAt))}).`;
    }
    case '/besoins': {
      const n = index.needById.get(params.get('besoin') ?? '');
      if (!n) return 'Page ouverte : Besoins (la liste des besoins).';
      return `Page ouverte : Besoins ; le besoin ${n.id} « ${n.label} » est ouvert.`;
    }
    case '/priorisation': {
      const tab = TABS[params.get('vue') ?? 'pondere'] ?? 'score pondéré';
      const item = index.itemById.get(params.get('item') ?? '');
      if (!item) return `Page ouverte : Priorisation (onglet ${tab}).`;
      return `Page ouverte : Priorisation (onglet ${tab}) ; l’item ${item.id} « ${item.title} » est ouvert${rank(item.id)}.`;
    }
    case '/stories': {
      const story = index.data.stories.find((s) => s.id === params.get('story'));
      if (story)
        return `Page ouverte : Stories ; la story ${story.id} « ${story.title} » est ouverte.`;
      const item = params.get('item');
      return item
        ? `Page ouverte : Stories ; l’item ${item} est proposé à la rédaction.`
        : 'Page ouverte : Stories (la liste des user stories).';
    }
    case '/reglages':
      return 'Page ouverte : Réglages (coûts des appels au modèle).';
    default:
      return 'Page ouverte : Brief du jour.';
  }
}

/** Three or four questions to start with, from the data and the open page. */
export function suggestedQuestions(index: ToolIndex, page: PageContext | null): string[] {
  const params = new URLSearchParams(page?.search ?? '');
  const out: string[] = [];
  const openItem =
    page?.path === '/priorisation' ? index.itemById.get(params.get('item') ?? '') : undefined;
  const openFeedback =
    page?.path === '/feedbacks' ? index.feedbackById.get(params.get('fb') ?? '') : undefined;
  const openNeed =
    page?.path === '/besoins' ? index.needById.get(params.get('besoin') ?? '') : undefined;
  if (openItem) out.push(`Pourquoi « ${openItem.title} » est-il à ce rang ?`);
  else if (openFeedback)
    out.push(`Que demande le retour ${openFeedback.id}, et où en est son besoin ?`);
  else if (openNeed) out.push(`Qui demande « ${openNeed.label} », et quel ARR est en jeu ?`);
  const topId = index.rankings.weighted.order[0];
  const top = topId ? index.itemById.get(topId) : undefined;
  if (top && top.id !== openItem?.id) out.push(`Pourquoi « ${top.title} » est-il en tête ?`);
  const churn = index.data.analyses.some((a) => a.signals.includes('churn_risk'));
  if (churn) out.push('Quels comptes risquent de partir, et pourquoi ?');
  if (index.items.length > 0) out.push('Que change le preset « Croissance Enterprise » ?');
  if (out.length < 4 && index.data.feedbacks.length > 0)
    out.push('Quels besoins émergent en ce moment ?');
  return out.slice(0, 4);
}
