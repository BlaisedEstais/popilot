/**
 * What a ticket or a version costs to build with Claude Code, in euros, next to its estimate in
 * API-equivalent dollars (Blaise's feedback, 25/11). The estimate stays in dollars of the Claude
 * API (`costEstimateUsd`, at the rate of the delivered tickets of the same size); a team on a
 * Claude subscription pays the plan, not the API: one dollar of API-equivalent use costs the plan's
 * price divided by the use it covers.
 *
 * The plan: 180 € HT a month. The use it covered, measured: about 1 920 $ of API-equivalent a week,
 * so 1 920 × 52 / 12 ≈ 8 320 $ a month, and 1 $ of API ≈ 0,0216 € on the plan. 43,50 $ ≈ 0,94 €.
 * One place for these numbers: the screens and the tests read them here.
 */

/** The Claude plan, in euros before tax, per month. */
export const CLAUDE_PLAN_EUR_PER_MONTH = 180;

/** The API-equivalent use the plan covered, measured, in dollars per week. */
export const CLAUDE_PLAN_API_USD_PER_WEEK = 1920;

/** The same use per month: 52 weeks over 12 months (≈ 8 320 $). */
export const CLAUDE_PLAN_API_USD_PER_MONTH = (CLAUDE_PLAN_API_USD_PER_WEEK * 52) / 12;

/** Euros on the plan for one dollar of API-equivalent use (≈ 0,0216 €). */
export const EUR_PER_API_USD = CLAUDE_PLAN_EUR_PER_MONTH / CLAUDE_PLAN_API_USD_PER_MONTH;

/** An estimate in API-equivalent dollars, in euros on the Claude plan (« via Claude Code »). */
export function claudeCodeEur(apiUsd: number): number {
  return apiUsd * EUR_PER_API_USD;
}
