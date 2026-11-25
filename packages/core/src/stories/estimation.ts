/**
 * The estimate in the team's units: points are relative sizes, turned into a share of a sprint
 * and into team weeks only through the velocity of this team (never by the model). Pure.
 */
import type { Estimation, SplitPattern, UserStory } from '../story.ts';
import type { Team } from '../workspace.ts';

/** French label of each comparison with a reference story. */
export const COMPARISON_LABELS: Record<Estimation['anchors'][number]['comparison'], string> = {
  smaller: 'plus petite',
  similar: 'comparable',
  larger: 'plus grosse',
};

/** French label of each confidence level. */
export const CONFIDENCE_LABELS: Record<Estimation['confidence'], string> = {
  low: 'faible',
  medium: 'moyenne',
  high: 'élevée',
};

/** SPIDR patterns (Mike Cohn), named as on screen, with what each one slices. */
export const SPLIT_PATTERN_LABELS: Record<SplitPattern, { label: string; hint: string }> = {
  spike: { label: 'Spike', hint: 'une recherche bornée dans le temps pour lever une inconnue' },
  paths: { label: 'Chemins', hint: 'les différents chemins vers le même but, un par tranche' },
  interfaces: { label: 'Interfaces', hint: 'un support ou une interface à la fois' },
  data: { label: 'Données', hint: 'un sous-ensemble des données d’abord' },
  rules: { label: 'Règles', hint: 'des règles métier relâchées d’abord, ajoutées ensuite' },
};

/** Points in the team's time. */
export interface TeamTime {
  /** Share of one sprint (points / velocity). */
  sprintShare: number;
  /** Team weeks (sprint share × sprint length). */
  teamWeeks: number;
  /** Share of the current cycle's capacity. */
  cycleShare: number;
}

/** Points converted with the team's velocity and cycle capacity. */
export function teamTime(points: number, team: Team): TeamTime {
  const sprintShare = points / team.velocityPointsPerSprint;
  return {
    sprintShare,
    teamWeeks: sprintShare * team.sprintWeeks,
    cycleShare: points / team.cycle.capacityPoints,
  };
}

const oneDecimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });

/** « 8 points ≈ 31 % d’un sprint, soit 0,6 semaine d’équipe (vélocité 26 points par sprint de 2 semaines) ». */
export function describeTeamTime(points: number, team: Team): string {
  const t = teamTime(points, team);
  const weeks = oneDecimal.format(t.teamWeeks);
  return `${points} point${points > 1 ? 's' : ''} ≈ ${percent.format(t.sprintShare)} d’un sprint, soit ${weeks} semaine${t.teamWeeks >= 2 ? 's' : ''} d’équipe (vélocité ${team.velocityPointsPerSprint} points par sprint de ${team.sprintWeeks} semaines) et ${percent.format(t.cycleShare)} de la capacité du ${team.cycle.label.split(' :')[0]?.toLowerCase() ?? 'cycle'}.`;
}

/** « 13 points », « 1 point ». */
function points(n: number): string {
  return `${n} point${n > 1 ? 's' : ''}`;
}

/** The slices of a split against the estimate of the story. */
export interface SplitTotal {
  /** The points of each slice, in order. */
  slices: number[];
  /** Their sum. */
  total: number;
  /** The estimate of the story. */
  estimate: number;
  /** « 2 + 5 + 3 + 5 = 15 points ». */
  sum: string;
  /**
   * When the slices do not add up to the estimate, what the PO should do about it: « Le découpage
   * révèle 15 points pour une story estimée à 13 : à réestimer en affinage. » Else null.
   */
  gap: string | null;
}

/**
 * The sum of a split's slices next to the estimate. A gap is shown, not hidden: the check
 * `split-sum` only warns beyond 25 % (seen on 20/11: 2 + 5 + 3 + 5 = 15 for a story of 13), and a
 * PO who adds up the slices must read why first. Null without a split.
 */
export function splitTotal(story: Pick<UserStory, 'split' | 'estimation'>): SplitTotal | null {
  const slices = story.split?.stories.map((s) => s.points) ?? [];
  if (slices.length === 0) return null;
  const total = slices.reduce((n, p) => n + p, 0);
  const estimate = story.estimation.points;
  return {
    slices,
    total,
    estimate,
    sum: `${slices.join(' + ')} = ${points(total)}`,
    gap:
      total === estimate
        ? null
        : `Le découpage révèle ${points(total)} pour une story estimée à ${estimate} : à réestimer en affinage.`,
  };
}
