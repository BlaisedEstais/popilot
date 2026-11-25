import { describe, expect, it } from 'vitest';
import { NUDGE_URL, type NudgeTarget, nudge, scheduleNudge, shouldNudge } from '../src/nudge.ts';

const world = { world: 'waaaaaaaaaaaaaaaaaaaaaaaaaa', generation: 3 };
const ok = (headers: Record<string, string> = {}) => ({
  status: 201,
  headers: new Headers(headers),
});

/** A fake POpilot: records what it hears, answers as told. */
function fakePopilot(answer: () => Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const target: NudgeTarget = {
    fetch(url, init) {
      calls.push({ url, init });
      return answer();
    },
  };
  return { target, calls };
}

describe('shouldNudge', () => {
  it('wakes POpilot after a write that succeeded on a tool’s API or MCP', () => {
    expect(shouldNudge('support', 'POST', '/api/tickets/48262/messages', ok())).toBe(true);
    expect(shouldNudge('inbox', 'PATCH', '/api/threads/thr-1?x=1', ok())).toBe(true);
    expect(shouldNudge('feedback', 'DELETE', '/api/items/c-1', ok())).toBe(true);
    expect(shouldNudge('feedback', 'post', '/mcp', ok())).toBe(true);
  });

  it('stays quiet for a read, a failure, a page, POpilot itself, or a call that changed nothing', () => {
    expect(shouldNudge('support', 'GET', '/api/tickets', ok())).toBe(false);
    expect(
      shouldNudge('support', 'POST', '/api/tickets', { status: 400, headers: new Headers() }),
    ).toBe(false);
    expect(shouldNudge('support', 'POST', '/', ok())).toBe(false);
    expect(shouldNudge('support', 'POST', '/apix', ok())).toBe(false);
    expect(shouldNudge('popilot', 'POST', '/api/live-test', ok())).toBe(false);
    expect(shouldNudge('support', 'POST', '/mcp', ok({ 'x-popilot-changed': '0' }))).toBe(false);
  });
});

describe('nudge', () => {
  it('sends the tool, without content, in the world of the write', async () => {
    const { target, calls } = fakePopilot(async () => new Response(null, { status: 202 }));
    expect(await nudge(target, world, 'support')).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(NUDGE_URL);
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ tool: 'support' });
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get('x-popilot-world')).toBe(world.world);
    expect(headers.get('x-popilot-generation')).toBe('3');
  });

  it('ignores an error: POpilot down, or without its route yet', async () => {
    const down = fakePopilot(() => Promise.reject(new Error('no such service')));
    await expect(nudge(down.target, world, 'inbox')).resolves.toBe(false);
    const missing = fakePopilot(async () => new Response('{}', { status: 404 }));
    await expect(nudge(missing.target, world, 'inbox')).resolves.toBe(false);
  });
});

describe('scheduleNudge', () => {
  it('never holds the answer: the signal goes to waitUntil, and the call returns at once', () => {
    const pending = fakePopilot(() => new Promise<Response>(() => {}));
    const waited: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => void waited.push(p) };
    const scheduled = scheduleNudge(
      ctx,
      pending.target,
      world,
      'feedback',
      'POST',
      '/api/comments',
      ok(),
    );
    expect(scheduled).toBe(true);
    expect(waited).toHaveLength(1);
    expect(pending.calls).toHaveLength(1);
  });

  it('schedules nothing for a read', () => {
    const { target, calls } = fakePopilot(async () => new Response(null));
    const waited: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => void waited.push(p) };
    expect(scheduleNudge(ctx, target, world, 'support', 'GET', '/api/meta', ok())).toBe(false);
    expect(waited).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });
});
