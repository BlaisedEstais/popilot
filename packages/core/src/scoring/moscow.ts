/**
 * The MoSCoW capacity check of the cycle (DSDM): Must ≤ 60 % of the effort of the cycle, about
 * 20 % kept in Could as a contingency (hence Must + Should ≤ 80 %). The check works on the
 * estimated effort, not on the number of items. When the Must pass the ceiling, it proposes
 * which Must to move to Should: the ones ranked lowest, until the Must fit (the PO decides).
 */
import { MOSCOW, MOSCOW_LIMITS, type Moscow, type ScoringRow } from '../prioritization.ts';
import type { Team } from '../workspace.ts';
import { dec1, MOSCOW_LABEL, percent, plural } from './format.ts';
import type { Ranking } from './ranking.ts';

/** An alert of the capacity check. */
export interface CapacityAlert {
  level: 'error' | 'warning' | 'info';
  text: string;
}

/** One item placed in the cycle, in the order Must, Should, Could (MoSCoW ranking). */
export interface CapacitySlot {
  itemId: string;
  title: string;
  category: Moscow;
  points: number | null;
  /** Points used before it, and after it. */
  start: number;
  end: number;
  /** True when it fits in the capacity, null when its effort is unknown. */
  fits: boolean | null;
}

/** The result of the check. */
export interface CapacityCheck {
  capacityPoints: number;
  /** Estimated points per category. */
  points: Record<Moscow, number>;
  /** Items without an estimate, per category. */
  unestimated: Record<Moscow, string[]>;
  /** Items without a category yet. */
  unclassified: string[];
  /** Shares of the capacity. */
  shares: { must: number; mustShould: number; planned: number };
  /** The DSDM ceilings, in points. */
  ceilings: { must: number; mustShould: number };
  /** True when Must ≤ 60 % and Must + Should ≤ 80 %. */
  ok: boolean;
  alerts: CapacityAlert[];
  /** Must to move to Should to come back under 60 %, the lowest ranked first; null if not needed. */
  demotion: { itemIds: string[]; titles: string[]; mustPointsAfter: number } | null;
  /** The cycle filled in order. */
  slots: CapacitySlot[];
}

/** Checks the MoSCoW categories against the capacity of the cycle. */
export function capacityCheck(
  rows: readonly ScoringRow[],
  moscowRanking: Ranking,
  team: Team,
): CapacityCheck {
  const capacity = team.cycle.capacityPoints;
  const byId = new Map(rows.map((r) => [r.itemId, r]));
  const ordered = moscowRanking.order
    .map((id) => byId.get(id))
    .filter((r): r is ScoringRow => r !== undefined);
  const points = { must: 0, should: 0, could: 0, wont: 0 } as Record<Moscow, number>;
  const unestimated = { must: [], should: [], could: [], wont: [] } as Record<Moscow, string[]>;
  const unclassified: string[] = [];
  for (const row of ordered) {
    if (row.moscow === null) {
      unclassified.push(row.itemId);
      continue;
    }
    if (row.effortPoints === null) unestimated[row.moscow].push(row.itemId);
    else points[row.moscow] += row.effortPoints;
  }
  const ceilings = {
    must: capacity * MOSCOW_LIMITS.must,
    mustShould: capacity * MOSCOW_LIMITS.mustShould,
  };
  const mustShould = points.must + points.should;
  const planned = mustShould + points.could;
  const shares = {
    must: points.must / capacity,
    mustShould: mustShould / capacity,
    planned: planned / capacity,
  };
  const slots: CapacitySlot[] = [];
  let used = 0;
  for (const row of ordered) {
    if (row.moscow === null || row.moscow === 'wont') continue;
    const start = used;
    if (row.effortPoints !== null) used += row.effortPoints;
    slots.push({
      itemId: row.itemId,
      title: row.title,
      category: row.moscow,
      points: row.effortPoints,
      start,
      end: used,
      fits: row.effortPoints === null ? null : used <= capacity,
    });
  }
  const alerts: CapacityAlert[] = [];
  let demotion: CapacityCheck['demotion'] = null;
  if (points.must > ceilings.must) {
    const musts = ordered.filter((r) => r.moscow === 'must' && r.effortPoints !== null).reverse();
    const moved: ScoringRow[] = [];
    let left = points.must;
    for (const row of musts) {
      if (left <= ceilings.must) break;
      moved.push(row);
      left -= row.effortPoints ?? 0;
    }
    demotion = {
      itemIds: moved.map((r) => r.itemId),
      titles: moved.map((r) => r.title),
      mustPointsAfter: left,
    };
    alerts.push({
      level: 'error',
      text: `Must : ${plural(points.must, 'point')}, soit ${percent(shares.must)} du cycle de ${plural(capacity, 'point')}. DSDM plafonne les Must à 60 % (${dec1(ceilings.must)} points) : au-delà, le risque de ne pas tous les livrer augmente. Pour revenir sous le plafond, repasser en Should ${moved.length > 1 ? 'les Must les moins bien classés' : 'le Must le moins bien classé'} selon les poids actuels : ${moved.map((r) => `« ${r.title} »`).join(', ')} (il resterait ${plural(left, 'point')} de Must). Le PO tranche.`,
    });
  }
  if (mustShould > capacity) {
    alerts.push({
      level: 'error',
      text: `Must + Should : ${plural(mustShould, 'point')} pour un cycle de ${plural(capacity, 'point')} : même sans aucun Could, le cycle déborde de ${plural(mustShould - capacity, 'point')}. Ne tiennent pas, en suivant le classement : ${slots
        .filter((x) => x.fits === false && x.category !== 'could')
        .map((x) => `« ${x.title} »`)
        .join(', ')} ; à repasser en Could ou en Won’t pour ce cycle, ou à découper.`,
    });
  } else if (mustShould > ceilings.mustShould) {
    alerts.push({
      level: 'warning',
      text: `Must + Should : ${plural(mustShould, 'point')}, soit ${percent(shares.mustShould)} du cycle : il reste moins de 20 % pour les Could, la marge que DSDM conseille de garder pour absorber les imprévus.`,
    });
  }
  if (planned > capacity && mustShould <= capacity) {
    alerts.push({
      level: 'info',
      text: `Avec les Could, le cycle est demandé à ${percent(shares.planned)} : les Could les moins bien classés ne tiendront pas, c’est leur rôle (ils sont les premiers sacrifiés).`,
    });
  }
  const missing = [...unestimated.must, ...unestimated.should];
  if (missing.length > 0) {
    alerts.push({
      level: 'warning',
      text: `${plural(missing.length, 'item Must ou Should', 'items Must ou Should')} sans estimation ${missing.length > 1 ? 'ne sont' : 'n’est'} pas compté${missing.length > 1 ? 's' : ''} : ${missing.map((id) => `« ${byId.get(id)?.title ?? id} »`).join(', ')}.`,
    });
  }
  if (alerts.length === 0 && planned > 0) {
    alerts.push({
      level: 'info',
      text: `Must ${percent(shares.must)}, Must + Should ${percent(shares.mustShould)} du cycle : les plafonds de DSDM sont respectés.`,
    });
  }
  return {
    capacityPoints: capacity,
    points,
    unestimated,
    unclassified,
    shares,
    ceilings,
    ok: points.must <= ceilings.must && mustShould <= ceilings.mustShould,
    alerts,
    demotion,
    slots,
  };
}

/** « 3 Must, 2 Should ». */
export function categoryCounts(rows: readonly ScoringRow[]): string {
  return MOSCOW.map((m) => ({ m, n: rows.filter((r) => r.moscow === m).length }))
    .filter((x) => x.n > 0)
    .map((x) => `${x.n} ${MOSCOW_LABEL[x.m]}`)
    .join(', ');
}
