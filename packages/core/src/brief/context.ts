/**
 * What every builder of facts reads: the state, the ranking (same functions as the
 * « Priorisation » page), the reference (photo and window), indexes, and the French phrases that
 * name an item, a need or a position. Built once per brief.
 */
import type { Feedback, FeedbackAnalysis } from '../feedback.ts';
import { feedbackIdOfRequest } from '../feedback.ts';
import type { LedgerEntry } from '../ledger.ts';
import type { NeedView } from '../need.ts';
import { isActive } from '../needs/operations.ts';
import { indexNeedContext, type NeedIndex } from '../needs/stats.ts';
import type { PriorityItem } from '../prioritization.ts';
import { ordinal } from '../scoring/format.ts';
import { presetById } from '../scoring/weighted.ts';
import type { UserStory } from '../story.ts';
import { CHANNEL_SHORT, count, MOSCOW_WORDS } from './format.ts';
import { type BriefState, type RankingContext, rankingContext } from './ranking.ts';
import { type BriefReference, briefReference } from './reference.ts';
import type { BriefEvidence, BriefFact, BriefLink, FactTemplate } from './schema.ts';

/** A merge proposal of the « Comprendre » block, as the brief reads it. */
export interface MergeProposalLike {
  targetNeedId: string;
  sourceNeedIds: readonly string[];
  status: 'pending' | 'accepted' | 'dismissed';
}

/** Everything the facts are computed from. */
export interface BriefInput extends BriefState {
  /** Merges proposed by « Comprendre » (collection `comprendre`). */
  mergeProposals?: readonly MergeProposalLike[];
  /** The ledger, for the cost of the day. */
  ledger?: readonly LedgerEntry[];
  /**
   * Real time, the one the ledger is dated with: only the cost of the day depends on it (never
   * sent to the model). The dates of the state are on the clock of the demo.
   */
  now: Date;
}

/** A fact before its lists are cleaned and its weight compared with the others. */
export interface FactDraft {
  id: string;
  kind: BriefFact['kind'];
  title: string;
  lines: string[];
  evidence: Partial<BriefEvidence>;
  links: BriefLink[];
  salience: number;
  /** Asks to be cited (the most important facts; capped by `MAX_REQUIRED_FACTS`). */
  wantsRequired?: boolean;
  isNew?: boolean;
  forModel?: boolean;
  template: FactTemplate;
}

/** Length of an analysis summary quoted in a fact, at most. */
const SUMMARY_MAX = 240;

/** The values of a list, once each, in order. */
export const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/** « Abc ». */
export const capitalize = (s: string): string =>
  s.length === 0 ? s : `${s[0]?.toUpperCase()}${s.slice(1)}`;

/** A fact, its lists without duplicates. */
export function toFact(d: FactDraft): BriefFact {
  return {
    id: d.id,
    kind: d.kind,
    title: d.title,
    lines: d.lines.filter((l) => l.trim().length > 0),
    evidence: {
      feedbackIds: unique(d.evidence.feedbackIds ?? []),
      needIds: unique(d.evidence.needIds ?? []),
      itemIds: unique(d.evidence.itemIds ?? []),
      storyIds: unique(d.evidence.storyIds ?? []),
    },
    links: d.links.filter((l, i, all) => all.findIndex((x) => x.id === l.id) === i),
    salience: d.salience,
    required: d.wantsRequired ?? false,
    isNew: d.isNew ?? false,
    forModel: d.forModel ?? true,
    template: d.template,
  };
}

/** What the builders read. */
export interface FactContext {
  input: BriefInput;
  ranking: RankingContext;
  index: NeedIndex;
  reference: BriefReference;
  /** Feedbacks of the window. */
  inWindow: ReadonlySet<string>;
  /** « nouveau depuis la photo » or « cette semaine ». */
  sinceWords: string;
  /** « classement pondéré (poids « Équilibré ») ». */
  rankingName: string;
  /** Preset of the weights, or null. */
  weightsLabel: string | null;
  /** Needs proposed or accepted. */
  activeNeeds: NeedView[];
  needById: ReadonlyMap<string, NeedView>;
  /** Active needs of each feedback. */
  needsOfFeedback: ReadonlyMap<string, NeedView[]>;
  planLabel(plan: string): string;
  /** « Groupe Ardanel », « Mutuelle Varenne (prospect) », « Sans compte ». */
  orgLabel(feedback: Feedback): string;
  /** Rank in the weighted ranking, or null. */
  rank(itemId: string): number | null;
  /** « « Titre » (JAL-134) ». */
  itemRef(item: PriorityItem): string;
  /** « « Libellé » (N-001) ». */
  needRef(need: Pick<NeedView, 'id' | 'label'>): string;
  /** « 1er au classement pondéré, Must (proposé par l'IA), 13 points d'effort ». */
  position(item: PriorityItem): string;
  /** « 1er au classement, Must ». */
  shortPosition(item: PriorityItem): string;
  /** The story of an item (not a sketch), the last one, or undefined. */
  storyOfItem(item: PriorityItem): UserStory | undefined;
  /** True for an analysis that spotted an injection attempt. */
  isInjection(analysis: FeedbackAnalysis | undefined): boolean;
  /**
   * True when one of these feedbacks arrived since the reference photo. Over the 7-day window
   * every fact speaks of the week: nothing is marked new.
   */
  isNewSince(feedbackIds: readonly string[]): boolean;
  /**
   * The one-line summary the analysis wrote for a feedback (a model's words, said as such), or
   * null for an injection attempt (nothing of its text reaches the brief) or an empty summary.
   */
  summaryOf(feedbackId: string): string | null;
}

/** Builds the context of a brief. */
export function factContext(input: BriefInput): FactContext {
  const { workspace } = input;
  const ranking = rankingContext(input);
  const index = indexNeedContext({
    workspace,
    feedbacks: input.feedbacks,
    analyses: input.analyses,
  });
  const orgLabel = (f: Feedback) => {
    const account = f.accountId ? index.accounts.get(f.accountId) : undefined;
    if (account) return account.name;
    const prospect = f.prospectId ? index.prospects.get(f.prospectId) : undefined;
    return prospect ? `${prospect.name} (prospect)` : 'Sans compte';
  };
  const rank = (itemId: string) => ranking.rankings.weighted.rank.get(itemId) ?? null;
  const activeNeeds = ranking.needViews.filter(isActive);
  const needsOfFeedback = new Map<string, NeedView[]>();
  for (const need of activeNeeds) {
    for (const requestId of need.requestIds) {
      const id = feedbackIdOfRequest(requestId);
      const list = needsOfFeedback.get(id) ?? [];
      if (!list.includes(need)) list.push(need);
      needsOfFeedback.set(id, list);
    }
  }
  const reference = briefReference({
    snapshots: input.prioritization.snapshots,
    rows: ranking.items.map((i) => i.row),
    weights: ranking.settings.weights,
    objectiveFocus: ranking.settings.objectiveFocus,
    team: workspace.team,
    feedbacks: input.feedbacks,
    analyses: input.analyses,
    demoToday: workspace.demoToday,
    label: (id) => {
      const f = index.feedbacks.get(id);
      return f ? `${CHANNEL_SHORT[f.channel]}, ${orgLabel(f)}` : 'retour';
    },
  });
  const weightsLabel =
    ranking.settings.presetId === null ? null : presetById(ranking.settings.presetId).label;
  const windowIds = new Set(reference.window.feedbackIds);
  const isInjection = (a: FeedbackAnalysis | undefined) =>
    a !== undefined && (a.signals.includes('injection') || a.injectionDetectedBy !== null);
  return {
    input,
    ranking,
    index,
    reference,
    inWindow: windowIds,
    sinceWords: reference.window.kind === 'photo' ? 'nouveau depuis la photo' : 'cette semaine',
    rankingName: `classement pondéré${weightsLabel ? ` (poids « ${weightsLabel} »)` : ''}`,
    weightsLabel,
    activeNeeds,
    needById: new Map(ranking.needViews.map((n) => [n.id, n])),
    needsOfFeedback,
    planLabel: (plan) => workspace.plans.find((p) => p.id === plan)?.label ?? plan,
    orgLabel,
    rank,
    itemRef: (item) => `« ${item.title} » (${item.id})`,
    needRef: (need) => `« ${need.label} » (${need.id})`,
    position: (item) => {
      const r = rank(item.id);
      const m = item.moscow.category;
      const origin =
        item.moscow.origin === 'po'
          ? ' (choisi par le PO)'
          : item.moscow.origin === 'model'
            ? ' (proposé par l’IA)'
            : '';
      return [
        r === null ? 'pas encore classé' : `${ordinal(r)} au classement pondéré`,
        m === null ? 'catégorie MoSCoW à proposer' : `${MOSCOW_WORDS[m]}${origin}`,
        ...(item.rice.effort.value === null
          ? []
          : [`${count(item.rice.effort.value, ['point', 'points'])} d’effort`]),
      ].join(', ');
    },
    shortPosition: (item) => {
      const r = rank(item.id);
      const m = item.moscow.category;
      return [
        r === null ? null : `${ordinal(r)} au classement`,
        m === null ? null : MOSCOW_WORDS[m],
      ]
        .filter((x): x is string => x !== null)
        .join(', ');
    },
    storyOfItem: (item) =>
      [...input.stories]
        .filter(
          (s) =>
            s.status !== 'sketch' &&
            (s.itemId === item.id ||
              (item.backlogId !== null && s.backlogId === item.backlogId) ||
              s.needIds.some((n) => item.needIds.includes(n))),
        )
        .sort((a, b) => a.id.localeCompare(b.id))
        .at(-1),
    isInjection,
    isNewSince: (ids) => reference.window.kind === 'photo' && ids.some((id) => windowIds.has(id)),
    summaryOf: (id) => {
      const analysis = index.analyses.get(id);
      const summary = analysis?.summary.trim() ?? '';
      if (!analysis || isInjection(analysis) || summary.length === 0) return null;
      return summary.length > SUMMARY_MAX ? `${summary.slice(0, SUMMARY_MAX - 1)}…` : summary;
    },
  };
}
