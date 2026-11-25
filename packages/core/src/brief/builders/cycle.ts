/**
 * The cycle: the top of the ranking (weighted score with the PO's weights, the first in RICE,
 * the MoSCoW categories) and the capacity check of DSDM (Must ≤ 60 %, Must + Should ≤ 80 % of the
 * cycle). When the Must pass their ceiling, the brief lays out the arbitration (every Must, what
 * taking it out would cost, the weights under which it is the last one), not one candidate: the
 * lowest ranked Must depends on the weights of the moment (`src/core/scoring/arbitrage.ts`).
 */
import type { PriorityItem } from '../../prioritization.ts';
import { type MustArbitrage, type MustOption, mustArbitrage } from '../../scoring/arbitrage.ts';
import { dec1, euros, ordinal, percent } from '../../scoring/format.ts';
import { categoryCounts } from '../../scoring/moscow.ts';
import { capitalize, type FactContext, type FactDraft } from '../context.ts';
import { count, frenchList, MOSCOW_WORDS, shortName } from '../format.ts';
import { briefLinks } from '../links.ts';
import type { FactTemplate } from '../schema.ts';

/** The arbitration of the Must of a brief, or null when they fit (same weights as the brief). */
export function briefArbitrage(ctx: FactContext): MustArbitrage | null {
  const { ranking } = ctx;
  return mustArbitrage(
    ranking.items,
    {
      weights: ranking.settings.weights,
      objectiveFocus: ranking.settings.objectiveFocus,
      team: ctx.input.workspace.team,
    },
    ctx.input.workspace.objectives.map((o) => o.id),
  );
}

/** What taking one Must out of the cycle costs, in one line of the facts. */
function optionLine(option: MustOption, item: PriorityItem | undefined, ctx: FactContext): string {
  const ref = item ? ctx.itemRef(item) : `« ${option.title} »`;
  const parts = [
    count(option.points, ['point libéré', 'points libérés']),
    `${count(option.accounts, ['compte client', 'comptes clients'])} et ${euros(option.arrEUR)} d’ARR concerné`,
  ];
  if (option.potentialArrEUR > 0)
    parts.push(
      `${euros(option.potentialArrEUR)} d’ARR potentiel chez ${count(option.prospects, ['prospect', 'prospects'])}`,
    );
  if (option.churn.length > 0)
    parts.push(
      `${frenchList(option.churn)} ${option.churn.length > 1 ? 'menacent' : 'menace'} de partir`,
    );
  if (option.objective) parts.push(`objectif ${option.objective.id} (${option.objective.score}/3)`);
  parts.push(
    `${ordinal(option.rank)} avec les poids actuels${option.lastUnder.length > 0 ? `, dernier Must avec les poids ${frenchList(option.lastUnder.map((l) => `« ${l} »`))}` : ''}`,
  );
  return `Sortir ${ref} : ${parts.join(' ; ')}.`;
}

/** The lines of the arbitration (they replace the single candidate of the capacity check). */
function arbitrageLines(arbitrage: MustArbitrage, ctx: FactContext): string[] {
  const alone = arbitrage.options.length > 0 && arbitrage.options.every((o) => o.enough);
  return [
    `Must : ${dec1(arbitrage.mustPoints)} points pour un plafond DSDM de ${dec1(arbitrage.ceiling)} points (60 % du cycle). ${
      alone
        ? `Sortir un seul des ${count(arbitrage.options.length, ['Must', 'Must'])} suffit`
        : `Il faut sortir au moins ${dec1(arbitrage.overflow)} points de Must`
    } : le choix dépend de ce que chacun coûte, et le Must le moins bien classé dépend des poids. Le PO tranche.`,
    ...arbitrage.options.map((o) => optionLine(o, ctx.ranking.byId.get(o.itemId), ctx)),
  ];
}

/** The stakes of the template's decision (the screen lists each Must and its cost below it). */
function arbitrageStakes(arbitrage: MustArbitrage): string {
  const alone = arbitrage.options.every((o) => o.enough);
  return `Must : ${dec1(arbitrage.mustPoints)} points pour un plafond de ${dec1(arbitrage.ceiling)}${
    alone ? ` ; sortir un seul des ${count(arbitrage.options.length, ['Must', 'Must'])} suffit` : ''
  }. Le moins bien classé change avec les poids.`;
}

/** The top of the ranking. */
export function rankingFacts(ctx: FactContext): FactDraft[] {
  const { ranking, itemRef, rankingName } = ctx;
  const top = ranking.rankings.weighted.order
    .slice(0, 5)
    .map((id) => ranking.byId.get(id))
    .filter((x): x is PriorityItem => x !== undefined);
  if (top.length === 0) return [];
  const riceFirst = ranking.byId.get(ranking.rankings.rice.order[0] ?? '');
  const categories = categoryCounts(ranking.items.map((i) => i.row));
  const podium = `${top
    .slice(0, 3)
    .map((item, i) => `${ordinal(i + 1)} « ${shortName(item.title)} »`)
    .join(' ; ')}.`;
  return [
    {
      id: 'priorites',
      kind: 'priorites',
      title: 'Le haut du classement',
      lines: [
        `${capitalize(rankingName)} : ${top
          .map(
            (item, i) =>
              `${ordinal(i + 1)} ${itemRef(item)}${item.moscow.category ? `, ${MOSCOW_WORDS[item.moscow.category]}` : ''}`,
          )
          .join(' ; ')}.`,
        `${count(ranking.items.length, ['item classé', 'items classés'])} ; MoSCoW : ${categories || 'aucune catégorie proposée'}.`,
        ...(riceFirst ? [`En RICE, le 1er est ${itemRef(riceFirst)}.`] : []),
      ],
      evidence: { itemIds: top.map((x) => x.id) },
      links: [briefLinks.ranking(), ...top.slice(0, 3).map((x) => briefLinks.item(x.id))],
      salience: 20,
      template: {
        title: 'Le haut du classement',
        text: podium,
        decision: {
          question: 'Confirmer le haut du classement pour le cycle ?',
          stakes: podium,
          linkId: briefLinks.ranking().id,
        },
      },
    },
  ];
}

/** The capacity check of the cycle. */
export function capacityFacts(ctx: FactContext): FactDraft[] {
  const { ranking } = ctx;
  if (ranking.items.length === 0) return [];
  const cap = ranking.capacity;
  const team = ctx.input.workspace.team;
  if (!ranking.items.some((i) => i.row.moscow !== null)) {
    const text = `Aucune catégorie MoSCoW proposée pour l’instant : le contrôle de capacité du cycle (${count(cap.capacityPoints, ['point', 'points'])}) attend le score des items (« Tout scorer » dans Priorisation).`;
    return [
      {
        id: 'capacite',
        kind: 'capacite',
        title: 'Capacité du cycle : pas encore contrôlée',
        lines: [text],
        evidence: {},
        links: [briefLinks.capacity()],
        salience: 25,
        template: { title: 'Capacité du cycle : pas encore contrôlée', text, decision: null },
      },
    ];
  }
  const errors = cap.alerts.filter((a) => a.level === 'error');
  const warnings = cap.alerts.filter((a) => a.level === 'warning');
  const mustShould = cap.points.must + cap.points.should;
  const planned = mustShould + cap.points.could;
  const mustOver = cap.points.must > cap.ceilings.must;
  const capacity = dec1(cap.capacityPoints);
  const outside = cap.slots.filter((s) => s.fits === false && s.category !== 'could');
  const arbitrage = mustOver ? briefArbitrage(ctx) : null;
  let decision: FactTemplate['decision'] = null;
  if (arbitrage && arbitrage.options.length > 0)
    decision = {
      question: `Quel Must sortir du cycle pour tenir le plafond de ${dec1(arbitrage.ceiling)} points ?`,
      stakes: arbitrageStakes(arbitrage),
      linkId: briefLinks.capacity().id,
    };
  else if (mustShould > cap.capacityPoints)
    decision = {
      question: 'Que sortir du cycle pour qu’il tienne ?',
      stakes: `Must + Should : ${dec1(mustShould)} points pour un cycle de ${capacity}.`,
      linkId: briefLinks.capacity().id,
    };
  else if (errors.length > 0 || warnings.length > 0)
    decision = {
      question: 'Garder une marge de Could dans le cycle ?',
      stakes: `Must + Should : ${dec1(mustShould)} points, plafond de 80 % : ${dec1(cap.ceilings.mustShould)} points.`,
      linkId: briefLinks.capacity().id,
    };
  const title =
    errors.length > 0
      ? 'Le cycle déborde'
      : warnings.length > 0
        ? 'Capacité du cycle : peu de marge'
        : 'Capacité du cycle : tenue';
  return [
    {
      id: 'capacite',
      kind: 'capacite',
      title,
      lines: [
        `Cycle « ${team.cycle.label} » : ${count(cap.capacityPoints, ['point', 'points'])} de capacité.`,
        `Must : ${dec1(cap.points.must)} points (${percent(cap.shares.must)} du cycle, plafond DSDM de 60 % : ${dec1(cap.ceilings.must)} points) ; Must + Should : ${dec1(mustShould)} points (${percent(cap.shares.mustShould)}, plafond de 80 % : ${dec1(cap.ceilings.mustShould)} points)${planned > mustShould ? ` ; avec les Could : ${dec1(planned)} points (${percent(cap.shares.planned)})` : ''}.`,
        `Items par catégorie : ${categoryCounts(ranking.items.map((i) => i.row)) || 'aucun'}.`,
        ...(outside.length > 0
          ? [
              `${count(outside.length, ['item Must ou Should ne tient', 'items Must ou Should ne tiennent'])} pas dans la capacité, en suivant le classement.`,
            ]
          : []),
        // With an arbitration, its lines replace the single candidate of the Must alert.
        ...(arbitrage && arbitrage.options.length > 0 ? arbitrageLines(arbitrage, ctx) : []),
        ...[...errors, ...warnings]
          .filter(
            (a) => !(arbitrage && arbitrage.options.length > 0 && a.text.startsWith('Must :')),
          )
          .map((a) => a.text),
      ],
      evidence: {
        itemIds: [
          ...ranking.items.filter((i) => i.row.moscow === 'must').map((i) => i.id),
          ...(cap.demotion?.itemIds ?? []),
        ],
      },
      links: [briefLinks.capacity()],
      salience: errors.length > 0 ? 90 : warnings.length > 0 ? 50 : 15,
      wantsRequired: errors.length > 0,
      template: {
        title,
        text: `Must + Should : ${dec1(mustShould)} points pour un cycle de ${capacity} (plafond de 80 % : ${dec1(cap.ceilings.mustShould)} points).${mustOver ? ` Must : ${dec1(cap.points.must)} points pour un plafond de ${dec1(cap.ceilings.must)}.` : ''}`,
        decision,
      },
    },
  ];
}
