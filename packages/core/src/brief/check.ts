/**
 * The checks of a brief by code, before it is shown (the model's draft, and the template too).
 * - 3 to 5 points, 1 to 3 decisions;
 * - every fact cited exists (and is a fact given to the model); every piece of evidence belongs to
 *   one of the facts the point cites; every link is a link of one of these facts;
 * - every figure of the text is written in the facts (`unknownFigures`: an amount in k€ may round
 *   one), a number written in letters (« trois ») as well;
 * - every id written in the text (FB-…, N-…, JAL-…, US-…, ACC-…, PRO-…) is in the facts;
 * - every fact marked « obligatoire » is cited by a point or a decision.
 * A guard against inventions, not a fact-checker: a true figure quoted for the wrong thing passes.
 */
import { figuresIn, unknownFigures } from '../scoring/figures.ts';
import { factsForModel } from './facts.ts';
import type { BriefFact } from './schema.ts';

/** Sizes of a brief. */
export const BRIEF_LIMITS = { minPoints: 3, maxPoints: 5, minDecisions: 1, maxDecisions: 3 };

/** A point as the model writes it (the link is named by its id). */
export interface DraftPoint {
  factIds: string[];
  title: string;
  text: string;
  evidenceIds: string[];
  link: string;
}

/** A decision as the model writes it. */
export interface DraftDecision {
  factIds: string[];
  question: string;
  stakes: string;
  link: string;
}

/** A brief before its links are resolved. */
export interface BriefDraft {
  points: DraftPoint[];
  decisions: DraftDecision[];
}

/** Numbers written in letters that the check reads as figures (« un » is too common to count). */
const NUMBER_WORDS: Record<string, number> = {
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  quinze: 15,
  vingt: 20,
  trente: 30,
};

const ID_PATTERN =
  /(?<![\p{L}\d-])(?:FB-\d{4,}|N-\d{3,}|JAL-\d+|US-\d{3,}|ACC-\d{3,}|PRO-\d{2,})\b/gu;

/** The ids written in a text. */
export function idsIn(text: string): string[] {
  return [...text.matchAll(ID_PATTERN)].map((m) => m[0]);
}

/** The numbers written in letters in a text, with their value. */
export function numberWordsIn(text: string): Array<{ word: string; value: number }> {
  const out: Array<{ word: string; value: number }> = [];
  for (const m of text.matchAll(/(?<![\p{L}-])(\p{L}+)(?![\p{L}-])/gu)) {
    const word = (m[1] ?? '').toLowerCase();
    const value = NUMBER_WORDS[word];
    if (value !== undefined) out.push({ word: m[1] ?? word, value });
  }
  return out;
}

/** What the check found, and what it counted. */
export interface BriefCheck {
  /** Problems, in French, addressed to the model (empty: the brief can be shown). */
  problems: string[];
  /** Figures read in the text (all checked). */
  figures: number;
  /** Ids checked (facts, evidence, ids written in the text). */
  ids: number;
  /** Links checked. */
  links: number;
}

/** Checks a draft against the facts and the text the model was given (`source`). Pure. */
export function checkBriefDraft(
  draft: BriefDraft,
  facts: readonly BriefFact[],
  source: string,
): BriefCheck {
  const problems: string[] = [];
  const known = new Map(factsForModel(facts).map((f) => [f.id, f]));
  const knownFigures = new Set(figuresIn(source).map((t) => Math.round(t.value * 1000) / 1000));
  const knownIds = new Set(idsIn(source));
  let figures = 0;
  let ids = 0;
  let links = 0;
  if (draft.points.length < BRIEF_LIMITS.minPoints || draft.points.length > BRIEF_LIMITS.maxPoints)
    problems.push(
      `il faut entre ${BRIEF_LIMITS.minPoints} et ${BRIEF_LIMITS.maxPoints} points (tu en as écrit ${draft.points.length})`,
    );
  if (
    draft.decisions.length < BRIEF_LIMITS.minDecisions ||
    draft.decisions.length > BRIEF_LIMITS.maxDecisions
  )
    problems.push(
      `il faut entre ${BRIEF_LIMITS.minDecisions} et ${BRIEF_LIMITS.maxDecisions} décisions (tu en as écrit ${draft.decisions.length})`,
    );

  const cited = new Set<string>();
  const checkEntry = (
    where: string,
    factIds: readonly string[],
    link: string,
    evidenceIds: readonly string[],
    texts: readonly string[],
  ) => {
    const facts = factIds.map((id) => known.get(id)).filter((f) => f !== undefined);
    if (factIds.length === 0) problems.push(`${where} ne cite aucun fait`);
    for (const id of factIds) {
      ids += 1;
      if (!known.has(id)) problems.push(`${where} cite le fait inconnu « ${id} »`);
      else cited.add(id);
    }
    for (const id of evidenceIds) {
      ids += 1;
      const ok = facts.some(
        (f) =>
          f.evidence.feedbackIds.includes(id) ||
          f.evidence.needIds.includes(id) ||
          f.evidence.itemIds.includes(id) ||
          f.evidence.storyIds.includes(id),
      );
      if (!ok)
        problems.push(
          `${where} cite la preuve ${id}, qui n’appartient à aucun des faits qu’il cite (${factIds.join(', ') || 'aucun'})`,
        );
    }
    links += 1;
    if (!facts.some((f) => f.links.some((l) => l.id === link)))
      problems.push(
        `${where} renvoie au lien « ${link} », qui n’est pas un lien des faits qu’il cite (${factIds.join(', ') || 'aucun'})`,
      );
    for (const text of texts) {
      figures += figuresIn(text).length;
      for (const figure of unknownFigures([text], source))
        problems.push(
          `${where} : le chiffre « ${figure} » n’apparaît pas dans les faits ; recopie les chiffres tels qu’ils sont écrits, sans calcul ni arrondi`,
        );
      for (const { word, value } of numberWordsIn(text)) {
        figures += 1;
        if (!knownFigures.has(value))
          problems.push(
            `${where} : « ${word} » ne correspond à aucun chiffre des faits ; écris les nombres en chiffres, recopiés des faits`,
          );
      }
      for (const id of idsIn(text)) {
        ids += 1;
        if (!knownIds.has(id))
          problems.push(`${where} : l’identifiant ${id} n’apparaît pas dans les faits`);
      }
    }
  };
  for (const [i, p] of draft.points.entries())
    checkEntry(`le point ${i + 1}`, p.factIds, p.link, p.evidenceIds, [p.title, p.text]);
  for (const [i, d] of draft.decisions.entries())
    checkEntry(`la décision ${i + 1}`, d.factIds, d.link, [], [d.question, d.stakes]);
  for (const fact of known.values()) {
    if (fact.required && !cited.has(fact.id))
      problems.push(
        `le fait obligatoire « ${fact.id} » (${fact.title}) n’est cité par aucun point ni aucune décision`,
      );
  }
  return { problems, figures, ids, links };
}
