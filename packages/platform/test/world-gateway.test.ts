import { describe, expect, it } from 'vitest';
import { APP_IDS, APPS, DEPLOY_ORDER } from '../src/apps.ts';
import {
  appRequestUrl,
  forwardedHeaders,
  readCookie,
  routeRequest,
  withoutCookie,
  worldCookie,
} from '../src/gateway.ts';
import {
  GENERATION_HEADER,
  isMcpPath,
  isWorldId,
  MOUNT_HEADER,
  newWorldId,
  parseMcpToken,
  readWorldHeaders,
  shortWorldId,
  WORLD_COOKIE,
  WORLD_HEADER,
  worldObjectName,
} from '../src/world.ts';

const url = (path: string) => new URL(path, 'https://popilot.example.workers.dev');

describe('world ids', () => {
  it('are 27 characters of base32 after a « w », all different', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newWorldId()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^w[a-z2-7]{26}$/);
  });

  it('use every bit of the random bytes they are given', () => {
    expect(newWorldId((b) => b.fill(0))).toBe(`w${'a'.repeat(26)}`);
    expect(newWorldId((b) => b.fill(255))).toBe(`w${'7'.repeat(26)}`);
  });

  it('are checked by shape', () => {
    expect(isWorldId(newWorldId())).toBe(true);
    for (const bad of [
      null,
      undefined,
      '',
      'w123',
      `x${'a'.repeat(26)}`,
      `w${'A'.repeat(26)}`,
      `w${'a'.repeat(27)}`,
    ])
      expect(isWorldId(bad)).toBe(false);
  });

  it('name each app’s object after the world and its generation', () => {
    expect(worldObjectName({ world: 'wabc', generation: 3 })).toBe('wabc:3');
    expect(shortWorldId('wabcdefghijklmnopqrstuvwxyz')).toBe('wabc…xyz');
  });

  it('are read from the gateway’s headers, never from malformed ones', () => {
    const id = newWorldId();
    const ok = new Headers({ [WORLD_HEADER]: id, [GENERATION_HEADER]: '2' });
    expect(readWorldHeaders(ok)).toEqual({ world: id, generation: 2 });
    expect(readWorldHeaders(new Headers())).toBeNull();
    expect(
      readWorldHeaders(new Headers({ [WORLD_HEADER]: id, [GENERATION_HEADER]: '0' })),
    ).toBeNull();
    expect(
      readWorldHeaders(new Headers({ [WORLD_HEADER]: id, [GENERATION_HEADER]: '1.5' })),
    ).toBeNull();
    expect(
      readWorldHeaders(new Headers({ [WORLD_HEADER]: 'nope', [GENERATION_HEADER]: '1' })),
    ).toBeNull();
  });
});

describe('the apps', () => {
  it('each have a mount, a private Worker and a binding of their own', () => {
    const mounts = new Set(APP_IDS.map((id) => APPS[id].mount));
    const workers = new Set(APP_IDS.map((id) => APPS[id].worker));
    const bindings = new Set(APP_IDS.map((id) => APPS[id].binding));
    expect([mounts.size, workers.size, bindings.size]).toEqual([7, 7, 7]);
    for (const id of APP_IDS) expect(APPS[id].mount).toBe(`/${id}/`);
  });

  it('deploy after what they bind to: the tools, then POpilot, then the shell', () => {
    expect(DEPLOY_ORDER.at(-1)).toBe('shell');
    expect(DEPLOY_ORDER.at(-2)).toBe('popilot');
    expect([...DEPLOY_ORDER].sort()).toEqual([...APP_IDS, 'shell'].sort());
  });
});

describe('routeRequest', () => {
  it('serves the fake browser at the root and the world’s API under /_world', () => {
    expect(routeRequest(url('/'))).toEqual({ kind: 'shell', path: '/' });
    expect(routeRequest(url('/_world'))).toEqual({ kind: 'world', path: '/_world' });
    expect(routeRequest(url('/_world/reset'))).toEqual({ kind: 'world', path: '/_world/reset' });
    expect(routeRequest(url('/_worldly'))).toEqual({ kind: 'shell', path: '/_worldly' });
  });

  it('passes an app its path without the mount, query included', () => {
    expect(routeRequest(url('/jalon/projets/42?vue=gantt'))).toEqual({
      kind: 'app',
      app: 'jalon',
      path: '/projets/42?vue=gantt',
      needsWorld: true,
    });
    expect(routeRequest(url('/popilot/'))).toMatchObject({
      kind: 'app',
      app: 'popilot',
      path: '/',
    });
    expect(routeRequest(url('/popilot/ws'))).toMatchObject({ path: '/ws', needsWorld: true });
    expect(routeRequest(url('/support/mcp'))).toMatchObject({ path: '/mcp', needsWorld: true });
  });

  it('does not look the world up for built files', () => {
    for (const path of [
      '/jalon/assets/index-3f2a.js',
      '/popilot/fonts/geist.woff2',
      '/inbox/favicon.svg',
    ])
      expect(routeRequest(url(path))).toMatchObject({ kind: 'app', needsWorld: false });
  });

  it('redirects an app without its trailing slash, and hides the apps’ internal paths', () => {
    expect(routeRequest(url('/jalon?x=1'))).toEqual({ kind: 'redirect', location: '/jalon/?x=1' });
    expect(routeRequest(url('/popilot/internal/events'))).toEqual({ kind: 'not-found' });
    expect(routeRequest(url('/popilot/internal'))).toEqual({ kind: 'not-found' });
  });

  it('leaves unknown first segments to the shell', () => {
    expect(routeRequest(url('/jalonx/'))).toEqual({ kind: 'shell', path: '/jalonx/' });
    expect(routeRequest(url('/favicon.ico'))).toEqual({ kind: 'shell', path: '/favicon.ico' });
  });
});

describe('the URL an app receives', () => {
  it('keeps the gateway’s host whatever the path', () => {
    const origin = 'https://popilot.example.workers.dev';
    expect(appRequestUrl(origin, '/api/x?y=1').href).toBe(`${origin}/api/x?y=1`);
    const tricky = appRequestUrl(origin, '//evil.example/api/x');
    expect(tricky.host).toBe('popilot.example.workers.dev');
    expect(tricky.pathname).toBe('//evil.example/api/x');
    expect(routeRequest(url('/jalon//evil.example/api/x'))).toMatchObject({
      path: '//evil.example/api/x',
    });
  });
});

describe('forwarded headers', () => {
  it('drop what only the gateway may set, and the world cookie', () => {
    const incoming = new Headers({
      [WORLD_HEADER]: 'forged',
      'X-Popilot-Generation': '99',
      cookie: `${WORLD_COOKIE}=wsecret; popilot_access=abc`,
      accept: 'application/json',
    });
    const out = forwardedHeaders(
      incoming,
      { [WORLD_HEADER]: 'wreal', [MOUNT_HEADER]: '/jalon/' },
      WORLD_COOKIE,
    );
    expect(out.get(WORLD_HEADER)).toBe('wreal');
    expect(out.get(GENERATION_HEADER)).toBeNull();
    expect(out.get('cookie')).toBe('popilot_access=abc');
    expect(out.get('accept')).toBe('application/json');
    expect(out.get(MOUNT_HEADER)).toBe('/jalon/');
  });

  it('drop the cookie header when only the world cookie was in it', () => {
    const out = forwardedHeaders(new Headers({ cookie: `${WORLD_COOKIE}=w1` }), {}, WORLD_COOKIE);
    expect(out.has('cookie')).toBe(false);
  });

  it('read and write the cookies', () => {
    expect(readCookie('a=1; popilot_world=wxyz; b=2', WORLD_COOKIE)).toBe('wxyz');
    expect(readCookie('a=1', WORLD_COOKIE)).toBeNull();
    expect(readCookie(null, WORLD_COOKIE)).toBeNull();
    expect(withoutCookie('a=1; popilot_world=w; b=2', WORLD_COOKIE)).toBe('a=1; b=2');
    expect(worldCookie(WORLD_COOKIE, 'wabc', 30)).toBe(
      'popilot_world=wabc; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax',
    );
  });
});

describe('the token of a world’s MCP', () => {
  const world = `w${'b'.repeat(26)}`;
  const secret = `${'A'.repeat(42)}x`;

  it('names its world and carries a secret of 256 bits', () => {
    expect(parseMcpToken(`Bearer pp_${world}_${secret}`)).toEqual({ world, secret });
    expect(parseMcpToken(`  Bearer   pp_${world}_${secret} `)).toEqual({ world, secret });
  });

  it('is refused when malformed', () => {
    for (const bad of [
      null,
      '',
      `pp_${world}_${secret}`,
      `Basic pp_${world}_${secret}`,
      `Bearer pp_${world}_${secret.slice(1)}`,
      `Bearer pp_wtooshort_${secret}`,
      `Bearer pp_${world}_${secret}=`,
      `Bearer xx_${world}_${secret}`,
    ])
      expect(parseMcpToken(bad)).toBeNull();
  });

  it('only opens an app’s MCP', () => {
    expect(isMcpPath('/mcp')).toBe(true);
    expect(isMcpPath('/mcp?x=1')).toBe(true);
    expect(isMcpPath('/mcp/sse')).toBe(true);
    expect(isMcpPath('/mcpx')).toBe(false);
    expect(isMcpPath('/api/mcp')).toBe(false);
  });
});
