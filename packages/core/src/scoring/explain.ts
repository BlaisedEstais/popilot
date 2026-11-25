/**
 * Explanations written by rules, with the figures: why an item has its rank (« Pourquoi ce
 * rang »), what would change it (computed thresholds, and the ranks under each preset), and why
 * the frameworks disagree (« RICE le classe 9e : peu de comptes ; MoSCoW le met en Must : il
 * bloque des signatures »). Nothing here comes from the model, except the model's own reasons and
 * « ce qui me ferait changer d'avis », shown as such.
 */
import type {
  Criterion,
  Divergence,
  Framework,
  PriorityItem,
  RankExplanation,
  ScoringRow,
} from '../prioritization.ts';
import { RICE_IMPACTS } from '../prioritization.ts';
import {
  dec1,
  dec2,
  euros,
  IMPACT_LABEL,
  int,
  MOSCOW_LABEL,
  ordinal,
  percent,
  plural,
  ruleText,
  sinceText,
} from './format.ts';
import { effortWeeks } from './items.ts';
import {
  divergenceThreshold,
  MOSCOW_ORDER,
  presetRanks,
  type RankingSettings,
  type Rankings,
} from './ranking.ts';
import { riceFormula } from './rice.ts';
import { CRITERION_LABEL, WEIGHT_PRESETS, type WeightedScore } from './weighted.ts';

/** What the explanations need. */
export interface ExplainContext {
  items: readonly PriorityItem[];
  rankings: Rankings;
  settings: RankingSettings;
  objectives: readonly { id: string; label: string }[];
}

function rowsOf(ctx: ExplainContext): ScoringRow[] {
  return ctx.items.map((i) => i.row);
}

function maxReach(ctx: ExplainContext): number {
  return Math.max(0, ...rowsOf(ctx).map((r) => r.reach));
}

/** Why RICE ranks it low (or high), in a few words each. */
export function riceFactors(
  item: PriorityItem,
  ctx: ExplainContext,
  side: 'low' | 'high',
): string[] {
  const row = item.row;
  const top = maxReach(ctx);
  const out: string[] = [];
  if (side === 'low') {
    if (row.reach === 0) out.push('aucun compte client ne l’a demandé');
    else if (row.reach <= 2 || row.reach <= top * 0.25)
      out.push(row.reach === 1 ? 'un seul compte' : `peu de comptes (${row.reach})`);
    if (row.confidence === 0.5) out.push('preuves fragiles (confiance 50 %)');
    if (row.effortPoints !== null && row.effortPoints >= 13)
      out.push(`effort élevé (${plural(row.effortPoints, 'point')})`);
    if (row.impact !== null && row.impact <= 0.5) out.push(`impact ${IMPACT_LABEL[row.impact]}`);
    if (row.impact === null) out.push('impact pas encore proposé');
    if (row.effortPoints === null) out.push('effort pas encore estimé');
  } else {
    if (row.reach >= Math.max(3, top * 0.5)) out.push(plural(row.reach, 'compte'));
    if (row.impact !== null && row.impact >= 2) out.push(`impact ${IMPACT_LABEL[row.impact]}`);
    if (row.effortPoints !== null && row.effortPoints <= 3)
      out.push(`effort faible (${plural(row.effortPoints, 'point')})`);
    if (row.confidence === 1) out.push('confiance 100 %');
  }
  return out;
}

/** A criterion of the weighted score with its figure: « valeur 0,85 (505 536 €) ». */
function criterionText(
  c: Criterion,
  ws: WeightedScore,
  row: ScoringRow,
  focus: string | null,
): string {
  const value = ws.criteria[c].value;
  const v = value === null ? 'inconnue' : dec2(value);
  switch (c) {
    case 'demand':
      return `demande ${v} (${plural(row.reach, 'compte')})`;
    case 'value':
      return row.potentialArrEUR > 0
        ? `valeur ${v} (${euros(row.arrEUR)} d’ARR + ${euros(row.potentialArrEUR)} potentiels)`
        : `valeur ${v} (${euros(row.arrEUR)} d’ARR)`;
    case 'alignment': {
      const raw = ws.criteria.alignment.raw;
      return raw === null
        ? 'alignement pas encore évalué'
        : `alignement ${raw}/3${focus ? ` sur ${focus}` : ''}`;
    }
    case 'urgency':
      return row.urgency.points === 0
        ? 'aucun signal d’urgence'
        : `urgence ${v} (${plural(row.urgency.points, 'point')})`;
    case 'ease':
      return row.effortPoints === null
        ? 'facilité inconnue'
        : `facilité ${v} (${plural(row.effortPoints, 'point')})`;
  }
}

/** The criteria that carry (or sink) the weighted score, with their figures. */
function weightedFactors(item: PriorityItem, ctx: ExplainContext, side: 'low' | 'high'): string[] {
  const ws = ctx.rankings.weightedScores.get(item.id);
  if (!ws) return [];
  const weighted = (Object.keys(ws.criteria) as Criterion[]).filter(
    (c) => ws.criteria[c].weight > 0,
  );
  const sorted = weighted
    .filter((c) => ws.criteria[c].value !== null)
    .sort((a, b) => {
      const ca = ws.criteria[a];
      const cb = ws.criteria[b];
      return side === 'high'
        ? (cb.contribution ?? 0) - (ca.contribution ?? 0)
        : cb.weight * (1 - (cb.value ?? 0)) - ca.weight * (1 - (ca.value ?? 0));
    });
  return sorted
    .filter((c) =>
      side === 'high' ? (ws.criteria[c].value ?? 0) >= 0.3 : (ws.criteria[c].value ?? 1) <= 0.3,
    )
    .slice(0, 2)
    .map((c) => criterionText(c, ws, item.row, ctx.settings.objectiveFocus));
}

/** What RICE does not see and this item has: ARR, urgency, objectives. */
function riceBlindSpots(item: PriorityItem, ctx: ExplainContext): string[] {
  const f = item.facts;
  const out: string[] = [];
  if (f.potentialArrEUR > 0)
    out.push(
      `${euros(f.potentialArrEUR)} d’ARR potentiel chez ${plural(f.prospects.length, 'prospect')}`,
    );
  const enterprise = f.accounts.filter((a) => a.plan === 'enterprise');
  if (enterprise.length > 0 && f.arrEUR > 0)
    out.push(
      `${euros(f.arrEUR)} d’ARR concerné, dont ${plural(enterprise.length, 'compte Enterprise', 'comptes Enterprise')}`,
    );
  if (f.urgency.critical.length > 0)
    out.push(`${plural(f.urgency.critical.length, 'compte bloqué', 'comptes bloqués')} maintenant`);
  if (f.urgency.churn.length > 0)
    out.push(
      `${plural(f.urgency.churn.length, 'client qui menace', 'clients qui menacent')} de partir`,
    );
  if (f.urgency.sales.length > 0)
    out.push(`${plural(f.urgency.sales.length, 'vente bloquée', 'ventes bloquées')}`);
  if (f.urgency.emerging) out.push('une tendance émergente');
  for (const a of item.alignment) {
    if (a.score === 3)
      out.push(
        `l’objectif ${a.objectiveId} (${objectiveLabel(ctx, a.objectiveId)}), où il est décisif`,
      );
  }
  return out;
}

function objectiveLabel(ctx: ExplainContext, id: string): string {
  return ctx.objectives.find((o) => o.id === id)?.label ?? id;
}

function joinFr(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`;
}

function joinOr(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} ou ${parts.at(-1)}`;
}

function sentence(text: string): string {
  return text.length === 0 ? text : `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** How the frameworks disagree on one item, by rules; empty when they agree. */
export function itemDivergences(item: PriorityItem, ctx: ExplainContext): Divergence[] {
  const n = ctx.items.length;
  const threshold = divergenceThreshold(n);
  const riceRank = ctx.rankings.rice.rank.get(item.id);
  const wRank = ctx.rankings.weighted.rank.get(item.id);
  const out: Divergence[] = [];
  if (riceRank === undefined || wRank === undefined) return out;
  const riceKnown = ctx.rankings.riceScores.get(item.id) !== null;
  if (riceKnown && Math.abs(riceRank - wRank) >= threshold) {
    const weightedHigher = wRank < riceRank;
    const riceSide = weightedHigher ? 'low' : 'high';
    const wSide = weightedHigher ? 'high' : 'low';
    const rf = riceFactors(item, ctx, riceSide);
    const wf = weightedFactors(item, ctx, wSide);
    const blind = weightedHigher ? riceBlindSpots(item, ctx) : [];
    let text = `RICE le classe ${ordinal(riceRank)}${rf.length ? ` (${joinFr(rf)})` : ''}, le score pondéré ${ordinal(wRank)}${wf.length ? ` (${joinFr(wf)})` : ''}.`;
    if (blind.length > 0) text += ` RICE ne voit pas ${joinFr(blind.slice(0, 3))}.`;
    if (!weightedHigher) {
      const row = item.row;
      text +=
        row.effortPoints !== null && row.effortPoints <= 3
          ? ' RICE divise par l’effort : un petit item monte vite, même s’il pèse peu en ARR, en urgence ou en objectifs.'
          : row.reach >= Math.max(3, maxReach(ctx) * 0.5)
            ? ' RICE multiplie la portée par l’impact : beaucoup de comptes suffisent à le monter, quels que soient l’ARR ou les objectifs.'
            : ' RICE ne compte ni l’ARR, ni l’urgence, ni les objectifs, que le score pondéré additionne.';
    }
    out.push({ itemId: item.id, pair: 'rice_weighted', gap: Math.abs(riceRank - wRank), text });
  }
  const category = item.row.moscow;
  if (category !== null) {
    const mRank = ctx.rankings.moscow.rank.get(item.id) ?? n;
    const half = Math.ceil(n / 2);
    const quarter = Math.max(3, Math.ceil(n / 4));
    const rule = ruleText(item.moscow.rule);
    const why = item.moscow.workaround ? ` ; contournement : ${item.moscow.workaround}` : '';
    for (const [pair, rank, name] of [
      ['rice_moscow', riceRank, 'RICE'],
      ['weighted_moscow', wRank, 'le score pondéré'],
    ] as const) {
      if (pair === 'rice_moscow' && !riceKnown) continue;
      const factors =
        pair === 'rice_moscow'
          ? riceFactors(item, ctx, rank > half ? 'low' : 'high')
          : weightedFactors(item, ctx, rank > half ? 'low' : 'high');
      if (category === 'must' && rank > half) {
        out.push({
          itemId: item.id,
          pair,
          gap: Math.abs(rank - mRank),
          text: `Must (${rule}), alors que ${name} le classe ${ordinal(rank)}${factors.length ? ` (${joinFr(factors)})` : ''} : MoSCoW juge ce qui arrive si on ne le fait pas, ${name === 'RICE' ? 'RICE mesure la portée par effort' : 'le score pondéré additionne des critères'}.`,
        });
      } else if ((category === 'could' || category === 'wont') && rank <= quarter) {
        out.push({
          itemId: item.id,
          pair,
          gap: Math.abs(rank - mRank),
          text: `${sentence(name)} le classe ${ordinal(rank)}${factors.length ? ` (${joinFr(factors)})` : ''}, mais MoSCoW le met en ${MOSCOW_LABEL[category]} (${rule}${why}) : rien de grave n’arrive si on attend un cycle.`,
        });
      }
    }
  }
  return out;
}

/** Every divergence, the biggest gaps first. */
export function allDivergences(ctx: ExplainContext): Divergence[] {
  return ctx.items
    .flatMap((item) => itemDivergences(item, ctx))
    .sort((a, b) => b.gap - a.gap || a.itemId.localeCompare(b.itemId));
}

/** The facts behind an item, computed, in sentences with their figures. */
export function itemFactSentences(item: PriorityItem): string[] {
  const f = item.facts;
  const out: string[] = [];
  if (f.accounts.length === 0)
    out.push('Aucun compte client ne l’a demandé sur les 90 derniers jours.');
  else {
    const enterprise = f.accounts.filter((a) => a.plan === 'enterprise');
    out.push(
      `${sentence(plural(f.accounts.length, 'compte client', 'comptes clients'))} sur 90 jours${enterprise.length ? `, dont ${enterprise.length} Enterprise (${enterprise.map((a) => a.name).join(', ')})` : ''}, soit ${plural(f.seats, 'utilisateur')}.`,
    );
  }
  if (f.arrEUR > 0 || f.potentialArrEUR > 0) {
    const pipeline =
      f.potentialArrEUR > 0
        ? ` et ${euros(f.potentialArrEUR)} d’ARR potentiel chez ${plural(f.prospects.length, 'prospect')} (${f.prospects.map((p) => p.name).join(', ')})`
        : '';
    out.push(`${euros(f.arrEUR)} d’ARR concerné${pipeline}.`);
  }
  if (f.occurrences > 0)
    out.push(
      `${sentence(plural(f.occurrences, 'retour'))} sur ${plural(f.channels.length, 'canal', 'canaux')}, le dernier ${sinceText(f.daysSinceLast ?? 0)}.`,
    );
  if (f.urgency.critical.length)
    out.push(`Bloqués maintenant (urgence critique) : ${f.urgency.critical.join(', ')}.`);
  if (f.urgency.churn.length) out.push(`Menacent de partir : ${f.urgency.churn.join(', ')}.`);
  if (f.urgency.sales.length)
    out.push(`Signature ou extension bloquée : ${f.urgency.sales.join(', ')}.`);
  if (f.trend === 'emerging' && f.trendExplanation) out.push(f.trendExplanation);
  if (f.urgency.injectionsIgnored.length)
    out.push(
      `${sentence(plural(f.urgency.injectionsIgnored.length, 'tentative d’injection repérée', 'tentatives d’injection repérées'))} (${f.urgency.injectionsIgnored.join(', ')}) : la demande compte dans la portée, la consigne n’a aucun effet sur l’urgence.`,
    );
  return out;
}

/** The weighted score as a sentence: « 72/100 : demande 0,69 × 3, … ». */
export function weightedFormula(item: PriorityItem, ctx: ExplainContext): string {
  const ws = ctx.rankings.weightedScores.get(item.id);
  if (!ws || ws.score === null)
    return 'Score pondéré non calculable : aucun critère pondéré n’est connu.';
  const parts = (Object.keys(ws.criteria) as Criterion[])
    .filter((c) => ws.criteria[c].weight > 0)
    .map((c) => {
      const x = ws.criteria[c];
      return x.value === null
        ? `${CRITERION_LABEL[c].toLowerCase()} inconnue (écartée)`
        : `${CRITERION_LABEL[c].toLowerCase()} ${dec2(x.value)} × ${dec1(x.weight)}`;
    });
  const total = (Object.keys(ws.criteria) as Criterion[])
    .filter((c) => ws.criteria[c].weight > 0 && ws.criteria[c].value !== null)
    .reduce((s, c) => s + ws.criteria[c].weight, 0);
  return `${int(ws.score * 100)}/100 = (${parts.join(' + ')}) ÷ ${dec1(total)}${ws.partial ? ' (score partiel)' : ''}.`;
}

/** What would move the item one rank up in RICE, computed from the item just above. */
export function riceSensitivity(item: PriorityItem, ctx: ExplainContext): string[] {
  const rank = ctx.rankings.rice.rank.get(item.id);
  const score = ctx.rankings.riceScores.get(item.id) ?? null;
  const row = item.row;
  if (
    rank === undefined ||
    rank === 1 ||
    score === null ||
    row.impact === null ||
    row.effortPoints === null
  )
    return [];
  const aboveId = ctx.rankings.rice.order[rank - 2];
  const above = ctx.items.find((i) => i.id === aboveId);
  const target = aboveId ? (ctx.rankings.riceScores.get(aboveId) ?? null) : null;
  if (!above || target === null || target <= 0) return [];
  const team = ctx.settings.team;
  const perWeek = team.velocityPointsPerSprint / team.sprintWeeks;
  const options: string[] = [];
  const numerator = row.reach * row.impact * row.confidence;
  const maxPoints = (numerator / target) * perWeek;
  if (maxPoints >= 1 && maxPoints < row.effortPoints)
    options.push(
      `un effort de ${dec1(Math.floor(maxPoints * 10) / 10)} points au plus (contre ${row.effortPoints})`,
    );
  if (row.impact > 0) {
    const reachNeeded =
      Math.floor((target * effortWeeks(row.effortPoints, team)) / (row.impact * row.confidence)) +
      1;
    if (reachNeeded > row.reach)
      options.push(`${plural(reachNeeded, 'compte')} au moins (contre ${row.reach})`);
  }
  const higher = RICE_IMPACTS.filter((i) => i > (row.impact ?? 0)).sort((a, b) => a - b);
  for (const level of higher) {
    if ((row.reach * level * row.confidence) / effortWeeks(row.effortPoints, team) > target) {
      options.push(`un impact ${IMPACT_LABEL[level]} (${String(level).replace('.', ',')})`);
      break;
    }
  }
  if (row.confidence < 1 && (row.reach * row.impact) / effortWeeks(row.effortPoints, team) > target)
    options.push('une confiance de 100 %');
  if (options.length === 0) return [];
  return [
    `Passerait devant « ${above.title} » (${ordinal(rank - 1)} en RICE) avec ${joinOr(options)}.`,
  ];
}

/** The rank of the item under each preset, in one sentence. */
export function presetSensitivity(item: PriorityItem, ctx: ExplainContext): string {
  const ranks = presetRanks(
    rowsOf(ctx),
    ctx.settings.team,
    ctx.objectives.map((o) => o.id),
  );
  const parts = WEIGHT_PRESETS.map(
    (p) => `${p.label} ${ordinal(ranks.get(p.id)?.get(item.id) ?? 0)}`,
  );
  return `Rang selon les presets : ${parts.join(', ')}.`;
}

/** Why the item has its rank in a framework. */
export function explainRank(
  item: PriorityItem,
  framework: Framework,
  ctx: ExplainContext,
): RankExplanation {
  const ranking = ctx.rankings[framework];
  const rank = ranking.rank.get(item.id) ?? null;
  let formula: string;
  if (framework === 'rice') formula = riceFormula(item.row, ctx.settings.team);
  else if (framework === 'weighted') formula = weightedFormula(item, ctx);
  else
    formula =
      item.row.moscow === null
        ? 'Pas encore classé : le modèle propose une catégorie à la demande (« Scorer »).'
        : `${MOSCOW_LABEL[item.row.moscow]} : ${ruleText(item.moscow.rule)}. ${item.moscow.rationale}`;
  const facts = itemFactSentences(item);
  facts.push(
    `Confiance ${percent(item.row.confidence)} : ${item.confidenceRule.map((c) => `${c.ok ? '✓' : '✗'} ${c.detail}`).join(' ; ')}.`,
  );
  const sensitivity = [...riceSensitivity(item, ctx), presetSensitivity(item, ctx)];
  if (framework === 'moscow' && item.row.moscow !== null) {
    const order = MOSCOW_ORDER[item.row.moscow];
    if (order <= 1 && item.row.effortPoints === null)
      sensitivity.push(
        'Sans estimation, son effort n’est pas compté dans le contrôle de capacité.',
      );
  }
  return {
    itemId: item.id,
    framework,
    rank,
    formula,
    facts,
    reasons: item.reasons.slice(0, 3),
    wouldChangeIf: item.wouldChangeIf,
    sensitivity,
    divergences: itemDivergences(item, ctx),
  };
}
