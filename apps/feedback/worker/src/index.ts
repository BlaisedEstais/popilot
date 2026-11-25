/**
 * The feedback tool's Worker (`popilot-feedback`), private, reached through the gateway under
 * `/feedback/` and by POpilot's service binding (docs/v2/architecture.md § 5): its page (the front
 * of `apps/feedback`), `/api/health`, and the rest to the world's `FeedbackHub` (API, change feed,
 * live channel, MCP). What it does: `apps/feedback/README.md`.
 */
import { type ToolEnv, ToolObject, toolWorker } from '@popilot/tool-kit/worker';
import { feedbackSpec } from './api.ts';

/** The customer feedback of one world at one generation (SQLite). */
export class FeedbackHub extends ToolObject<ToolEnv> {
  constructor(ctx: DurableObjectState, env: ToolEnv) {
    super(ctx, env, feedbackSpec);
  }
}

export default toolWorker('feedback');
