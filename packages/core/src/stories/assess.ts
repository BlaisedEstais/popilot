/**
 * INVEST letter by letter and the Definition of Ready, computed from the story and its checks.
 * Two INVEST letters are rules of the code (Small: 8 points at most; Testable: the Gherkin
 * checks, what each scenario tests included); the four others are judgments of the review, kept
 * as the model gave them and shown as such, except Estimable, which the code turns down when the
 * estimate is not anchored. The Definition of Ready is a help for the refinement, never a gate.
 * Pure.
 */
import {
  INVEST_CRITERIA,
  type InvestCheck,
  type InvestCriterion,
  type ReadinessItem,
  type UserStory,
} from '../story.ts';
import type { Team } from '../workspace.ts';
import { SPLIT_PATTERN_LABELS, teamTime } from './estimation.ts';
import type { StoryCheck, StoryCheckId } from './validators.ts';

/** Letter and French name of each INVEST criterion. */
export const INVEST_LABELS: Record<InvestCriterion, { letter: string; label: string }> = {
  independent: { letter: 'I', label: 'Indépendante' },
  negotiable: { letter: 'N', label: 'Négociable' },
  valuable: { letter: 'V', label: 'Valeur' },
  estimable: { letter: 'E', label: 'Estimable' },
  small: { letter: 'S', label: 'Petite' },
  testable: { letter: 'T', label: 'Testable' },
};

/** Largest story the team takes without splitting it (the cahier des charges splits at 13). */
export const MAX_POINTS_WITHOUT_SPLIT = 8;

function failed(checks: readonly StoryCheck[], ids: readonly StoryCheckId[]): StoryCheck[] {
  return checks.filter((c) => ids.includes(c.id) && !c.ok);
}

const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });

/**
 * The six INVEST letters. `judged` holds the review's verdicts for I, N, V and E (null when the
 * story was not reviewed, a sketch for instance).
 */
export function computeInvest(
  story: UserStory,
  checks: readonly StoryCheck[],
  judged: readonly InvestCheck[] | null,
  team: Team,
): InvestCheck[] {
  const points = story.estimation.points;
  const share = percent.format(teamTime(points, team).sprintShare);
  const small: InvestCheck =
    points <= MAX_POINTS_WITHOUT_SPLIT
      ? {
          criterion: 'small',
          ok: true,
          comment: `${points} point${points > 1 ? 's' : ''}, soit ${share} d’un sprint de l’équipe : tient dans un sprint.`,
          source: 'code',
        }
      : {
          criterion: 'small',
          ok: false,
          comment: story.split
            ? `${points} points (${share} d’un sprint) : au-delà de ${MAX_POINTS_WITHOUT_SPLIT}, découpage proposé (${SPLIT_PATTERN_LABELS[story.split.pattern].label.toLowerCase()}).`
            : `${points} points (${share} d’un sprint) : au-delà de ${MAX_POINTS_WITHOUT_SPLIT}, à découper.`,
          source: 'code',
        };

  const testFailures = failed(checks, [
    'scenario-count',
    'scenario-structure',
    'scenario-meaning',
    'vague-words',
  ]);
  const testable: InvestCheck =
    story.acceptanceCriteria.length === 0
      ? {
          criterion: 'testable',
          ok: false,
          comment: 'Pas encore de critères d’acceptation.',
          source: 'code',
        }
      : testFailures.length === 0
        ? {
            criterion: 'testable',
            ok: true,
            comment: `${story.acceptanceCriteria.length} scénarios Gherkin complets, aux résultats mesurables.`,
            source: 'code',
          }
        : {
            criterion: 'testable',
            ok: false,
            comment: testFailures.map((c) => `${c.label} : ${c.details[0] ?? ''}`).join(' ; '),
            source: 'code',
          };

  const anchorFailures = failed(checks, ['anchors', 'anchor-coherence', 'points']);
  return INVEST_CRITERIA.map((criterion): InvestCheck => {
    if (criterion === 'small') return small;
    if (criterion === 'testable') return testable;
    if (criterion === 'estimable' && anchorFailures.length > 0) {
      return {
        criterion,
        ok: false,
        comment: `Estimation non ancrée : ${anchorFailures[0]?.details[0] ?? ''}.`,
        source: 'code',
      };
    }
    const verdict = judged?.find((j) => j.criterion === criterion);
    return (
      verdict ?? {
        criterion,
        ok: false,
        comment:
          story.status === 'sketch' ? 'À juger une fois la story rédigée.' : 'Pas encore relue.',
        source: 'model',
      }
    );
  });
}

/** The Definition of Ready of a story: each item met or not, and why. */
export function computeReadiness(
  story: UserStory,
  checks: readonly StoryCheck[],
  invest: readonly InvestCheck[],
): ReadinessItem[] {
  const check = (id: StoryCheckId) => checks.find((c) => c.id === id);
  const letter = (c: InvestCriterion) => invest.find((i) => i.criterion === c);
  const errors = checks.filter((c) => c.severity === 'error' && !c.ok);
  const personaOk = check('persona')?.ok ?? false;
  const testable = letter('testable');
  const small = letter('small');
  const evidenceOk = story.evidence.length > 0 && (check('evidence-exact')?.ok ?? true);
  const anchored = (check('anchors')?.ok ?? false) && (check('anchor-coherence')?.ok ?? false);
  const questions = story.openQuestions.length;
  return [
    {
      item: 'Persona identifié',
      ok: personaOk,
      note: personaOk ? story.personaId : 'Choisir un persona du workspace.',
    },
    {
      item: 'Valeur explicite (« afin de… »)',
      ok: story.soThat.trim() !== '',
      note: story.soThat.trim() !== '' ? '' : 'Dire ce que la story apporte.',
    },
    {
      item: 'Fondée sur des retours clients',
      ok: evidenceOk,
      note: evidenceOk
        ? `${story.evidence.length} verbatim${story.evidence.length > 1 ? 's' : ''} cité${story.evidence.length > 1 ? 's' : ''}`
        : 'Aucun verbatim exact rattaché.',
    },
    {
      item: 'Critères d’acceptation testables',
      ok: testable?.ok ?? false,
      note: testable?.ok ? '' : (testable?.comment ?? ''),
    },
    {
      item: 'Estimée par comparaison à deux stories de référence',
      ok: anchored,
      note: anchored
        ? story.estimation.anchors.map((a) => a.backlogId).join(', ')
        : 'Ancrer l’estimation sur deux stories livrées.',
    },
    {
      item: 'Assez petite pour un sprint, ou découpée',
      ok: small?.ok ?? false,
      note: small?.ok ? '' : (small?.comment ?? ''),
    },
    {
      item: 'Dépendances identifiées',
      ok: check('backlog-refs')?.ok ?? true,
      note:
        story.dependencies.length > 0
          ? story.dependencies.join(' ; ')
          : 'Aucune dépendance signalée : à confirmer en affinage.',
    },
    {
      item: 'Questions ouvertes tranchées',
      ok: questions === 0,
      note:
        questions === 0
          ? ''
          : `${questions} question${questions > 1 ? 's' : ''} à trancher avec l’équipe.`,
    },
    {
      item: 'Contrôles automatiques réussis',
      ok: errors.length === 0,
      note: errors.length === 0 ? '' : errors.map((c) => c.label).join(' ; '),
    },
    {
      item: 'Relue et validée par le PO',
      ok: story.status === 'accepted',
      note:
        story.status === 'accepted'
          ? ''
          : story.status === 'reviewed'
            ? 'Modifiée par le PO, pas encore validée.'
            : 'Brouillon de Boussole : à relire et valider.',
    },
  ];
}

/** True when every Definition of Ready item is met. */
export function isReady(items: readonly ReadinessItem[]): boolean {
  return items.every((i) => i.ok);
}
