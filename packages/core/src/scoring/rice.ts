/**
 * RICE (Sean McBride, Intercom, 2018): score = reach × impact × confidence ÷ effort.
 * Two adaptations, said on screen: the reach counts distinct accounts over 90 days (computed from
 * the evidence), and the effort, estimated in story points, is converted into team-weeks with the
 * workspace velocity (Intercom counts person-months; the ranking is the same, the unit readable).
 */
import type { ScoringRow } from '../prioritization.ts';
import type { Team } from '../workspace.ts';
import { dec1, IMPACT_LABEL, percent, plural } from './format.ts';
import { effortWeeks } from './items.ts';

/** The RICE score, or null while the impact or the effort is unknown. */
export function riceScore(row: ScoringRow, team: Team): number | null {
  if (row.impact === null || row.effortPoints === null) return null;
  return (row.reach * row.impact * row.confidence) / effortWeeks(row.effortPoints, team);
}

/** The RICE numerator (« impact total »: reach × impact × confidence), or null without impact. */
export function riceValue(row: ScoringRow): number | null {
  return row.impact === null ? null : row.reach * row.impact * row.confidence;
}

/** « 9 comptes × 3 (massif) × 80 % ÷ 0,6 sem. = 35,1 ». */
export function riceFormula(row: ScoringRow, team: Team): string {
  const reach = plural(row.reach, 'compte');
  const impact =
    row.impact === null
      ? 'impact à proposer'
      : `${String(row.impact).replace('.', ',')} (${IMPACT_LABEL[row.impact]})`;
  const effort =
    row.effortPoints === null
      ? 'effort à estimer'
      : `${dec1(effortWeeks(row.effortPoints, team))} sem. (${plural(row.effortPoints, 'point')})`;
  const score = riceScore(row, team);
  return `${reach} × ${impact} × ${percent(row.confidence)} ÷ ${effort} = ${score === null ? 'non calculable' : dec1(score)}`;
}

/** « 1 semaine d'équipe = 13 points (vélocité 26 points par sprint de 2 semaines) ». */
export function velocityText(team: Team): string {
  const perWeek = team.velocityPointsPerSprint / team.sprintWeeks;
  return `1 semaine d’équipe = ${dec1(perWeek)} points (vélocité ${dec1(team.velocityPointsPerSprint)} points par sprint de ${plural(team.sprintWeeks, 'semaine')})`;
}
