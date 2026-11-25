/**
 * The accounts at risk. Rule: an account is at risk when one of its feedbacks of the last 90 days
 * carries the `churn_risk` signal (an injection attempt never counts). Order: a risk arrived since
 * the photo first (the news of the day); then the risk said on the most channels (a customer who
 * insists on one channel counts once), the most feedbacks, the nearest renewal, the largest ARR.
 */
import type { Feedback } from '../../feedback.ts';
import type { NeedView } from '../../need.ts';
import { addDays, daysBetween, formatShortDay, parisDayOf } from '../../needs/dates.ts';
import { REACH_WINDOW_DAYS } from '../../scoring/facts.ts';
import { euros } from '../../scoring/format.ts';
import type { Account } from '../../workspace.ts';
import { type FactContext, type FactDraft, unique } from '../context.ts';
import { CHANNEL_SHORT, count, frenchList, longDate, sentence, shortName } from '../format.ts';
import { briefLinks } from '../links.ts';

/** Feedbacks given as evidence of an account at risk, besides its churn signals. */
const MAX_RISK_FEEDBACKS = 6;

/** An account at risk. */
export interface AccountRisk {
  account: Account;
  /** Its feedbacks with `churn_risk`, newest first. */
  churn: Feedback[];
  /** Its feedbacks with a negative sentiment over 90 days, newest first. */
  negative: Feedback[];
  /** The needs its feedbacks feed, the most fed first. */
  needs: NeedView[];
  /** Channels where the risk is said. */
  channels: number;
  /** Days from `demoToday` to the renewal (negative when passed). */
  days: number;
  /** A churn signal arrived in the window. */
  isNew: boolean;
}

/** The accounts at risk, in the order of the rule. */
export function accountRisks(ctx: FactContext): AccountRisk[] {
  const { input, index, needsOfFeedback, needById } = ctx;
  const today = input.workspace.demoToday;
  const since = addDays(today, -(REACH_WINDOW_DAYS - 1));
  const recent = (f: Feedback) => parisDayOf(f.receivedAt) >= since;
  const newestFirst = (a: Feedback, b: Feedback) =>
    b.receivedAt.localeCompare(a.receivedAt) || b.id.localeCompare(a.id);
  const churnByAccount = new Map<string, Feedback[]>();
  for (const analysis of input.analyses) {
    if (!analysis.signals.includes('churn_risk') || ctx.isInjection(analysis)) continue;
    const feedback = index.feedbacks.get(analysis.feedbackId);
    if (!feedback?.accountId || !recent(feedback)) continue;
    churnByAccount.set(feedback.accountId, [
      ...(churnByAccount.get(feedback.accountId) ?? []),
      feedback,
    ]);
  }
  return [...churnByAccount.entries()]
    .map(([accountId, churn]): AccountRisk | null => {
      const account = index.accounts.get(accountId);
      if (!account) return null;
      const own = input.feedbacks.filter((f) => f.accountId === accountId && recent(f));
      const negative = own
        .filter((f) => (index.analyses.get(f.id)?.sentiment ?? 0) < 0)
        .sort(newestFirst);
      const fed = new Map<string, number>();
      for (const f of [...churn, ...own])
        for (const need of needsOfFeedback.get(f.id) ?? [])
          fed.set(need.id, (fed.get(need.id) ?? 0) + 1);
      return {
        account,
        churn: [...churn].sort(newestFirst),
        negative,
        needs: [...fed.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([id]) => needById.get(id))
          .filter((n): n is NeedView => n !== undefined),
        channels: unique(churn.map((f) => f.channel)).length,
        days: daysBetween(today, account.renewalDate),
        isNew: ctx.isNewSince(churn.map((f) => f.id)),
      };
    })
    .filter((r): r is AccountRisk => r !== null)
    .sort(
      (a, b) =>
        Number(b.isNew) - Number(a.isNew) ||
        b.channels - a.channels ||
        b.churn.length - a.churn.length ||
        (a.days < 0 ? 99_999 : a.days) - (b.days < 0 ? 99_999 : b.days) ||
        b.account.arrEUR - a.account.arrEUR ||
        a.account.id.localeCompare(b.account.id),
    );
}

/** One fact per account at risk. */
export function riskFacts(ctx: FactContext, risks: readonly AccountRisk[]): FactDraft[] {
  const { ranking, needRef, position, planLabel, sinceWords } = ctx;
  return risks.map((risk, i): FactDraft => {
    const { account, churn, negative, needs, days } = risk;
    const channels = unique(churn.map((f) => CHANNEL_SHORT[f.channel]));
    const negativeChannels = unique(negative.map((f) => f.channel));
    const renewal = longDate(account.renewalDate);
    const when =
      days >= 0
        ? `dans ${count(days, ['jour', 'jours'])}`
        : `dépassé de ${count(-days, ['jour', 'jours'])}`;
    const first = needs[0];
    const firstItem = first ? ranking.itemOfNeed.get(first.id) : undefined;
    const latest = churn[0] as Feedback;
    const lines = [
      `${account.name} (${planLabel(account.plan)}, ${count(account.seats, ['siège', 'sièges'])}, ${euros(account.arrEUR)} d’ARR) : renouvellement le ${renewal}, ${when}.`,
      sentence(
        `${count(churn.length, ['retour signale', 'retours signalent'])} un risque de départ (${frenchList(channels)}), le dernier le ${formatShortDay(parisDayOf(latest.receivedAt))}${risk.isNew ? ` (${sinceWords})` : ''}${negative.length > 0 ? ` ; ${count(negative.length, ['retour négatif', 'retours négatifs'])} sur ${count(negativeChannels.length, ['canal', 'canaux'])} en 90 jours` : ''}`,
      ),
    ];
    const said = ctx.summaryOf(latest.id);
    if (said)
      lines.push(`Résumé de ce dernier signal par l’analyse (IA, ${latest.id}) : « ${said} »`);
    if (needs.length > 0)
      lines.push(
        `Besoins en cause : ${needs
          .slice(0, 3)
          .map((need) => {
            const item = ranking.itemOfNeed.get(need.id);
            return `${needRef(need)}${item ? `, item ${item.id}, ${position(item)}` : ''}`;
          })
          .join(' ; ')}.`,
      );
    if (account.csmNote) lines.push(`Note du CSM : ${account.csmNote}`);
    const signals = count(churn.length, ['signal de départ', 'signaux de départ']);
    return {
      id: `risque:${account.id}`,
      kind: 'risque',
      title: `Compte à risque : ${account.name}`,
      lines,
      evidence: {
        feedbackIds: unique([...churn, ...negative].map((f) => f.id)).slice(
          0,
          Math.max(MAX_RISK_FEEDBACKS, churn.length),
        ),
        needIds: needs.slice(0, 3).map((n) => n.id),
        itemIds: needs
          .slice(0, 3)
          .map((n) => ranking.itemOfNeed.get(n.id)?.id)
          .filter((id): id is string => id !== undefined),
      },
      links: [
        ...(firstItem ? [briefLinks.item(firstItem.id)] : []),
        ...(first ? [briefLinks.need(first.id)] : []),
        briefLinks.feedback(latest.id),
      ],
      salience: i === 0 ? (risk.isNew ? 95 : 80) : risk.isNew ? 68 : 45 - i,
      wantsRequired: i === 0,
      isNew: risk.isNew,
      template: {
        title: `Compte à risque : ${account.name}`,
        text: `${signals} (${frenchList(channels)}) ; renouvellement le ${renewal}, ${when} ; ${euros(account.arrEUR)} d’ARR.${first ? ` En cause : « ${shortName(first.label)} ».` : ''}`,
        decision: firstItem
          ? {
              question:
                firstItem.moscow.category === 'must'
                  ? `Tenir « ${shortName(firstItem.title)} » dans le cycle pour garder ${account.name} ?`
                  : `Avancer « ${shortName(firstItem.title)} » pour garder ${account.name} ?`,
              stakes: `${euros(account.arrEUR)} d’ARR, renouvellement le ${renewal} (${when}) ; ${signals}.`,
              linkId: briefLinks.item(firstItem.id).id,
            }
          : null,
      },
    };
  });
}
