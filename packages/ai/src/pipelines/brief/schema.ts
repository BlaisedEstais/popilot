/**
 * The structured output of `daily_brief`, built for each set of facts: the facts, the evidence
 * and the links are enumerations, so the model names ids that exist and the code writes the
 * paths (« le modèle nomme, le code recopie »). Every field is required, no union, no record
 * (rules of `structuredOutputProblems`); the sizes are checked again by zod (one repair try).
 */

import type { BriefDraft } from '@popilot/core/brief/check.ts';
import { factsForModel } from '@popilot/core/brief/facts.ts';
import type { BriefFact } from '@popilot/core/brief/schema.ts';
import { z } from 'zod';

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/** The ids the model may name. */
export function briefVocabulary(facts: readonly BriefFact[]) {
  const model = factsForModel(facts);
  return {
    factIds: model.map((f) => f.id),
    evidenceIds: unique(
      model.flatMap((f) => [
        ...f.evidence.feedbackIds,
        ...f.evidence.needIds,
        ...f.evidence.itemIds,
        ...f.evidence.storyIds,
      ]),
    ),
    linkIds: unique(model.flatMap((f) => f.links.map((l) => l.id))),
  };
}

/** The schema of the answer for these facts (they must hold at least one fact and one link). */
export function briefDraftSchema(facts: readonly BriefFact[]): z.ZodType<BriefDraft> {
  const { factIds, evidenceIds, linkIds } = briefVocabulary(facts);
  const factId = z.enum(factIds as [string, ...string[]]);
  const linkId = z.enum(linkIds as [string, ...string[]]);
  const evidence =
    evidenceIds.length > 0
      ? z.array(z.enum(evidenceIds as [string, ...string[]])).max(3)
      : z.array(z.string()).max(0);
  const point = z.object({
    factIds: z
      .array(factId)
      .min(1)
      .max(3)
      .describe('Les identifiants des faits qui fondent ce point (ceux entre crochets).'),
    title: z
      .string()
      .min(1)
      .max(90)
      .describe(
        'Titre court (8 mots au plus) qui dit le fait lui-même, pas une rubrique : « Le Gantt v2 bloque 2 comptes Enterprise ».',
      ),
    text: z
      .string()
      .min(1)
      .max(320)
      .describe(
        'Une ou deux phrases, 35 mots au plus : le fait, avec ses chiffres recopiés des faits, et ce qu’il change aujourd’hui.',
      ),
    evidenceIds: evidence.describe(
      'De 0 à 3 preuves, choisies parmi celles des faits cités (FB-…, N-…, JAL-…, US-…) : les plus parlantes.',
    ),
    link: linkId.describe('L’écran où voir le détail : un des liens des faits cités.'),
  });
  const decision = z.object({
    factIds: z
      .array(factId)
      .min(1)
      .max(3)
      .describe('Les identifiants des faits qui fondent cette décision.'),
    question: z
      .string()
      .min(1)
      .max(160)
      .describe(
        'La décision, en une question fermée ou un choix entre deux options, sans y répondre : « Repasser le SSO en Should pour tenir le cycle ? ».',
      ),
    stakes: z
      .string()
      .min(1)
      .max(260)
      .describe(
        'Ce qui est en jeu, en une phrase de 30 mots au plus, avec les chiffres des faits.',
      ),
    link: linkId.describe('L’écran où décider : un des liens des faits cités.'),
  });
  return z.object({
    points: z
      .array(point)
      .min(3)
      .max(5)
      .describe('De 3 à 5 points, du plus important au moins important.'),
    decisions: z
      .array(decision)
      .min(1)
      .max(3)
      .describe('De 1 à 3 décisions à prendre aujourd’hui, la plus importante d’abord.'),
  });
}
