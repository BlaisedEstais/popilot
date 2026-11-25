/**
 * What changes a decision, among the changes since a photo of the ranking: the cycle that crosses
 * a DSDM ceiling, a move in the top of the ranking, an account that threatens to leave, a sale
 * that gets blocked, an item that enters or leaves the Must, a new need. Each one says its cause
 * and the feedbacks that prove it. The rest of the diff (same rank with new inputs, swaps due to
 * the scale of the weighted score) is what the screens fold (`splitMoves`).
 * Pure, written by rules from the rows and the facts of the items: nothing comes from the model,
 * and the texts never go to it (the courrier card, « Ce qui a bougé », the moves of the brief).
 */
import { z } from 'zod';
import { CHANNEL_WORDS, frenchList, sentence, shortName } from '../brief/format.ts';
import { frenchDay } from '../dates.ts';
import type {
  EvidenceFact,
  Framework,
  PriorityItem,
  RankChange,
  ScoringRow,
} from '../prioritization.ts';
import { dec1, euros, MOSCOW_LABEL, ordinal, plural } from './format.ts';
import { capacityCheck } from './moscow.ts';
import { type RankingSettings, rankAll } from './ranking.ts';

/** Kinds of highlights, in the order the screens show them. */
export const HIGHLIGHT_KINDS = ['capacity', 'rank', 'churn', 'sales', 'moscow', 'new'] as const;

/** One change that matters for a decision, with its cause and its evidence. */
export const DecisionHighlightSchema = z.object({
  kind: z.enum(HIGHLIGHT_KINDS),
  /** What changed (« Le cycle dépasse le plafond des Must : 39 / 38,4 points »). */
  title: z.string().min(1),
  /** Why, in one sentence. */
  cause: z.string().min(1),
  /** Feedbacks that prove it. */
  feedbackIds: z.array(z.string()),
  /** Items concerned, the first one being where to look. */
  itemIds: z.array(z.string()),
});
export type DecisionHighlight = z.infer<typeof DecisionHighlightSchema>;

/** Ranks of the top of the ranking: a move there changes what the team does next. */
export const TOP_RANKS = 5;

/** Highlights at most (the rest stays in the diff). */
export const MAX_HIGHLIGHTS = 6;

/** What the highlights are computed from. */
export interface HighlightInput {
  /** Rows of the photo. */
  before: readonly ScoringRow[];
  /** The items now (their rows and the facts behind them). */
  items: readonly PriorityItem[];
  /** Weights, objective in focus, team: both sides are ranked with them. */
  settings: RankingSettings;
  /** Day of the demo (`AAAA-MM-JJ`): the year of reference of the dates. */
  demoToday: string;
  /** Framework of the moves of the top (the weighted score by default). */
  framework?: Framework;
}

/** How a feedback is named with its article (« le mail », « la note commerciale »). */
const CHANNEL_ARTICLE: Record<EvidenceFact['channel'], string> = {
  email: 'le mail',
  ticket: 'le ticket',
  comment: 'le commentaire',
  nps: 'la réponse NPS',
  sales_note: 'la note commerciale',
};

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];
const capitalize = (s: string) => (s ? `${s[0]?.toUpperCase()}${s.slice(1)}` : s);
const hasOrg = (e: EvidenceFact) => e.accountId !== null || e.prospectId !== null;

/** « « SSO SAML 2.0 » ». */
function named(item: { title: string }): string {
  return `« ${shortName(item.title, 60)} »`;
}

/** The changes of an item's own inputs, in a few words each (« +5 retours », « Could → Should »). */
function ownChanges(before: ScoringRow, after: ScoringRow): string[] {
  const out: string[] = [];
  const added = after.evidenceIds.filter((id) => !before.evidenceIds.includes(id)).length;
  const removed = before.evidenceIds.filter((id) => !after.evidenceIds.includes(id)).length;
  if (added > 0) out.push(`+${plural(added, 'retour')}`);
  if (removed > 0) out.push(`−${plural(removed, 'retour')}`);
  if (before.reach !== after.reach)
    out.push(`portée ${before.reach} → ${plural(after.reach, 'compte')}`);
  const value0 = before.arrEUR + before.potentialArrEUR;
  const value1 = after.arrEUR + after.potentialArrEUR;
  if (value0 !== value1) out.push(`valeur ${euros(value0)} → ${euros(value1)}`);
  if (before.urgency.points !== after.urgency.points)
    out.push(`urgence ${before.urgency.points} → ${plural(after.urgency.points, 'point')}`);
  if (before.moscow !== after.moscow)
    out.push(
      `${before.moscow ? MOSCOW_LABEL[before.moscow] : 'à classer'} → ${after.moscow ? MOSCOW_LABEL[after.moscow] : 'à classer'}`,
    );
  if (before.effortPoints !== after.effortPoints)
    out.push(
      `effort ${before.effortPoints ?? '?'} → ${after.effortPoints === null ? '?' : plural(after.effortPoints, 'point')}`,
    );
  return out;
}

/** The changes since a photo that change a decision, the most important kinds first. Pure. */
export function decisionHighlights(input: HighlightInput): DecisionHighlight[] {
  const { before, items, settings } = input;
  const framework = input.framework ?? 'weighted';
  const year = Number(input.demoToday.slice(0, 4));
  const day = (iso: string) => frenchDay(iso, year);
  const after = items.map((i) => i.row);
  const r0 = rankAll(before, settings);
  const r1 = rankAll(after, settings);
  const old = new Map(before.map((r) => [r.itemId, r]));
  const now = new Map(items.map((i) => [i.id, i]));
  const rankNow = (id: string) => r1[framework].rank.get(id) ?? null;
  const rankThen = (id: string) => r0[framework].rank.get(id) ?? null;
  // The feedbacks each item received since the photo, with their facts.
  const arrived = new Map<string, EvidenceFact[]>(
    items.map((i) => {
      const prev = old.get(i.id);
      const ids = new Set(
        prev ? i.row.evidenceIds.filter((id) => !prev.evidenceIds.includes(id)) : i.row.evidenceIds,
      );
      return [i.id, i.facts.evidence.filter((e) => ids.has(e.feedbackId))];
    }),
  );
  const newIds = (list: readonly PriorityItem[]) =>
    unique(list.flatMap((i) => (arrived.get(i.id) ?? []).map((e) => e.feedbackId)));
  /**
   * « la note commerciale de Navéo Logistique (prospect) du 27 nov. » (`article`), or
   * « Mail du 27 nov. » (`org: false`, at the start of a sentence).
   */
  const source = (e: EvidenceFact, options: { article?: boolean; org?: boolean } = {}) => {
    const what = options.article ? CHANNEL_ARTICLE[e.channel] : CHANNEL_WORDS[e.channel][0];
    const from = (options.org ?? true) && hasOrg(e) ? ` de ${e.orgLabel}` : '';
    return `${what}${from} du ${day(e.receivedAt)}`;
  };
  const at = (id: string) => {
    const r = rankNow(id);
    return r === null ? '' : ` (${ordinal(r)})`;
  };
  const out: DecisionHighlight[] = [];

  // 1. The cycle: a DSDM ceiling crossed, one way or the other.
  const cap0 = capacityCheck(before, r0.moscow, settings.team);
  const cap1 = capacityCheck(after, r1.moscow, settings.team);
  const category = (item: PriorityItem) => {
    const prev = old.get(item.id);
    const from = prev?.moscow ? MOSCOW_LABEL[prev.moscow] : 'à classer';
    const to = item.row.moscow ? MOSCOW_LABEL[item.row.moscow] : 'à classer';
    const who =
      item.moscow.origin === 'model'
        ? ', proposé par l’IA'
        : item.moscow.origin === 'po'
          ? ', choisi par le PO'
          : '';
    const first = arrived.get(item.id)?.[0];
    return `${named(item)} passe de ${from} à ${to}${who}${first ? ` après ${source(first, { article: true })}` : ''}`;
  };
  const enteredMust = items.filter(
    (i) => old.has(i.id) && i.row.moscow === 'must' && old.get(i.id)?.moscow !== 'must',
  );
  const leftMust = items.filter((i) => old.get(i.id)?.moscow === 'must' && i.row.moscow !== 'must');
  const explained = new Set<string>();
  const mustOver0 = cap0.points.must > cap0.ceilings.must;
  const mustOver1 = cap1.points.must > cap1.ceilings.must;
  if (mustOver0 !== mustOver1) {
    const moved = mustOver1 ? enteredMust : leftMust;
    for (const i of moved) explained.add(i.id);
    out.push({
      kind: 'capacity',
      title: mustOver1
        ? `Le cycle dépasse le plafond des Must : ${dec1(cap1.points.must)} / ${dec1(cap1.ceilings.must)} points`
        : `Les Must repassent sous leur plafond : ${dec1(cap1.points.must)} / ${dec1(cap1.ceilings.must)} points`,
      cause:
        moved.length > 0
          ? sentence(capitalize(moved.map(category).join(' ; ')))
          : `Les estimations des Must ont changé : ${dec1(cap0.points.must)} → ${plural(cap1.points.must, 'point')}.`,
      feedbackIds: newIds(moved),
      itemIds: moved.map((i) => i.id),
    });
  }
  const mustShould = (c: typeof cap0) => c.points.must + c.points.should;
  const full0 = mustShould(cap0) > cap0.capacityPoints;
  const full1 = mustShould(cap1) > cap1.capacityPoints;
  if (full0 !== full1) {
    const moved = items.filter((i) => {
      const was = old.get(i.id)?.moscow;
      const is = i.row.moscow;
      const inCycle = (m: string | null | undefined) => m === 'must' || m === 'should';
      return old.has(i.id) && inCycle(was) !== inCycle(is);
    });
    out.push({
      kind: 'capacity',
      title: full1
        ? `Le cycle déborde : Must et Should demandent ${dec1(mustShould(cap1))} points pour ${dec1(cap1.capacityPoints)}`
        : `Le cycle tient : Must et Should demandent ${dec1(mustShould(cap1))} points pour ${dec1(cap1.capacityPoints)}`,
      cause:
        moved.length > 0
          ? sentence(capitalize(moved.map(category).join(' ; ')))
          : `Les estimations ont changé : ${dec1(mustShould(cap0))} → ${plural(mustShould(cap1), 'point')} en Must et Should.`,
      feedbackIds: newIds(moved),
      itemIds: moved.map((i) => i.id),
    });
  }

  // 2. The top of the ranking: an item that enters, leaves or moves in it.
  const moves = items
    .map((i) => ({ item: i, from: rankThen(i.id), to: rankNow(i.id) }))
    .filter(
      (m): m is { item: PriorityItem; from: number; to: number } =>
        m.from !== null && m.to !== null && m.from !== m.to && Math.min(m.from, m.to) <= TOP_RANKS,
    )
    .sort((a, b) => a.to - b.to);
  for (const { item, from, to } of moves.slice(0, 3)) {
    const prev = old.get(item.id) as ScoringRow;
    const own = ownChanges(prev, item.row);
    let cause: string;
    if (own.length > 0) cause = sentence(capitalize(own.slice(0, 3).join(' ; ')));
    else {
      // Passed (or passing) without any change of its own: the items that crossed it.
      const crossed = items.filter((o) => {
        if (o.id === item.id) return false;
        const a0 = rankThen(o.id);
        const a1 = rankNow(o.id);
        if (a1 === null) return false;
        return to > from
          ? a1 < to && (a0 === null || a0 > from)
          : a1 > to && a0 !== null && a0 < from;
      });
      cause =
        crossed.length > 0
          ? `${to > from ? 'Dépassé par' : 'Passe devant'} ${frenchList(crossed.slice(0, 2).map(named))}, sans changement de ses entrées.`
          : 'Aucune de ses entrées n’a changé : ce sont les items voisins qui ont bougé.';
    }
    out.push({
      kind: 'rank',
      title: `${named(item)} passe du ${ordinal(from)} au ${ordinal(to)} rang`,
      cause,
      feedbackIds: newIds([item]),
      itemIds: [item.id],
    });
  }
  for (const prev of before) {
    const from = rankThen(prev.itemId);
    if (now.has(prev.itemId) || from === null || from > TOP_RANKS) continue;
    out.push({
      kind: 'rank',
      title: `${named(prev)} sort du classement (${ordinal(from)} avant)`,
      cause: 'Il n’est plus à arbitrer : besoin fusionné ou rejeté, ou item engagé.',
      feedbackIds: [],
      itemIds: [],
    });
  }

  // 3 and 4. Accounts that threaten to leave, then sales that get blocked, one per organisation.
  const signalled = (
    signal: 'churn_risk' | 'sales_blocker',
    grew: (i: PriorityItem) => boolean,
  ) => {
    const byOrg = new Map<string, { evidence: EvidenceFact; items: PriorityItem[] }>();
    for (const item of items) {
      if (!old.has(item.id) || !grew(item)) continue;
      for (const e of arrived.get(item.id) ?? []) {
        if (!e.signals.includes(signal) || !hasOrg(e)) continue;
        const entry = byOrg.get(e.orgLabel) ?? { evidence: e, items: [] };
        if (!entry.items.includes(item)) entry.items.push(item);
        byOrg.set(e.orgLabel, entry);
      }
    }
    return [...byOrg.values()];
  };
  const churn = signalled(
    'churn_risk',
    (i) => i.row.urgency.churn > (old.get(i.id)?.urgency.churn ?? 0),
  );
  const leaving = new Set(churn.map((c) => c.evidence.orgLabel));
  const accountOf = (e: EvidenceFact, list: readonly PriorityItem[]) =>
    list.flatMap((i) => i.facts.accounts).find((a) => a.id === e.accountId);
  const arrOf = (c: (typeof churn)[number]) => accountOf(c.evidence, c.items)?.arrEUR ?? 0;
  for (const { evidence: e, items: concerned } of [...churn].sort((a, b) => arrOf(b) - arrOf(a))) {
    const account = accountOf(e, concerned);
    const sorted = [...concerned].sort((a, b) => (rankNow(a.id) ?? 99) - (rankNow(b.id) ?? 99));
    out.push({
      kind: 'churn',
      title: `${e.orgLabel} menace de partir${account ? ` (${euros(account.arrEUR)} d’ARR)` : ''}`,
      cause: sentence(
        `${capitalize(source(e, { org: false }))} sur ${frenchList(sorted.map((i) => `${named(i)}${at(i.id)}`))}${account ? ` ; renouvellement le ${day(account.renewalDate)}` : ''}${e.signals.includes('sales_blocker') ? ' ; son extension est bloquée aussi' : ''}`,
      ),
      feedbackIds: unique(
        sorted.flatMap((i) =>
          (arrived.get(i.id) ?? [])
            .filter((x) => x.orgLabel === e.orgLabel && x.signals.includes('churn_risk'))
            .map((x) => x.feedbackId),
        ),
      ),
      itemIds: sorted.map((i) => i.id),
    });
  }
  const sales = signalled('sales_blocker', (i) => {
    const prev = old.get(i.id);
    return (
      prev !== undefined &&
      (i.row.urgency.sales > prev.urgency.sales || i.row.potentialArrEUR > prev.potentialArrEUR)
    );
  }).filter((s) => !leaving.has(s.evidence.orgLabel));
  for (const { evidence: e, items: concerned } of sales) {
    const sorted = [...concerned].sort(
      (a, b) =>
        b.row.potentialArrEUR - a.row.potentialArrEUR ||
        (rankNow(a.id) ?? 99) - (rankNow(b.id) ?? 99),
    );
    const top = sorted[0] as PriorityItem;
    const prev = old.get(top.id) as ScoringRow;
    const prospect = top.facts.prospects.find((p) => p.id === e.prospectId);
    const others = sorted
      .slice(1)
      .map((i) =>
        i.row.potentialArrEUR > 0
          ? `${named(i)} (${euros(i.row.potentialArrEUR)} en tout)`
          : named(i),
      );
    out.push({
      kind: 'sales',
      title:
        prospect && top.row.potentialArrEUR > prev.potentialArrEUR
          ? `${named(top)} : ${euros(top.row.potentialArrEUR)} d’ARR potentiel bloqués (${euros(prev.potentialArrEUR)} avant)`
          : `${named(top)} bloque ${prospect ? 'une signature' : 'une extension'} chez ${prospect?.name ?? e.orgLabel}`,
      cause: sentence(
        `${
          prospect
            ? `La signature de ${prospect.name} (prospect, ${euros(prospect.potentialArrEUR)}) en dépend`
            : `L’extension de ${e.orgLabel} en dépend`
        } : ${source(e, { org: false })}${others.length > 0 ? ` ; elle dépend aussi de ${frenchList(others)}` : ''}`,
      ),
      feedbackIds: unique(
        sorted.flatMap((i) =>
          (arrived.get(i.id) ?? [])
            .filter((x) => x.orgLabel === e.orgLabel && x.signals.includes('sales_blocker'))
            .map((x) => x.feedbackId),
        ),
      ),
      itemIds: sorted.map((i) => i.id),
    });
  }

  // 5. An item that enters or leaves the Must (when the cycle line does not already say it).
  for (const item of [...enteredMust, ...leftMust].filter((i) => !explained.has(i.id))) {
    const entered = item.row.moscow === 'must';
    out.push({
      kind: 'moscow',
      title: entered ? `${named(item)} passe en Must` : `${named(item)} sort des Must`,
      cause: sentence(capitalize(category(item))),
      feedbackIds: newIds([item]),
      itemIds: [item.id],
    });
  }

  // 6. New items (a need that appeared), best ranked first.
  const created = items
    .filter((i) => !old.has(i.id))
    .sort((a, b) => (rankNow(a.id) ?? 999) - (rankNow(b.id) ?? 999));
  for (const item of created.slice(0, 2)) {
    const first = item.facts.evidence[0];
    const rank = rankNow(item.id);
    out.push({
      kind: 'new',
      title: `${item.kind === 'need' ? 'Nouveau besoin' : 'Nouvel item'} : « ${item.title} »`,
      cause: `${first ? `${capitalize(source(first))} ; ` : ''}${rank === null ? 'pas encore classé' : `${ordinal(rank)} sur ${items.length}`}, ${plural(item.row.evidenceIds.length, 'retour')}, ${plural(item.row.reach, 'compte')}.`,
      feedbackIds: item.row.evidenceIds.slice(0, 3),
      itemIds: [item.id],
    });
  }
  return out.slice(0, MAX_HIGHLIGHTS);
}

/** The moves of a diff, sorted for the screens. */
export interface SplitMoves {
  /** New, removed, or up and down with a change of their own inputs. */
  moved: RankChange[];
  /** Same rank, new inputs. */
  same: RankChange[];
  /**
   * Up or down without any change of their own inputs: passed by another item, or swapped by the
   * scale of the weighted score (the largest demand, value or urgency of the list moved).
   */
  reranked: RankChange[];
}

const ownCause = (c: RankChange) => c.causes.some((x) => x.kind !== 'passed' && x.kind !== 'scale');

/** Splits the moves of a diff (`diffRankings`) into the three groups the screens show. Pure. */
export function splitMoves(changes: readonly RankChange[]): SplitMoves {
  const reranked = changes.filter(
    (c) => (c.change === 'up' || c.change === 'down') && !ownCause(c),
  );
  const rest = changes.filter((c) => !reranked.includes(c));
  return {
    moved: rest.filter((c) => c.change !== 'same'),
    same: rest.filter((c) => c.change === 'same'),
    reranked,
  };
}

/**
 * The items whose own inputs changed since the photo, or that appeared or left: what the tiles
 * and the summary count (a reclassement without any change of its own is not counted).
 */
export function changedCount(changes: readonly RankChange[]): number {
  const split = splitMoves(changes);
  return split.moved.length + split.same.length;
}
