/**
 * The demo's two addresses end to end (docs/v2/architecture.md § 14): the short one,
 * https://popilot.pages.dev (Pages project `popilot`, which hands every request to the gateway), and
 * the Worker's own, https://popilot.btdestais-615.workers.dev, which keeps working. For each one:
 * the world cookie is host-only and carries its flags; the security headers name that origin (the
 * WebSocket in `connect-src`); « Réinitialiser », the MCP token and the access code take that
 * origin and refuse the other address's; the live channels answer through it; the MCP token's
 * command and the settings' MCP address are that origin's, and the token opens the MCP with no
 * cookie; a mount without its slash stays on that address. Then a deployment's own address
 * (`<hash>.popilot.pages.dev`) leads to the short one. No model call, no cost; the access code
 * is never sent (a wrong one, once per address).
 *
 *   node scripts/v2/smoke-adresse.ts [short address] [Worker's address] [--apercu=<deployment URL>]
 */

const ARGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const SHORT = (ARGS[0] ?? 'https://popilot.pages.dev').replace(/\/$/, '');
const WORKER = (ARGS[1] ?? 'https://popilot.btdestais-615.workers.dev').replace(/\/$/, '');
const PREVIEW = process.argv.find((a) => a.startsWith('--apercu='))?.slice('--apercu='.length);
let failures = 0;

function check(ok: boolean, label: string, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

/** A visitor of one address: its cookies, and the requests its pages would make. */
class Visitor {
  readonly cookies = new Map<string, string>();
  readonly base: string;
  constructor(base: string) {
    this.base = base;
  }

  get cookie(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async get(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.cookies.size > 0) headers.set('cookie', this.cookie);
    const res = await fetch(`${this.base}${path}`, { ...init, headers, redirect: 'manual' });
    for (const set of res.headers.getSetCookie()) {
      const [pair] = set.split(';');
      const eq = pair?.indexOf('=') ?? -1;
      if (pair !== undefined && eq > 0) this.cookies.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
    return res;
  }

  /** A write from a page of `origin` (this address's own, or another site's). */
  send(path: string, method: string, origin: string, body = '{}'): Promise<Response> {
    return this.get(path, {
      method,
      headers: { origin, 'content-type': 'application/json' },
      body: method === 'DELETE' ? null : body,
    });
  }

  /** Opens a live channel; resolves with its first message. */
  firstMessage(path: string): Promise<Record<string, unknown>> {
    const url = `${this.base.replace(/^http/, 'ws')}${path}`;
    // Node's WebSocket (undici) takes the handshake's headers as an option: the cookie goes there.
    const Socket = WebSocket as unknown as new (
      u: string,
      o: { headers: Record<string, string> },
    ) => WebSocket;
    const socket = new Socket(url, { headers: { cookie: this.cookie, origin: this.base } });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error('no message within 10 s'));
      }, 10_000);
      socket.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('the WebSocket failed'));
      });
      socket.addEventListener('message', (event) => {
        clearTimeout(timer);
        socket.close();
        resolve(JSON.parse(String(event.data)) as Record<string, unknown>);
      });
    });
  }
}

/** The MCP's `tools/list` at an address, with the given headers only (no cookie). */
async function mcpTools(base: string, headers: Record<string, string>): Promise<Response> {
  return fetch(`${base}/popilot/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
}

async function address(base: string, other: string): Promise<void> {
  const host = new URL(base).host;
  console.log(`\n${base}`);
  const v = new Visitor(base);

  const health = await v.get('/healthz');
  check(health.status === 200, 'the gateway answers (/healthz)');

  const home = await v.get('/', {
    headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' },
  });
  const html = await home.text();
  const world = home.headers.getSetCookie().find((c) => c.startsWith('popilot_world=')) ?? '';
  check(home.status === 200 && world !== '', 'the fake browser opens and gives a world');
  check(
    /HttpOnly/i.test(world) &&
      /Secure/i.test(world) &&
      /SameSite=Lax/i.test(world) &&
      /Path=\//.test(world) &&
      !/Domain=/i.test(world),
    'the world cookie is host-only (no Domain), HttpOnly, Secure, SameSite=Lax, Path=/',
  );
  const csp = home.headers.get('content-security-policy') ?? '';
  check(
    csp.includes(`connect-src 'self' wss://${host}`) && csp.includes("frame-ancestors 'self'"),
    'the security policy names this origin for the WebSockets',
  );
  check(
    home.headers.get('x-content-type-options') === 'nosniff' &&
      (home.headers.get('strict-transport-security') ?? '').includes('max-age') &&
      (home.headers.get('x-robots-tag') ?? '').includes('noindex') &&
      home.headers.get('cache-control') === 'no-store',
    'nosniff, HSTS, noindex and no-store on the page',
  );
  const script = /<script[^>]+src="([^"]+)"/.exec(html)?.[1];
  const asset = script === undefined ? null : await v.get(script);
  check(asset?.status === 200, 'the fake browser’s built script is served', script ?? 'none');

  const mount = await v.get('/jalon');
  check(
    mount.status === 308 && mount.headers.get('location') === '/jalon/',
    'a mount without its slash stays on this address (relative redirect)',
  );
  const app = await v.get('/support/', {
    headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' },
  });
  check(
    app.status === 200 && (app.headers.get('content-security-policy') ?? '').includes(host),
    'an app’s page is served with this origin in its policy (/support/)',
  );

  // Same-origin checks: this address's pages pass, the other address's are another site.
  const foreignReset = await v.send('/_world/reset', 'POST', other);
  check(foreignReset.status === 403, '« Réinitialiser » from the other address is refused (403)');
  const reset = await v.send('/_world/reset', 'POST', base);
  const after = (await reset.json()) as { generation?: number };
  check(
    reset.status === 200 && after.generation === 2,
    '« Réinitialiser » from this address works',
  );
  const foreignCode = await v.send('/popilot/api/access', 'POST', other, '{"code":"x"}');
  check(foreignCode.status === 403, 'the access code from the other address is refused (403)');
  const wrongCode = await v.send('/popilot/api/access', 'POST', base, '{"code":"faux"}');
  check(
    wrongCode.status === 401 || wrongCode.status === 503,
    'the access code from this address reaches the check (a wrong code: 401)',
    String(wrongCode.status),
  );
  const foreignToken = await v.send('/_world/mcp-token', 'POST', other);
  check(foreignToken.status === 403, 'the MCP token from the other address is refused (403)');

  // The MCP: its command and the settings name this address; the token opens it with no cookie.
  const made = await v.send('/_world/mcp-token', 'POST', base);
  const token = (await made.json()) as { token?: string; url?: string; command?: string };
  const mcpUrl = `${base}/popilot/mcp`;
  check(
    made.status === 200 && token.url === mcpUrl && (token.command ?? '').includes(` ${mcpUrl} `),
    'the MCP token’s command names this address',
    token.url ?? String(made.status),
  );
  const settings = await v.get('/popilot/api/settings');
  const mcp = ((await settings.json()) as { mcp?: { url?: string } }).mcp;
  check(mcp?.url === mcpUrl, 'POpilot’s settings give this address’s MCP', mcp?.url ?? '');
  const viaToken = await mcpTools(base, { authorization: `Bearer ${token.token ?? ''}` });
  const listed = await viaToken.text();
  check(
    viaToken.status === 200 && /"tools"/.test(listed),
    'with the token and no cookie, the MCP lists its tools',
    `${(listed.match(/"name"/g) ?? []).length} outils`,
  );
  const noToken = await mcpTools(base, {});
  check(noToken.status === 401, 'without token or cookie, the MCP answers 401');
  await v.send('/_world/mcp-token', 'DELETE', base);
  const revoked = await mcpTools(base, { authorization: `Bearer ${token.token ?? ''}` });
  check(revoked.status === 401, 'the revoked token is refused (401)');

  // The live channels, through this address.
  for (const path of ['/popilot/ws', '/support/ws']) {
    try {
      const message = await v.firstMessage(path);
      check(true, `the live channel answers (${path})`, String(message.type ?? ''));
    } catch (error) {
      check(false, `the live channel answers (${path})`, (error as Error).message);
    }
  }
}

async function main(): Promise<void> {
  console.log(`Smoke of the demo's addresses: ${SHORT} and ${WORKER}`);
  await address(SHORT, WORKER);
  await address(WORKER, SHORT);
  if (PREVIEW !== undefined) {
    const res = await fetch(`${PREVIEW.replace(/\/$/, '')}/jalon/?a=b`, { redirect: 'manual' });
    check(
      res.status === 308 && res.headers.get('location') === `${SHORT}/jalon/?a=b`,
      'a deployment’s own address leads to the short one',
      `${res.status} ${res.headers.get('location') ?? ''}`,
    );
  }
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
