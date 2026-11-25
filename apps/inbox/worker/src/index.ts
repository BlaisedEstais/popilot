/**
 * The mailbox's Worker (`popilot-inbox`), private, reached through the gateway under `/inbox/` and
 * by POpilot's service binding (docs/v2/architecture.md § 5): its page (the front of `apps/inbox`),
 * `/api/health`, and the rest to the world's `Mailbox` (API, change feed, live channel, MCP).
 * What it does: `apps/inbox/README.md`.
 */
import { type ToolEnv, ToolObject, toolWorker } from '@popilot/tool-kit/worker';
import { inboxSpec } from './api.ts';

/** Camille's mailbox in one world at one generation (SQLite). */
export class Mailbox extends ToolObject<ToolEnv> {
  constructor(ctx: DurableObjectState, env: ToolEnv) {
    super(ctx, env, inboxSpec);
  }
}

export default toolWorker('inbox');
