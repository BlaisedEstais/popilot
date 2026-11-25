/**
 * Measures the CPU time of POpilot's Worker, deployed (docs/v2/architecture.md § 14): listens to
 * `wrangler tail popilot-agent` (each invocation reports its `cpuTime`, the Worker's and its
 * Durable Objects': requests, alarms), plays the V1's heavy screens a few times in a fresh world
 * and « Le courrier du jour » in replay, then prints the CPU per route and per kind of invocation.
 * No model call (replay), no cost.
 *
 *   node scripts/v2/cpu.ts [base URL, default https://popilot.pages.dev] [rounds]
 */
import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const BASE = (process.argv[2] ?? 'https://popilot.pages.dev').replace(/\/$/, '');
const ROUNDS = Number(process.argv[3] ?? 4);

interface TailEvent {
  readonly cpuTime?: number;
  readonly wallTime?: number;
  readonly entrypoint?: string;
  readonly executionModel?: string;
  readonly outcome?: string;
  readonly event?: { request?: { url?: string; method?: string }; scheduledTime?: number } | null;
  readonly exceptions?: Array<{ name?: string; message?: string }>;
}

/** Splits a stream of concatenated JSON objects (wrangler prints them one after the other). */
function parseObjects(text: string): unknown[] {
  const out: unknown[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        try {
          out.push(JSON.parse(text.slice(start, i + 1)));
        } catch {
          // A line of wrangler's own, not an event.
        }
        start = -1;
      }
    }
  }
  return out;
}

let cookie = '';
async function call(method: string, p: string, body?: unknown): Promise<Response> {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: {
      cookie,
      origin: BASE,
      accept: p === '/' ? 'text/html' : 'application/json',
      'sec-fetch-mode': p === '/' ? 'navigate' : 'cors',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    redirect: 'manual',
  });
  const set = /popilot_world=([^;]+)/.exec(res.headers.get('set-cookie') ?? '');
  if (set?.[1]) cookie = `popilot_world=${set[1]}`;
  return res;
}

const SCREENS = [
  '/popilot/api/comprendre/feedbacks',
  '/popilot/api/comprendre/needs',
  '/popilot/api/prioritization',
  '/popilot/api/stories',
  '/popilot/api/brief',
  '/popilot/api/courrier',
  '/popilot/api/copilot',
  '/popilot/api/health',
];

/**
 * Listens to `wrangler tail` while `work` runs. A tail session delivers a few dozen events, then
 * goes quiet (seen on 23/11/2026, whatever the volume): one session per round of measures.
 */
async function listen(work: () => Promise<void>): Promise<string> {
  const tail = spawn('pnpm', ['exec', 'wrangler', 'tail', 'popilot-agent', '--format', 'json'], {
    cwd: ROOT,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  let out = '';
  tail.stdout.on('data', (chunk: Buffer) => {
    out += chunk.toString('utf8');
  });
  tail.stderr.on('data', () => undefined);
  // The session takes a few seconds to open; a request then tells when events flow.
  await new Promise((r) => setTimeout(r, 12_000));
  await work();
  await new Promise((r) => setTimeout(r, 15_000));
  tail.kill('SIGINT');
  await new Promise((r) => setTimeout(r, 1000));
  return out;
}

let raw = '';
await (await call('GET', '/')).arrayBuffer();
// The first request of a world seeds it.
raw += await listen(async () => {
  await (await call('GET', '/popilot/api/comprendre/needs')).arrayBuffer();
});
for (let round = 0; round < ROUNDS; round++)
  raw += await listen(async () => {
    for (const p of SCREENS) await (await call('GET', p)).arrayBuffer();
  });
raw += await listen(async () => {
  const started = (await (await call('POST', '/popilot/api/courrier', {})).json()) as {
    job?: { id: string };
  };
  const id = started.job?.id;
  for (let i = 0; id && i < 180; i++) {
    const view = (await (await call('GET', `/popilot/api/jobs/${id}`)).json()) as {
      job: { status: string };
    };
    if (!['queued', 'running'].includes(view.job.status)) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
});

if (process.env.CPU_RAW) (await import('node:fs')).writeFileSync(process.env.CPU_RAW, raw);
const events = parseObjects(raw) as TailEvent[];
const groups = new Map<string, number[]>();
let errors = 0;
for (const e of events) {
  if (typeof e.cpuTime !== 'number') continue;
  if (e.outcome && e.outcome !== 'ok') errors++;
  const url = e.event?.request?.url;
  const where = e.entrypoint ?? 'Worker';
  let key: string;
  if (url) {
    const u = new URL(url);
    const p = u.pathname.replace(/\/[0-9a-f-]{36}/, '/:id');
    key = `${where} ${e.event?.request?.method ?? 'GET'} ${p}`;
  } else if (e.event && 'scheduledTime' in e.event) key = `${where} alarme`;
  else key = `${where} ${e.executionModel ?? ''} (RPC ou autre)`;
  const list = groups.get(key) ?? [];
  list.push(e.cpuTime);
  groups.set(key, list);
}
const q = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] ?? 0;
};
console.log(`${events.length} invocations entendues, ${errors} en erreur.\n`);
console.log('| Invocation | n | médiane (ms) | p90 (ms) | max (ms) | > 10 ms |');
console.log('|---|---|---|---|---|---|');
for (const [key, xs] of [...groups].sort((a, b) => q(b[1], 0.5) - q(a[1], 0.5)))
  console.log(
    `| ${key} | ${xs.length} | ${q(xs, 0.5)} | ${q(xs, 0.9)} | ${Math.max(...xs)} | ${xs.filter((x) => x > 10).length} |`,
  );
process.exit(0);
