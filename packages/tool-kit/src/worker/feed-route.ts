/**
 * `GET /api/changes?since=<seq>&limit=<n>`: a tool's change feed (docs/v2/architecture.md § 6),
 * the same on every source tool. POpilot keeps its cursor (`next`) per tool.
 */
import type { AppId } from '@popilot/platform/apps';
import type { ToolBase } from '../store/base.ts';
import { json, type Router } from './http.ts';

export function addFeedRoute(router: Router, base: ToolBase, tool: AppId): Router {
  return router.get('/api/changes', ({ url }) => {
    const since = Number(url.searchParams.get('since') ?? '0');
    const limit = Number(url.searchParams.get('limit') ?? '100');
    return json({
      tool,
      clock: base.clock.now(),
      head: base.feed.head(),
      ...base.feed.since(since, limit),
    });
  });
}
