/**
 * The signal to POpilot (docs/v2/architecture.md § 6, « le flux fait foi, le signal réveille »):
 * after a write that succeeded on a tool (`POST`, `PUT`, `PATCH`, `DELETE` answered 2xx on
 * `/<tool>/api/…` or `/<tool>/mcp`), the gateway tells POpilot, without any content, that this tool
 * changed in this world: `POST /internal/nudge { tool }`. POpilot then reads the tool's change feed
 * from its cursor. The signal leaves after the answer (`ctx.waitUntil`): it never delays the page,
 * and an error (POpilot down, or without that route yet) is ignored, since the feed is read again
 * when the dashboard connects and at each hourly check.
 *
 * A tool may say that a write changed nothing (an MCP call that only read): `x-popilot-changed: 0`
 * on its answer, and no signal leaves. Pure (no Workers API): tested on Node.
 */
import type { AppId } from '@popilot/platform/apps';
import { GENERATION_HEADER, WORLD_HEADER, type WorldRef } from '@popilot/platform/world';

/** The header a tool sets to `0` on a write-shaped request that changed nothing. */
export const CHANGED_HEADER = 'x-popilot-changed';
/** Where POpilot hears the signal (an internal path: the gateway never routes `/internal/` from outside). */
export const NUDGE_URL = 'https://popilot.internal/internal/nudge';

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** What the gateway needs of a service binding here (a `Fetcher`). */
export interface NudgeTarget {
  fetch(input: string, init: RequestInit): Promise<Response>;
}

/** Whether an answer of an app is a write that POpilot should hear about. */
export function shouldNudge(
  app: AppId,
  method: string,
  path: string,
  response: { status: number; headers: Headers },
): boolean {
  if (app === 'popilot') return false;
  if (!WRITES.has(method.toUpperCase())) return false;
  if (response.status < 200 || response.status >= 300) return false;
  const pathname = path.split('?')[0] ?? '';
  if (!pathname.startsWith('/api/') && pathname !== '/mcp') return false;
  return response.headers.get(CHANGED_HEADER) !== '0';
}

/** Sends the signal; never throws, whatever POpilot answers. */
export async function nudge(target: NudgeTarget, world: WorldRef, tool: AppId): Promise<boolean> {
  try {
    const res = await target.fetch(NUDGE_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [WORLD_HEADER]: world.world,
        [GENERATION_HEADER]: String(world.generation),
      },
      body: JSON.stringify({ tool }),
    });
    await res.body?.cancel();
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * After an app answered: when it was a write, the signal is scheduled to leave after the answer
 * (`waitUntil`), and this returns at once. True when a signal was scheduled.
 */
export function scheduleNudge(
  ctx: { waitUntil(promise: Promise<unknown>): void },
  target: NudgeTarget,
  world: WorldRef,
  app: AppId,
  method: string,
  path: string,
  response: { status: number; headers: Headers },
): boolean {
  if (!shouldNudge(app, method, path, response)) return false;
  ctx.waitUntil(nudge(target, world, app));
  return true;
}
