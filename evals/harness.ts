/**
 * The eval harness: suites that run the pipelines on the annotated dataset (`verite-terrain.json`)
 * and score them. Each block adds its suite in `evals/suites/<name>.ts` and lists it in
 * `evals/run.ts`. A suite receives the dataset and the model layer, and returns its metrics and a
 * Markdown section; the harness adds the cost of the run (from the ledger) and writes the dated
 * report in `evals/rapports/`.
 */
import type { AiClient } from '@popilot/ai/client.ts';
import type { GroundTruth } from '@popilot/core/ground-truth.ts';
import type { Workspace } from '@popilot/core/workspace.ts';

/** What a suite receives. */
export interface EvalContext {
  /** The company context. */
  workspace: Workspace;
  /** The annotations. */
  groundTruth: GroundTruth;
  /** Directory of the dataset (its `sources/` and `live/`). */
  dataDir: string;
  /** Which dataset: the demo, or the small test dataset. */
  source: 'demo' | 'fixture';
  /** The model layer (its calls go to the ledger). */
  ai: AiClient;
}

/** What a suite returns. */
export interface EvalOutcome {
  /** Figures (precision, recall, accuracy…), named in French. */
  metrics: Record<string, number | string>;
  /** Details in Markdown (tables of errors, examples). */
  details: string;
  /** True when the suite meets its own threshold. */
  passed: boolean;
}

/** An eval suite. */
export interface EvalSuite {
  /** Short name, used on the command line (`pnpm eval analyse`). */
  name: string;
  /** What it measures, in French. */
  description: string;
  /** Runs it. */
  run(context: EvalContext): Promise<EvalOutcome>;
}
