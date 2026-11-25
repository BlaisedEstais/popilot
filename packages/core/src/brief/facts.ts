/**
 * The facts of the brief, computed by code from the state (one builder per kind, in
 * `builders/`): new feedbacks of the window, moves of the ranking since the reference photo,
 * emerging needs, accounts at risk, blocked sales, the top of the ranking, the capacity of the
 * cycle, stories to validate, proposals to score again, merges to decide, feedbacks to analyze,
 * injection attempts, and the cost of the day. Every figure of a fact is written by code, in
 * French, from the data; the model only quotes them.
 *
 * The brief must cite (`required`) the emerging needs (2 at most), the first account at risk, the
 * first blocked sales, a capacity overflow, and what arrived since the photo: 5 facts at most,
 * the heaviest first. Facts are ordered by weight (`salience`, written in each builder).
 */
import type { Feedback } from '../feedback.ts';
import { unmaskText } from '../feedback.ts';
import type { MustArbitrage } from '../scoring/arbitrage.ts';
import { euros, percent } from '../scoring/format.ts';
import { changedCount, type DecisionHighlight, decisionHighlights } from '../scoring/highlights.ts';
import type { Prospect } from '../workspace.ts';
import { feedbackFacts, moveFacts } from './builders/changes.ts';
import { briefArbitrage, capacityFacts, rankingFacts } from './builders/cycle.ts';
import { emergingFacts } from './builders/emerging.ts';
import {
  analysisFacts,
  costFacts,
  costToday,
  injectionFacts,
  mergeFacts,
  proposalFacts,
  storyFacts,
} from './builders/follow-up.ts';
import { accountRisks, riskFacts } from './builders/risks.ts';
import { blockedSales, salesFacts } from './builders/sales.ts';
import { type BriefInput, type FactContext, factContext, toFact, unique } from './context.ts';
import { count } from './format.ts';
import { briefLinks } from './links.ts';
import type { RankingContext } from './ranking.ts';
import type { BriefReference } from './reference.ts';
import type { BriefCost, BriefEvidenceCard, BriefFact, BriefSummaryChip } from './schema.ts';

export type { BriefInput, MergeProposalLike } from './context.ts';

/** Facts the brief must cite, at most. */
export const MAX_REQUIRED_FACTS = 5;

/** The facts and what the page shows around them. */
export interface BriefComputation {
  facts: BriefFact[];
  reference: BriefReference;
  ranking: RankingContext;
  /** Feedbacks cited by the facts, for the evidence chips. */
  evidence: BriefEvidenceCard[];
  /** Names of the needs, items and stories cited. */
  names: Record<string, string>;
  summary: BriefSummaryChip[];
  costToday: BriefCost;
  /** Preset of the weights (« Équilibré »), or null for custom weights. */
  weightsLabel: string | null;
  /** True when no feedback is analyzed yet: there is nothing to brief. */
  empty: boolean;
  /** What changes a decision since the reference photo (shown first, never sent to the model). */
  highlights: DecisionHighlight[];
  /** The arbitration of the Must when they pass their ceiling, or null (shown with the decision). */
  arbitrage: MustArbitrage | null;
}

/** Computes the facts of the brief and what the page shows around them. Pure. */
export function computeBrief(input: BriefInput): BriefComputation {
  const ctx = factContext(input);
  const risks = accountRisks(ctx);
  const sales = blockedSales(ctx);
  const cost = costToday(ctx);
  const facts = [
    ...feedbackFacts(ctx),
    ...moveFacts(ctx),
    ...emergingFacts(ctx),
    ...riskFacts(ctx, risks),
    ...salesFacts(ctx, sales),
    ...rankingFacts(ctx),
    ...capacityFacts(ctx),
    ...storyFacts(ctx),
    ...proposalFacts(ctx),
    ...mergeFacts(ctx),
    ...analysisFacts(ctx),
    ...injectionFacts(ctx),
    ...costFacts(cost),
  ]
    .map(toFact)
    .sort((a, b) => b.salience - a.salience || a.id.localeCompare(b.id));
  let required = 0;
  for (const fact of facts) {
    if (!fact.required) continue;
    if (required >= MAX_REQUIRED_FACTS) fact.required = false;
    else required += 1;
  }

  const summary: BriefSummaryChip[] = [];
  const window = ctx.reference.window;
  if (input.feedbacks.length > 0)
    summary.push({
      label: `${count(window.feedbackIds.length, ['retour', 'retours'])} ${window.kind === 'photo' ? 'depuis la photo' : 'en 7 jours'}`,
      href: briefLinks.feedbacks().href,
      tone: 'neutral',
    });
  const emerging = facts.filter((f) => f.kind === 'emergent');
  if (emerging.length > 0)
    summary.push({
      label: count(emerging.length, ['tendance émergente', 'tendances émergentes']),
      href: emerging[0]?.links[0]?.href ?? null,
      tone: 'alert',
    });
  const riskFact = facts.find((f) => f.kind === 'risque');
  if (risks.length > 0)
    summary.push({
      label: count(risks.length, ['compte à risque', 'comptes à risque']),
      href: riskFact?.links[0]?.href ?? null,
      tone: 'warning',
    });
  const blocked = unique(sales.flatMap((s) => s.prospects.map((p) => p.id)))
    .map((id) => ctx.index.prospects.get(id))
    .filter((p): p is Prospect => p !== undefined);
  if (blocked.length > 0)
    summary.push({
      label: `${euros(blocked.reduce((sum, p) => sum + p.potentialArrEUR, 0))} de ventes bloquées`,
      href: facts.find((f) => f.kind === 'ventes')?.links[0]?.href ?? null,
      tone: 'warning',
    });
  if (ctx.ranking.items.some((i) => i.row.moscow !== null))
    summary.push({
      label: `Cycle demandé à ${percent(ctx.ranking.capacity.shares.mustShould)} en Must et Should`,
      href: briefLinks.capacity().href,
      tone: ctx.ranking.capacity.ok ? 'neutral' : 'alert',
    });
  // The items whose own inputs changed (a reclassement without any change is not counted), as
  // the tile of « Priorisation » counts them.
  const changed = changedCount(ctx.reference.moves);
  if (ctx.reference.baseline && changed > 0)
    summary.push({
      label: `${count(changed, ['item changé', 'items changés'])} depuis la photo`,
      href: briefLinks.moves().href,
      tone: 'neutral',
    });

  return {
    facts,
    reference: ctx.reference,
    ranking: ctx.ranking,
    evidence: evidenceCards(ctx, facts),
    names: namesOf(ctx, facts),
    summary,
    costToday: cost,
    weightsLabel: ctx.weightsLabel,
    empty: input.analyses.length === 0,
    highlights: ctx.reference.baseline
      ? decisionHighlights({
          before: ctx.reference.baseline.rows,
          items: ctx.ranking.items,
          settings: {
            weights: ctx.ranking.settings.weights,
            objectiveFocus: ctx.ranking.settings.objectiveFocus,
            team: input.workspace.team,
          },
          demoToday: input.workspace.demoToday,
        })
      : [],
    arbitrage: briefArbitrage(ctx),
  };
}

/** The feedbacks cited by the facts, with a quote in the customer's words (exact substring). */
function evidenceCards(ctx: FactContext, facts: readonly BriefFact[]): BriefEvidenceCard[] {
  return unique(facts.flatMap((f) => f.evidence.feedbackIds))
    .map((id) => ctx.index.feedbacks.get(id))
    .filter((f): f is Feedback => f !== undefined)
    .map((f) => {
      const requests = ctx.index.analyses.get(f.id)?.requests ?? [];
      // The request of one of its needs, else its first request.
      const request =
        requests.find((r) =>
          (ctx.needsOfFeedback.get(f.id) ?? []).some((n) => n.requestIds.includes(r.id)),
        ) ?? requests[0];
      return {
        feedbackId: f.id,
        sourceId: f.sourceId,
        channel: f.channel,
        receivedAt: f.receivedAt,
        orgLabel: ctx.orgLabel(f),
        quote: request ? unmaskText(request.quote, f.masking.entities) : null,
      };
    });
}

/** Names of the needs, items and stories the facts cite. */
function namesOf(ctx: FactContext, facts: readonly BriefFact[]): Record<string, string> {
  const names: Record<string, string> = {};
  for (const fact of facts) {
    for (const id of fact.evidence.needIds) {
      const need = ctx.needById.get(id);
      if (need) names[id] = need.label;
    }
    for (const id of fact.evidence.itemIds) {
      const item = ctx.ranking.byId.get(id);
      if (item) names[id] = item.title;
    }
    for (const id of fact.evidence.storyIds) {
      const story = ctx.input.stories.find((s) => s.id === id);
      if (story) names[id] = story.title;
    }
  }
  return names;
}

/** The facts the model reads (the cost of the day is left out: it changes at every call). */
export function factsForModel(facts: readonly BriefFact[]): BriefFact[] {
  return facts.filter((f) => f.forModel);
}

/** What changed between the facts of a brief and the current ones, in words. */
export function factChanges(before: readonly BriefFact[], after: readonly BriefFact[]): string[] {
  const old = new Map(factsForModel(before).map((f) => [f.id, f]));
  const now = new Map(factsForModel(after).map((f) => [f.id, f]));
  const changes: string[] = [];
  for (const [id, fact] of now) {
    const prev = old.get(id);
    if (!prev) changes.push(`nouveau : ${fact.title}`);
    else if (JSON.stringify(prev.lines) !== JSON.stringify(fact.lines))
      changes.push(`modifié : ${fact.title}`);
  }
  for (const [id, fact] of old) if (!now.has(id)) changes.push(`disparu : ${fact.title}`);
  return changes;
}
