/**
 * The writing chain as it runs, with the panel shared by every long task (steps: rédaction,
 * relecture, révision, contrôles; what each found, its cost and duration; « Arrêter »; the error
 * in words with « Réessayer »).
 */
import type { JobView } from '@popilot/core/job.ts';
import { jobsApi } from '../jobs/api.ts';
import { JobPanel } from '../jobs/job-panel.tsx';
import { STEP_HINTS } from './labels.ts';

/** Progress of a writing, with « Réessayer » when it failed. */
export function RunProgress({ run, onRetry }: { run: JobView; onRetry?: () => void }) {
  return (
    <div data-testid="run-progress">
      <JobPanel
        job={run}
        stepHints={STEP_HINTS}
        onCancel={() => void jobsApi.cancel(run.id)}
        {...(onRetry ? { onRetry } : {})}
      />
    </div>
  );
}
