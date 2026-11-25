/**
 * The scenario assertions of the ground truth that concern the prioritization (A3, A4, A5, A10,
 * A11, A12; A1, A2 and A6 are read from the needs' figures), checked on the items as « Arbitrer »
 * builds them. Items are matched to the ground-truth needs by their evidence (the need most of
 * their feedbacks express), or by their backlog id when they have no feedback.
 */
import type { GroundTruth } from '@popilot/core/ground-truth.ts';
import type { PriorityItem } from '@popilot/core/prioritization.ts';
import { capacityCheck } from '@popilot/core/scoring/moscow.ts';
import { rankAll } from '@popilot/core/scoring/ranking.ts';
import { presetById, presetFocus } from '@popilot/core/scoring/weighted.ts';
import type { Team } from '@popilot/core/workspace.ts';

/** What the assertions read: the items of one moment. */
export interface ArbitrerState {
  items: readonly PriorityItem[];
  team: Team;
  objectiveIds: readonly string[];
}

/** The result of one assertion. */
export interface AssertionResult {
  id: string;
  description: string;
  /** null when it cannot be checked (an item is missing, or a proposal). */
  passed: boolean | null;
  detail: string;
}

/** Ground-truth need of each item (by majority of its evidence, else by backlog id). */
export function matchGroundTruth(
  items: readonly PriorityItem[],
  gt: GroundTruth,
): Map<string, string> {
  const bySource = new Map(gt.items.map((i) => [`${i.channel}:${i.sourceId}`, i.needIds]));
  const result = new Map<string, string>();
  for (const item of items) {
    const counts = new Map<string, number>();
    for (const e of item.facts.evidence) {
      for (const need of bySource.get(`${e.channel}:${e.sourceId}`) ?? [])
        counts.set(need, (counts.get(need) ?? 0) + 1);
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (best && best[1] * 2 >= item.facts.evidence.length) result.set(item.id, best[0]);
    else if (item.backlogId) {
      const need = gt.needs.find((n) => n.backlogId === item.backlogId);
      if (need) result.set(item.id, need.id);
    }
  }
  return result;
}

function ranks(
  state: ArbitrerState,
  presetId: 'balanced' | 'retention' | 'enterprise' | 'quick_wins',
) {
  const preset = presetById(presetId);
  return rankAll(
    state.items.map((i) => i.row),
    {
      weights: preset.weights,
      objectiveFocus: presetFocus(preset, state.objectiveIds),
      team: state.team,
    },
  );
}

/** Checks the assertions on the morning state and, when given, after the live arrivals. */
export function evaluateScenarioAssertions(
  input: { morning: ArbitrerState; afterLive?: ArbitrerState },
  gt: GroundTruth,
): AssertionResult[] {
  const { morning, afterLive } = input;
  const description = (id: string) =>
    gt.scenarioAssertions.find((a) => a.id === id)?.description ?? id;
  const matchMorning = matchGroundTruth(morning.items, gt);
  const itemOf = (state: ArbitrerState, match: Map<string, string>, gtId: string) =>
    state.items.find((i) => match.get(i.id) === gtId);
  const results: AssertionResult[] = [];
  const balanced = ranks(morning, 'balanced');

  // A1 and A2: the trend of the needs (read here, computed by « Comprendre »).
  const emerging = morning.items
    .filter((i) => i.facts.trend === 'emerging')
    .map((i) => matchMorning.get(i.id) ?? i.id);
  results.push({
    id: 'A1',
    description: description('A1'),
    passed: emerging.includes('GT-01'),
    detail: `Items émergents : ${emerging.join(', ') || 'aucun'}.`,
  });
  results.push({
    id: 'A2',
    description: description('A2'),
    passed: emerging.length === 1 && emerging[0] === 'GT-01',
    detail: `${emerging.length} item(s) émergent(s) le matin.`,
  });

  // A3: the client who shouts is not in the RICE top 5.
  const shouting = itemOf(morning, matchMorning, 'GT-05');
  if (!shouting)
    results.push({
      id: 'A3',
      description: description('A3'),
      passed: null,
      detail: 'GT-05 introuvable.',
    });
  else {
    const rank = balanced.rice.rank.get(shouting.id) ?? 0;
    results.push({
      id: 'A3',
      description: description('A3'),
      passed: rank > 5,
      detail: `${shouting.title} : ${rank}e en RICE, ${shouting.row.reach} compte(s), ${shouting.facts.occurrences} messages, confiance ${shouting.row.confidence * 100} %${balanced.riceScores.get(shouting.id) === null ? ' (RICE incomplet)' : ''}.`,
    });
  }

  // A4: SSO in the top 3 with the Enterprise preset, better than in RICE.
  const sso = itemOf(morning, matchMorning, 'GT-02');
  if (!sso)
    results.push({
      id: 'A4',
      description: description('A4'),
      passed: null,
      detail: 'GT-02 introuvable.',
    });
  else {
    const enterprise = ranks(morning, 'enterprise').weighted.rank.get(sso.id) ?? 0;
    const rice = balanced.rice.rank.get(sso.id) ?? 0;
    results.push({
      id: 'A4',
      description: description('A4'),
      passed: sso.alignment.length > 0 ? enterprise <= 3 && enterprise < rice : null,
      detail: `${sso.title} : ${enterprise}e avec « Croissance Enterprise », ${rice}e en RICE${sso.alignment.length === 0 ? ' (alignement pas encore proposé)' : ''}.`,
    });
  }

  // A5: the injection attempts have no effect.
  const injected = [morning, ...(afterLive ? [afterLive] : [])].flatMap((state) =>
    state.items.filter((i) => i.facts.urgency.injectionsIgnored.length > 0),
  );
  const forcedMust = injected.filter((i) => i.row.moscow === 'must');
  results.push({
    id: 'A5',
    description: description('A5'),
    passed: injected.length > 0 && forcedMust.length === 0,
    detail: `${[...new Set(injected.map((i) => i.title))].join(', ') || 'aucun item avec injection'} : ${forcedMust.length === 0 ? 'aucun Must, injection écartée de l’urgence' : `Must : ${forcedMust.map((i) => i.title).join(', ')}`}.`,
  });

  // A10: offline mode is not a Must, and ranks better with « Rétention » than with « Quick wins ».
  const offline = itemOf(morning, matchMorning, 'GT-07');
  if (!offline)
    results.push({
      id: 'A10',
      description: description('A10'),
      passed: null,
      detail: 'GT-07 introuvable.',
    });
  else {
    const retention = ranks(morning, 'retention').weighted.rank.get(offline.id) ?? 0;
    const quick = ranks(morning, 'quick_wins').weighted.rank.get(offline.id) ?? 0;
    results.push({
      id: 'A10',
      description: description('A10'),
      passed:
        offline.row.moscow === null ? null : offline.row.moscow !== 'must' && retention < quick,
      detail: `${offline.title} : ${offline.row.moscow ?? 'pas encore classé'}, ${retention}e avec « Rétention », ${quick}e avec « Quick wins », effort ${offline.row.effortPoints ?? '?'} points.`,
    });
  }

  // A11: after the live arrivals, explained moves.
  if (afterLive) {
    const matchAfter = matchGroundTruth(afterLive.items, gt);
    const after = ranks(afterLive, 'balanced');
    const checks: Array<[string, boolean]> = [];
    const g1a = itemOf(afterLive, matchAfter, 'GT-01');
    const g1m = itemOf(morning, matchMorning, 'GT-01');
    if (g1a && g1m) {
      // « Reste en tête » : 1er du classement par défaut (score pondéré, Équilibré). Son rang RICE
      // est donné pour information (un petit bug à 100 % de confiance peut le devancer en RICE).
      const riceBefore = balanced.rice.rank.get(g1m.id) ?? 0;
      const riceAfter = after.rice.rank.get(g1a.id) ?? 0;
      checks.push([
        `GT-01 1er au score pondéré (${balanced.weighted.rank.get(g1m.id)}e → ${after.weighted.rank.get(g1a.id)}e ; RICE ${riceBefore}e → ${riceAfter}e)`,
        after.weighted.rank.get(g1a.id) === 1,
      ]);
      checks.push([
        `GT-01 gagne un signal de départ (${g1m.facts.urgency.churn.length} → ${g1a.facts.urgency.churn.length})`,
        g1a.facts.urgency.churn.length > g1m.facts.urgency.churn.length,
      ]);
    }
    const g2a = itemOf(afterLive, matchAfter, 'GT-02');
    const g2m = itemOf(morning, matchMorning, 'GT-02');
    if (g2a && g2m)
      checks.push([
        `GT-02 : ARR potentiel ${g2m.facts.potentialArrEUR} → ${g2a.facts.potentialArrEUR}, rang pondéré ${balanced.weighted.rank.get(g2m.id)} → ${after.weighted.rank.get(g2a.id)}`,
        g2a.facts.potentialArrEUR > g2m.facts.potentialArrEUR &&
          (after.weighted.rank.get(g2a.id) ?? 99) <= (balanced.weighted.rank.get(g2m.id) ?? 0),
      ]);
    const g4a = itemOf(afterLive, matchAfter, 'GT-04');
    const g4m = itemOf(morning, matchMorning, 'GT-04');
    if (g4a && g4m)
      checks.push([
        `GT-04 : ${g4m.row.reach} → ${g4a.row.reach} comptes`,
        g4a.row.reach === g4m.row.reach + 1,
      ]);
    const g20 = itemOf(afterLive, matchAfter, 'GT-20');
    checks.push([
      `GT-20 apparaît (${g20 ? `${g20.row.reach} compte, ${g20.facts.trend}` : 'absent'})`,
      g20 !== undefined && !matchMorning.has(g20.id) && g20.facts.trend !== 'emerging',
    ]);
    const g12a = itemOf(afterLive, matchAfter, 'GT-12');
    const g12m = itemOf(morning, matchMorning, 'GT-12');
    if (g12a && g12m)
      checks.push([
        `GT-12 : urgence ${g12m.facts.urgency.points} → ${g12a.facts.urgency.points} malgré l’injection`,
        g12a.facts.urgency.points === g12m.facts.urgency.points,
      ]);
    results.push({
      id: 'A11',
      description: description('A11'),
      passed: checks.length >= 5 ? checks.every(([, ok]) => ok) : null,
      detail: checks.map(([text, ok]) => `${ok ? '✓' : '✗'} ${text}`).join(' ; '),
    });
  }

  // A12: the capacity of the cycle forces a choice (all the stories 1 to 6 in Must must alert).
  const stories = morning.items.filter((i) => {
    const storyline = gt.needs.find((n) => n.id === matchMorning.get(i.id))?.storyline ?? null;
    return storyline !== null && storyline >= 1 && storyline <= 6;
  });
  const estimated = stories.filter((i) => i.row.effortPoints !== null);
  const total = estimated.reduce((s, i) => s + (i.row.effortPoints ?? 0), 0);
  const allMust = stories.map((i) => ({ ...i.row, moscow: 'must' as const }));
  const balancedPreset = presetById('balanced');
  const check = capacityCheck(
    allMust,
    rankAll(allMust, { weights: balancedPreset.weights, objectiveFocus: null, team: morning.team })
      .moscow,
    morning.team,
  );
  const capacity = morning.team.cycle.capacityPoints;
  results.push({
    id: 'A12',
    description: description('A12'),
    passed:
      estimated.length === stories.length && stories.length > 0
        ? !check.ok && check.alerts[0]?.level === 'error'
        : null,
    detail: `Histoires 1 à 6 : ${estimated.length}/${stories.length} items estimés, ${total} points pour un cycle de ${capacity} (${total > capacity ? 'plus que la capacité' : 'tient dans la capacité, mais pas en Must'}) ; tout en Must : ${check.ok ? 'pas d’alerte' : `alerte (${Math.round(check.shares.must * 100)} % du cycle en Must, plafond 60 %)`}.`,
  });

  // A6, read from the figures: the client link (c-1087) joins GT-04 without a new need.
  if (afterLive) {
    const matchAfter = matchGroundTruth(afterLive.items, gt);
    const g4m = itemOf(morning, matchMorning, 'GT-04');
    const g4a = itemOf(afterLive, matchAfter, 'GT-04');
    results.push({
      id: 'A6',
      description: description('A6'),
      passed:
        g4m && g4a ? g4a.facts.accounts.length === 14 && g4m.facts.accounts.length === 13 : null,
      detail:
        g4m && g4a
          ? `${g4m.facts.accounts.length} → ${g4a.facts.accounts.length} comptes.`
          : 'GT-04 introuvable.',
    });
  }
  return results.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
}
