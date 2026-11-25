/**
 * The blocked sales. Rule: a feedback of the last 90 days carries `sales_blocker` (an injection
 * attempt never counts): a prospect (potential ARR and stage), a customer (an extension) or a
 * feedback without organisation (a lost deal). Grouped by item, the largest potential ARR first.
 */
import type { EvidenceFact, PriorityItem } from '../../prioritization.ts';
import { euros } from '../../scoring/format.ts';
import type { Account, Prospect } from '../../workspace.ts';
import { capitalize, type FactContext, type FactDraft, unique } from '../context.ts';
import { count, frenchList, shortName } from '../format.ts';
import { briefLinks } from '../links.ts';

/** Feedbacks given as evidence of the blocked sales of an item. */
const MAX_SALES_FEEDBACKS = 6;

/** The sales an item blocks. */
export interface BlockedSale {
  item: PriorityItem;
  /** Feedbacks with `sales_blocker`, newest first. */
  evidence: EvidenceFact[];
  /** Prospects, the largest potential ARR first. */
  prospects: Prospect[];
  /** Customers whose extension is blocked. */
  accounts: Account[];
  /** Lost deals (feedbacks without organisation). */
  anonymous: number;
  /** Potential ARR of the prospects, in euros. */
  potential: number;
  /** Feedbacks of the window. */
  fresh: EvidenceFact[];
}

/** The items that block sales, in the order of the rule. */
export function blockedSales(ctx: FactContext): BlockedSale[] {
  const { index, inWindow, rank } = ctx;
  return ctx.ranking.items
    .map((item): BlockedSale | null => {
      const evidence = item.facts.evidence.filter(
        (e) =>
          e.inWindow && e.signals.includes('sales_blocker') && !e.signals.includes('injection'),
      );
      if (evidence.length === 0) return null;
      const prospects = unique(
        evidence.map((e) => e.prospectId).filter((id): id is string => id !== null),
      )
        .map((id) => index.prospects.get(id))
        .filter((p): p is Prospect => p !== undefined)
        .sort((a, b) => b.potentialArrEUR - a.potentialArrEUR || a.id.localeCompare(b.id));
      const accounts = unique(
        evidence.map((e) => e.accountId).filter((id): id is string => id !== null),
      )
        .map((id) => index.accounts.get(id))
        .filter((a): a is Account => a !== undefined)
        .sort((a, b) => b.arrEUR - a.arrEUR || a.id.localeCompare(b.id));
      return {
        item,
        evidence,
        prospects,
        accounts,
        anonymous: evidence.filter((e) => e.accountId === null && e.prospectId === null).length,
        potential: prospects.reduce((sum, p) => sum + p.potentialArrEUR, 0),
        fresh: evidence.filter((e) => inWindow.has(e.feedbackId)),
      };
    })
    .filter((s): s is BlockedSale => s !== null)
    .sort(
      (a, b) =>
        b.potential - a.potential ||
        b.accounts.length + b.anonymous - (a.accounts.length + a.anonymous) ||
        (rank(a.item.id) ?? 999) - (rank(b.item.id) ?? 999),
    );
}

/** One fact per item that blocks sales. */
export function salesFacts(ctx: FactContext, sales: readonly BlockedSale[]): FactDraft[] {
  const { index, itemRef, position, shortPosition, planLabel, reference } = ctx;
  return sales.map((sale, i): FactDraft => {
    const { item, prospects, accounts, potential } = sale;
    const isNew = ctx.isNewSince(sale.fresh.map((e) => e.feedbackId));
    const organisations = prospects.length + accounts.length + sale.anonymous;
    const lines = [
      `Item ${itemRef(item)} : ${position(item)}.`,
      `${count(organisations, ['organisation bloquée', 'organisations bloquées'])} par cet item : ${frenchList(
        [
          prospects.length > 0 ? count(prospects.length, ['prospect', 'prospects']) : null,
          accounts.length > 0 ? count(accounts.length, ['client', 'clients']) : null,
          sale.anonymous > 0 ? count(sale.anonymous, ['affaire perdue', 'affaires perdues']) : null,
        ].filter((x): x is string => x !== null),
      )}.`,
    ];
    if (prospects.length > 0)
      lines.push(
        `${count(prospects.length, ['prospect bloqué', 'prospects bloqués'])}, ${euros(potential)} d’ARR potentiel : ${prospects
          .map((p) => `${p.name} (${euros(p.potentialArrEUR)} ; ${p.stage})`)
          .join(' ; ')}.`,
      );
    if (accounts.length > 0)
      lines.push(
        `${count(accounts.length, ['extension bloquée chez un client', 'extensions bloquées chez des clients'])} : ${accounts
          .map(
            (a) =>
              `${a.name} (${planLabel(a.plan)}, ${euros(a.arrEUR)} d’ARR${a.csmNote ? ` ; note du CSM : ${a.csmNote.replace(/\.\s*$/, '')}` : ''})`,
          )
          .join(' ; ')}.`,
      );
    if (sale.anonymous > 0)
      lines.push(
        `${count(sale.anonymous, ['affaire perdue ou sans compte', 'affaires perdues ou sans compte'])}.`,
      );
    const newest = sale.fresh[0] ?? sale.evidence[0];
    const said = newest ? ctx.summaryOf(newest.feedbackId) : null;
    if (newest && said)
      lines.push(`Résumé du dernier retour par l’analyse (IA, ${newest.feedbackId}) : « ${said} »`);
    if (sale.fresh.length > 0) {
      const names = unique(
        sale.fresh.map((e) => {
          const f = index.feedbacks.get(e.feedbackId);
          return f ? ctx.orgLabel(f) : e.orgLabel;
        }),
      );
      lines.push(
        `Nouveau ${reference.window.kind === 'photo' ? 'depuis la photo' : 'cette semaine'} : ${frenchList(names)}.`,
      );
    }
    const who =
      prospects.length > 0
        ? `${count(prospects.length, ['prospect', 'prospects'])}, ${euros(potential)} d’ARR potentiel (${frenchList(prospects.map((p) => p.name))})`
        : `${count(accounts.length, ['extension bloquée', 'extensions bloquées'])} (${frenchList(accounts.map((a) => a.name))})`;
    return {
      id: `ventes:${item.id}`,
      kind: 'ventes',
      title: `Ventes bloquées : ${item.title}`,
      lines,
      evidence: {
        feedbackIds: sale.evidence.map((e) => e.feedbackId).slice(0, MAX_SALES_FEEDBACKS),
        needIds: item.needIds,
        itemIds: [item.id],
      },
      links: [
        briefLinks.item(item.id),
        ...(item.needIds[0] ? [briefLinks.need(item.needIds[0])] : []),
      ],
      salience: i === 0 ? (isNew ? 93 : 85) : isNew ? 66 : 40 - i,
      wantsRequired: i === 0,
      isNew,
      template: {
        title: `Ventes bloquées : ${shortName(item.title)}`,
        text: `${capitalize(who)}. ${capitalize(shortPosition(item) || 'pas encore classé')}.`,
        decision:
          item.moscow.category !== 'must'
            ? {
                question: `Engager « ${shortName(item.title)} » dans ce cycle ?`,
                stakes:
                  prospects.length > 0
                    ? `${euros(potential)} d’ARR potentiel bloqué chez ${count(prospects.length, ['prospect', 'prospects'])}.`
                    : `${count(accounts.length, ['extension bloquée', 'extensions bloquées'])} : ${frenchList(accounts.map((a) => a.name))}.`,
                linkId: briefLinks.item(item.id).id,
              }
            : null,
      },
    };
  });
}
