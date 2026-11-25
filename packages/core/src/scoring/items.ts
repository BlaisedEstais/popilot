/**
 * The items to prioritize and their inputs, resolved with their provenance. An item is a backlog
 * item that is neither delivered nor in progress (with the needs attached to it), or a need that
 * the backlog does not know yet. Each input takes the first value available, in this order:
 * - reach: the PO's correction, else the computed reach;
 * - impact, MoSCoW, alignment: the PO's correction, else the model's proposal, else pending;
 * - confidence: the PO's correction, else the written rule (`confidenceRule`);
 * - effort: the PO, then the estimate of a story the PO read (bloc « Formaliser »), then the
 *   backlog's points (the team), then the estimate of a story still in draft, then the model's
 *   estimate (contract B ↔ C, refined at the integration: a draft of the model never replaces the
 *   team's estimate).
 */
import type { EvidenceRef } from '../common.ts';
import type { Feedback, FeedbackAnalysis } from '../feedback.ts';
import type { NeedView } from '../need.ts';
import type {
  ConfidenceCriterion,
  ExcludedItem,
  ItemFacts,
  ItemRecord,
  MoscowAssessment,
  ObjectiveAlignment,
  PoOverride,
  PriorityItem,
  RiceConfidence,
  RiceImpact,
  RiceInputs,
  ScoringRow,
} from '../prioritization.ts';
import { MoscowSchema, RiceImpactSchema } from '../prioritization.ts';
import { type StoryEffort, storyEffortForItem } from '../stories/effort.ts';
import type { UserStory } from '../story.ts';
import type { BacklogItem, Team, Workspace } from '../workspace.ts';
import { computeItemFacts, type FactsIndex, factsIndex, organisationCount } from './facts.ts';
import { IMPACT_LABEL, int, MOSCOW_LABEL, plural, sinceText } from './format.ts';

/** Thresholds of the confidence rule. */
export const CONFIDENCE_RULE = {
  minOrganisations: 3,
  minChannels: 2,
  maxDaysSinceLast: 30,
} as const;

/** Everything the items are built from. */
export interface ScoringContext {
  workspace: Workspace;
  /** Needs with their figures (bloc « Comprendre »). */
  needs: readonly NeedView[];
  feedbacks: readonly Feedback[];
  analyses: readonly FeedbackAnalysis[];
  /** User stories (bloc « Formaliser »), for the effort. */
  stories: readonly UserStory[];
  /** What is stored per item: the model's proposal and the PO's corrections. */
  records: readonly ItemRecord[];
}

/** An item before its inputs are resolved. */
export interface ItemSeed {
  id: string;
  kind: 'backlog' | 'need';
  title: string;
  area: string;
  backlog: BacklogItem | null;
  needs: NeedView[];
}

/**
 * A need that can be prioritized: proposed or accepted, and still backed by at least one feedback
 * (a need emptied by a new analysis of its feedbacks has nothing left to weigh; « Besoins » marks
 * it « sans preuve » for the PO to reject or keep).
 */
export function isRankable(need: NeedView): boolean {
  return (
    (need.status === 'proposed' || need.status === 'accepted') && need.stats.feedbackIds.length > 0
  );
}

/**
 * The id of the item a need is prioritized under: its backlog item while that item is still to
 * do, else the need itself; null when its backlog item is in progress (out of the ranking).
 * The « Besoins » page uses it to link a need to its item.
 */
export function itemIdOfNeed(
  need: Pick<NeedView, 'id' | 'backlogId'>,
  workspace: Pick<Workspace, 'backlog'>,
): string | null {
  const backlog = need.backlogId ? workspace.backlog.find((b) => b.id === need.backlogId) : null;
  if (!backlog || backlog.status === 'done') return need.id;
  if (backlog.status === 'in_progress') return null;
  return backlog.id;
}

/** The items to prioritize, and the ones left out with the reason. */
export function collectSeeds(
  workspace: Workspace,
  needs: readonly NeedView[],
): { seeds: ItemSeed[]; excluded: ExcludedItem[] } {
  const active = needs.filter(isRankable);
  const backlogById = new Map(workspace.backlog.map((b) => [b.id, b]));
  const seeds: ItemSeed[] = [];
  const excluded: ExcludedItem[] = [];
  for (const b of workspace.backlog) {
    const attached = active.filter((n) => n.backlogId === b.id);
    if (b.status === 'in_progress') {
      excluded.push({
        id: b.id,
        title: b.title,
        reason: 'En cours de réalisation : déjà engagé, rien à arbitrer pour ce cycle.',
        needIds: attached.map((n) => n.id),
      });
      continue;
    }
    if (b.status === 'done') continue;
    seeds.push({
      id: b.id,
      title: b.title,
      area: b.area,
      kind: 'backlog',
      backlog: b,
      needs: attached,
    });
  }
  for (const n of active) {
    const b = n.backlogId ? backlogById.get(n.backlogId) : undefined;
    // A need attached to a delivered item is asked again: it becomes an item of its own.
    if (b && b.status !== 'done') continue;
    seeds.push({ id: n.id, title: n.label, area: n.area, kind: 'need', backlog: null, needs: [n] });
  }
  return { seeds, excluded };
}

/**
 * The effort the stories give an item (contract B ↔ C, `storyEffortForItem` of « Formaliser »:
 * the latest written story of the item, or the sum of the stories split from it; a sketch alone
 * counts for nothing), looked up by the item's id, then by its backlog id and its needs' ids (a
 * story written before the need was attached to the backlog). Reliable once the PO set the points
 * or reviewed (or accepted) every story it comes from.
 */
export function storyEffortFor(
  seed: Pick<ItemSeed, 'id' | 'backlog' | 'needs'>,
  stories: readonly UserStory[],
): { effort: StoryEffort; stories: UserStory[]; reviewed: boolean } | null {
  const keys = new Set([
    seed.id,
    ...(seed.backlog ? [seed.backlog.id] : []),
    ...seed.needs.map((n) => n.id),
  ]);
  for (const key of keys) {
    const effort = storyEffortForItem(stories, key);
    if (!effort) continue;
    const used = stories.filter((s) => effort.storyIds.includes(s.id));
    const reviewed =
      effort.setByPo ||
      (used.length > 0 && used.every((s) => s.status === 'reviewed' || s.status === 'accepted'));
    return { effort, stories: used, reviewed };
  }
  return null;
}

/** Team-weeks of an effort in points: points ÷ (velocity ÷ sprint length). */
export function effortWeeks(points: number, team: Team): number {
  return points / (team.velocityPointsPerSprint / team.sprintWeeks);
}

function override(
  record: ItemRecord | undefined,
  input: PoOverride['input'],
  objectiveId: string | null = null,
) {
  return record?.overrides.find((o) => o.input === input && o.objectiveId === objectiveId);
}

function refsOf(ids: readonly string[], facts: ItemFacts): EvidenceRef[] {
  const known = new Map(facts.evidence.map((e) => [e.feedbackId, e]));
  return [...new Set(ids)]
    .filter((id) => known.has(id))
    .map((id) => ({ feedbackId: id, quote: known.get(id)?.quotes[0] ?? null }));
}

/** The effort of an item, with its source, and whether the estimate is reliable. */
export function resolveEffort(
  seed: ItemSeed,
  record: ItemRecord | undefined,
  stories: readonly UserStory[],
  team: Team,
): { effort: RiceInputs['effort']; reliable: boolean; reliability: string } {
  const fromStories = storyEffortFor(seed, stories);
  const proposal = record?.proposal ?? null;
  type Candidate = Omit<RiceInputs['effort'], 'proposed' | 'weeks' | 'changedAt'> & {
    reliable: boolean;
    reliability: string;
  };
  const candidates: Candidate[] = [];
  let draftStory: Candidate | null = null;
  if (fromStories) {
    const { effort, reviewed } = fromStories;
    const ids = effort.storyIds.join(', ');
    const single = fromStories.stories.length === 1 ? fromStories.stories[0] : undefined;
    const anchors = new Map(
      fromStories.stories
        .flatMap((s) => s.estimation.anchors)
        .map((a) => [
          a.backlogId,
          { backlogId: a.backlogId, points: a.points, comparison: a.comparison },
        ]),
    );
    const fromStory: Candidate = {
      value: effort.points,
      origin: 'story',
      ref: ids,
      rationale: single
        ? `Estimation de la story ${single.id} (« ${single.title} ») : ${effort.points} points, par comparaison à ${plural(single.estimation.anchors.length, 'story de référence', 'stories de référence')}${reviewed ? '' : ' ; story encore en brouillon'}.`
        : `Effort des stories découpées : ${effort.rationale}, ${effort.points} points${reviewed ? '' : ' ; stories pas encore relues'}.`,
      evidence: [],
      anchors: [...anchors.values()],
      reliable: reviewed,
      reliability: reviewed
        ? `effort de la story ${ids}, relue par le PO`
        : `effort de la story ${ids}, encore en brouillon`,
    };
    // A story the PO read beats the team's estimate; a draft of the model does not: until it is
    // read, the team's estimate stays (and keeps the confidence), the draft only beats the model.
    if (reviewed) candidates.push(fromStory);
    else draftStory = fromStory;
  }
  if (seed.backlog?.storyPoints) {
    candidates.push({
      value: seed.backlog.storyPoints,
      origin: 'backlog',
      ref: seed.backlog.id,
      rationale: `Estimation de l’équipe dans le backlog (${seed.backlog.id}) : ${seed.backlog.storyPoints} points.`,
      evidence: [],
      anchors: [],
      reliable: true,
      reliability: `effort estimé par l’équipe (${seed.backlog.id})`,
    });
  }
  if (draftStory) candidates.push(draftStory);
  if (proposal?.effort) {
    candidates.push({
      value: proposal.effort.points,
      origin: 'model',
      ref: proposal.model,
      rationale: proposal.effort.rationale,
      evidence: [],
      anchors: proposal.effort.anchors,
      reliable: false,
      reliability: 'effort estimé par le modèle, à confirmer par l’équipe',
    });
  }
  const best = candidates[0];
  const po = override(record, 'effort');
  const weeksOf = (v: number | null) => (v === null ? null : effortWeeks(v, team));
  if (po && typeof po.value === 'number') {
    return {
      effort: {
        value: po.value,
        origin: 'po',
        ref: null,
        rationale: po.note,
        evidence: [],
        anchors: [],
        proposed: best?.value ?? null,
        weeks: weeksOf(po.value),
        changedAt: po.at,
      },
      reliable: true,
      reliability: 'effort saisi par le PO',
    };
  }
  if (best) {
    const { reliable, reliability, ...effort } = best;
    return {
      effort: { ...effort, proposed: null, weeks: weeksOf(effort.value), changedAt: null },
      reliable,
      reliability,
    };
  }
  return {
    effort: {
      value: null,
      origin: 'pending',
      ref: null,
      rationale: 'Aucune estimation : à estimer par le modèle (« Scorer »), une story ou l’équipe.',
      evidence: [],
      anchors: [],
      proposed: null,
      weeks: null,
      changedAt: null,
    },
    reliable: false,
    reliability: 'effort inconnu',
  };
}

/** The written confidence rule: 4 criteria met → 100 %, 3 → 80 %, fewer → 50 %. */
export function confidenceRule(
  facts: ItemFacts,
  estimate: { reliable: boolean; reliability: string },
): { value: RiceConfidence; criteria: ConfidenceCriterion[]; rationale: string } {
  const orgs = organisationCount(facts);
  const criteria: ConfidenceCriterion[] = [
    {
      criterion: 'organisations',
      ok: orgs >= CONFIDENCE_RULE.minOrganisations,
      detail: `${plural(orgs, 'organisation')} (au moins ${CONFIDENCE_RULE.minOrganisations})`,
    },
    {
      criterion: 'channels',
      ok: facts.channels.length >= CONFIDENCE_RULE.minChannels,
      detail: `${plural(facts.channels.length, 'canal', 'canaux')} (au moins ${CONFIDENCE_RULE.minChannels})`,
    },
    {
      criterion: 'recency',
      ok: facts.daysSinceLast !== null && facts.daysSinceLast <= CONFIDENCE_RULE.maxDaysSinceLast,
      detail:
        facts.daysSinceLast === null
          ? 'aucun retour client'
          : `dernier retour ${sinceText(facts.daysSinceLast)} (au plus ${CONFIDENCE_RULE.maxDaysSinceLast} jours)`,
    },
    { criterion: 'estimate', ok: estimate.reliable, detail: estimate.reliability },
  ];
  const met = criteria.filter((c) => c.ok).length;
  const value: RiceConfidence = met === 4 ? 1 : met === 3 ? 0.8 : 0.5;
  const missing = criteria.filter((c) => !c.ok).map((c) => c.detail);
  const rationale =
    met === 4
      ? `${int(value * 100)} % : les 4 critères sont remplis.`
      : `${int(value * 100)} % : ${met} critère${met > 1 ? 's' : ''} sur 4 ; manque : ${missing.join(' ; ')}.`;
  return { value, criteria, rationale };
}

function resolveImpact(record: ItemRecord | undefined, facts: ItemFacts): RiceInputs['impact'] {
  const proposal = record?.proposal ?? null;
  const po = override(record, 'impact');
  const modelValue = proposal?.impact.value ?? null;
  if (po && RiceImpactSchema.safeParse(po.value).success) {
    return {
      value: po.value as RiceImpact,
      origin: 'po',
      rationale: po.note,
      evidence: [],
      proposed: modelValue,
      ref: null,
      changedAt: po.at,
    };
  }
  if (proposal) {
    return {
      value: proposal.impact.value,
      origin: 'model',
      rationale: proposal.impact.rationale,
      evidence: refsOf(proposal.impact.feedbackIds, facts),
      proposed: null,
      ref: proposal.model,
      changedAt: null,
    };
  }
  return {
    value: null,
    origin: 'pending',
    rationale: 'Proposé par le modèle à la demande (« Scorer »).',
    evidence: [],
    proposed: null,
    ref: null,
    changedAt: null,
  };
}

function resolveMoscow(record: ItemRecord | undefined, facts: ItemFacts): MoscowAssessment {
  const proposal = record?.proposal ?? null;
  const po = override(record, 'moscow');
  const parsed = po ? MoscowSchema.safeParse(po.value) : null;
  const model = proposal?.moscow;
  const modelRationale = model
    ? `Sans lui : ${model.ifNotDone}${model.workaround ? ` Contournement connu : ${model.workaround}` : ' Aucun contournement connu.'}`
    : null;
  if (po && parsed?.success) {
    return {
      category: parsed.data,
      origin: 'po',
      rule: `${MOSCOW_LABEL[parsed.data]} : correction du PO`,
      ifNotDone: model?.ifNotDone ?? null,
      workaround: model?.workaround ?? null,
      rationale: po.note,
      evidence: [],
      proposed: model?.category ?? null,
      changedAt: po.at,
    };
  }
  if (model && modelRationale) {
    return {
      category: model.category,
      origin: 'model',
      rule: model.rule,
      ifNotDone: model.ifNotDone,
      workaround: model.workaround,
      rationale: modelRationale,
      evidence: refsOf(proposal?.reasons.flatMap((r) => r.feedbackIds) ?? [], facts),
      proposed: null,
      changedAt: null,
    };
  }
  return {
    category: null,
    origin: 'pending',
    rule: 'À classer',
    ifNotDone: null,
    workaround: null,
    rationale: 'Le modèle n’a pas encore proposé de catégorie (« Scorer »).',
    evidence: [],
    proposed: null,
    changedAt: null,
  };
}

function resolveAlignment(
  record: ItemRecord | undefined,
  workspace: Workspace,
): ObjectiveAlignment[] {
  const proposal = record?.proposal ?? null;
  const result: ObjectiveAlignment[] = [];
  for (const objective of workspace.objectives) {
    const model = proposal?.alignment.find((a) => a.objectiveId === objective.id);
    const po = override(record, 'alignment', objective.id);
    if (po && typeof po.value === 'number') {
      result.push({
        objectiveId: objective.id,
        score: Math.max(0, Math.min(3, Math.round(po.value))),
        rationale: po.note,
        origin: 'po',
        proposed: model?.score ?? null,
        changedAt: po.at,
      });
    } else if (model) {
      result.push({
        objectiveId: objective.id,
        score: model.score,
        rationale: model.rationale,
        origin: 'model',
        proposed: null,
        changedAt: null,
      });
    }
  }
  return result;
}

function resolveReach(record: ItemRecord | undefined, facts: ItemFacts): RiceInputs['reach'] {
  const names = facts.accounts.map((a) => a.name);
  const shown = names.length > 6 ? `${names.slice(0, 6).join(', ')}…` : names.join(', ');
  const computed =
    facts.accounts.length === 0
      ? 'Aucun compte client n’a exprimé ce besoin sur les 90 derniers jours.'
      : `Comptes clients distincts ayant un retour sur les 90 derniers jours : ${shown} (${facts.accounts.length}). On compte des comptes, pas des messages.`;
  const evidence = facts.evidence
    .filter((e) => e.inWindow && e.accountId)
    .map((e) => ({ feedbackId: e.feedbackId, quote: e.quotes[0] ?? null }));
  const po = override(record, 'reach');
  if (po && typeof po.value === 'number') {
    return {
      value: Math.max(0, Math.round(po.value)),
      origin: 'po',
      rationale: po.note,
      evidence,
      proposed: facts.accounts.length,
      ref: null,
      changedAt: po.at,
    };
  }
  return {
    value: facts.accounts.length,
    origin: 'computed',
    rationale: computed,
    evidence,
    proposed: null,
    ref: null,
    changedAt: null,
  };
}

/** Resolves one item. */
export function resolveItem(
  seed: ItemSeed,
  index: FactsIndex,
  record: ItemRecord | undefined,
  context: Pick<ScoringContext, 'workspace' | 'stories'>,
): PriorityItem {
  const { workspace } = context;
  const facts = computeItemFacts(seed.needs, index);
  const { effort, reliable, reliability } = resolveEffort(
    seed,
    record,
    context.stories,
    workspace.team,
  );
  const rule = confidenceRule(facts, { reliable, reliability });
  const poConfidence = override(record, 'confidence');
  const confidence: RiceInputs['confidence'] =
    poConfidence && [1, 0.8, 0.5].includes(poConfidence.value as number)
      ? {
          value: poConfidence.value as RiceConfidence,
          origin: 'po',
          rationale: poConfidence.note,
          evidence: [],
          proposed: rule.value,
          ref: null,
          changedAt: poConfidence.at,
        }
      : {
          value: rule.value,
          origin: 'computed',
          rationale: rule.rationale,
          evidence: [],
          proposed: null,
          ref: null,
          changedAt: null,
        };
  const reach = resolveReach(record, facts);
  const impact = resolveImpact(record, facts);
  const moscow = resolveMoscow(record, facts);
  const alignment = resolveAlignment(record, workspace);
  const proposal = record?.proposal ?? null;
  const seen = new Set(proposal?.evidenceIds ?? []);
  const row: ScoringRow = {
    itemId: seed.id,
    title: seed.title,
    reach: reach.value,
    reachUsers: facts.seats,
    impact: impact.value,
    confidence: confidence.value,
    effortPoints: effort.value,
    moscow: moscow.category,
    alignment: alignment.map((a) => ({ objectiveId: a.objectiveId, score: a.score })),
    arrEUR: facts.arrEUR,
    potentialArrEUR: facts.potentialArrEUR,
    urgency: {
      points: facts.urgency.points,
      critical: facts.urgency.critical.length,
      high: facts.urgency.high.length,
      churn: facts.urgency.churn.length,
      sales: facts.urgency.sales.length,
      emerging: facts.urgency.emerging,
    },
    trend: facts.trend,
    evidenceIds: facts.evidence.map((e) => e.feedbackId).sort(),
  };
  return {
    id: seed.id,
    kind: seed.kind,
    title: seed.title,
    area: seed.area,
    backlogId: seed.backlog?.id ?? null,
    backlog: seed.backlog
      ? {
          type: seed.backlog.type,
          status: seed.backlog.status,
          storyPoints: seed.backlog.storyPoints,
          description: seed.backlog.description,
          labels: seed.backlog.labels,
        }
      : null,
    needIds: seed.needs.map((n) => n.id),
    needs: seed.needs.map((n) => ({
      id: n.id,
      label: n.label,
      description: n.description,
      status: n.status,
    })),
    facts,
    rice: { reach, reachUsers: facts.seats, impact, confidence, effort },
    confidenceRule: rule.criteria,
    moscow,
    alignment,
    reasons: (proposal?.reasons ?? []).map((r) => ({
      text: r.text,
      evidence: refsOf(r.feedbackIds, facts),
    })),
    wouldChangeIf: proposal?.wouldChangeIf ?? [],
    proposal: proposal
      ? {
          model: proposal.model,
          at: proposal.at,
          replayed: proposal.replayed,
          costUsd: proposal.costUsd,
          newEvidenceIds: row.evidenceIds.filter((id) => !seen.has(id)),
        }
      : null,
    row,
  };
}

/** Every item to prioritize, resolved, and the items left out. */
export function buildPriorityItems(context: ScoringContext): {
  items: PriorityItem[];
  excluded: ExcludedItem[];
} {
  const { seeds, excluded } = collectSeeds(context.workspace, context.needs);
  const index = factsIndex(context.workspace, context.feedbacks, context.analyses);
  const records = new Map(context.records.map((r) => [r.itemId, r]));
  return {
    items: seeds.map((seed) => resolveItem(seed, index, records.get(seed.id), context)),
    excluded,
  };
}

/** « fort (2) ». */
export function impactText(value: RiceImpact): string {
  return `${IMPACT_LABEL[value]} (${String(value).replace('.', ',')})`;
}
