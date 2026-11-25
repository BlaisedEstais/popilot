/**
 * End-to-end checks of the source tools (Support, Boîte mail, Retours clients), against a running
 * gateway (`pnpm v2:dev`, or the deployed address): each tool serves its page in the visitor's
 * world with its security headers and its built files; its API lists the state « avant »; a live
 * arrival of a scenario (the record the requester sends) is taken once, heard on the tool's live
 * channel and written in its change feed; a reply and a note are written on the demo's clock; the
 * MCP lists its tools and says when a call changed nothing; « Réinitialiser » brings every tool back
 * to « avant »; a second visitor sees nothing of the first one's world; nothing answers without the
 * world cookie. Plus the fake browser: the real one is served, not the foundation's minimal page
 * (once the gateway of this branch is deployed). No model call, no cost.
 *
 *   node scripts/v2/smoke-outils-sources.ts [base URL, default http://localhost:8787]
 */
import { type Arrival, scenario } from '../../packages/world-data/src/scenarios.ts';

const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
let failures = 0;

function check(ok: boolean, label: string, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

function info(label: string): void {
  console.log(`· ${label}`);
}

// biome-ignore lint/suspicious/noExplicitAny: loose reads of the JSON answers, in a check script.
type Json = Record<string, any>;

/** A visitor: the world cookie, and the requests a page of the demo makes. */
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

  async json(
    path: string,
    init: RequestInit = {},
  ): Promise<{ status: number; body: Json; headers: Headers }> {
    const res = await this.get(path, init);
    const text = await res.text();
    let body: Json = {};
    try {
      body = JSON.parse(text) as Json;
    } catch {
      body = { raw: text };
    }
    return { status: res.status, body, headers: res.headers };
  }

  send(method: string, path: string, data: unknown) {
    return this.json(path, {
      method,
      headers: { 'content-type': 'application/json', origin: BASE },
      body: JSON.stringify(data),
    });
  }

  reset() {
    return this.send('POST', '/_world/reset', {});
  }

  /** One MCP call (stateless; the answer may come as JSON or as one SSE event). */
  async mcp(tool: string, method: string, params: unknown, id = 1) {
    const res = await this.get(`/${tool}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
    const text = await res.text();
    const data = text.includes('data:') ? text.split('data:').slice(1).join('data:').trim() : text;
    let body: Json = {};
    try {
      body = JSON.parse(data) as Json;
    } catch {
      body = { raw: text };
    }
    return { status: res.status, body, changed: res.headers.get('x-popilot-changed') };
  }

  /** Opens a tool's live channel; resolves once its « hello » came. */
  channel(tool: string): Promise<{
    socket: WebSocket;
    hello: Json;
    next: (type?: string) => Promise<Json>;
  }> {
    const Socket = WebSocket as unknown as new (
      u: string,
      o: { headers: Record<string, string> },
    ) => WebSocket;
    const socket = new Socket(`${BASE.replace(/^http/, 'ws')}/${tool}/ws`, {
      headers: { cookie: this.cookie ?? '' },
    });
    const queue: Json[] = [];
    const waiters: ((m: Json) => void)[] = [];
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as Json;
      const waiter = waiters.shift();
      if (waiter) waiter(message);
      else queue.push(message);
    });
    const next = async (type?: string): Promise<Json> => {
      for (;;) {
        const message = await new Promise<Json>((resolve, reject) => {
          const queued = queue.shift();
          if (queued) return resolve(queued);
          const timer = setTimeout(
            () => reject(new Error(`no message on /${tool}/ws within 10 s`)),
            10_000,
          );
          waiters.push((m) => {
            clearTimeout(timer);
            resolve(m);
          });
        });
        if (type === undefined || message.type === type) return message;
      }
    };
    return new Promise((resolve, reject) => {
      socket.addEventListener('error', () => reject(new Error(`the WebSocket of ${tool} failed`)));
      next().then((hello) => resolve({ socket, hello, next }), reject);
    });
  }
}

function arrival(id: string): Arrival {
  const found = [...scenario('S1').arrivals, ...scenario('S2').arrivals].find((a) => a.id === id);
  if (!found) throw new Error(`no arrival ${id}`);
  return found;
}

async function pageAndAssets(v: Visitor, tool: string, generation: number): Promise<void> {
  const res = await v.page(`/${tool}/`);
  const html = await res.text();
  const csp = res.headers.get('content-security-policy') ?? '';
  check(
    res.status === 200 && html.includes(`génération ${generation}`) && html.includes('id="root"'),
    `/${tool}/ serves the tool’s front in the visitor’s world`,
  );
  check(
    /frame-ancestors 'self'/.test(csp) &&
      /script-src 'self'(;|$)/.test(csp) &&
      res.headers.get('x-content-type-options') === 'nosniff',
    `its page carries the security policy (no inline script)`,
  );
  const script = /src="(\/[a-z]+\/assets\/[^"]+\.js)"/.exec(html)?.[1];
  const css = /href="(\/[a-z]+\/assets\/[^"]+\.css)"/.exec(html)?.[1];
  const js = script ? await v.get(script) : null;
  const style = css ? await v.get(css) : null;
  check(
    js?.status === 200 &&
      /javascript/.test(js.headers.get('content-type') ?? '') &&
      style?.status === 200,
    'its built files are served (script and styles)',
    script ?? 'no script',
  );
  await js?.body?.cancel();
  await style?.body?.cancel();
  const health = await v.json(`/${tool}/api/health`);
  check(
    health.body.ok === true && health.body.generation === generation,
    `/${tool}/api/health answers in this world`,
  );
}

async function main(): Promise<void> {
  console.log(`Smoke test of the source tools at ${BASE}\n`);
  const a = new Visitor();

  // --- The fake browser -------------------------------------------------------------------
  const home = await a.page('/');
  const homeHtml = await home.text();
  check(home.status === 200 && a.cookie !== null, 'the demo opens and gives the visitor a world');
  if (homeHtml.includes('id="world"') && homeHtml.includes('Réinitialiser')) {
    info(
      'the gateway at this address still serves the foundation’s minimal page (gateway of main not yet redeployed): fake-browser checks skipped',
    );
  } else {
    check(
      homeHtml.includes('id="root"') && /src="\/assets\/[^"]+\.js"/.test(homeHtml),
      'the real fake browser is served (Vite build), not the minimal page',
    );
    check(
      /frame-ancestors 'self'/.test(home.headers.get('content-security-policy') ?? ''),
      'the fake browser’s page carries the security policy',
    );
    const asset = /src="(\/assets\/[^"]+\.js)"/.exec(homeHtml)?.[1] ?? '/assets/none.js';
    const bundle = await a.get(asset);
    const code = await bundle.text();
    check(
      bundle.status === 200 && code.includes('/support/#') && code.includes('/feedback/#'),
      'its tabs load the real apps through the gateway (VITE_POPILOT_FRAMES=gateway)',
    );
  }
  const world = await a.json('/_world');
  const g1 = Number(world.body.generation);
  check(
    world.status === 200 && g1 >= 1,
    'the world answers',
    `${world.body.world} · génération ${g1}`,
  );

  // --- Support ------------------------------------------------------------------------------
  console.log('\nSupport');
  await pageAndAssets(a, 'support', g1);
  const meta = await a.json('/support/api/meta');
  const all = await a.json('/support/api/tickets?view=tous');
  check(
    meta.status === 200 &&
      all.body.tickets?.length === 56 &&
      meta.body.clock === '2026-11-27T10:58:30+01:00',
    'the queue holds the 56 tickets « avant », on the demo’s clock',
    `${all.body.tickets?.length} tickets, horloge ${meta.body.clock}`,
  );
  const supportLive = await a.channel('support');
  check(
    supportLive.hello.type === 'hello' && supportLive.hello.head === 0,
    'the live channel opens (feed empty)',
  );
  const s101 = arrival('S1-01');
  const created = await a.send('POST', '/support/api/tickets', s101.payload);
  check(
    created.status === 201 && created.body.created === true,
    'a scenario’s ticket arrives (S1-01, #48279)',
  );
  const heard = await supportLive.next('change');
  check(
    heard.change?.op === 'created' && heard.change?.id === '48279',
    'the open page hears it live',
    String(heard.change?.summary ?? ''),
  );
  const again = await a.send('POST', '/support/api/tickets', s101.payload);
  check(
    again.status === 200 && again.body.created === false,
    'the same arrival twice is written once',
  );
  const reply = await a.send('POST', '/support/api/tickets/48279/messages', {
    body: 'Bonjour Pauline, nous regardons votre planning.',
    public: true,
  });
  check(
    reply.status === 201 &&
      reply.body.message?.at === '2026-11-27T11:01:00+01:00' &&
      reply.body.ticket?.status === 'pending',
    'a public reply is dated on the help desk’s clock, never the real time',
    String(reply.body.message?.at),
  );
  const note = await a.send('POST', '/support/api/tickets/48279/messages', {
    body: 'Voir JAL-157.',
    public: false,
  });
  check(
    note.status === 201 && note.body.message?.channel === 'internal',
    'an internal note is added',
  );
  const status = await a.send('PATCH', '/support/api/tickets/48279', {
    status: 'open',
    priority: 'urgent',
  });
  check(
    status.status === 200 && status.body.ticket?.priority === 'urgent',
    'status and priority change',
  );
  const feed = await a.json('/support/api/changes?since=0');
  check(
    feed.body.changes?.map((c: Json) => c.op).join(',') === 'created,reply,note,updated' &&
      feed.body.next === 4,
    'the change feed has each write, in order, with its cursor',
    feed.body.changes?.map((c: Json) => `${c.op}:${c.actor}`).join(' '),
  );
  supportLive.socket.close();
  const bad = await a.send('POST', '/support/api/tickets/48279/messages', { body: '' });
  check(
    bad.status === 400 && typeof bad.body.error?.message === 'string',
    'a wrong body is refused in French',
    bad.body.error?.message,
  );
  const list = await a.mcp('support', 'tools/list', {});
  const names = (list.body.result?.tools ?? []).map((t: Json) => t.name);
  check(
    [
      'list_tickets',
      'get_ticket',
      'reply_to_ticket',
      'add_internal_note',
      'set_ticket_status',
      'list_changes',
    ].every((n) => names.includes(n)),
    'the MCP lists its tools',
    names.join(', '),
  );
  const read = await a.mcp(
    'support',
    'tools/call',
    { name: 'get_ticket', arguments: { id: '48279' } },
    2,
  );
  check(
    read.status === 200 &&
      read.changed === '0' &&
      String(read.body.result?.content?.[0]?.text ?? '').includes('48279'),
    'an MCP read answers and says it changed nothing (no signal to POpilot)',
  );
  const write = await a.mcp(
    'support',
    'tools/call',
    { name: 'add_internal_note', arguments: { id: '48279', body: 'Note de Claude Code.' } },
    3,
  );
  check(write.status === 200 && write.changed === '1', 'an MCP write says it changed something');

  // --- Boîte mail -------------------------------------------------------------------------------
  console.log('\nBoîte mail');
  await pageAndAssets(a, 'inbox', g1);
  const box = await a.json('/inbox/api/mailbox');
  const inboxThreads = await a.json('/inbox/api/threads?folder=inbox');
  check(
    box.status === 200 &&
      inboxThreads.body.threads?.length > 0 &&
      !JSON.stringify(inboxThreads.body).includes('"deliveredVia":"attached"'),
    'the mailbox lists its threads, attached originals only inside their forward',
    `${inboxThreads.body.threads?.length} fils`,
  );
  const mailLive = await a.channel('inbox');
  const s103 = arrival('S1-03');
  const mail = await a.send('POST', '/inbox/api/messages', {
    message: s103.payload,
    attached: s103.attached,
  });
  check(
    mail.status === 201 && mail.body.created === true,
    'a forward with its original attached arrives (S1-03)',
  );
  const mailHeard = await mailLive.next('change');
  check(
    mailHeard.change?.type === 'message' && mailHeard.change?.op === 'created',
    'the open mailbox hears it live',
  );
  mailLive.socket.close();
  if (s103.kind === 'email') {
    const thread = await a.json(`/inbox/api/threads/${s103.payload.threadId}`);
    const original = s103.attached[0];
    check(
      thread.status === 200 &&
        original !== undefined &&
        thread.body.attached?.[original.id]?.body === original.body,
      'the thread shows the colleague’s note and the original intact',
    );
    const sent = await a.send('POST', `/inbox/api/threads/${s103.payload.threadId}/reply`, {
      body: 'Merci Julien, je regarde.',
    });
    check(
      sent.status === 201 && /^mail-6\d\d$/.test(String(sent.body.message?.id)),
      'a reply is « sent » (nothing leaves the demo)',
      String(sent.body.message?.id),
    );
  }
  const mailFeed = await a.json('/inbox/api/changes?since=0');
  check(mailFeed.body.changes?.length >= 2, 'the mailbox’s feed has the arrival and the reply');
  const mailMcp = await a.mcp('inbox', 'tools/list', {});
  check(
    (mailMcp.body.result?.tools ?? []).some((t: Json) => t.name === 'create_draft'),
    'its MCP lists its tools',
  );

  // --- Retours clients ---------------------------------------------------------------------------
  console.log('\nRetours clients');
  await pageAndAssets(a, 'feedback', g1);
  const overview = await a.json('/feedback/api/overview');
  const items = await a.json('/feedback/api/items');
  check(
    overview.status === 200 && items.body.items?.length === 67,
    'the feedback tool lists its 67 items « avant »',
    `${items.body.items?.length} retours`,
  );
  const fbLive = await a.channel('feedback');
  const s102 = arrival('S1-02');
  const comment = await a.send('POST', '/feedback/api/comments', s102.payload);
  check(
    comment.status === 201 && comment.body.created === true,
    'an in-app comment arrives (S1-02)',
  );
  const fbHeard = await fbLive.next('change');
  check(
    fbHeard.change?.op === 'created' && fbHeard.change?.id === s102.payload.id,
    'the open page hears it live',
  );
  fbLive.socket.close();
  const widget = await a.send('POST', '/feedback/api/comments', {
    text: 'Le widget de Jalon écrit bien ici.',
    rating: 4,
    page: '/projets/9101/gantt',
    projectId: null,
    platform: 'web',
    user: { name: 'Camille Martin', email: 'camille.martin@jalon.example' },
    accountId: 'ACC-004',
  });
  check(
    widget.status === 201 && /^c-5\d{3}$/.test(String(widget.body.record?.id)),
    'Jalon’s widget writes a comment (its contract)',
    String(widget.body.record?.id),
  );
  const fbReply = await a.send('POST', `/feedback/api/items/${s102.payload.id}/replies`, {
    body: 'Merci, une question pour bien comprendre…',
  });
  check(fbReply.status === 201, 'a reply to a feedback is written');
  const fbMcp = await a.mcp('feedback', 'tools/list', {});
  check(
    (fbMcp.body.result?.tools ?? []).some((t: Json) => t.name === 'reply_to_feedback'),
    'its MCP lists its tools',
  );

  // --- Reset, isolation, refusals ---------------------------------------------------------------
  console.log('\nRéinitialiser, isolement, refus');
  const reset = await a.reset();
  check(
    reset.status === 200 && reset.body.generation === g1 + 1,
    '« Réinitialiser » moves the world to the next generation',
  );
  const after = await a.json('/support/api/tickets?view=tous');
  const afterMail = await a.json('/inbox/api/changes?since=0');
  const afterFb = await a.json('/feedback/api/items');
  check(
    after.body.tickets?.length === 56 &&
      afterMail.body.changes?.length === 0 &&
      afterFb.body.items?.length === 67,
    'every tool is back to « avant » (arrivals, replies and feeds gone)',
  );
  const b = new Visitor();
  await b.page('/');
  const bTickets = await b.json('/support/api/tickets?view=nouveaux');
  check(
    b.cookie !== a.cookie && !JSON.stringify(bTickets.body).includes('48279'),
    'a second visitor has a world of their own',
  );
  const stranger = new Visitor();
  const forged = await stranger.get('/support/api/meta', {
    headers: {
      'x-popilot-world': 'waaaaaaaaaaaaaaaaaaaaaaaaaa',
      'x-popilot-generation': '1',
      'x-popilot-actor': 'popilot',
    },
  });
  check(forged.status === 401, 'no world cookie, no answer (a forged world header is refused)');
  const internal = await a.get('/feedback/internal/anything');
  check(internal.status === 404, 'the tools’ internal paths are not reachable from outside');

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error('✗ smoke test stopped:', error instanceof Error ? error.message : error);
  process.exit(1);
});
