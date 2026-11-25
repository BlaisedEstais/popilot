/**
 * The tools that read the feedbacks and the needs: search the feedbacks (filters and words),
 * read one feedback with its analysis, list the needs, read one need with its figures and its
 * evidence. Every figure comes from the data or from the pure functions of the blocks; the texts
 * of the customers are returned masked and marked as untrusted (`CustomerText`).
 */
import { URGENCIES, type Urgency } from '../common.ts';
import type { Feedback } from '../feedback.ts';
import { parisDayOf } from '../needs/dates.ts';
import { keyVerbatims, needEvidence } from '../needs/evidence.ts';
import { addDays } from '../scoring/format.ts';
import { isRankable } from '../scoring/items.ts';
import { fold, hasAllWords, isLiveNeed, searchWords, type ToolIndex, wordsOf } from './context.ts';
import { ToolInputError } from './errors.ts';
import type {
  CustomerText,
  FeedbackHit,
  ListNeedsInput,
  ListNeedsOutput,
  Org,
  ReadFeedbackInput,
  ReadFeedbackOutput,
  ReadNeedInput,
  ReadNeedOutput,
  SearchFeedbacksInput,
  SearchFeedbacksOutput,
  SearchOrg,
} from './schemas.ts';

/**
 * The limits of what a tool returns, so that a broad question does not send the model thousands
 * of tokens it re-reads at every step: a search lists a few feedbacks with short excerpts (cut
 * on words, exact substrings of the masked text, so a quote taken from them is still checked),
 * while its counts, by channel, type and organisation, cover every feedback found.
 */
/** Length of an excerpt in a search result, in characters at most. */
export const EXCERPT_LENGTH = 160;
/** Feedbacks listed by a search, by default and at most (a larger `limit` is brought down). */
export const SEARCH_LIMIT = 6;
export const SEARCH_LIMIT_MAX = 12;
/** Organisations listed by a search, with their number of feedbacks (the most first). */
export const SEARCH_ORGS_LIMIT = 8;
/** Feedbacks of an organisation cited by a search (the most recent). */
export const ORG_LATEST_IDS = 3;
/** Longest text returned by `read_feedback`, in characters. */
export const FEEDBACK_TEXT_LIMIT = 3_000;
/** Evidence lines returned by `read_need`. */
export const NEED_EVIDENCE_LIMIT = 8;
/** Needs listed by `list_needs`, by default and at most. */
export const NEEDS_LIMIT = 10;
export const NEEDS_LIMIT_MAX = 20;

/** A text of a customer, marked as untrusted. */
export function customerText(feedbackId: string, text: string): CustomerText {
  return { untrusted: true, feedbackId, text };
}

/** The account or prospect of an id, as the tools describe it. */
export function orgOf(index: ToolIndex, id: string | null): Org | null {
  if (id === null) return null;
  const account = index.accounts.get(id);
  if (account) {
    return {
      id: account.id,
      kind: 'account',
      name: account.name,
      plan: account.plan,
      seats: account.seats,
      arrEUR: account.arrEUR,
      potentialArrEUR: null,
      renewalDate: account.renewalDate,
      stage: null,
    };
  }
  const prospect = index.prospects.get(id);
  if (prospect) {
    return {
      id: prospect.id,
      kind: 'prospect',
      name: prospect.name,
      plan: prospect.plan,
      seats: prospect.seats,
      arrEUR: null,
      potentialArrEUR: prospect.potentialArrEUR,
      renewalDate: null,
      stage: prospect.stage,
    };
  }
  return null;
}

/** The organisation of a feedback (its account, else its prospect). */
export function orgOfFeedback(index: ToolIndex, feedback: Feedback): Org | null {
  return orgOf(index, feedback.accountId ?? feedback.prospectId);
}

/** Name of the organisation of a feedback (« Groupe Ardanel », « Navéo Logistique (prospect) »). */
export function orgName(index: ToolIndex, accountId: string | null, prospectId: string | null) {
  const org = orgOf(index, accountId ?? prospectId);
  if (!org) return 'sans compte';
  return org.kind === 'prospect' ? `${org.name} (prospect)` : org.name;
}

/** The masked subject of a mail or a ticket, or null. */
function subjectOf(feedback: Feedback): string | null {
  if (feedback.channel !== 'email' && feedback.channel !== 'ticket') return null;
  const subject = feedback.meta.maskedSubject || feedback.meta.subject;
  return subject.trim() === '' ? null : subject;
}

/** The words of everything a search looks in. */
function searchableWords(index: ToolIndex, feedback: Feedback): string[] {
  const analysis = index.analysisByFeedback.get(feedback.id);
  return wordsOf(
    [
      subjectOf(feedback) ?? '',
      feedback.maskedText,
      analysis?.summary ?? '',
      ...(analysis?.requests.map((r) => r.statement) ?? []),
    ].join('\n'),
  );
}

/**
 * The passage of the text around the first word searched (or its beginning), cut on words: an
 * exact substring of the text, at most `EXCERPT_LENGTH` characters.
 */
export function excerptOf(text: string, words: readonly string[]): string {
  if (text.length <= EXCERPT_LENGTH) return text;
  const folded = fold(text);
  const at = words
    .map((w) => folded.indexOf(w))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0];
  let start = 0;
  if (at !== undefined && at >= EXCERPT_LENGTH * 0.6) {
    start = Math.max(0, Math.min(at - 50, text.length - EXCERPT_LENGTH));
    // Start on a word.
    const space = text.indexOf(' ', start);
    if (space >= 0 && space - start < 20) start = space + 1;
  }
  let end = Math.min(text.length, start + EXCERPT_LENGTH);
  // End on a word.
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end);
    if (space > start + EXCERPT_LENGTH * 0.6) end = space;
  }
  return text.slice(start, end).trimEnd();
}

/** The accounts and prospects a name or an id designates. */
export function matchOrgs(index: ToolIndex, query: string): Org[] {
  const id = query.trim().toUpperCase();
  const exact = orgOf(index, id);
  if (exact) return [exact];
  const words = searchWords(query).filter((w) => !['groupe', 'societe', 'ville', 'de'].includes(w));
  if (words.length === 0) return [];
  const all = [
    ...[...index.accounts.keys()].map((k) => orgOf(index, k)),
    ...[...index.prospects.keys()].map((k) => orgOf(index, k)),
  ].filter((o): o is Org => o !== null);
  return all.filter((o) => hasAllWords(wordsOf(o.name), words));
}

function urgencyRank(u: Urgency | null | undefined): number {
  return u ? URGENCIES.indexOf(u) : -1;
}

function countBy<T extends string>(values: readonly T[]): Array<{ key: T; count: number }> {
  const map = new Map<T, number>();
  for (const v of values) map.set(v, (map.get(v) ?? 0) + 1);
  return [...map.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** `search_feedbacks`: the feedbacks matching filters and words, with counts. */
export function searchFeedbacks(
  index: ToolIndex,
  input: SearchFeedbacksInput,
): SearchFeedbacksOutput {
  const today = index.data.workspace.demoToday;
  const words = input.text ? searchWords(input.text) : [];
  let orgs: Org[] | null = null;
  if (input.account) {
    orgs = matchOrgs(index, input.account);
    if (orgs.length === 0) {
      throw new ToolInputError(
        `Aucun compte ni prospect ne correspond à « ${input.account} ». Donnez un identifiant (ACC-001, PRO-01) ou un nom tel qu’il est écrit dans les données.`,
      );
    }
  }
  if (input.needId && !index.needById.has(input.needId)) {
    throw new ToolInputError(`Besoin inconnu : ${input.needId}.`);
  }
  const orgIds = orgs ? new Set(orgs.map((o) => o.id)) : null;
  const from = input.lastDays ? addDays(today, -(input.lastDays - 1)) : (input.from ?? null);
  const to = input.lastDays ? today : (input.to ?? null);
  const minUrgency = input.minUrgency ? urgencyRank(input.minUrgency) : null;
  const needFeedbacks = input.needId
    ? new Set(index.needById.get(input.needId)?.stats.feedbackIds ?? [])
    : null;

  const matches = index.data.feedbacks.filter((f) => {
    const analysis = index.analysisByFeedback.get(f.id);
    if (orgIds && !orgIds.has(f.accountId ?? f.prospectId ?? '')) return false;
    if (needFeedbacks && !needFeedbacks.has(f.id)) return false;
    if (input.channels?.length && !input.channels.includes(f.channel)) return false;
    if (input.types?.length && (!analysis || !input.types.includes(analysis.type))) return false;
    if (input.plans?.length) {
      const org = orgOfFeedback(index, f);
      if (!org || !input.plans.includes(org.plan)) return false;
    }
    if (input.signals?.length && !input.signals.every((s) => analysis?.signals.includes(s)))
      return false;
    if (minUrgency !== null && urgencyRank(analysis?.urgency) < minUrgency) return false;
    const day = parisDayOf(f.receivedAt);
    if (from && day < from) return false;
    if (to && day > to) return false;
    if (words.length > 0) {
      if (!hasAllWords(searchableWords(index, f), words)) return false;
    }
    return true;
  });
  const sorted = [...matches].sort(
    (a, b) =>
      (input.sort === 'oldest' ? 1 : -1) * (Date.parse(a.receivedAt) - Date.parse(b.receivedAt)) ||
      a.id.localeCompare(b.id),
  );
  const limit = Math.min(input.limit ?? SEARCH_LIMIT, SEARCH_LIMIT_MAX);
  const results: FeedbackHit[] = sorted.slice(0, limit).map((f) => {
    const analysis = index.analysisByFeedback.get(f.id);
    return {
      id: f.id,
      sourceId: f.sourceId,
      channel: f.channel,
      day: parisDayOf(f.receivedAt),
      live: f.live ? true : null,
      org: f.accountId || f.prospectId ? orgName(index, f.accountId, f.prospectId) : null,
      type: analysis?.type ?? null,
      urgency: analysis?.urgency ?? null,
      sentiment: analysis?.sentiment ?? null,
      signals: analysis?.signals ?? [],
      needIds: index.needsOfFeedback.get(f.id) ?? [],
      summary: analysis?.summary ?? null,
      excerpt: customerText(f.id, excerptOf(f.maskedText, words)),
      npsScore: f.channel === 'nps' ? f.meta.score : null,
      rating: f.channel === 'comment' ? f.meta.rating : null,
    };
  });
  const npsAnswers = matches.flatMap((f) => (f.channel === 'nps' ? [f.meta.score] : []));
  const promoters = npsAnswers.filter((s) => s >= 9).length;
  const detractors = npsAnswers.filter((s) => s <= 6).length;
  return {
    total: matches.length,
    shown: results.length,
    distinctAccounts: new Set(matches.flatMap((f) => f.accountId ?? [])).size,
    distinctProspects: new Set(matches.flatMap((f) => f.prospectId ?? [])).size,
    byChannel: countBy(matches.map((f) => f.channel)),
    byType: countBy(matches.map((f) => index.analysisByFeedback.get(f.id)?.type ?? 'non analysé')),
    nps:
      npsAnswers.length === 0
        ? null
        : {
            answers: npsAnswers.length,
            promoters,
            passives: npsAnswers.length - promoters - detractors,
            detractors,
            score: Math.round((100 * (promoters - detractors)) / npsAnswers.length),
          },
    org: orgs?.length === 1 ? (orgs[0] ?? null) : null,
    orgs: orgsOfMatches(index, sorted),
    results,
  };
}

/**
 * The organisations behind feedbacks (most recent first), each with its number of feedbacks and
 * its latest ones: who writes, how much, and what to cite, without listing every feedback.
 */
function orgsOfMatches(index: ToolIndex, recentFirst: readonly Feedback[]): SearchOrg[] {
  const byOrg = new Map<string, Feedback[]>();
  for (const f of recentFirst) {
    const id = f.accountId ?? f.prospectId;
    if (id) byOrg.set(id, [...(byOrg.get(id) ?? []), f]);
  }
  const value = (o: Org) => o.arrEUR ?? o.potentialArrEUR ?? 0;
  return [...byOrg.entries()]
    .flatMap(([id, feedbacks]) => {
      const org = orgOf(index, id);
      if (!org) return [];
      const newest = [...feedbacks].sort(
        (a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt) || a.id.localeCompare(b.id),
      );
      return [
        {
          ...org,
          feedbacks: feedbacks.length,
          lastDay: parisDayOf(newest[0]?.receivedAt ?? ''),
          latest: newest.slice(0, ORG_LATEST_IDS).map((f) => f.id),
        },
      ];
    })
    .sort(
      (a, b) =>
        b.feedbacks - a.feedbacks || value(b) - value(a) || a.name.localeCompare(b.name, 'fr'),
    )
    .slice(0, SEARCH_ORGS_LIMIT);
}

/** A feedback by its id (`FB-0042`) or its id in its source (`48278`, `mail-036`). */
export function findFeedback(index: ToolIndex, id: string): Feedback {
  const wanted = id.trim();
  const direct = index.feedbackById.get(wanted.toUpperCase());
  if (direct) return direct;
  const bare = wanted.toLowerCase().replace(/\.eml$/, '');
  const bySource = index.data.feedbacks.find(
    (f) => f.sourceId.toLowerCase().replace(/\.eml$/, '') === bare,
  );
  if (bySource) return bySource;
  throw new ToolInputError(
    `Retour introuvable : « ${id} ». Utilisez un identifiant FB-0042 renvoyé par search_feedbacks, ou l’identifiant d’origine (48278, mail-036).`,
  );
}

const TIME = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
});

/** `read_feedback`: one feedback, its analysis, its needs and its items. */
export function readFeedback(index: ToolIndex, input: ReadFeedbackInput): ReadFeedbackOutput {
  const f = findFeedback(index, input.id);
  const analysis = index.analysisByFeedback.get(f.id);
  const subject = subjectOf(f);
  const needIds = index.needsOfFeedback.get(f.id) ?? [];
  const allNeeds = index.needViews.filter((n) => n.stats.feedbackIds.includes(f.id));
  const items = index.items
    .filter((i) => i.row.evidenceIds.includes(f.id))
    .map((i) => ({
      id: i.id,
      title: i.title,
      rank: index.rankings.weighted.rank.get(i.id) ?? null,
    }));
  return {
    id: f.id,
    sourceId: f.sourceId,
    channel: f.channel,
    day: parisDayOf(f.receivedAt),
    time: TIME.format(new Date(f.receivedAt)),
    live: f.live,
    org: orgOfFeedback(index, f),
    accountMatch: f.accountMatchDetail || f.accountMatch,
    subject: subject === null ? null : customerText(f.id, subject),
    text: customerText(f.id, f.maskedText.slice(0, FEEDBACK_TEXT_LIMIT)),
    truncated: f.maskedText.length > FEEDBACK_TEXT_LIMIT,
    npsScore: f.channel === 'nps' ? f.meta.score : null,
    rating: f.channel === 'comment' ? f.meta.rating : null,
    analysis: analysis
      ? {
          type: analysis.type,
          urgency: analysis.urgency,
          sentiment: analysis.sentiment,
          signals: analysis.signals,
          areas: analysis.areas,
          summary: analysis.summary,
          rationale: analysis.rationale,
          confidence: analysis.confidence,
          requests: analysis.requests.map((r) => ({
            id: r.id,
            statement: r.statement,
            quote: customerText(f.id, r.quote),
          })),
          injection: {
            detected: analysis.signals.includes('injection'),
            detectedBy: analysis.injectionDetectedBy,
            quote:
              analysis.injectionQuote === null ? null : customerText(f.id, analysis.injectionQuote),
          },
        }
      : null,
    needs: allNeeds
      .filter((n) => needIds.includes(n.id) || !isLiveNeed(n))
      .map((n) => ({ id: n.id, label: n.label, status: n.status })),
    items,
  };
}

/** `list_needs`: the needs of the ranking, filtered and sorted, with their figures. */
export function listNeeds(index: ToolIndex, input: ListNeedsInput): ListNeedsOutput {
  const words = input.text ? searchWords(input.text) : [];
  // The needs of the ranking: a need emptied by a new analysis (« sans preuve ») is left out.
  const live = index.needViews.filter(isRankable).filter((n) => {
    if (input.trend && n.stats.trend !== input.trend) return false;
    if (input.plan && n.stats.planCounts[input.plan] === 0) return false;
    if (input.area && n.area !== input.area) return false;
    if (words.length > 0) {
      if (!hasAllWords(wordsOf(`${n.label}\n${n.description}`), words)) return false;
    }
    return true;
  });
  const sort = input.sort ?? 'accounts';
  const key = (n: (typeof live)[number]): number => {
    switch (sort) {
      case 'occurrences':
        return n.stats.feedbackIds.length;
      case 'arr':
        return n.stats.arrEUR + n.stats.potentialArrEUR;
      case 'recent':
        return Date.parse(n.stats.lastSeenAt);
      default:
        return n.stats.accountIds.length;
    }
  };
  const sorted = [...live].sort(
    (a, b) =>
      key(b) - key(a) ||
      b.stats.feedbackIds.length - a.stats.feedbackIds.length ||
      a.id.localeCompare(b.id),
  );
  const limit = Math.min(input.limit ?? NEEDS_LIMIT, NEEDS_LIMIT_MAX);
  return {
    total: live.length,
    shown: Math.min(limit, sorted.length),
    needs: sorted.slice(0, limit).map((n) => ({
      id: n.id,
      label: n.label,
      area: n.area,
      status: n.status,
      backlogId: n.backlogId,
      itemId: index.itemOfNeed.get(n.id) ?? null,
      occurrences: n.stats.feedbackIds.length,
      accounts: n.stats.accountIds.length,
      prospects: n.stats.prospectIds.length,
      arrEUR: n.stats.arrEUR,
      potentialArrEUR: n.stats.potentialArrEUR,
      trend: n.stats.trend,
      lastDay: parisDayOf(n.stats.lastSeenAt),
      enterpriseAccounts: n.stats.planCounts.enterprise,
      churnSignals: n.stats.signalCounts.churn_risk,
      salesBlockers: n.stats.signalCounts.sales_blocker,
    })),
  };
}

/** `read_need`: one need, its figures (bloc « Comprendre ») and its evidence. */
export function readNeed(index: ToolIndex, input: ReadNeedInput): ReadNeedOutput {
  const need = index.needById.get(input.id.trim().toUpperCase());
  if (!need) {
    throw new ToolInputError(
      `Besoin inconnu : « ${input.id} ». Les identifiants N-… sont donnés par list_needs, search_feedbacks ou list_backlog.`,
    );
  }
  const s = need.stats;
  const evidence = needEvidence(need, index.needIndex);
  const key = keyVerbatims(evidence, index.needIndex, 5);
  const keyIds = new Set(key.map((e) => e.requestId));
  const ordered = [
    ...key,
    ...[...evidence]
      .filter((e) => !keyIds.has(e.requestId))
      .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt)),
  ];
  const backlog = need.backlogId
    ? (index.data.workspace.backlog.find((b) => b.id === need.backlogId) ?? null)
    : null;
  const itemId = index.itemOfNeed.get(need.id) ?? null;
  const item = itemId ? index.itemById.get(itemId) : undefined;
  return {
    id: need.id,
    label: need.label,
    description: need.description,
    area: need.area,
    status: need.status,
    mergedInto: need.mergedInto,
    backlog: backlog ? { id: backlog.id, title: backlog.title, status: backlog.status } : null,
    item: item
      ? {
          id: item.id,
          title: item.title,
          rankWeighted: index.rankings.weighted.rank.get(item.id) ?? null,
        }
      : null,
    occurrences: s.feedbackIds.length,
    firstDay: parisDayOf(s.firstSeenAt),
    lastDay: parisDayOf(s.lastSeenAt),
    weekly: s.weekly,
    trend: s.trend,
    trendExplanation: s.trendExplanation,
    accounts: s.accountIds.map((id) => orgOf(index, id)).filter((o): o is Org => o !== null),
    prospects: s.prospectIds.map((id) => orgOf(index, id)).filter((o): o is Org => o !== null),
    arrEUR: s.arrEUR,
    potentialArrEUR: s.potentialArrEUR,
    seats: s.seats,
    channels: s.channels,
    planCounts: s.planCounts,
    signalCounts: s.signalCounts,
    maxUrgency: s.maxUrgency,
    meanSentiment: s.meanSentiment,
    evidence: ordered.slice(0, NEED_EVIDENCE_LIMIT).map((e) => ({
      feedbackId: e.feedbackId,
      channel: e.channel,
      day: parisDayOf(e.receivedAt),
      org: orgName(index, e.accountId, e.prospectId),
      statement: e.statement,
      quote: customerText(e.feedbackId, e.quote),
    })),
    evidenceTotal: evidence.length,
  };
}
