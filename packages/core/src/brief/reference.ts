/**
 * « What changed » needs a reference. Two rules, written here and shown on screen:
 * - **The photo**: the most recent photo of the ranking that differs from now (a move in the
 *   diff of « Arbitrer », or a feedback analyzed after it). A photo taken right after an import
 *   (« Après le courrier du jour ») equals the current state: the one before it is used, so the
 *   brief always shows the last real change. The moves are those of that photo.
 * - **The window of new feedbacks**: the feedbacks analyzed after that photo and absent from it
 *   (a feedback enters Boussole when it is analyzed); without any, the last 7 days before
 *   `demoToday` (demo dates, so that the morning brief speaks of the week).
 * The real time of the photo and of the analyses only selects the feedbacks: neither is sent to
 * the model (the prompt stays identical for the same state, so the replay works).
 */
import type { Feedback, FeedbackAnalysis } from '../feedback.ts';
import { addDays, formatShortDay, parisDayOf } from '../needs/dates.ts';
import type { RankChange, RankingSnapshot, ScoringRow, Weights } from '../prioritization.ts';
import { diffRankings, type EvidenceLabel } from '../scoring/snapshot.ts';
import type { Team } from '../workspace.ts';
import type { BriefBaseline, BriefWindow } from './schema.ts';

/** Days of the window when nothing arrived since the photo. */
export const WINDOW_DAYS = 7;

/** The feedbacks analyzed after a photo and absent from it, newest first. */
export function arrivedAfter(
  photo: Pick<RankingSnapshot, 'takenAt' | 'rows'>,
  feedbacks: readonly Feedback[],
  analyses: readonly FeedbackAnalysis[],
): Feedback[] {
  const known = new Set(photo.rows.flatMap((r) => r.evidenceIds));
  const at = Date.parse(photo.takenAt);
  const analyzedAt = new Map(analyses.map((a) => [a.feedbackId, Date.parse(a.analyzedAt)]));
  return feedbacks
    .filter((f) => !known.has(f.id) && (analyzedAt.get(f.id) ?? Number.NEGATIVE_INFINITY) > at)
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || b.id.localeCompare(a.id));
}

/** The reference of the brief. */
export interface BriefReference {
  /** The photo the moves come from, or null. */
  baseline: (BriefBaseline & { rows: ScoringRow[] }) | null;
  /** Moves since the photo, as « Arbitrer » computes them (weighted score, current weights). */
  moves: RankChange[];
  /** The window of new feedbacks. */
  window: BriefWindow;
}

/** What the reference needs. */
export interface ReferenceInput {
  snapshots: readonly RankingSnapshot[];
  rows: readonly ScoringRow[];
  weights: Weights;
  objectiveFocus: string | null;
  team: Team;
  feedbacks: readonly Feedback[];
  analyses: readonly FeedbackAnalysis[];
  demoToday: string;
  /** How a feedback is named in a move (« mail, Groupe Ardanel »). */
  label: EvidenceLabel;
}

/** The reference photo, its moves and the window of new feedbacks. */
export function briefReference(input: ReferenceInput): BriefReference {
  const diffWith = (photo: RankingSnapshot) =>
    diffRankings(photo.rows, input.rows, {
      framework: 'weighted',
      weights: input.weights,
      objectiveFocus: input.objectiveFocus,
      team: input.team,
      fromSnapshotId: photo.id,
      toSnapshotId: 'current',
      label: input.label,
    }).changes;
  let chosen: { photo: RankingSnapshot; moves: RankChange[]; arrived: Feedback[] } | null = null;
  for (let i = input.snapshots.length - 1; i >= 0; i -= 1) {
    const photo = input.snapshots[i] as RankingSnapshot;
    const moves = diffWith(photo);
    const arrived = arrivedAfter(photo, input.feedbacks, input.analyses);
    if (moves.length > 0 || arrived.length > 0) {
      chosen = { photo, moves, arrived };
      break;
    }
  }
  const last = input.snapshots.at(-1);
  if (!chosen && last) chosen = { photo: last, moves: [], arrived: [] };

  let window: BriefWindow;
  if (chosen && chosen.arrived.length > 0) {
    const days = chosen.arrived.map((f) => parisDayOf(f.receivedAt)).sort();
    window = {
      kind: 'photo',
      label: `depuis la photo « ${chosen.photo.label} »`,
      from: days[0] as string,
      to: days.at(-1) as string,
      feedbackIds: chosen.arrived.map((f) => f.id),
    };
  } else {
    const to = input.demoToday;
    const from = addDays(to, -(WINDOW_DAYS - 1));
    const inWindow = input.feedbacks
      .filter((f) => {
        const day = parisDayOf(f.receivedAt);
        return day >= from && day <= to;
      })
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || b.id.localeCompare(a.id));
    window = {
      kind: 'days',
      label: `du ${formatShortDay(from)} au ${formatShortDay(to)} (${WINDOW_DAYS} derniers jours)`,
      from,
      to,
      feedbackIds: inWindow.map((f) => f.id),
    };
  }
  return {
    baseline: chosen
      ? {
          id: chosen.photo.id,
          label: chosen.photo.label,
          takenAt: chosen.photo.takenAt,
          rows: chosen.photo.rows,
        }
      : null,
    moves: chosen?.moves ?? [],
    window,
  };
}
