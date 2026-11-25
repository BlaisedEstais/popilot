/**
 * The brief without AI: written by code from the facts, when the model fails (error, credits,
 * replay without recording, answer that does not pass the checks) or before it has written.
 * The required facts first, then the others by weight, 3 to 5 points; the decisions the facts
 * call for, 1 to 3. It passes the same checks as the model's (a test makes sure of it).
 */
import type { BriefDraft, DraftDecision, DraftPoint } from './check.ts';
import { BRIEF_LIMITS } from './check.ts';
import { factsForModel } from './facts.ts';
import type {
  Brief,
  BriefDecision,
  BriefFact,
  BriefLink,
  BriefPoint,
  BriefTrigger,
  BriefVerification,
} from './schema.ts';

/** Facts that never make a point on their own unless the brief would be too short. */
const BACKGROUND: ReadonlySet<BriefFact['kind']> = new Set(['priorites', 'fusions']);
/** Below this weight, a fact is context (a photo without any move, a calm capacity). */
const MIN_SALIENCE = 13;

/** Evidence of a fact shown with a point (3 at most). */
export function keyEvidence(fact: BriefFact, max = 3): string[] {
  const e = fact.evidence;
  const ordered =
    fact.kind === 'mouvements' || fact.kind === 'priorites' || fact.kind === 'capacite'
      ? [...e.itemIds, ...e.feedbackIds]
      : [...e.storyIds.slice(0, 1), ...e.feedbackIds.slice(0, 2), ...e.needIds, ...e.itemIds];
  return [...new Set(ordered)].slice(0, max);
}

/** The template brief of the facts. */
export function templateDraft(facts: readonly BriefFact[]): BriefDraft {
  const model = factsForModel(facts);
  const byWeight = [...model].sort(
    (a, b) => Number(b.required) - Number(a.required) || b.salience - a.salience,
  );
  const picked: BriefFact[] = byWeight
    .filter((f) => !BACKGROUND.has(f.kind) && (f.required || f.salience >= MIN_SALIENCE))
    .slice(0, BRIEF_LIMITS.maxPoints);
  for (const fact of byWeight) {
    if (picked.length >= BRIEF_LIMITS.minPoints) break;
    if (!picked.includes(fact)) picked.push(fact);
  }
  picked.sort((a, b) => b.salience - a.salience || a.id.localeCompare(b.id));
  const points: DraftPoint[] = picked.map((f) => ({
    factIds: [f.id],
    title: f.template.title,
    text: f.template.text,
    evidenceIds: keyEvidence(f),
    link: f.links[0]?.id ?? '',
  }));
  const withDecision = byWeight.filter((f) => f.template.decision !== null);
  const decisionFacts = withDecision.filter((f) => f.kind !== 'priorites');
  const chosen = (decisionFacts.length > 0 ? decisionFacts : withDecision).slice(
    0,
    BRIEF_LIMITS.maxDecisions,
  );
  const decisions: DraftDecision[] = chosen.map((f) => {
    const d = f.template.decision as NonNullable<BriefFact['template']['decision']>;
    return { factIds: [f.id], question: d.question, stakes: d.stakes, link: d.linkId };
  });
  return { points, decisions };
}

/** The link of a draft entry, from the facts it cites (null when it is not one of theirs). */
function resolveLink(linkId: string, factIds: readonly string[], facts: readonly BriefFact[]) {
  for (const id of factIds) {
    const link = facts.find((f) => f.id === id)?.links.find((l) => l.id === linkId);
    if (link) return link;
  }
  return null;
}

/** The points and decisions of a checked draft, with their links resolved. */
export function materialize(
  draft: BriefDraft,
  facts: readonly BriefFact[],
): { points: BriefPoint[]; decisions: BriefDecision[] } {
  const fallback = (factIds: readonly string[]): BriefLink =>
    facts.find((f) => f.id === factIds[0])?.links[0] ?? {
      id: 'vue:priorisation',
      label: 'Priorisation',
      href: '/priorisation',
    };
  return {
    points: draft.points.map((p) => ({
      title: p.title.trim(),
      text: p.text.trim(),
      factIds: [...new Set(p.factIds)],
      evidenceIds: [...new Set(p.evidenceIds)],
      link: resolveLink(p.link, p.factIds, facts) ?? fallback(p.factIds),
    })),
    decisions: draft.decisions.map((d) => ({
      question: d.question.trim(),
      stakes: d.stakes.trim(),
      factIds: [...new Set(d.factIds)],
      link: resolveLink(d.link, d.factIds, facts) ?? fallback(d.factIds),
    })),
  };
}

/** Assembles a brief. */
export function assembleBrief(input: {
  id: string;
  factsKey: string;
  source: Brief['source'];
  createdAt: string;
  trigger: BriefTrigger;
  demoToday: string;
  draft: BriefDraft;
  facts: readonly BriefFact[];
  ai: Brief['ai'];
  failure: string | null;
  verification: BriefVerification;
}): Brief {
  const { points, decisions } = materialize(input.draft, input.facts);
  return {
    id: input.id,
    factsKey: input.factsKey,
    source: input.source,
    createdAt: input.createdAt,
    trigger: input.trigger,
    demoToday: input.demoToday,
    points,
    decisions,
    ai: input.ai,
    failure: input.failure,
    verification: input.verification,
    facts: [...input.facts],
  };
}
