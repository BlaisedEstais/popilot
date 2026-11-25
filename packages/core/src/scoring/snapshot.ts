/**
 * Photos of the ranking and the diff between two of them, with the cause of each move. A photo
 * freezes the inputs of every item (`ScoringRow`), not only the ranks: the two rankings of a diff
 * are recomputed with the same weights, so a move always comes from the data (a new feedback, a
 * new signal, a re-estimate, a correction of the PO), never from a slider moved in between.
 * An item whose own inputs did not change but that moved was passed by another one: the diff says
 * which one, and why that one moved.
 */
import type {
  ChangeCause,
  Framework,
  RankChange,
  RankingDiff,
  RankingSnapshot,
  ScoringRow,
  Weights,
} from '../prioritization.ts';
import type { Team } from '../workspace.ts';
import { euros, IMPACT_LABEL, MOSCOW_LABEL, percent, plural } from './format.ts';
import { rankAll } from './ranking.ts';

/** Freezes the rows into a photo. */
export function makeSnapshot(
  rows: readonly ScoringRow[],
  meta: Omit<RankingSnapshot, 'rows'>,
): RankingSnapshot {
  return { ...meta, rows: rows.map((r) => structuredClone(r)) };
}

/** How a feedback is named in a cause (« mail de Groupe Ardanel »). */
export type EvidenceLabel = (feedbackId: string) => string;

const TREND_LABEL = { stable: 'stable', emerging: 'émergent', declining: 'en baisse' } as const;

/** The inputs of an item that changed between two rows, in words. */
export function ownCauses(
  before: ScoringRow,
  after: ScoringRow,
  label: EvidenceLabel,
): ChangeCause[] {
  const causes: ChangeCause[] = [];
  const old = new Set(before.evidenceIds);
  const added = after.evidenceIds.filter((id) => !old.has(id));
  const kept = new Set(after.evidenceIds);
  const removed = before.evidenceIds.filter((id) => !kept.has(id));
  if (added.length > 0)
    causes.push({
      kind: 'evidence',
      text: `+${plural(added.length, 'retour')} : ${added.map((id) => `${id} (${label(id)})`).join(', ')}`,
    });
  if (removed.length > 0)
    causes.push({
      kind: 'evidence',
      text: `−${plural(removed.length, 'retour')} (${removed.join(', ')})`,
    });
  if (before.reach !== after.reach)
    causes.push({
      kind: 'reach',
      text: `portée ${before.reach} → ${plural(after.reach, 'compte')}`,
    });
  if (before.arrEUR !== after.arrEUR)
    causes.push({
      kind: 'value',
      text: `ARR concerné ${euros(before.arrEUR)} → ${euros(after.arrEUR)}`,
    });
  if (before.potentialArrEUR !== after.potentialArrEUR)
    causes.push({
      kind: 'value',
      text: `ARR potentiel ${euros(before.potentialArrEUR)} → ${euros(after.potentialArrEUR)}`,
    });
  const u0 = before.urgency;
  const u1 = after.urgency;
  const delta = (n: number, one: string, many: string) =>
    n > 0 ? `+${plural(n, one, many)}` : `−${plural(-n, one, many)}`;
  const urgency: string[] = [];
  if (u1.critical !== u0.critical)
    urgency.push(delta(u1.critical - u0.critical, 'compte bloqué', 'comptes bloqués'));
  if (u1.churn !== u0.churn)
    urgency.push(
      delta(u1.churn - u0.churn, 'client qui menace de partir', 'clients qui menacent de partir'),
    );
  if (u1.sales !== u0.sales)
    urgency.push(delta(u1.sales - u0.sales, 'vente bloquée', 'ventes bloquées'));
  if (u1.high !== u0.high)
    urgency.push(delta(u1.high - u0.high, 'compte en urgence haute', 'comptes en urgence haute'));
  if (u1.emerging !== u0.emerging)
    urgency.push(u1.emerging ? 'devient émergent' : 'n’est plus émergent');
  if (urgency.length > 0 || u0.points !== u1.points)
    causes.push({
      kind: 'urgency',
      text: `urgence ${u0.points} → ${plural(u1.points, 'point')}${urgency.length ? ` (${urgency.join(', ')})` : ''}`,
    });
  if (before.trend !== after.trend && after.trend !== null && !(u1.emerging !== u0.emerging))
    causes.push({
      kind: 'trend',
      text: `tendance ${before.trend ? TREND_LABEL[before.trend] : 'aucune'} → ${TREND_LABEL[after.trend]}`,
    });
  if (before.impact !== after.impact)
    causes.push({
      kind: 'impact',
      text: `impact ${before.impact === null ? 'à proposer' : IMPACT_LABEL[before.impact]} → ${after.impact === null ? 'à proposer' : IMPACT_LABEL[after.impact]}`,
    });
  if (before.confidence !== after.confidence)
    causes.push({
      kind: 'confidence',
      text: `confiance ${percent(before.confidence)} → ${percent(after.confidence)}`,
    });
  if (before.effortPoints !== after.effortPoints)
    causes.push({
      kind: 'effort',
      text: `effort ${before.effortPoints ?? '?'} → ${after.effortPoints === null ? '?' : plural(after.effortPoints, 'point')}`,
    });
  if (before.moscow !== after.moscow)
    causes.push({
      kind: 'moscow',
      text: `${before.moscow ? MOSCOW_LABEL[before.moscow] : 'à classer'} → ${after.moscow ? MOSCOW_LABEL[after.moscow] : 'à classer'}`,
    });
  const align = (r: ScoringRow) => new Map(r.alignment.map((a) => [a.objectiveId, a.score]));
  const a0 = align(before);
  const a1 = align(after);
  for (const id of new Set([...a0.keys(), ...a1.keys()])) {
    if (a0.get(id) !== a1.get(id))
      causes.push({
        kind: 'alignment',
        text: `alignement ${id} ${a0.get(id) ?? '–'} → ${a1.get(id) ?? '–'}`,
      });
  }
  return causes;
}

/** Options of a diff. */
export interface DiffOptions {
  framework: Framework;
  weights: Weights;
  objectiveFocus: string | null;
  team: Team;
  fromSnapshotId: string;
  toSnapshotId: string;
  label: EvidenceLabel;
}

/** The diff between two sets of rows, ranked with the same weights. */
export function diffRankings(
  before: readonly ScoringRow[],
  after: readonly ScoringRow[],
  options: DiffOptions,
): RankingDiff {
  const settings = {
    weights: options.weights,
    objectiveFocus: options.objectiveFocus,
    team: options.team,
  };
  const r0 = rankAll(before, settings)[options.framework];
  const r1 = rankAll(after, settings)[options.framework];
  const old = new Map(before.map((r) => [r.itemId, r]));
  const now = new Map(after.map((r) => [r.itemId, r]));
  const own = new Map<string, ChangeCause[]>();
  for (const row of after) {
    const prev = old.get(row.itemId);
    if (prev) own.set(row.itemId, ownCauses(prev, row, options.label));
  }
  const summary = (id: string) => {
    const causes = own.get(id) ?? [];
    return causes.length > 0 ? causes.map((c) => c.text).join(' ; ') : null;
  };
  // The weighted score divides by the largest demand, value and urgency of the list: when one
  // of them changes, items whose own inputs did not change can swap places. Said in words.
  const maxOf = (rows: readonly ScoringRow[], f: (r: ScoringRow) => number) =>
    Math.max(0, ...rows.map(f));
  const scaleParts: string[] = [];
  if (options.framework !== 'rice') {
    const reach0 = maxOf(before, (r) => r.reach);
    const reach1 = maxOf(after, (r) => r.reach);
    const value0 = maxOf(before, (r) => r.arrEUR + r.potentialArrEUR);
    const value1 = maxOf(after, (r) => r.arrEUR + r.potentialArrEUR);
    const urgency0 = maxOf(before, (r) => r.urgency.points);
    const urgency1 = maxOf(after, (r) => r.urgency.points);
    if (reach0 !== reach1)
      scaleParts.push(`demande la plus forte ${reach0} → ${plural(reach1, 'compte')}`);
    if (value0 !== value1)
      scaleParts.push(`valeur la plus forte ${euros(value0)} → ${euros(value1)}`);
    if (urgency0 !== urgency1)
      scaleParts.push(`urgence la plus forte ${urgency0} → ${plural(urgency1, 'point')}`);
  }
  const scale =
    scaleParts.length > 0
      ? `les maximums de la liste ont changé (${scaleParts.join(' ; ')})`
      : null;
  const changes: RankChange[] = [];
  for (const row of after) {
    const fromRank = r0.rank.get(row.itemId) ?? null;
    const toRank = r1.rank.get(row.itemId) ?? null;
    const prev = old.get(row.itemId);
    const evidence = prev
      ? row.evidenceIds
          .filter((id) => !prev.evidenceIds.includes(id))
          .map((feedbackId) => ({ feedbackId, quote: null }))
      : row.evidenceIds.map((feedbackId) => ({ feedbackId, quote: null }));
    if (fromRank === null || !prev) {
      changes.push({
        itemId: row.itemId,
        title: row.title,
        change: 'new',
        fromRank: null,
        toRank,
        causes: [
          {
            kind: 'new',
            text: `nouvel item (${plural(row.evidenceIds.length, 'retour')}, ${plural(row.reach, 'compte')})`,
          },
        ],
        cause: `Nouveau : ${plural(row.evidenceIds.length, 'retour')}, ${plural(row.reach, 'compte')}.`,
        evidence,
      });
      continue;
    }
    const causes = [...(own.get(row.itemId) ?? [])];
    const change =
      toRank === null ? 'removed' : toRank < fromRank ? 'up' : toRank > fromRank ? 'down' : 'same';
    if (change === 'same' && causes.length === 0) continue;
    if ((change === 'up' || change === 'down') && causes.length === 0 && toRank !== null) {
      // Moved without any change of its own: name the items that crossed it.
      const crossed = after
        .filter((other) => other.itemId !== row.itemId)
        .filter((other) => {
          const a0 = r0.rank.get(other.itemId);
          const a1 = r1.rank.get(other.itemId);
          if (a1 === undefined) return false;
          if (change === 'down') return a1 < toRank && (a0 === undefined || a0 > fromRank);
          return a1 > toRank && a0 !== undefined && a0 < fromRank;
        });
      const moving = crossed.filter((o) => summary(o.itemId) !== null || !old.has(o.itemId));
      const names = moving.slice(0, 3).map((o) => {
        const why = summary(o.itemId) ?? 'nouvel item';
        return `« ${o.title} » (${why})`;
      });
      if (names.length > 0)
        causes.push({
          kind: 'passed',
          text:
            change === 'down'
              ? `dépassé par ${names.join(', ')}`
              : `passe devant ${names.join(', ')}`,
        });
      else
        causes.push({
          kind: 'scale',
          text: scale
            ? `aucune de ses entrées n’a changé : ${scale}, ce qui reclasse des scores proches`
            : 'aucune de ses entrées n’a changé ; les items voisins ont bougé',
        });
    }
    const verb =
      change === 'up'
        ? 'Monte'
        : change === 'down'
          ? 'Descend'
          : change === 'removed'
            ? 'Sort du classement'
            : 'Même rang';
    changes.push({
      itemId: row.itemId,
      title: row.title,
      change,
      fromRank,
      toRank,
      causes,
      cause: `${verb}${fromRank !== null && toRank !== null && change !== 'same' ? ` (${fromRank} → ${toRank})` : ''} : ${causes.map((c) => c.text).join(' ; ')}.`,
      evidence,
    });
  }
  for (const prev of before) {
    if (now.has(prev.itemId)) continue;
    changes.push({
      itemId: prev.itemId,
      title: prev.title,
      change: 'removed',
      fromRank: r0.rank.get(prev.itemId) ?? null,
      toRank: null,
      causes: [
        { kind: 'removed', text: 'n’est plus à arbitrer (besoin fusionné, rejeté ou item engagé)' },
      ],
      cause: 'Sort du classement : n’est plus à arbitrer (besoin fusionné, rejeté ou item engagé).',
      evidence: [],
    });
  }
  // New items first, then the items whose own inputs changed (top of the ranking first), then
  // the ones passed by another, then the swaps due to the scale, then the items gone.
  const group = (c: RankChange) =>
    c.change === 'new'
      ? 0
      : c.change === 'removed'
        ? 4
        : c.causes.some((x) => x.kind === 'scale')
          ? 3
          : c.causes.some((x) => x.kind === 'passed')
            ? 2
            : 1;
  const moved = (c: RankChange) => Math.abs((c.fromRank ?? 0) - (c.toRank ?? 0));
  changes.sort(
    (a, b) =>
      group(a) - group(b) ||
      (group(a) === 2 ? moved(b) - moved(a) : 0) ||
      (a.toRank ?? 999) - (b.toRank ?? 999),
  );
  return {
    fromSnapshotId: options.fromSnapshotId,
    toSnapshotId: options.toSnapshotId,
    framework: options.framework,
    changes,
  };
}
