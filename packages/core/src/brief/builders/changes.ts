/**
 * What changed: the feedbacks of the window (since the reference photo, or the last 7 days), by
 * channel and by nature, the needs they feed, the needs they create; and the moves of the
 * ranking since the photo, with their causes (the diff of « Arbitrer », unchanged).
 */
import { CHANNELS, type Channel } from '../../common.ts';
import type { Feedback, FeedbackAnalysis } from '../../feedback.ts';
import type { RankChange } from '../../prioritization.ts';
import { ordinal } from '../../scoring/format.ts';
import { capitalize, type FactContext, type FactDraft, unique } from '../context.ts';
import { CHANNEL_WORDS, count, frenchList, shortName, TYPE_ORDER, TYPE_WORDS } from '../format.ts';
import { briefLinks } from '../links.ts';

/** The feedbacks of the window. */
export function feedbackFacts(ctx: FactContext): FactDraft[] {
  const { input, index, reference, inWindow, activeNeeds, needRef, ranking } = ctx;
  if (input.feedbacks.length === 0) return [];
  const window = reference.window;
  const photo = window.kind === 'photo';
  const feedbacks = window.feedbackIds
    .map((id) => index.feedbacks.get(id))
    .filter((f): f is Feedback => f !== undefined);
  const n = feedbacks.length;
  const byChannel = CHANNELS.map((c: Channel) => ({
    c,
    k: feedbacks.filter((f) => f.channel === c).length,
  }))
    .filter((x) => x.k > 0)
    .map((x) => count(x.k, CHANNEL_WORDS[x.c]));
  const analyzed = feedbacks
    .map((f) => index.analyses.get(f.id))
    .filter((a): a is FeedbackAnalysis => a !== undefined);
  const types = TYPE_ORDER.map((t) => ({ t, k: analyzed.filter((a) => a.type === t).length }))
    .filter((x) => x.k > 0)
    .map((x) => count(x.k, TYPE_WORDS[x.t]));
  const notAnalyzed = n - analyzed.length;
  const needCounts = activeNeeds
    .map((need) => ({ need, k: need.stats.feedbackIds.filter((id) => inWindow.has(id)).length }))
    .filter((x) => x.k > 0)
    .sort((a, b) => b.k - a.k || a.need.id.localeCompare(b.need.id));
  // A need is new when its oldest feedback is in the window.
  const newNeeds = activeNeeds
    .filter((need) => {
      const first = need.stats.feedbackIds[0];
      return first !== undefined && inWindow.has(first);
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  const top = needCounts[0];
  const newNeed = newNeeds[0];
  const lines = [
    n === 0
      ? `Aucun retour ${window.label}.`
      : `${count(n, ['retour', 'retours'])} ${window.label} : ${frenchList(byChannel)}.`,
  ];
  if (types.length > 0 || notAnalyzed > 0)
    lines.push(
      `Selon l’analyse : ${frenchList([...types, ...(notAnalyzed > 0 ? [`${notAnalyzed} pas encore analysé${notAnalyzed > 1 ? 's' : ''}`] : [])])}.`,
    );
  if (needCounts.length > 0)
    lines.push(
      `Besoins qui reviennent le plus : ${needCounts
        .slice(0, 3)
        .map((x) => `${needRef(x.need)}, ${count(x.k, ['retour', 'retours'])}`)
        .join(' ; ')}.`,
    );
  if (newNeeds.length > 0)
    lines.push(
      `${newNeeds.length > 1 ? 'Nouveaux besoins' : 'Nouveau besoin'} ${photo ? 'depuis la photo' : 'apparu cette semaine'} : ${newNeeds
        .slice(0, 3)
        .map(
          (need) =>
            `${needRef(need)}, ${count(need.stats.feedbackIds.length, ['retour', 'retours'])}`,
        )
        .join(' ; ')}.`,
    );
  const cited = unique([...needCounts.slice(0, 3).map((x) => x.need), ...newNeeds]);
  const arrived = photo && n > 0;
  return [
    {
      id: 'retours',
      kind: 'retours',
      title: photo ? `Nouveaux retours ${window.label}` : `Retours ${window.label}`,
      lines,
      evidence: {
        feedbackIds: feedbacks.slice(0, 8).map((f) => f.id),
        needIds: cited.map((need) => need.id),
        itemIds: cited
          .map((need) => ranking.itemOfNeed.get(need.id)?.id)
          .filter((id): id is string => id !== undefined),
      },
      links: [
        briefLinks.feedbacks(),
        ...(top ? [briefLinks.need(top.need.id)] : []),
        ...newNeeds.slice(0, 2).map((x) => briefLinks.need(x.id)),
      ],
      // What just arrived is the news of the day; a quiet week is context.
      salience: arrived ? 92 : 70,
      wantsRequired: arrived,
      isNew: arrived,
      template: {
        title: photo ? 'Ce qui vient d’arriver' : 'Ce qui a changé cette semaine',
        text:
          n === 0
            ? `Aucun retour ${window.label}.`
            : `${count(n, ['retour', 'retours'])} ${photo ? window.label : 'en 7 jours'} (${frenchList(byChannel)})${top ? `, dont ${count(top.k, ['retour', 'retours'])} sur « ${shortName(top.need.label)} »` : ''}.${newNeed ? ` Nouveau besoin : « ${shortName(newNeed.label)} ».` : ''}`,
        decision: null,
      },
    },
  ];
}

/** Where an item went (« 3e → 1er », « nouveau, 12e », « reste 2e »). */
export function moveWhere(m: RankChange): string {
  const r = (rank: number | null) => (rank === null ? 'non classé' : ordinal(rank));
  switch (m.change) {
    case 'new':
      return `nouveau, ${r(m.toRank)}`;
    case 'removed':
      return 'sort du classement';
    case 'same':
      return `reste ${r(m.toRank)}`;
    default:
      return `${r(m.fromRank)} → ${r(m.toRank)}`;
  }
}

/** The moves without the swaps due to the scale alone (gathered in one line). */
export function mainMoves(moves: readonly RankChange[]): RankChange[] {
  return moves.filter((m) => !m.causes.some((c) => c.kind === 'scale'));
}

/** The moves of the ranking since the reference photo. */
export function moveFacts(ctx: FactContext): FactDraft[] {
  const { reference, rankingName } = ctx;
  if (!reference.baseline) return [];
  const label = reference.baseline.label;
  const main = mainMoves(reference.moves);
  const scaleOnly = reference.moves.length - main.length;
  const lines = [
    `${capitalize(rankingName)} comparé à la photo « ${label} » : ${main.length === 0 ? 'aucun mouvement' : count(main.length, ['mouvement', 'mouvements'])}.`,
    ...main
      .slice(0, 6)
      .map(
        (m) =>
          `« ${m.title} » (${m.itemId}) : ${moveWhere(m)} ; ${m.causes.map((c) => c.text).join(' ; ')}.`,
      ),
  ];
  if (main.length > 6) lines.push(`Et ${count(main.length - 6, ['autre', 'autres'])}.`);
  if (scaleOnly > 0)
    lines.push(
      `${count(scaleOnly, ['autre item a', 'autres items ont'])} changé de place sans qu’aucune de leurs entrées ne change (le score se lit par rapport au maximum de la liste).`,
    );
  return [
    {
      id: 'mouvements',
      kind: 'mouvements',
      title: `Ce qui a bougé depuis la photo « ${label} »`,
      lines,
      evidence: {
        itemIds: main.slice(0, 6).map((m) => m.itemId),
        feedbackIds: main.flatMap((m) => m.evidence.map((e) => e.feedbackId)).slice(0, 8),
      },
      links: [
        briefLinks.moves(),
        ...main
          .filter((m) => m.change !== 'removed')
          .slice(0, 2)
          .map((m) => briefLinks.item(m.itemId)),
      ],
      salience: main.length > 0 ? 75 : 12,
      isNew: main.length > 0,
      template: {
        title: 'Ce qui a bougé dans le classement',
        text:
          main.length === 0
            ? `Aucun mouvement depuis la photo « ${label} ».`
            : `${main
                .slice(0, 2)
                .map((m) => `« ${shortName(m.title)} » : ${moveWhere(m)}`)
                .join(
                  ' ; ',
                )}${main.length > 2 ? ` ; et ${count(main.length - 2, ['autre mouvement', 'autres mouvements'])}` : ''}.`,
        decision: null,
      },
    },
  ];
}
