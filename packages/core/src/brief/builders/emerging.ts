/**
 * The emerging needs (rule of « Comprendre », `TREND_RULE`): what rises this week, with the
 * figures of the rule, who is concerned, and where the item stands (rank, MoSCoW, story).
 */
import { formatNumberFr } from '../../needs/dates.ts';
import { keyVerbatims, needEvidence } from '../../needs/evidence.ts';
import { euros } from '../../scoring/format.ts';
import type { Account } from '../../workspace.ts';
import { capitalize, type FactContext, type FactDraft, unique } from '../context.ts';
import { count, frenchList, STORY_STATUS_WORDS, shortName, trendBody } from '../format.ts';
import { briefLinks } from '../links.ts';
import type { FactTemplate } from '../schema.ts';

/** Emerging needs the brief must cite, at most. */
export const MAX_REQUIRED_EMERGING = 2;

/** One fact per emerging need, the strongest rise first. */
export function emergingFacts(ctx: FactContext): FactDraft[] {
  const { index, ranking, needRef, itemRef, position, shortPosition } = ctx;
  const emerging = ctx.activeNeeds
    .filter((n) => n.stats.trend === 'emerging')
    .sort(
      (a, b) =>
        b.stats.trendFigures.last7Days - a.stats.trendFigures.last7Days || a.id.localeCompare(b.id),
    );
  return emerging.map((need, i): FactDraft => {
    const s = need.stats;
    const item = ranking.itemOfNeed.get(need.id);
    const accounts = s.accountIds
      .map((id) => index.accounts.get(id))
      .filter((a): a is Account => a !== undefined);
    const enterprise = accounts.filter((a) => a.plan === 'enterprise');
    const story = item ? ctx.storyOfItem(item) : undefined;
    const evidence = needEvidence(need, index);
    // One feedback per account (the largest ARR first), and the newest one.
    const key = keyVerbatims(evidence, index, 4).map((e) => e.feedbackId);
    const newest = evidence.at(-1)?.feedbackId;
    const lines = [
      `Besoin ${needRef(need)} : émergent. ${trendBody(s.trendExplanation)}`,
      `En tout : ${count(s.feedbackIds.length, ['retour', 'retours'])} de ${count(accounts.length, ['compte client', 'comptes clients'])}${enterprise.length > 0 ? `, dont ${enterprise.length} Enterprise (${frenchList(enterprise.map((a) => a.name))})` : ''}${s.prospectIds.length > 0 ? ` et ${count(s.prospectIds.length, ['prospect', 'prospects'])}` : ''} ; ${euros(s.arrEUR)} d’ARR concerné${s.potentialArrEUR > 0 ? ` et ${euros(s.potentialArrEUR)} d’ARR potentiel` : ''}.`,
    ];
    if (item) {
      const u = item.facts.urgency;
      const signals = [
        u.critical.length > 0
          ? `bloquées maintenant (urgence critique) : ${frenchList(u.critical)}`
          : null,
        u.churn.length > 0 ? `qui menacent de partir : ${frenchList(u.churn)}` : null,
        u.sales.length > 0 ? `dont une signature est bloquée : ${frenchList(u.sales)}` : null,
      ].filter((x): x is string => x !== null);
      if (signals.length > 0) lines.push(`Organisations ${signals.join(' ; ')}.`);
      lines.push(`Item ${itemRef(item)} : ${position(item)}.`);
      lines.push(
        story
          ? `Story ${story.id} « ${story.title} » : ${STORY_STATUS_WORDS[story.status]}.`
          : 'Aucune story rédigée pour cet item.',
      );
    }
    const mean = formatNumberFr(s.trendFigures.previousWeeklyMean);
    const rise = `${count(s.trendFigures.last7Days, ['retour', 'retours'])} en 7 jours contre ${mean} par semaine avant`;
    const critical = item?.facts.urgency.critical.length ?? 0;
    let decision: FactTemplate['decision'] = null;
    if (item && item.moscow.category !== 'must')
      decision = {
        question: `Classer « ${shortName(item.title)} » en Must pour ce cycle ?`,
        stakes: `${rise}${critical > 0 ? `, ${count(critical, ['organisation bloquée', 'organisations bloquées'])}` : ''} ; ${euros(s.arrEUR)} d’ARR concerné.`,
        linkId: briefLinks.item(item.id).id,
      };
    else if (item && !story)
      decision = {
        question: `Lancer la story de « ${shortName(item.title)} » ?`,
        stakes: `${rise} ; ${shortPosition(item)}.`,
        linkId: briefLinks.writeStory(item.id).id,
      };
    return {
      id: `emergent:${need.id}`,
      kind: 'emergent',
      title: `Besoin émergent : ${need.label}`,
      lines,
      evidence: {
        feedbackIds: unique([...key, ...(newest ? [newest] : [])]),
        needIds: [need.id],
        itemIds: item ? [item.id] : [],
        storyIds: story ? [story.id] : [],
      },
      links: [
        briefLinks.need(need.id),
        ...(item ? [briefLinks.item(item.id)] : []),
        ...(story ? [briefLinks.story(story.id)] : item ? [briefLinks.writeStory(item.id)] : []),
      ],
      salience: 100 - i,
      wantsRequired: i < MAX_REQUIRED_EMERGING,
      isNew: ctx.isNewSince(s.feedbackIds),
      template: {
        title: `Tendance émergente : ${shortName(need.label)}`,
        text: `${count(s.trendFigures.last7Days, ['retour', 'retours'])} en 7 jours, contre ${mean} par semaine avant ; ${count(accounts.length, ['compte', 'comptes'])}${enterprise.length > 0 ? ` dont ${enterprise.length} Enterprise` : ''}.${item ? ` ${capitalize(shortPosition(item))}.` : ''}`,
        decision,
      },
    };
  });
}
