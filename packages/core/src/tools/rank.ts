/**
 * The tools that read the ranking (bloc « Arbitrer »): the prioritized backlog, why an item has
 * its rank, and what other weights would change. They call the same pure functions as the
 * « Priorisation » page (`rankAll`, `explainRank`, `capacityCheck`), with the page's weights by
 * default: the copilot never shows a rank the page would not show.
 */
import { parisDayOf } from '../needs/dates.ts';
import type { Framework, PriorityItem, WeightPresetId, Weights } from '../prioritization.ts';
import { CRITERIA } from '../prioritization.ts';
import { explainRank as explainItemRank } from '../scoring/explain.ts';
import { capacityCheck } from '../scoring/moscow.ts';
import { type Rankings, rankAll } from '../scoring/ranking.ts';
import { matchingPreset, presetById, presetFocus } from '../scoring/weighted.ts';
import { hasWord, type RankingWeights, searchWords, type ToolIndex, wordsOf } from './context.ts';
import { ToolInputError } from './errors.ts';
import { customerText } from './read.ts';
import type {
  BacklogLine,
  CapacitySummary,
  ExplainRankInput,
  ExplainRankOutput,
  ListBacklogInput,
  ListBacklogOutput,
  SimulateWeightsInput,
  SimulateWeightsOutput,
  WeightsInput,
  WeightsUsed,
} from './schemas.ts';

/** Weights and the rankings they give. */
export interface WeightedRanking extends RankingWeights {
  rankings: Rankings;
  used: WeightsUsed;
}

/** The weights of a preset, or the page's. */
export function weightsOf(index: ToolIndex, preset?: WeightPresetId): RankingWeights {
  if (!preset) return index.current;
  const objectiveIds = index.data.workspace.objectives.map((o) => o.id);
  const p = presetById(preset);
  return {
    weights: { ...p.weights },
    objectiveFocus: presetFocus(p, objectiveIds),
    presetId: p.id,
  };
}

/** Same weights (same proportions) and same focus. */
function sameWeights(a: RankingWeights, b: RankingWeights): boolean {
  const total = (w: Weights) => CRITERIA.reduce((s, c) => s + (w[c] ?? 0), 0) || 1;
  const ta = total(a.weights);
  const tb = total(b.weights);
  return (
    a.objectiveFocus === b.objectiveFocus &&
    CRITERIA.every((c) => Math.abs((a.weights[c] ?? 0) / ta - (b.weights[c] ?? 0) / tb) < 1e-9)
  );
}

/** How the weights are described to the model and the PO. */
export function describeWeights(index: ToolIndex, w: RankingWeights): WeightsUsed {
  return {
    presetId: w.presetId,
    label: w.presetId ? presetById(w.presetId).label : 'Poids personnalisés',
    weights: {
      demand: w.weights.demand ?? 0,
      value: w.weights.value ?? 0,
      alignment: w.weights.alignment ?? 0,
      urgency: w.weights.urgency ?? 0,
      ease: w.weights.ease ?? 0,
    },
    objectiveFocus: w.objectiveFocus,
    isPageWeights: sameWeights(w, index.current),
  };
}

/** The rankings with some weights (the page's, already computed, when they are the same). */
export function rankWith(index: ToolIndex, w: RankingWeights): WeightedRanking {
  const used = describeWeights(index, w);
  const rankings = used.isPageWeights
    ? index.rankings
    : rankAll(
        index.items.map((i) => i.row),
        { weights: w.weights, objectiveFocus: w.objectiveFocus, team: index.data.workspace.team },
      );
  return { ...w, rankings, used };
}

/** Weighted score out of 100, or null. */
function score100(r: Rankings, id: string): number | null {
  const s = r.weightedScores.get(id)?.score;
  return s === null || s === undefined ? null : Math.round(s * 100);
}

/** RICE score with one decimal, or null. */
function rice1(r: Rankings, id: string): number | null {
  const s = r.riceScores.get(id);
  return s === null || s === undefined ? null : Math.round(s * 10) / 10;
}

/** The capacity check of the cycle, in short. */
export function capacitySummary(index: ToolIndex, r: Rankings): CapacitySummary {
  const check = capacityCheck(
    index.items.map((i) => i.row),
    r.moscow,
    index.data.workspace.team,
  );
  return {
    capacityPoints: check.capacityPoints,
    mustPoints: check.points.must,
    shouldPoints: check.points.should,
    couldPoints: check.points.could,
    mustCeiling: Math.round(check.ceilings.must * 10) / 10,
    mustShouldCeiling: Math.round(check.ceilings.mustShould * 10) / 10,
    ok: check.ok,
    alerts: check.alerts.map((a) => a.text),
  };
}

/** One line of the ranking. */
function lineOf(r: Rankings, item: PriorityItem, framework: Framework): BacklogLine {
  return {
    rank: r[framework].rank.get(item.id) ?? 0,
    id: item.id,
    kind: item.kind,
    title: item.title,
    needIds: item.needIds,
    weightedScore: score100(r, item.id),
    weightedPartial: r.weightedScores.get(item.id)?.partial ?? false,
    riceScore: rice1(r, item.id),
    ranks: {
      weighted: r.weighted.rank.get(item.id) ?? 0,
      rice: r.rice.rank.get(item.id) ?? 0,
      moscow: r.moscow.rank.get(item.id) ?? 0,
    },
    moscow: item.row.moscow,
    moscowOrigin: item.moscow.origin,
    reach: item.row.reach,
    arrEUR: item.row.arrEUR,
    potentialArrEUR: item.row.potentialArrEUR,
    effortPoints: item.row.effortPoints,
    effortOrigin: item.rice.effort.origin,
    trend: item.row.trend,
    urgencyPoints: item.row.urgency.points,
    newEvidence: item.proposal?.newEvidenceIds.length ?? 0,
  };
}

/** Items listed by `list_backlog`, by default and at most (the capacity check covers them all). */
export const BACKLOG_LIMIT = 10;
export const BACKLOG_LIMIT_MAX = 20;

/** `list_backlog`: the prioritized backlog, with the capacity check of the cycle. */
export function listBacklog(index: ToolIndex, input: ListBacklogInput): ListBacklogOutput {
  const framework = input.framework ?? 'weighted';
  const w = rankWith(index, weightsOf(index, input.preset));
  const ordered = w.rankings[framework].order
    .map((id) => index.itemById.get(id))
    .filter((i): i is PriorityItem => i !== undefined)
    .filter((i) => !input.moscow || i.row.moscow === input.moscow);
  const limit = Math.min(input.limit ?? BACKLOG_LIMIT, BACKLOG_LIMIT_MAX);
  return {
    framework,
    weights: w.used,
    total: ordered.length,
    shown: Math.min(limit, ordered.length),
    items: ordered.slice(0, limit).map((i) => lineOf(w.rankings, i, framework)),
    capacity: capacitySummary(index, w.rankings),
    excluded: index.excluded.map((e) => ({ id: e.id, title: e.title, reason: e.reason })),
  };
}

/**
 * The item a query designates: its id, a need attached to it, or words of its title. An
 * ambiguous or unknown query is an error that lists the closest items.
 */
export function resolveItem(index: ToolIndex, query: string): PriorityItem {
  const raw = query.trim();
  const id = raw.toUpperCase();
  const direct = index.itemById.get(id);
  if (direct) return direct;
  const viaNeed = index.itemOfNeed.get(id);
  if (viaNeed) {
    const item = index.itemById.get(viaNeed);
    if (item) return item;
  }
  const excluded = index.excluded.find((e) => e.id === id || e.needIds.includes(id));
  if (excluded) {
    throw new ToolInputError(
      `« ${excluded.title} » (${excluded.id}) n’est pas dans le classement : ${excluded.reason}`,
    );
  }
  if (/^(JAL|N)-\d+$/.test(id)) {
    const backlog = index.data.workspace.backlog.find((b) => b.id === id);
    if (backlog?.status === 'done')
      throw new ToolInputError(
        `${id} (« ${backlog.title} ») est déjà livré : il n’est pas classé.`,
      );
    const need = index.needById.get(id);
    if (need)
      throw new ToolInputError(
        `Le besoin ${id} n’est pas classé (statut « ${need.status} »${need.mergedInto ? `, fusionné dans ${need.mergedInto}` : ''}).`,
      );
    throw new ToolInputError(`Item inconnu : ${id}. La liste est donnée par list_backlog.`);
  }
  const words = searchWords(raw);
  const scored = index.items
    .map((item) => {
      const title = wordsOf(`${item.title} ${item.needs.map((n) => n.label).join(' ')}`);
      return { item, hits: words.filter((w) => hasWord(title, w)).length };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.item.id.localeCompare(b.item.id));
  const best = scored[0];
  const second = scored[1];
  if (best && best.hits === words.length && (!second || second.hits < best.hits)) return best.item;
  const close = scored
    .slice(0, 5)
    .map((x) => `${x.item.id} « ${x.item.title} »`)
    .join(' ; ');
  throw new ToolInputError(
    close
      ? `« ${raw} » ne désigne pas un seul item. Items proches : ${close}. Donnez l’identifiant.`
      : `Aucun item ne correspond à « ${raw} ». La liste est donnée par list_backlog.`,
  );
}

/** `explain_rank`: why an item has its rank, written by code (and the model's reasons, marked). */
export function explainRank(index: ToolIndex, input: ExplainRankInput): ExplainRankOutput {
  const item = resolveItem(index, input.item);
  const framework = input.framework ?? 'weighted';
  const w = rankWith(index, weightsOf(index, input.preset));
  const explanation = explainItemRank(item, framework, {
    items: index.items,
    rankings: w.rankings,
    settings: {
      weights: w.weights,
      objectiveFocus: w.objectiveFocus,
      team: index.data.workspace.team,
    },
    objectives: index.data.workspace.objectives,
  });
  const evidence = [...item.facts.evidence].sort(
    (a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt),
  );
  const sourced = (s: {
    value: number | string | null;
    origin: ExplainRankOutput['inputs']['reach']['origin'];
    rationale: string;
  }) => ({ value: s.value, origin: s.origin, rationale: s.rationale });
  return {
    item: {
      id: item.id,
      kind: item.kind,
      title: item.title,
      needIds: item.needIds,
      backlogId: item.backlogId,
    },
    framework,
    weights: w.used,
    rank: explanation.rank,
    total: index.items.length,
    ranks: {
      weighted: w.rankings.weighted.rank.get(item.id) ?? 0,
      rice: w.rankings.rice.rank.get(item.id) ?? 0,
      moscow: w.rankings.moscow.rank.get(item.id) ?? 0,
    },
    formula: explanation.formula,
    facts: explanation.facts,
    modelReasons: explanation.reasons.map((r) => ({
      text: r.text,
      feedbackIds: r.evidence.map((e) => e.feedbackId),
    })),
    wouldChangeIf: explanation.wouldChangeIf,
    sensitivity: explanation.sensitivity,
    divergences: explanation.divergences.map((d) => d.text),
    inputs: {
      reach: sourced(item.rice.reach),
      impact: sourced(item.rice.impact),
      confidence: sourced(item.rice.confidence),
      effort: sourced(item.rice.effort),
      moscow: {
        category: item.moscow.category,
        origin: item.moscow.origin,
        rule: item.moscow.rule,
        ifNotDone: item.moscow.ifNotDone,
        workaround: item.moscow.workaround,
      },
      alignment: item.alignment.map((a) => ({
        objectiveId: a.objectiveId,
        score: a.score,
        origin: a.origin,
        rationale: a.rationale,
      })),
    },
    proposal: item.proposal
      ? {
          model: item.proposal.model,
          day: parisDayOf(item.proposal.at),
          newEvidence: item.proposal.newEvidenceIds,
        }
      : null,
    evidence: evidence.slice(0, 8).map((e) => ({
      feedbackId: e.feedbackId,
      org: e.orgLabel,
      channel: e.channel,
      quote: e.quotes[0] ? customerText(e.feedbackId, e.quotes[0]) : null,
    })),
    evidenceTotal: evidence.length,
  };
}

/** The weights asked: a preset, or the page's weights changed criterion by criterion. */
function simulatedWeights(index: ToolIndex, input: SimulateWeightsInput): RankingWeights {
  const objectiveIds = index.data.workspace.objectives.map((o) => o.id);
  if (input.objectiveFocus && !objectiveIds.includes(input.objectiveFocus)) {
    throw new ToolInputError(
      `Objectif inconnu : ${input.objectiveFocus} (objectifs : ${objectiveIds.join(', ')}).`,
    );
  }
  const base = input.preset ? weightsOf(index, input.preset) : index.current;
  const given: WeightsInput = input.weights ?? {};
  const weights = { ...base.weights };
  for (const c of CRITERIA) {
    const v = given[c];
    if (v !== undefined) weights[c] = v;
  }
  if (CRITERIA.every((c) => (weights[c] ?? 0) === 0)) {
    throw new ToolInputError('Au moins un critère doit avoir un poids supérieur à 0.');
  }
  const objectiveFocus =
    input.objectiveFocus !== undefined ? input.objectiveFocus : base.objectiveFocus;
  return {
    weights,
    objectiveFocus,
    presetId: matchingPreset(weights, objectiveFocus, objectiveIds),
  };
}

/** `simulate_weights`: the ranking with other weights, against the page's; nothing is changed. */
export function simulateWeights(
  index: ToolIndex,
  input: SimulateWeightsInput,
): SimulateWeightsOutput {
  if (!input.preset && !input.weights && input.objectiveFocus === undefined) {
    throw new ToolInputError('Donnez un preset, des poids ou un objectif à simuler.');
  }
  const now = rankWith(index, index.current);
  const sim = rankWith(index, simulatedWeights(index, input));
  const limit = input.limit ?? 8;
  const title = (id: string) => index.itemById.get(id)?.title ?? id;
  const top = sim.rankings.weighted.order.slice(0, limit).map((id) => ({
    id,
    title: title(id),
    rankNow: now.rankings.weighted.rank.get(id) ?? 0,
    rankSimulated: sim.rankings.weighted.rank.get(id) ?? 0,
    scoreSimulated: score100(sim.rankings, id),
  }));
  const moves = index.items
    .map((i) => ({
      id: i.id,
      title: i.title,
      from: now.rankings.weighted.rank.get(i.id) ?? 0,
      to: sim.rankings.weighted.rank.get(i.id) ?? 0,
    }))
    .filter((m) => Math.abs(m.from - m.to) >= 2)
    .sort((a, b) => Math.abs(b.from - b.to) - Math.abs(a.from - a.to) || a.to - b.to)
    .slice(0, 8);
  return {
    current: now.used,
    simulated: sim.used,
    top,
    moves,
    apply: {
      weights: { ...sim.weights },
      objectiveFocus: sim.objectiveFocus,
      presetId: sim.presetId,
    },
  };
}
