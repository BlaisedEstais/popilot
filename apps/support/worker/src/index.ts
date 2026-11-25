/**
 * The help desk's Worker (`popilot-support`), private, reached through the gateway under
 * `/support/` and by POpilot's service binding (docs/v2/architecture.md § 5): its page (the front
 * of `apps/support`), `/api/health`, and the rest to the world's `SupportDesk` (API, change feed,
 * live channel, MCP). What it does: `apps/support/README.md`.
 */
import { type ToolEnv, ToolObject, toolWorker } from '@popilot/tool-kit/worker';
import { supportSpec } from './api.ts';

/** The help desk of one world at one generation (SQLite). */
export class SupportDesk extends ToolObject<ToolEnv> {
  constructor(ctx: DurableObjectState, env: ToolEnv) {
    super(ctx, env, supportSpec);
  }
}

export default toolWorker('support');
