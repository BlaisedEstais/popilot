import { describe, expect, it } from 'vitest';
import proxy, { type PagesProxyEnv } from '../src/pages-proxy.ts';

/** A fake gateway: records the request it gets, answers 200. */
function fakeGateway() {
  const seen: Request[] = [];
  const env: PagesProxyEnv = {
    GATEWAY: {
      fetch(request) {
        seen.push(request);
        return Promise.resolve(new Response('ok', { status: 200 }));
      },
    },
  };
  return { env, seen };
}

describe('the short address (Pages project popilot)', () => {
  it('hands the request itself to the gateway: same URL, headers, method and body', async () => {
    const { env, seen } = fakeGateway();
    const request = new Request('https://popilot.pages.dev/_world/reset', {
      method: 'POST',
      headers: { origin: 'https://popilot.pages.dev', cookie: 'popilot_world=w1' },
      body: '{}',
    });
    const res = await proxy.fetch(request, env);
    expect(res.status).toBe(200);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBe(request);
  });

  it('passes the canonical address and a local one through, query included', async () => {
    const { env, seen } = fakeGateway();
    await proxy.fetch(new Request('https://popilot.pages.dev/popilot/mcp?x=1'), env);
    await proxy.fetch(new Request('http://localhost:8788/'), env);
    expect(seen.map((r) => r.url)).toEqual([
      'https://popilot.pages.dev/popilot/mcp?x=1',
      'http://localhost:8788/',
    ]);
  });

  it('sends a deployment’s own address to the canonical one (one origin, one world)', async () => {
    const { env, seen } = fakeGateway();
    const res = await proxy.fetch(
      new Request('https://3f2a1b9c.popilot.pages.dev/jalon/?a=b'),
      env,
    );
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('https://popilot.pages.dev/jalon/?a=b');
    expect(seen).toHaveLength(0);
  });

  it('does not take a look-alike host for its own', async () => {
    const { env, seen } = fakeGateway();
    await proxy.fetch(new Request('https://evilpopilot.pages.dev/'), env);
    expect(seen).toHaveLength(1);
  });
});
