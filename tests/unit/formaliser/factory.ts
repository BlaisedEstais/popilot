/**
 * Test data of the « Formaliser » block: the demo workspace, the block's dev dataset
 * (`tests/fixtures/formaliser/jeu.json`, real verbatims of `data/demo/`), and the answers a model
 * would give for the Gantt v2 item (a draft, a review, a revision), to drive the pipeline with
 * fake models.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  CritiqueDraft,
  RevisionDraft,
  StoryDraft,
} from '@popilot/ai/pipelines/formaliser/schemas.ts';
import { FeedbackAnalysisSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { NeedSchema } from '@popilot/core/need.ts';
import { refreshStory } from '@popilot/core/stories/assemble.ts';
import { buildStoryInput, type StoryData } from '@popilot/core/stories/input.ts';
import type { UserStory } from '@popilot/core/story.ts';
import { type Workspace, WorkspaceSchema } from '@popilot/core/workspace.ts';
import { z } from 'zod';

/** The demo workspace (`data/demo/workspace.json`). */
export function demoWorkspace(): Workspace {
  return WorkspaceSchema.parse(
    JSON.parse(readFileSync(path.resolve('data/demo/workspace.json'), 'utf8')),
  );
}

const JeuSchema = z.object({
  note: z.string(),
  feedbacks: z.array(FeedbackSchema),
  analyses: z.array(FeedbackAnalysisSchema),
  needs: z.array(NeedSchema),
});

/** The dev dataset of the block, validated. */
export function jeu() {
  return JeuSchema.parse(
    JSON.parse(readFileSync(path.resolve('tests/fixtures/formaliser/jeu.json'), 'utf8')),
  );
}

/** Workspace and dataset together. */
export function storyData(): StoryData {
  const { feedbacks, analyses, needs } = jeu();
  return { workspace: demoWorkspace(), feedbacks, analyses, needs };
}

/** Texts of the feedbacks, by id (for the quote check). */
export function feedbackTexts(data: StoryData): Map<string, string> {
  return new Map(data.feedbacks.map((f) => [f.id, f.maskedText]));
}

/** What the model writes for the Gantt v2 item (N-901): a sound draft, 13 points with a split. */
export function ganttDraft(): StoryDraft {
  return {
    title: 'Ouvrir et manipuler les gros plannings du Gantt v2 sans blocage',
    personaId: 'conducteur-travaux',
    asA: 'conducteur de travaux qui pilote un chantier de plusieurs milliers de tâches',
    iWant: 'ouvrir mon planning et déplacer ses barres sans que le navigateur se fige',
    soThat: 'tenir ma réunion de chantier sur le planning à jour plutôt que sur Excel',
    situation: 'je prépare la réunion de chantier du matin avec le maître d’ouvrage',
    context:
      'Depuis la sortie du Gantt v2, les gros plannings ne s’ouvrent plus ou figent le navigateur [FB-9002] [FB-9004]. Le correctif 2.0.1 n’a rien changé pour les gros plannings [FB-9008]. 15 retours de 9 comptes, dont 2 Enterprise.',
    evidence: ['FB-9002', 'FB-9004', 'FB-9005', 'FB-9008'],
    acceptanceCriteria: [
      {
        title: 'Ouvrir un planning de 2 870 tâches',
        kind: 'nominal',
        steps: [
          { role: 'given', text: 'le planning du chantier contient 2 870 tâches' },
          { role: 'when', text: 'le conducteur de travaux ouvre la vue Gantt' },
          { role: 'then', text: 'le planning entier s’affiche en moins de 5 secondes' },
        ],
        sources: ['FB-9002'],
      },
      {
        title: 'Déplacer une barre sur un gros planning',
        kind: 'edge',
        steps: [
          { role: 'given', text: 'un planning de 1 500 tâches est ouvert' },
          { role: 'when', text: 'le conducteur de travaux déplace une barre de deux jours' },
          { role: 'then', text: 'les tâches dépendantes sont recalculées en moins de 1 seconde' },
          { role: 'and', text: 'le déplacement est enregistré' },
        ],
        sources: ['FB-9004'],
      },
      {
        title: 'Zoomer sur toute la période sans plantage',
        kind: 'edge',
        steps: [
          { role: 'given', text: 'un planning de 2 400 tâches est ouvert dans Chrome' },
          { role: 'when', text: 'le chef de programme zoome sur la vue Trimestres' },
          { role: 'then', text: 'l’onglet reste ouvert sans erreur de mémoire' },
        ],
        sources: ['FB-9005'],
      },
    ],
    rules: [
      'Le Gantt v2 reste le seul Gantt proposé',
      'Les liens fin-début sont recalculés en cascade',
    ],
    edgeCases: ['Planning de plus de 3 000 tâches', 'Firefox sur un planning de 650 tâches'],
    outOfScope: ['Revenir à l’ancien Gantt v1'],
    dependencies: ['JAL-156 : retirer l’ancien Gantt seulement après ce correctif'],
    openQuestions: [
      'Le seuil de 5 secondes à l’ouverture convient-il ?',
      'Le seuil de 1 seconde au recalcul est-il réaliste ?',
    ],
    estimation: {
      points: 13,
      anchors: [
        {
          backlogId: 'JAL-131',
          comparison: 'larger',
          rationale: 'Même moteur, mais sur des volumes bien plus gros.',
        },
        {
          backlogId: 'JAL-127',
          comparison: 'similar',
          rationale: 'Autant d’inconnues et de travail.',
        },
      ],
      complexityFactors: ['rendu de milliers de barres', 'recalcul des dépendances'],
      confidence: 'medium',
      rationale: 'Plus gros que le glisser-déposer du Gantt v2, comparable à l’intégration Slack.',
    },
    split: {
      reason: 'À 13 points, la story dépasse ce que l’équipe livre confortablement en un sprint.',
      pattern: 'data',
      stories: [
        {
          title: 'Ouvrir les plannings de 3 000 tâches',
          asA: 'conducteur de travaux',
          iWant: 'ouvrir un planning de 3 000 tâches sans blocage',
          soThat: 'consulter le planning en réunion',
          scope: 'Affichage et défilement des gros plannings.',
          points: 8,
        },
        {
          title: 'Déplacer les barres des gros plannings',
          asA: 'conducteur de travaux',
          iWant: 'déplacer une barre sur un gros planning',
          soThat: 'mettre à jour le planning en réunion',
          scope: 'Glisser-déposer et recalcul sur les gros plannings.',
          points: 5,
        },
      ],
    },
  };
}

/** The review of the draft: one major remark. */
export function ganttCritique(): CritiqueDraft {
  return {
    findings: [
      {
        section: 'criteria',
        criterion: 'evidence',
        severity: 'major',
        problem: 'Le plantage sous Firefox (650 tâches) n’a pas de scénario.',
        suggestion: 'Ajouter un cas limite sous Firefox.',
      },
      {
        section: 'context',
        criterion: 'clarity',
        severity: 'minor',
        problem: 'Le contexte ne cite pas le renouvellement de Solvane.',
        suggestion: 'Le citer.',
      },
    ],
    invest: [
      { criterion: 'independent', ok: true, comment: 'Livrable seule.' },
      { criterion: 'negotiable', ok: true, comment: 'Le comment reste ouvert.' },
      { criterion: 'valuable', ok: true, comment: 'Débloque les réunions de chantier.' },
      { criterion: 'estimable', ok: false, comment: 'Le seuil de performance n’est pas fixé.' },
    ],
    verdict: 'needs_revision',
    summary: 'Solide, mais un cas client important manque.',
  };
}

/** The revision: the Firefox scenario added, one remark declined. */
export function ganttRevision(): RevisionDraft {
  const draft = ganttDraft();
  return {
    responses: [
      { findingId: 'R1', action: 'fixed', note: 'Scénario Firefox ajouté.' },
      {
        findingId: 'R2',
        action: 'declined',
        note: 'Le renouvellement est un enjeu commercial, pas un critère.',
      },
    ],
    story: {
      ...draft,
      acceptanceCriteria: [
        ...draft.acceptanceCriteria,
        {
          title: 'Afficher un planning de 650 tâches sous Firefox',
          kind: 'edge',
          steps: [
            { role: 'given', text: 'un planning de 650 tâches est ouvert dans Firefox' },
            { role: 'when', text: 'le conducteur de travaux affiche la vue Gantt' },
            {
              role: 'then',
              text: 'l’onglet ne plante pas et le planning s’affiche en moins de 5 secondes',
            },
          ],
          sources: ['FB-9015'],
        },
      ],
      evidence: [...draft.evidence, 'FB-9015'],
    },
    invest: [
      { criterion: 'independent', ok: true, comment: 'Livrable seule.' },
      { criterion: 'negotiable', ok: true, comment: 'Le comment reste ouvert.' },
      { criterion: 'valuable', ok: true, comment: 'Débloque les réunions de chantier.' },
      { criterion: 'estimable', ok: true, comment: 'Seuils proposés, soumis à l’équipe.' },
    ],
  };
}

/** A stored story, sound (the one the pipeline would produce from `ganttRevision`), for the pure tests. */
export function sampleStory(overrides: Partial<UserStory> = {}): UserStory {
  const data = storyData();
  const input = buildStoryInput(data, 'N-901');
  const evidence = (ids: string[]) =>
    ids.flatMap((id) => {
      const v = input.verbatims.find((x) => x.feedbackId === id);
      return v
        ? [
            {
              feedbackId: v.feedbackId,
              quote: v.quote,
              channel: v.channel,
              receivedAt: v.receivedAt,
              accountId: v.accountId,
              prospectId: v.prospectId,
              who: v.who,
              plan: v.plan,
            },
          ]
        : [];
    });
  const story: UserStory = {
    id: 'US-001',
    itemId: 'N-901',
    backlogId: null,
    needIds: ['N-901'],
    area: 'gantt',
    parentId: null,
    title: 'Ouvrir les gros plannings du Gantt v2 sans blocage',
    personaId: 'conducteur-travaux',
    asA: 'conducteur de travaux',
    iWant: 'ouvrir mon planning sans que le navigateur se fige',
    soThat: 'tenir ma réunion de chantier sur le planning à jour',
    situation: 'je prépare la réunion de chantier',
    context: 'Les gros plannings ne s’ouvrent plus [FB-9002]. 15 retours de 9 comptes.',
    evidence: evidence(['FB-9002', 'FB-9004']),
    acceptanceCriteria: [
      {
        title: 'Ouvrir un planning de 2 870 tâches',
        kind: 'nominal',
        steps: [
          { keyword: 'Étant donné que', text: 'le planning contient 2 870 tâches' },
          { keyword: 'Quand', text: 'le conducteur de travaux ouvre la vue Gantt' },
          { keyword: 'Alors', text: 'le planning s’affiche en moins de 5 secondes' },
        ],
        sourceFeedbackIds: ['FB-9002'],
      },
      {
        title: 'Déplacer une barre',
        kind: 'edge',
        steps: [
          { keyword: "Étant donné qu'", text: 'un planning de 1 500 tâches est ouvert' },
          { keyword: 'Quand', text: 'le conducteur de travaux déplace une barre' },
          { keyword: 'Alors', text: 'le déplacement est enregistré en moins de 1 seconde' },
        ],
        sourceFeedbackIds: ['FB-9004'],
      },
    ],
    rules: ['Le Gantt v2 reste le seul Gantt proposé'],
    edgeCases: ['Planning de plus de 3 000 tâches'],
    outOfScope: ['Revenir au Gantt v1'],
    dependencies: ['JAL-156'],
    openQuestions: [
      'Le seuil de 5 secondes convient-il ?',
      'Le seuil de 1 seconde est-il réaliste ?',
    ],
    estimation: {
      points: 8,
      anchors: [
        { backlogId: 'JAL-131', points: 8, comparison: 'similar', rationale: 'Même moteur.' },
        {
          backlogId: 'JAL-127',
          points: 13,
          comparison: 'smaller',
          rationale: 'Moins d’inconnues.',
        },
      ],
      complexityFactors: ['rendu de milliers de barres'],
      confidence: 'medium',
      rationale: 'Comparable au glisser-déposer du Gantt v2.',
      origin: 'model',
      proposedPoints: null,
    },
    split: null,
    invest: [
      { criterion: 'independent', ok: true, comment: 'Livrable seule.', source: 'model' },
      { criterion: 'negotiable', ok: true, comment: 'Ouverte.', source: 'model' },
      { criterion: 'valuable', ok: true, comment: 'Débloque les réunions.', source: 'model' },
      { criterion: 'estimable', ok: true, comment: 'Seuils soumis.', source: 'model' },
    ],
    definitionOfReady: [],
    status: 'draft',
    version: 1,
    generation: { steps: [], review: null, knownNumbers: input.knownNumbers, editedByPo: false },
    createdAt: '2026-11-27T09:00:00.000Z',
    updatedAt: '2026-11-27T09:00:00.000Z',
    ...overrides,
  };
  return refreshStory(story, { workspace: data.workspace, feedbackTexts: feedbackTexts(data) })
    .story;
}
