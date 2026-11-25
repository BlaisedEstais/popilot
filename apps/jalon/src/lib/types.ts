/**
 * The shapes of Jalon's API, from the Worker's own modules (type only: nothing of the Worker is
 * bundled in the page).
 */
import type { Jalon } from '@popilot/world-data/jalon';
import type { Planning, PlanningTask } from '../../worker/src/planning.ts';
import type { Task, TaskUpdate } from '../../worker/src/store.ts';
import type {
  bootstrap,
  ProjectSummary,
  progressSummary,
  slippageAlerts,
  splitSuggestions,
} from '../../worker/src/views.ts';

export type { Planning, PlanningTask, ProjectSummary, Task, TaskUpdate };
export type Bootstrap = ReturnType<typeof bootstrap>;
export type Member = Jalon['members'][number];
export type Settings = Jalon['settings'];
export type AiFeature = Jalon['aiFeatures'][number];
export type ProgressSummary = NonNullable<ReturnType<typeof progressSummary>>;
export type SlippageAlert = ReturnType<typeof slippageAlerts>[number];
export type SplitSuggestions = ReturnType<typeof splitSuggestions>;
export type TaskStatus = Task['status'];
