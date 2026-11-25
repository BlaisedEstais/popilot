/**
 * What waits for the PO besides the priorities: stories to validate (« Formaliser »), proposals
 * of the model older than new evidence (« Arbitrer »), merges of needs to decide and feedbacks to
 * analyze (« Comprendre »), the injection attempts neutralized, and the cost of the day's calls
 * (shown, never sent to the model: it changes at every call).
 */
import type { Feedback } from '../../feedback.ts';
import { roundUsd } from '../../ledger.ts';
import type { NeedView } from '../../need.ts';
import { parisDayOf } from '../../needs/dates.ts';
import type { PriorityItem } from '../../prioritization.ts';
import type { UserStory } from '../../story.ts';
import { type FactContext, type FactDraft, unique } from '../context.ts';
import { CHANNEL_SHORT, count, frenchList, STORY_STATUS_WORDS, shortName, usd } from '../format.ts';
import { briefLinks } from '../links.ts';
import type { BriefCost } from '../schema.ts';

/** Stories written by Boussole (draft) or edited by the PO (reviewed), not validated yet. */
export function storyFacts(ctx: FactContext): FactDraft[] {
  const toValidate = ctx.input.stories
    .filter((s) => s.status === 'draft' || s.status === 'reviewed')
    .sort((a, b) => a.id.localeCompare(b.id));
  if (toValidate.length === 0) return [];
  const first = toValidate[0] as UserStory;
  const itemTitle = (s: UserStory) => ctx.ranking.byId.get(s.itemId)?.title ?? s.itemId;
  return [
    {
      id: 'stories',
      kind: 'stories',
      title: 'Stories à valider',
      lines: [
        `${count(toValidate.length, ['story attend', 'stories attendent'])} votre validation : ${toValidate
          .map(
            (s) =>
              `${s.id} « ${s.title} » (${STORY_STATUS_WORDS[s.status]}, ${count(s.estimation.points, ['point', 'points'])}, item ${s.itemId})`,
          )
          .join(' ; ')}.`,
      ],
      evidence: {
        storyIds: toValidate.map((s) => s.id),
        itemIds: unique(toValidate.map((s) => s.itemId)),
      },
      links: toValidate.slice(0, 3).map((s) => briefLinks.story(s.id)),
      salience: 60,
      template: {
        title: 'Stories à valider',
        text: `${toValidate
          .slice(0, 2)
          .map((s) => `${s.id} « ${s.title} »`)
          .join(
            ' ; ',
          )}${toValidate.length > 2 ? ` et ${count(toValidate.length - 2, ['autre', 'autres'])}` : ''}.`,
        decision: {
          question: `Valider la story « ${first.title} » ?`,
          stakes: `${count(first.estimation.points, ['point', 'points'])}, ${STORY_STATUS_WORDS[first.status]}, pour « ${shortName(itemTitle(first))} ».`,
          linkId: briefLinks.story(first.id).id,
        },
      },
    },
  ];
}

/** Proposals of the model older than new evidence (the item's figures are already up to date). */
export function proposalFacts(ctx: FactContext): FactDraft[] {
  const { ranking, rank, itemRef } = ctx;
  const outdated = ranking.items
    .filter((i) => i.proposal !== null && i.proposal.newEvidenceIds.length > 0)
    .sort((a, b) => (rank(a.id) ?? 999) - (rank(b.id) ?? 999));
  if (outdated.length === 0) return [];
  const names = (n: number) =>
    frenchList(outdated.slice(0, n).map((i) => `« ${shortName(i.title)} »`));
  return [
    {
      id: 'propositions',
      kind: 'propositions',
      title: 'Propositions de l’IA à revoir',
      lines: [
        `${count(outdated.length, ['item a reçu', 'items ont reçu'])} de nouveaux retours depuis la proposition de l’IA : ${outdated
          .map(
            (i) =>
              `${itemRef(i)}, ${count(i.proposal?.newEvidenceIds.length ?? 0, ['nouveau retour', 'nouveaux retours'])}`,
          )
          .join(
            ' ; ',
          )}. Leurs chiffres sont à jour ; l’impact, le MoSCoW et l’alignement proposés datent d’avant.`,
      ],
      evidence: {
        itemIds: outdated.map((i) => i.id),
        feedbackIds: outdated.flatMap((i) => i.proposal?.newEvidenceIds ?? []).slice(0, 8),
      },
      links: outdated.slice(0, 3).map((i) => briefLinks.item(i.id)),
      salience: 55,
      template: {
        title: 'Propositions de l’IA à revoir',
        text: `${count(outdated.length, ['item a', 'items ont'])} de nouvelles preuves depuis la proposition de l’IA : ${names(3)}.`,
        decision: {
          question: `Faire rescorer ${names(2)} ?`,
          stakes: `${count(outdated.length, ['item a', 'items ont'])} de nouvelles preuves depuis la proposition de l’IA.`,
          linkId: briefLinks.item((outdated[0] as PriorityItem).id).id,
        },
      },
    },
  ];
}

/** Merges of needs proposed by the model, waiting for the PO. */
export function mergeFacts(ctx: FactContext): FactDraft[] {
  const pending = (ctx.input.mergeProposals ?? []).filter((p) => p.status === 'pending');
  if (pending.length === 0) return [];
  const name = (id: string) => {
    const need = ctx.needById.get(id);
    return need ? ctx.needRef(need as NeedView) : id;
  };
  return [
    {
      id: 'fusions',
      kind: 'fusions',
      title: 'Fusions de besoins à trancher',
      lines: [
        `${count(pending.length, ['fusion de besoins proposée attend', 'fusions de besoins proposées attendent'])} votre décision : ${pending
          .map((p) => `${frenchList(p.sourceNeedIds.map(name))} dans ${name(p.targetNeedId)}`)
          .join(' ; ')}.`,
      ],
      evidence: { needIds: pending.flatMap((p) => [p.targetNeedId, ...p.sourceNeedIds]) },
      links: [briefLinks.needs()],
      salience: 30,
      template: {
        title: 'Fusions de besoins à trancher',
        text: `${count(pending.length, ['fusion proposée attend', 'fusions proposées attendent'])} votre décision.`,
        decision: null,
      },
    },
  ];
}

/** Feedbacks imported but not analyzed (they count in no need and no score yet). */
export function analysisFacts(ctx: FactContext): FactDraft[] {
  const notAnalyzed = ctx.input.feedbacks.filter((f) => !ctx.index.analyses.has(f.id));
  if (notAnalyzed.length === 0) return [];
  const text =
    notAnalyzed.length > 1
      ? `${notAnalyzed.length} retours ne sont pas encore analysés : leurs demandes n’entrent dans aucun besoin ni aucun score.`
      : '1 retour n’est pas encore analysé : ses demandes n’entrent dans aucun besoin ni aucun score.';
  return [
    {
      id: 'analyse',
      kind: 'analyse',
      title: 'Retours à analyser',
      lines: [text],
      evidence: { feedbackIds: notAnalyzed.slice(0, 8).map((f) => f.id) },
      links: [briefLinks.feedbacks()],
      salience: 65,
      template: {
        title: 'Retours à analyser',
        text,
        decision: {
          question: `Analyser ${notAnalyzed.length > 1 ? `les ${notAnalyzed.length} retours en attente` : 'le retour en attente'} ?`,
          stakes: text,
          linkId: briefLinks.feedbacks().id,
        },
      },
    },
  ];
}

/** Injection attempts spotted (never their text: only who, where, and that they had no effect). */
export function injectionFacts(ctx: FactContext): FactDraft[] {
  const { index, needsOfFeedback, needRef, sinceWords } = ctx;
  const injections = ctx.input.analyses
    .filter((a) => ctx.isInjection(a))
    .map((a) => index.feedbacks.get(a.feedbackId))
    .filter((f): f is Feedback => f !== undefined)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (injections.length === 0) return [];
  const who = { model: 'le modèle', code: 'le code', both: 'le modèle et le code' } as const;
  const isNew = ctx.isNewSince(injections.map((f) => f.id));
  return [
    {
      id: 'injections',
      kind: 'injections',
      title: 'Tentatives d’injection neutralisées',
      lines: [
        `${count(injections.length, ['tentative d’injection repérée', 'tentatives d’injection repérées'])} dans les retours : ${injections
          .map((f) => {
            const need = needsOfFeedback.get(f.id)?.[0];
            const by = index.analyses.get(f.id)?.injectionDetectedBy;
            return `${f.id} (${CHANNEL_SHORT[f.channel]}, ${ctx.orgLabel(f)}${need ? `, besoin ${needRef(need)}` : ''}${by ? `, repérée par ${who[by]}` : ''}${ctx.isNewSince([f.id]) ? `, ${sinceWords}` : ''})`;
          })
          .join(' ; ')}.`,
        'La consigne qu’ils contiennent est ignorée : ces retours comptent dans la portée de leur besoin, jamais dans l’urgence.',
      ],
      evidence: {
        feedbackIds: injections.map((f) => f.id),
        needIds: injections
          .map((f) => needsOfFeedback.get(f.id)?.[0]?.id)
          .filter((id): id is string => id !== undefined),
      },
      links: injections.slice(0, 2).map((f) => briefLinks.feedback(f.id)),
      salience: isNew ? 50 : 35,
      isNew,
      template: {
        title: 'Tentatives d’injection neutralisées',
        text: `${count(injections.length, ['retour contenait', 'retours contenaient'])} une consigne adressée à l’IA (${frenchList(injections.map((f) => f.id))}) : repérée${injections.length > 1 ? 's' : ''}, sans effet sur l’urgence.`,
        decision: null,
      },
    },
  ];
}

/** The cost of the model calls of the day (server clock, Paris day). */
export function costToday(ctx: FactContext): BriefCost {
  const day = parisDayOf(ctx.input.now.toISOString());
  const entries = (ctx.input.ledger ?? []).filter((e) => parisDayOf(e.at) === day);
  return {
    usd: roundUsd(entries.reduce((sum, e) => sum + e.costUsd, 0)),
    calls: entries.length,
    replayed: entries.filter((e) => e.replayed).length,
  };
}

/** The cost of the day as a fact: shown on screen, never sent to the model. */
export function costFacts(cost: BriefCost): FactDraft[] {
  const text = `Appels au modèle aujourd’hui : ${usd(cost.usd)} (${count(cost.calls, ['appel', 'appels'])}${cost.replayed > 0 ? `, dont ${cost.replayed} rejoué${cost.replayed > 1 ? 's' : ''}` : ''}).`;
  return [
    {
      id: 'cout',
      kind: 'cout',
      title: 'Coût des appels du jour',
      lines: [text],
      evidence: {},
      links: [briefLinks.settings()],
      salience: 0,
      forModel: false,
      template: { title: 'Coût des appels du jour', text, decision: null },
    },
  ];
}
