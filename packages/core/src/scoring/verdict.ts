/**
 * The verdict of an item in three lines, read before its detail (formula, inputs and their
 * provenance, thresholds, the model's opinion, evidence): its rank, what carries it (or holds it
 * back), what would move it. Written by rules from the rows, the facts and the same rankings as
 * the explanation (`explain.ts`), so the two never disagree; nothing comes from the model.
 */
import type { Criterion, Framework, PriorityItem } from '../prioritization.ts';
import { type ExplainContext, riceFactors, riceSensitivity } from './explain.ts';
import { dec1, euros, MOSCOW_LABEL, ordinal, plural, ruleText } from './format.ts';
import { presetRanks } from './ranking.ts';
import { WEIGHT_PRESETS } from './weighted.ts';

/** Three lines: rank, what carries it, what would move it. */
export interface ItemVerdict {
  rank: string;
  carriedBy: string;
  wouldMove: string;
}

function joinFr(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`;
}

/** A criterion of the weighted score in the words of a PO, with the facts behind it. */
function criterionWords(c: Criterion, item: PriorityItem, ctx: ExplainContext): string {
  const f = item.facts;
  const row = item.row;
  switch (c) {
    case 'demand':
      return `la demande (${plural(row.reach, 'compte')}${row.reachUsers > 0 ? `, ${plural(row.reachUsers, 'utilisateur')}` : ''})`;
    case 'value':
      return `la valeur (${euros(row.arrEUR)} d’ARR${row.potentialArrEUR > 0 ? ` et ${euros(row.potentialArrEUR)} potentiels` : ''})`;
    case 'alignment': {
      const best = [...item.alignment].sort((a, b) => b.score - a.score)[0];
      const focus = ctx.settings.objectiveFocus;
      const on = focus ? item.alignment.find((a) => a.objectiveId === focus) : best;
      return on ? `l’alignement (${on.objectiveId} : ${on.score}/3)` : 'l’alignement';
    }
    case 'urgency': {
      const parts = [
        f.urgency.critical.length > 0
          ? plural(f.urgency.critical.length, 'compte bloqué', 'comptes bloqués')
          : null,
        f.urgency.churn.length > 0
          ? plural(f.urgency.churn.length, 'menace de départ', 'menaces de départ')
          : null,
        f.urgency.sales.length > 0
          ? plural(f.urgency.sales.length, 'vente bloquée', 'ventes bloquées')
          : null,
        f.urgency.emerging ? 'émergent' : null,
      ].filter((x): x is string => x !== null);
      return parts.length > 0 ? `l’urgence (${parts.join(', ')})` : 'l’urgence';
    }
    case 'ease':
      return row.effortPoints === null
        ? 'la facilité'
        : `la facilité (${plural(row.effortPoints, 'point')} d’effort)`;
  }
}

/** The criteria that weigh most for (or against) the item, in words. */
function weightedReasons(item: PriorityItem, ctx: ExplainContext, side: 'high' | 'low'): string[] {
  const ws = ctx.rankings.weightedScores.get(item.id);
  if (!ws) return [];
  // The same choice of criteria as the explanation (`weightedFactors` in `explain.ts`): the two
  // largest contributions (at least 0,3), or the two heaviest gaps (at most 0,3), in words.
  const criteria = (Object.keys(ws.criteria) as Criterion[]).filter(
    (c) => ws.criteria[c].weight > 0 && ws.criteria[c].value !== null,
  );
  const gap = (c: Criterion) => ws.criteria[c].weight * (1 - (ws.criteria[c].value ?? 0));
  return criteria
    .filter((c) =>
      side === 'high' ? (ws.criteria[c].value ?? 0) >= 0.3 : (ws.criteria[c].value ?? 1) <= 0.3,
    )
    .sort((a, b) =>
      side === 'high'
        ? (ws.criteria[b].contribution ?? 0) - (ws.criteria[a].contribution ?? 0)
        : gap(b) - gap(a),
    )
    .slice(0, 2)
    .map((c) => criterionWords(c, item, ctx));
}

/** The verdict of an item in a framework. Pure. */
export function itemVerdict(
  item: PriorityItem,
  framework: Framework,
  ctx: ExplainContext,
  weightsLabel: string | null,
): ItemVerdict {
  const n = ctx.items.length;
  const rank = ctx.rankings[framework].rank.get(item.id) ?? null;
  const half = Math.ceil(n / 2);
  const side: 'high' | 'low' = rank !== null && rank <= half ? 'high' : 'low';
  const where = rank === null ? 'Pas encore classé' : `${ordinal(rank)} sur ${n}`;
  if (framework === 'rice') {
    const score = ctx.rankings.riceScores.get(item.id) ?? null;
    const factors = riceFactors(item, ctx, side);
    const sensitivity = riceSensitivity(item, ctx)[0];
    return {
      rank: `${where} en RICE${score === null ? ' : score pas encore calculable (impact ou effort à proposer)' : ` (score ${dec1(score)})`}.`,
      carriedBy:
        factors.length > 0
          ? `${side === 'high' ? 'Ce qui le porte' : 'Ce qui le retient'} : ${joinFr(factors)}.`
          : 'Rien ne se détache : portée, impact, confiance et effort sont moyens.',
      wouldMove:
        rank === 1
          ? 'Déjà 1er en RICE.'
          : (sensitivity ??
            'Aucun seuil simple : il faudrait changer plusieurs entrées à la fois.'),
    };
  }
  if (framework === 'moscow') {
    const category = item.row.moscow;
    const origin =
      item.moscow.origin === 'model'
        ? 'proposée par l’IA, à valider ou corriger'
        : item.moscow.origin === 'po'
          ? 'choisie par le PO'
          : 'à proposer';
    return {
      rank: `${where} dans l’ordre MoSCoW (catégorie, puis score pondéré).`,
      carriedBy:
        category === null
          ? 'Pas encore de catégorie : le modèle en propose une à la demande (« Scorer »).'
          : `${MOSCOW_LABEL[category]} : ${ruleText(item.moscow.rule)}.`,
      wouldMove: `Sa catégorie, ${origin} : en changer le déplace d’un bloc entier.`,
    };
  }
  const ws = ctx.rankings.weightedScores.get(item.id);
  const reasons = weightedReasons(item, ctx, side);
  // How robust the rank is to the choice of weights: its rank under each preset.
  const ranks = presetRanks(
    ctx.items.map((i) => i.row),
    ctx.settings.team,
    ctx.objectives.map((o) => o.id),
  );
  const byPreset = WEIGHT_PRESETS.map((p) => ({
    label: p.label,
    rank: ranks.get(p.id)?.get(item.id) ?? n,
  }));
  const best = Math.min(...byPreset.map((p) => p.rank));
  const worst = Math.max(...byPreset.map((p) => p.rank));
  const named = (r: number) =>
    byPreset
      .filter((p) => p.rank === r)
      .map((p) => `« ${p.label} »`)
      .join(', ');
  return {
    rank: `${where} au score pondéré${ws?.score === null || ws === undefined ? '' : ` (${Math.round(ws.score * 100)}/100`}${
      ws?.score === null || ws === undefined
        ? ''
        : `, ${weightsLabel ? `poids « ${weightsLabel} »` : 'vos poids'})`
    }.`,
    carriedBy:
      reasons.length > 0
        ? `${side === 'high' ? 'Ce qui le porte' : 'Ce qui le retient'} : ${joinFr(reasons)}.`
        : 'Aucun critère ne se détache.',
    wouldMove:
      best === worst
        ? `Le même rang avec les ${WEIGHT_PRESETS.length} jeux de poids : ${ordinal(best)}.`
        : `Selon les poids, de ${ordinal(best)} (${named(best)}) à ${ordinal(worst)} (${named(worst)}).`,
  };
}
