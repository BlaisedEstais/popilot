/**
 * Schemas of what the model writes, built for each item: the persona, the verbatim ids and the
 * reference stories are enums of the workspace and of the verbatims given, so that the model
 * cannot cite what does not exist. Every field is required (`.nullable()` for the split only:
 * Anthropic counts union types, 16 at most per request), with a `.describe()` in French (sent
 * with the schema). Steps carry a family (`given`…) rather than a French keyword: the code
 * writes the official keyword, with the elision (« qu' »), and the model cannot misspell it.
 */

import { STORY_POINTS } from '@popilot/core/common.ts';
import {
  GHERKIN_STEP_ROLES,
  JUDGED_INVEST_CRITERIA,
  REVIEW_CRITERIA,
  SCENARIO_KINDS,
  SPLIT_PATTERNS,
  STORY_SECTIONS,
} from '@popilot/core/story.ts';
import { z } from 'zod';

/** What the schemas depend on. */
export interface SchemaIds {
  /** Persona ids of the workspace. */
  personaIds: readonly string[];
  /** Reference stories of the backlog. */
  referenceIds: readonly string[];
  /** Feedbacks given as verbatims. */
  feedbackIds: readonly string[];
}

/** A string enum, or a plain string when the list is empty (no verbatim, for instance). */
function oneOf(values: readonly string[], description: string) {
  const [first, ...rest] = values;
  return first === undefined
    ? z.string().describe(`${description} (aucune valeur possible : laisse la liste vide)`)
    : z.enum([first, ...rest]).describe(description);
}

const Points = z.literal(STORY_POINTS).describe('Points de Fibonacci : 1, 2, 3, 5, 8 ou 13.');

/** The schemas of one item. */
export function storySchemas(ids: SchemaIds) {
  const FeedbackRef = oneOf(ids.feedbackIds, 'Identifiant d’un verbatim fourni (FB-…)');

  const Step = z.object({
    role: z
      .enum(GHERKIN_STEP_ROLES)
      .describe(
        'given (contexte), when (l’action), then (résultat observable), and ou but (prolongent l’étape précédente).',
      ),
    text: z
      .string()
      .min(1)
      .describe('L’étape sans son mot-clé ; pour given, une proposition avec sujet et verbe.'),
  });

  const Scenario = z.object({
    title: z.string().min(1).describe('Titre du scénario, court.'),
    kind: z
      .enum(SCENARIO_KINDS)
      .describe(
        'nominal ; edge (cas limite : la limite posée dans given ou when) ; error (un échec provoqué dans given ou when, et ce que l’utilisateur constate alors dans then).',
      ),
    steps: z
      .array(Step)
      .min(3)
      .describe('Les étapes, dans l’ordre : given, when, then (and, but au besoin).'),
    sources: z.array(FeedbackRef).describe('Verbatims qui motivent ce scénario.'),
  });

  const Anchor = z.object({
    backlogId: oneOf(ids.referenceIds, 'Story de référence comparée'),
    comparison: z
      .enum(['smaller', 'similar', 'larger'])
      .describe('La story à estimer est plus petite, comparable ou plus grosse que la référence.'),
    rationale: z.string().min(1).describe('Pourquoi, en une phrase (travail, risque, inconnues).'),
  });

  const Estimation = z.object({
    points: Points,
    anchors: z
      .array(Anchor)
      .min(2)
      .describe('Au moins deux stories de référence différentes, cohérentes avec les points.'),
    complexityFactors: z
      .array(z.string().min(1))
      .describe('Ce qui rend la story complexe, en quelques mots chacun.'),
    confidence: z.enum(['low', 'medium', 'high']).describe('Confiance dans l’estimation.'),
    rationale: z
      .string()
      .min(1)
      .describe(
        'L’estimation en une ou deux phrases (et l’accord avec l’estimation du backlog, s’il y en a une).',
      ),
  });

  const Slice = z.object({
    title: z.string().min(1).describe('Titre de la tranche.'),
    asA: z.string().min(1).describe('En tant que… (sans ces mots).'),
    iWant: z.string().min(1).describe('je veux… (sans ces mots).'),
    soThat: z.string().min(1).describe('afin de… (sans ces mots).'),
    scope: z.string().min(1).describe('Ce que la tranche livre, en une phrase.'),
    points: Points,
  });

  const Split = z
    .object({
      reason: z.string().min(1).describe('Pourquoi découper.'),
      pattern: z
        .enum(SPLIT_PATTERNS)
        .describe(
          'Motif SPIDR : spike, paths (chemins), interfaces, data (données), rules (règles).',
        ),
      stories: z
        .array(Slice)
        .min(2)
        .describe('2 à 4 tranches verticales, dans l’ordre de livraison.'),
    })
    .nullable()
    .describe('Découpage, obligatoire à 13 points ; null sinon.');

  const StoryParts = {
    title: z
      .string()
      .min(1)
      .describe('Titre court (moins de 80 caractères), comme un titre de ticket.'),
    personaId: oneOf(ids.personaIds, 'Persona du workspace'),
    asA: z
      .string()
      .min(1)
      .describe(
        'En tant que… (sans ces mots) : un seul persona, en situation, en 12 mots au plus.',
      ),
    iWant: z
      .string()
      .min(1)
      .describe('je veux… (sans ces mots) : le résultat attendu, pas une solution imposée.'),
    soThat: z.string().min(1).describe('afin de… (sans ces mots) : la valeur concrète.'),
    situation: z
      .string()
      .describe('La situation qui déclenche le besoin, façon job story, sans le mot « Quand ».'),
    context: z
      .string()
      .min(1)
      .describe(
        'Le pourquoi en 2 à 5 phrases, avec les références [FB-…] des verbatims ; seulement des chiffres des sources.',
      ),
    evidence: z
      .array(FeedbackRef)
      .describe('Les verbatims sur lesquels la story s’appuie, les plus importants d’abord.'),
    acceptanceCriteria: z
      .array(Scenario)
      .min(2)
      .describe('3 à 5 scénarios Gherkin : au moins un nominal, un cas limite, une erreur.'),
    rules: z.array(z.string().min(1)).describe('Règles métier (2 à 5).'),
    edgeCases: z.array(z.string().min(1)).describe('Cas limites à traiter (2 à 5).'),
    outOfScope: z.array(z.string().min(1)).describe('Ce que la story ne fait pas (1 à 4).'),
    dependencies: z
      .array(z.string().min(1))
      .describe('Travaux dont elle dépend (0 à 3), avec l’identifiant JAL-… s’il existe.'),
    openQuestions: z
      .array(z.string().min(1))
      .describe('Questions pour l’équipe (2 à 5), dont chaque seuil proposé à confirmer.'),
    estimation: Estimation,
    split: Split,
  };

  const Story = z.object(StoryParts);

  const InvestJudgment = z.object({
    criterion: z.enum(JUDGED_INVEST_CRITERIA).describe('Lettre jugée.'),
    ok: z.boolean().describe('true si la story la respecte.'),
    comment: z
      .string()
      .min(1)
      .describe('Pourquoi, en une phrase ; ce qu’il faudrait changer sinon.'),
  });

  const Critique = z.object({
    findings: z
      .array(
        z.object({
          section: z.enum(STORY_SECTIONS).describe('Section concernée.'),
          criterion: z.enum(REVIEW_CRITERIA).describe('Ce qui est en jeu.'),
          severity: z.enum(['blocking', 'major', 'minor']).describe('Gravité.'),
          problem: z
            .string()
            .min(1)
            .describe('Le problème, en une phrase précise qui cite l’élément visé.'),
          suggestion: z.string().min(1).describe('La correction suggérée.'),
        }),
      )
      .max(8)
      .describe('Au plus 8 problèmes, les plus importants d’abord.'),
    invest: z
      .array(InvestJudgment)
      .describe(
        'Une entrée pour chacune des lettres independent, negotiable, valuable, estimable.',
      ),
    verdict: z
      .enum(['ready', 'needs_revision'])
      .describe('needs_revision s’il y a un problème blocking ou major.'),
    summary: z.string().min(1).describe('La relecture en une phrase.'),
  });

  /** The revision answers the remarks by their ids (an enum: it cannot answer a remark that was not made). */
  const revision = (findingIds: readonly string[]) =>
    z.object({
      responses: z
        .array(
          z.object({
            findingId: oneOf(findingIds, 'Remarque traitée (R1, R2…)'),
            action: z
              .enum(['fixed', 'declined'])
              .describe('Corrigée, ou maintenue avec ta raison.'),
            note: z
              .string()
              .min(1)
              .describe('Ce que tu as changé, ou pourquoi tu gardes ta version.'),
          }),
        )
        .describe('Ta réponse à chaque remarque de la relecture.'),
      story: Story,
      invest: z
        .array(InvestJudgment)
        .describe(
          'Ton évaluation de la version révisée pour independent, negotiable, valuable, estimable.',
        ),
    });

  const sections = {
    story: z.object({
      title: StoryParts.title,
      personaId: StoryParts.personaId,
      asA: StoryParts.asA,
      iWant: StoryParts.iWant,
      soThat: StoryParts.soThat,
      situation: StoryParts.situation,
    }),
    context: z.object({ context: StoryParts.context, evidence: StoryParts.evidence }),
    criteria: z.object({ acceptanceCriteria: StoryParts.acceptanceCriteria }),
    rules: z.object({ rules: StoryParts.rules, edgeCases: StoryParts.edgeCases }),
    scope: z.object({ outOfScope: StoryParts.outOfScope, dependencies: StoryParts.dependencies }),
    questions: z.object({ openQuestions: StoryParts.openQuestions }),
    estimation: z.object({ estimation: StoryParts.estimation, split: StoryParts.split }),
  } as const;

  return { Story, Critique, revision, sections };
}

export type StorySchemas = ReturnType<typeof storySchemas>;
export type StoryDraft = z.infer<StorySchemas['Story']>;
export type CritiqueDraft = z.infer<StorySchemas['Critique']>;
export type RevisionDraft = z.infer<ReturnType<StorySchemas['revision']>>;
