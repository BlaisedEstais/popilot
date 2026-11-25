/**
 * The portage's end-to-end checks, against a running gateway (`pnpm v2:dev`, or the deployed
 * address): the V1's API served by POpilot's Worker in the visitor's world, in replay; a long task
 * (« Le courrier du jour ») played to the end in replay, one model call per alarm, at 0 $, heard
 * live on the dashboard's channel; the copilot's answer streamed through the gateway; the private
 * static files never served; the access code refused, then accepted (mode « hybride »), then
 * left; the costs read. No real model call: the access code only changes the mode.
 *
 *   node scripts/v2/smoke-portage.ts [base URL, default http://localhost:8787] [--appel-reel]
 *
 * `--appel-reel` adds one real call (real money, under a tenth of a cent): with the code, a pasted
 * thank-you message is analysed by Haiku (no recording of it), reserved at the guard then settled,
 * and the ledger and the guard show it.
 *
 * The access code is read from `POPILOT_ACCESS_CODE`, or from the owner's local secrets file
 * (`POPILOT_SECRET_FILE`, see scripts/v2/secrets-file.ts), never printed.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { secretsFilePath } from './secrets-file.ts';

const ARGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const REAL = process.argv.includes('--appel-reel');
const BASE = (ARGS[0] ?? 'http://localhost:8787').replace(/\/$/, '');
let failures = 0;

function check(ok: boolean, label: string, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

function accessCode(): string | null {
  if (process.env.POPILOT_ACCESS_CODE) return process.env.POPILOT_ACCESS_CODE;
  const file = secretsFilePath(path.resolve(import.meta.dirname, '..', '..'));
  if (!file || !existsSync(file)) return null;
  const text = readFileSync(file, 'utf8');
  const at = text.indexOf("## POpilot, code d'accès de la démo");
  return at < 0 ? null : (/POPILOT_ACCESS_CODE=([a-z0-9-]+)/.exec(text.slice(at))?.[1] ?? null);
}

/** A visitor: a cookie jar, and the requests a page of the demo would make. */
class Visitor {
  readonly cookies = new Map<string, string>();

  private cookieHeader(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async get(p: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.cookies.size > 0) headers.set('cookie', this.cookieHeader());
    const res = await fetch(`${BASE}${p}`, { ...init, headers, redirect: 'manual' });
    for (const set of res.headers.getSetCookie()) {
      const [pair] = set.split(';');
      const eq = pair?.indexOf('=') ?? -1;
      if (!pair || eq < 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (value === '' || /Max-Age=0/i.test(set)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return res;
  }

  page(p: string) {
    return this.get(p, { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
  }

  async json<T>(
    p: string,
    init: RequestInit & { body?: string } = {},
  ): Promise<{ status: number; body: T }> {
    const headers = new Headers(init.headers);
    if (init.body !== undefined) headers.set('content-type', 'application/json');
    if (init.method && init.method !== 'GET') headers.set('origin', BASE);
    const res = await this.get(p, { ...init, headers });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: res.status, body: body as T };
  }

  /** The dashboard's channel; collects what it hears. */
  channel(): Promise<{ socket: WebSocket; heard: Record<string, unknown>[] }> {
    const url = `${BASE.replace(/^http/, 'ws')}/popilot/ws`;
    const Socket = WebSocket as unknown as new (
      u: string,
      o: { headers: Record<string, string> },
    ) => WebSocket;
    const socket = new Socket(url, { headers: { cookie: this.cookieHeader() } });
    const heard: Record<string, unknown>[] = [];
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no hello within 10 s')), 10_000);
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data)) as Record<string, unknown>;
        heard.push(message);
        if (message.type === 'hello') {
          clearTimeout(timer);
          resolve({ socket, heard });
        }
      });
      socket.addEventListener('error', () => reject(new Error('the WebSocket failed')));
    });
  }
}

interface JobView {
  id: string;
  status: string;
  cost: { usd: number; calls: number; replayed: number };
  error: { message: string } | null;
}

async function main(): Promise<void> {
  console.log(`Smoke test (portage) of ${BASE}\n`);
  const a = new Visitor();
  const home = await a.page('/');
  check(home.status === 200 && a.cookies.has('popilot_world'), 'a visitor gets a world');

  // The V1's API, in replay.
  const health = await a.json<{
    ok: boolean;
    generation: number;
    tools: Record<string, boolean>;
    llm?: { mode: string };
    store?: { seedSource: string; demoToday: string };
  }>('/popilot/api/health');
  check(
    health.status === 200 &&
      health.body.llm?.mode === 'replay' &&
      health.body.store?.seedSource === 'demo' &&
      Object.keys(health.body.tools ?? {}).length === 6,
    'POpilot’s health: the V1 in replay, seeded from the demo state, the six tools reached',
    `${health.body.llm?.mode}, ${health.body.store?.demoToday}`,
  );
  const screens = [
    '/popilot/api/comprendre/feedbacks',
    '/popilot/api/comprendre/needs',
    '/popilot/api/prioritization',
    '/popilot/api/comprendre/live',
    '/popilot/api/jobs',
    '/popilot/api/stories',
    '/popilot/api/brief',
    '/popilot/api/courrier',
    '/popilot/api/copilot',
    '/popilot/api/ledger',
    '/popilot/api/workspace',
  ];
  const timings: string[] = [];
  let screensOk = true;
  for (const p of screens) {
    const started = Date.now();
    const res = await a.get(p);
    await res.arrayBuffer();
    timings.push(`${p.replace('/popilot/api/', '')} ${Date.now() - started} ms`);
    if (res.status !== 200) {
      screensOk = false;
      check(false, `GET ${p}`, String(res.status));
    }
  }
  check(
    screensOk,
    `the V1’s screens answer in the world (${screens.length} routes)`,
    timings.join(', '),
  );
  const needs = await a.json<{ needs: unknown[] }>('/popilot/api/comprendre/needs');
  check(
    (needs.body.needs?.length ?? 0) > 10,
    'the needs of the demo state are there',
    `${needs.body.needs?.length}`,
  );

  // The copilot (the V2's since 25/11/2026, `scripts/v2/smoke-copilote.ts` checks it in depth),
  // streamed through the gateway: its first suggested question, recorded on the state « avant ».
  const suggested = await a.json<{ questions: Array<{ question: string }> }>(
    '/popilot/api/copilot/questions',
  );
  const question = suggested.body.questions?.[0]?.question ?? '';
  const copilot = await a.get('/popilot/api/copilot', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE },
    body: JSON.stringify({
      messages: [
        {
          id: 'q1',
          role: 'user',
          metadata: { page: { path: '/copilote', search: '' } },
          parts: [{ type: 'text', text: question }],
        },
      ],
    }),
  });
  const stream = await copilot.text();
  check(
    question !== '' &&
      copilot.status === 200 &&
      /event-stream/.test(copilot.headers.get('content-type') ?? '') &&
      /"type":"text-delta"/.test(stream) &&
      /"replayed":true/.test(stream),
    'the copilot answers as a stream, through the gateway (recorded answer, replayed)',
    /"type":"text-delta"/.test(stream) ? 'réponse rejouée' : 'pas de réponse enregistrée',
  );

  // The world's MCP, for the PO's Claude Code: with the cookie, then with a token of the world.
  const mcpCall = (headers: Record<string, string>) =>
    fetch(`${BASE}/popilot/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    }).then(async (res) => ({ status: res.status, text: await res.text() }));
  const viaCookie = await mcpCall({
    cookie: [...a.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
  });
  check(
    viaCookie.status === 200 && /"tools"/.test(viaCookie.text),
    'the world’s MCP lists the V1’s tools (/popilot/mcp)',
    `${(viaCookie.text.match(/"name"/g) ?? []).length} outils`,
  );
  const made = await a.json<{ token?: string; command?: string }>('/_world/mcp-token', {
    method: 'POST',
    body: '{}',
  });
  if (made.status === 404) {
    console.log(
      '– token of the MCP: not on this gateway yet (deployed from main by the orchestrator)',
    );
  } else {
    const token = made.body.token ?? '';
    check(
      made.status === 200 && /^pp_w[a-z2-7]{26}_[A-Za-z0-9_-]{43}$/.test(token),
      'a token of the world’s MCP is made, shown once',
    );
    const viaToken = await mcpCall({ authorization: `Bearer ${token}` });
    check(
      viaToken.status === 200 && /"tools"/.test(viaToken.text),
      'with the token and no cookie, the MCP answers in the same world',
    );
    const forged = await mcpCall({
      authorization: `Bearer ${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`,
    });
    check(forged.status === 401, 'a forged token is refused (401)', String(forged.status));
    await a.json('/_world/mcp-token', { method: 'DELETE' });
    const revoked = await mcpCall({ authorization: `Bearer ${token}` });
    check(revoked.status === 401, 'a revoked token is refused (401)', String(revoked.status));
  }

  // The private files.
  for (const p of [
    '/popilot/_replay/index.json',
    '/popilot/_v1/meta.json',
    '/popilot/_v1/seed/feedbacks.json',
  ]) {
    const res = await a.get(p);
    check(res.status === 404, `${p} is never served`, String(res.status));
  }

  // A long task, to the end, in replay, heard on the channel.
  const { socket, heard } = await a.channel();
  const started = await a.json<{ job: JobView }>('/popilot/api/courrier', {
    method: 'POST',
    body: '{}',
  });
  check(started.status === 202, '« Le courrier du jour » starts (202)', String(started.status));
  const id = started.body.job?.id;
  let job: JobView | null = null;
  const until = Date.now() + 180_000;
  while (id && Date.now() < until) {
    const res = await a.json<{ job: JobView }>(`/popilot/api/jobs/${id}`);
    job = res.body.job ?? null;
    if (job && !['queued', 'running'].includes(job.status)) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  check(
    job?.status === 'succeeded' &&
      job.cost.usd === 0 &&
      job.cost.calls > 3 &&
      job.cost.replayed === job.cost.calls,
    'it is played to the end, every model call replayed, at 0 $',
    job
      ? `${job.status}, ${job.cost.calls} appels, ${job.cost.replayed} rejoués, ${job.cost.usd} $${job.error ? `, ${job.error.message}` : ''}`
      : 'no job',
  );
  const steps = await a.json<{ steps: Array<{ replayed: boolean }> }>(
    `/popilot/api/runs/${id}/steps`,
  );
  check(
    steps.status === 200 &&
      steps.body.steps.length === job?.cost.calls &&
      steps.body.steps.every((s) => s.replayed),
    'each model call is a step of the run (one per alarm)',
    `${steps.body.steps?.length} étapes`,
  );
  await new Promise((resolve) => setTimeout(resolve, 500));
  const entries = heard
    .filter((m) => m.type === 'journal')
    .map((m) => (m.entry as { type: string }).type);
  check(
    entries.includes('run.started') &&
      entries.includes('run.step') &&
      entries.includes('run.ended'),
    'the dashboard’s channel hears the run live (journal)',
    `${entries.length} entrées`,
  );
  socket.close();
  const journal = await a.json<{ entries: Array<{ seq: number; type: string }>; last: number }>(
    '/popilot/api/journal?since=0',
  );
  check(
    journal.status === 200 && journal.body.last >= entries.length,
    'the journal is kept, numbered, for a page that lost its connection',
    `dernier numéro ${journal.body.last}`,
  );
  const courrier = await a.json<{ lastRun: { status: string; feedbackIds: string[] } | null }>(
    '/popilot/api/courrier',
  );
  check(
    courrier.body.lastRun?.status === 'succeeded' && courrier.body.lastRun.feedbackIds.length > 0,
    'the arrivals are in the world’s state',
    `${courrier.body.lastRun?.feedbackIds.length} arrivées`,
  );

  // Costs and access.
  const costs = await a.json<{ day: { capUsd: number }; week: { capUsd: number }; mode: string }>(
    '/popilot/api/costs',
  );
  check(
    costs.body.day?.capUsd === 20 && costs.body.week?.capUsd === 50,
    'the costs are read (caps 20 $ / 50 $)',
    `mode ${costs.body.mode}`,
  );
  const before = await a.json<{ granted: boolean; mode: string }>('/popilot/api/access');
  check(before.body.granted === false && before.body.mode === 'replay', 'without a code: replay');
  const wrong = await a.json('/popilot/api/access', {
    method: 'POST',
    body: JSON.stringify({ code: 'pas-le-bon-0000' }),
  });
  check(wrong.status === 401, 'a wrong code is refused (401)', String(wrong.status));
  const code = accessCode();
  if (code === null) {
    check(false, 'the access code is known to this computer (secrets file or POPILOT_ACCESS_CODE)');
  } else {
    const crossSite = await a.get('/popilot/api/access', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://ailleurs.example' },
      body: JSON.stringify({ code }),
    });
    check(crossSite.status === 403, 'the code sent from another site is refused (403)');
    const right = await a.json<{ granted: boolean; mode: string }>('/popilot/api/access', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    check(
      right.status === 200 && right.body.granted && a.cookies.has('popilot_access'),
      'the right code is accepted: a signed cookie',
      right.body.mode,
    );
    const health2 = await a.json<{ llm?: { mode: string } }>('/popilot/api/health');
    check(health2.body.llm?.mode === 'hybrid', 'with the code, the calls are « hybride »');
    if (REAL) {
      const spentBefore = (await a.json<{ day: { spentUsd: number } }>('/popilot/api/costs')).body
        .day.spentUsd;
      const pasted = await a.json<{ job: JobView }>('/popilot/api/comprendre/feedbacks/paste', {
        method: 'POST',
        body: JSON.stringify({
          text: `Merci à toute l’équipe pour la réactivité d’hier, tout fonctionne de nouveau (${new Date().toISOString()}).`,
        }),
      });
      let real: JobView | null = null;
      for (let i = 0; pasted.body.job && i < 120; i++) {
        real = (await a.json<{ job: JobView }>(`/popilot/api/jobs/${pasted.body.job.id}`)).body.job;
        if (!['queued', 'running'].includes(real.status)) break;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      const spentAfter = (await a.json<{ day: { spentUsd: number } }>('/popilot/api/costs')).body
        .day.spentUsd;
      check(
        real?.status === 'succeeded' &&
          real.cost.calls >= 1 &&
          real.cost.replayed < real.cost.calls,
        'with the code, a call without recording goes to the model (one real call)',
        real ? `${real.cost.calls} appel(s), ${real.cost.usd} $` : 'no job',
      );
      check(
        spentAfter > spentBefore,
        'the guard reserved, then settled it at its real price',
        `${spentBefore} $ → ${spentAfter} $ aujourd’hui`,
      );
    }
    await a.json('/popilot/api/access', { method: 'DELETE' });
    const after = await a.json<{ granted: boolean }>('/popilot/api/access');
    check(after.body.granted === false, 'leaving takes the access away');
  }

  // A new generation seeds the V1 again.
  await a.json('/_world/reset', { method: 'POST', body: '{}' });
  const fresh = await a.json<{ lastRun: unknown }>('/popilot/api/courrier');
  check(fresh.body.lastRun === null, '« Réinitialiser » gives the V1 its demo state again');

  console.log(`\n${failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
