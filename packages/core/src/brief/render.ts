/**
 * The facts as the model reads them: one block per fact, its id between brackets, its lines,
 * its evidence and its links. The same text is the source of the checks: a figure of the brief
 * must be written in it. Deterministic (same facts, same text), with no real date: the replay of
 * a recorded answer depends on it.
 */
import { factsForModel } from './facts.ts';
import type { BriefFact } from './schema.ts';

const weekday = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** `2026-11-27` → « vendredi 27 novembre 2026 ». */
export function demoDayText(demoToday: string): string {
  return weekday.format(new Date(`${demoToday}T12:00:00Z`));
}

/** A text inside the facts cannot open or close a tag. */
function escapeTags(text: string): string {
  return text.replaceAll('<', '‹').replaceAll('>', '›');
}

function evidenceText(fact: BriefFact): string {
  const e = fact.evidence;
  const parts = [
    e.feedbackIds.length > 0 ? `retours ${e.feedbackIds.join(', ')}` : null,
    e.needIds.length > 0 ? `besoins ${e.needIds.join(', ')}` : null,
    e.itemIds.length > 0 ? `items ${e.itemIds.join(', ')}` : null,
    e.storyIds.length > 0 ? `stories ${e.storyIds.join(', ')}` : null,
  ].filter((x): x is string => x !== null);
  return parts.length > 0 ? parts.join(' ; ') : 'aucune';
}

/** The facts given to the model, between `<faits>` tags. */
export function renderFacts(facts: readonly BriefFact[], demoToday: string): string {
  const blocks = factsForModel(facts).map((fact) =>
    [
      `[${fact.id}] ${escapeTags(fact.title)}${fact.required ? ' (obligatoire)' : ''}${fact.isNew ? ' (nouveau)' : ''}`,
      ...fact.lines.map((line) => `- ${escapeTags(line)}`),
      `Preuves : ${evidenceText(fact)}.`,
      `Liens : ${fact.links.length > 0 ? fact.links.map((l) => `${l.id} (${escapeTags(l.label)})`).join(' ; ') : 'aucun'}.`,
    ].join('\n'),
  );
  return [
    `<faits jour="${demoToday}">`,
    `Brief du ${demoDayText(demoToday)} (le jour de la démo).`,
    '',
    blocks.join('\n\n'),
    '</faits>',
  ].join('\n');
}
