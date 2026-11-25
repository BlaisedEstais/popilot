/**
 * Public surface of the model layer, for the blocks (`src/server`, `src/ingest`, evals, scripts).
 * The browser never imports it (the keys stay on the server).
 */
export {
  type AiClient,
  createAiClient,
  type RunTaskOptions,
  type RunTextOptions,
  type StreamTaskOptions,
  type TaskResult,
} from './client.ts';
export {
  BACKUP_MODELS,
  type Effort,
  MODELS,
  TASKS,
  type TaskConfig,
  type TaskName,
} from './config.ts';
export { AiError } from './errors.ts';
export { asSeenByModel, UNTRUSTED_DATA_RULE, untrusted } from './prompt.ts';
export { structuredOutputProblems } from './schema-check.ts';
