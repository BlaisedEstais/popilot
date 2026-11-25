/**
 * The weekly series of a need and its trend, by an explicit rule (cahier des charges § 5.1),
 * computed on the Paris days of its occurrences and aligned on `demoToday`:
 * - **émergent** : at least 3 occurrences over the last 7 days (demoToday included), and at least
 *   twice the weekly mean of the 4 weeks before them;
 * - **en baisse** : no occurrence for 21 days, after at least 4 in the 6 weeks before (our own rule:
 *   a need that was coming back often and has gone quiet, written next to the badge);
 * - **stable** otherwise.
 * A heuristic on small numbers, not a statistical test: the explanation says so by giving the figures.
 */
import type { Trend, TrendFigures, WeeklyCount } from '../need.ts';
import { addDays, formatNumberFr, formatShortDay } from './dates.ts';

/** The parameters of the rule, in one place (the evals and the screen read them here). */
export const TREND_RULE = {
  /** Length of the recent window, in days (demoToday included). */
  recentDays: 7,
  /** Minimum number of occurrences in the recent window to be emerging. */
  minRecent: 3,
  /** The recent window must reach this multiple of the weekly mean before it. */
  ratio: 2,
  /** Weeks of the baseline, just before the recent window. */
  baselineWeeks: 4,
  /** Declining: days without any occurrence, demoToday included. */
  decliningQuietDays: 21,
  /** Declining: weeks looked at before the quiet days. */
  decliningPriorWeeks: 6,
  /** Declining: minimum number of occurrences in those weeks. */
  decliningMinPrior: 4,
  /** Windows in the weekly series shown on screen (10 weeks: the whole demo period). */
  seriesWeeks: 10,
} as const;

/** The 7-day windows of the series, oldest first, the last one ending on `today`. */
export function weeklySeries(
  days: readonly string[],
  today: string,
  weeks: number = TREND_RULE.seriesWeeks,
): WeeklyCount[] {
  const series: WeeklyCount[] = [];
  for (let k = weeks - 1; k >= 0; k -= 1) {
    const end = addDays(today, -7 * k);
    const start = addDays(end, -6);
    series.push({ weekStart: start, count: days.filter((d) => d >= start && d <= end).length });
  }
  return series;
}

/** The trend of a need, its explanation in French, and the figures behind it. */
export function trendOf(
  days: readonly string[],
  today: string,
): { trend: Trend; explanation: string; figures: TrendFigures } {
  const windowStart = addDays(today, -(TREND_RULE.recentDays - 1));
  const baselineEnd = addDays(windowStart, -1);
  const baselineStart = addDays(baselineEnd, -(7 * TREND_RULE.baselineWeeks - 1));
  const last7Days = days.filter((d) => d >= windowStart && d <= today).length;
  const baseline = days.filter((d) => d >= baselineStart && d <= baselineEnd).length;
  const previousWeeklyMean = baseline / TREND_RULE.baselineWeeks;
  const figures: TrendFigures = { last7Days, previousWeeklyMean, windowStart, windowEnd: today };

  const emerging =
    last7Days >= TREND_RULE.minRecent && last7Days >= TREND_RULE.ratio * previousWeeklyMean;
  const quietStart = addDays(today, -(TREND_RULE.decliningQuietDays - 1));
  const priorEnd = addDays(quietStart, -1);
  const priorStart = addDays(priorEnd, -(7 * TREND_RULE.decliningPriorWeeks - 1));
  const quiet = days.filter((d) => d >= quietStart && d <= today).length;
  const prior = days.filter((d) => d >= priorStart && d <= priorEnd).length;
  const declining = !emerging && quiet === 0 && prior >= TREND_RULE.decliningMinPrior;

  const plural = (n: number) => `${formatNumberFr(n)} occurrence${n >= 2 ? 's' : ''}`;
  const facts = `${plural(last7Days)} du ${formatShortDay(windowStart)} au ${formatShortDay(today)}, contre ${formatNumberFr(previousWeeklyMean)} par semaine en moyenne sur les ${TREND_RULE.baselineWeeks} semaines précédentes`;

  if (days.length === 0) {
    return { trend: 'stable', explanation: 'Stable : aucune occurrence pour l’instant.', figures };
  }
  if (emerging) {
    return {
      trend: 'emerging',
      explanation: `Émergent : ${facts}. Règle : au moins ${TREND_RULE.minRecent} occurrences sur les ${TREND_RULE.recentDays} derniers jours et au moins ${TREND_RULE.ratio} fois la moyenne des ${TREND_RULE.baselineWeeks} semaines d’avant.`,
      figures,
    };
  }
  if (declining) {
    return {
      trend: 'declining',
      explanation: `En baisse : aucune occurrence depuis ${TREND_RULE.decliningQuietDays} jours (depuis le ${formatShortDay(quietStart)}), après ${plural(prior)} dans les ${TREND_RULE.decliningPriorWeeks} semaines d’avant. Règle : plus rien depuis ${TREND_RULE.decliningQuietDays} jours alors qu’il y en avait eu au moins ${TREND_RULE.decliningMinPrior} dans les ${TREND_RULE.decliningPriorWeeks} semaines précédentes.`,
      figures,
    };
  }
  return {
    trend: 'stable',
    explanation: `Stable : ${facts}. Pour être émergent, il faudrait au moins ${TREND_RULE.minRecent} occurrences sur ${TREND_RULE.recentDays} jours et au moins ${TREND_RULE.ratio} fois la moyenne d’avant.`,
    figures,
  };
}
