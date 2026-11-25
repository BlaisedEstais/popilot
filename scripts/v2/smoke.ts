/**
 * The foundation's end-to-end checks, against a running gateway (`pnpm v2:dev`, or the deployed
 * address): a visitor gets a world, every tab reaches its app's Worker in that world, POpilot
 * reaches the tools through their bindings, the live channel answers through the gateway and
 * hears another tab, « Réinitialiser » gives every app a fresh state, two visitors never share a
 * world, and nothing the browser sends can choose a world for it. No model call, no cost.
 *
 *   node scripts/v2/smoke.ts [base URL, default http://localhost:8787]
 */
import { APP_IDS } from '../../packages/platform/src/apps.ts';

const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
let failures = 0;

function check(ok: boolean, label: string, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

/** A visitor: a cookie jar of one cookie, and the requests a browser page would make. */
class Visitor {
  cookie: string | null = null;

  async get(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.cookie !== null) headers.set('cookie', this.cookie);
    const res = await fetch(`${BASE}${path}`, { ...init, headers, redirect: 'manual' });
    const set = res.headers.get('set-cookie');
    const match = set === null ? null : /popilot_world=([^;]+)/.exec(set);
    if (match?.[1] !== undefined) this.cookie = `popilot_world=${match[1]}`;
    return res;
  }

  page(path: string) {
    return this.get(path, { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
  }

  async json<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
    const res = await this.get(path, init);
    return { status: res.status, body: (await res.json()) as T };
  }

  reset() {
    return this.json<{ generation: number }>('/_world/reset', {
      method: 'POST',
      headers: { origin: BASE, 'content-type': 'application/json' },
      body: '{}',
    });
  }

  /** Opens the live channel; resolves with the socket once its « hello » arrived. */
  channel(): Promise<{
    socket: WebSocket;
    hello: Record<string, unknown>;
    next: () => Promise<Record<string, unknown>>;
  }> {
    const url = `${BASE.replace(/^http/, 'ws')}/popilot/ws`;
    // Node's WebSocket (undici) takes the handshake's headers as an option: the cookie goes there.
    const Socket = WebSocket as unknown as new (
      u: string,
      o: { headers: Record<string, string> },
    ) => WebSocket;
    const socket = new Socket(url, { headers: { cookie: this.cookie ?? '' } });
    const queue: Record<string, unknown>[] = [];
    const waiters: ((m: Record<string, unknown>) => void)[] = [];
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as Record<string, unknown>;
      const waiter = waiters.shift();
      if (waiter) waiter(message);
      else queue.push(message);
    });
    const next = () =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const queued = queue.shift();
        if (queued) return resolve(queued);
        const timer = setTimeout(() => reject(new Error('no message within 10 s')), 10_000);
        waiters.push((m) => {
          clearTimeout(timer);
          resolve(m);
        });
      });
    return new Promise((resolve, reject) => {
      socket.addEventListener('error', () => reject(new Error('the WebSocket failed')));
      next().then((hello) => resolve({ socket, hello, next }), reject);
    });
  }
}

async function main(): Promise<void> {
  console.log(`Smoke test of ${BASE}\n`);
  const a = new Visitor();

  const home = await a.page('/');
  const homeHtml = await home.text();
  check(
    home.status === 200 && a.cookie !== null,
    'the fake browser opens and gives the visitor a world',
  );
  check(
    /frame-ancestors 'self'/.test(home.headers.get('content-security-policy') ?? ''),
    'its page carries the security policy',
  );
  // The real fake browser (Vite build, since 23/11) renders « Réinitialiser » from its script; the
  // minimal page writes it in its HTML. Either is the fake browser.
  check(
    homeHtml.includes('Réinitialiser') || /<div id="root">/.test(homeHtml),
    'it is the fake browser (the real one, or the minimal page)',
  );
  const setCookie = home.headers.get('set-cookie') ?? '';
  check(
    /HttpOnly/i.test(setCookie) && /Secure/i.test(setCookie) && /SameSite=Lax/i.test(setCookie),
    'the world cookie is HttpOnly, Secure, SameSite=Lax',
  );

  const world = await a.json<{ generation: number; world: string }>('/_world');
  check(
    world.status === 200 && world.body.generation === 1,
    'the world starts at generation 1',
    world.body.world,
  );

  for (const app of APP_IDS) {
    const res = await a.page(`/${app}/`);
    const text = await res.text();
    // POpilot serves its built front (a page without the world in it, 24/11): its world is read
    // from its API instead.
    const inWorld =
      text.includes('génération 1') ||
      (app === 'popilot' &&
        (await a.json<{ generation: number }>('/popilot/api/world')).body.generation === 1);
    check(res.status === 200 && inWorld, `/${app}/ reaches its Worker in the visitor’s world`);
  }

  const redirect = await a.get('/jalon');
  check(
    redirect.status === 308 && redirect.headers.get('location') === '/jalon/',
    'an app without its slash is redirected',
  );

  const health = await a.json<{ tools: Record<string, boolean> }>('/popilot/api/health');
  const tools = Object.entries(health.body.tools ?? {});
  check(
    health.status === 200 && tools.length === 6 && tools.every(([, ok]) => ok),
    'POpilot reaches the six tools through their bindings, in the same world',
    tools.map(([t, ok]) => `${t}:${ok ? 'ok' : 'KO'}`).join(' '),
  );

  const costs = await a.json<{ day: { capUsd: number }; week: { capUsd: number }; mode: string }>(
    '/popilot/api/costs',
  );
  check(
    costs.status === 200 && costs.body.day.capUsd === 20 && costs.body.week.capUsd === 50,
    'the cost guard answers with Blaise’s caps',
    `mode ${costs.body.mode}`,
  );

  const live = await a.channel();
  check(
    live.hello.type === 'hello' && live.hello.generation === 1,
    'the live channel opens through the gateway',
    `${String(live.hello.listeners)} listening`,
  );
  live.socket.send(JSON.stringify({ type: 'ping' }));
  const pong = await live.next();
  check(pong.type === 'pong', 'it answers a ping');
  await a.page('/popilot/');
  const heard = await live.next();
  check(
    heard.type === 'visit',
    'it hears a visit made from another tab',
    `visits ${String(heard.visits)}`,
  );
  live.socket.close();

  const before = await a.json<{ visits: number }>('/popilot/api/world');
  check(
    before.body.visits >= 2,
    'POpilot keeps its state in the world',
    `visits ${before.body.visits}`,
  );
  const reset = await a.reset();
  check(
    reset.status === 200 && reset.body.generation === 2,
    '« Réinitialiser » moves the world to generation 2',
  );
  const after = await a.json<{ visits: number; generation: number }>('/popilot/api/world');
  check(
    after.body.generation === 2 && after.body.visits === 0,
    'after it, POpilot starts from a fresh state',
    `visits ${after.body.visits}`,
  );
  const tab = await (await a.page('/support/')).text();
  check(tab.includes('génération 2'), 'every app sees the new generation');

  const b = new Visitor();
  await b.page('/');
  const bWorld = await b.json<{ world: string; generation: number }>('/_world');
  check(
    b.cookie !== a.cookie && bWorld.body.generation === 1,
    'a second visitor gets a world of their own',
    bWorld.body.world,
  );
  const bState = await b.json<{ visits: number }>('/popilot/api/world');
  check(bState.body.visits === 0, 'and sees nothing of the first visitor’s state');

  const stranger = new Visitor();
  const forged = await stranger.get('/popilot/api/world', {
    headers: { 'x-popilot-world': 'waaaaaaaaaaaaaaaaaaaaaaaaaa', 'x-popilot-generation': '1' },
  });
  check(forged.status === 401, 'a forged world header without the cookie is refused');
  const crossSite = await a.get('/_world/reset', {
    method: 'POST',
    headers: { origin: 'https://evil.example' },
  });
  check(crossSite.status === 403, 'a reset from another site is refused');
  const internal = await a.get('/popilot/internal/anything');
  check(internal.status === 404, 'the apps’ internal paths are not reachable from outside');

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error('✗ smoke test stopped:', error instanceof Error ? error.message : error);
  process.exit(1);
});
