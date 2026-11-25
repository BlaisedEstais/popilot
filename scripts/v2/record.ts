/**
 * Records model answers through POpilot's Worker, for the replay (docs/v2/architecture.md § 9):
 * plays a session of API requests in a fresh world of a local `pnpm v2:dev` started in `record`
 * mode, then writes the new answers to `data/replay/<task>/<fingerprint>.json` (to commit, as in
 * the V1). An answer already recorded is replayed, not asked again; only the missing ones cost.
 *
 *   1. in apps/popilot/worker/.dev.vars: ALLOW_RECORD=1 and LLM_MODE=record (never deployed)
 *   2. scripts/lourd.sh pnpm v2:dev
 *   3. node scripts/v2/record.ts scripts/v2/record/<session>.json [base URL]
 *   4. take the two lines out of .dev.vars
 *
 * A session is a JSON list of requests `{ method, path, body? }`; a request that starts a long task
 * (`202 { job }`) is followed until the task ends. Recording calls the model for real: count it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const [sessionFile, base = 'http://localhost:8787'] = process.argv.slice(2);
if (!sessionFile) {
  console.error('Usage : node scripts/v2/record.ts <session.json> [adresse]');
  process.exit(2);
}
const BASE = base.replace(/\/$/, '');
const session = JSON.parse(readFileSync(sessionFile, 'utf8')) as Array<{
  method: string;
  path: string;
  body?: unknown;
}>;

let cookie = '';
async function call(method: string, p: string, body?: unknown): Promise<Response> {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: {
      cookie,
      origin: BASE,
      accept: method === 'GET' && p === '/' ? 'text/html' : 'application/json',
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

await (await call('GET', '/')).arrayBuffer();
const health = (await (await call('GET', '/popilot/api/health')).json()) as {
  llm?: { mode?: string };
};
if (health.llm?.mode !== 'record') {
  console.error(
    `Le Worker n'est pas en mode record (mode : ${health.llm?.mode}). Voir l'en-tête du script.`,
  );
  process.exit(1);
}
for (const step of session) {
  const res = await call(step.method, step.path, step.body);
  const text = await res.text();
  console.log(`${step.method} ${step.path} → ${res.status}`);
  const job = /"job":\{"id":"([^"]+)"/.exec(text)?.[1];
  while (job) {
    const view = (await (await call('GET', `/popilot/api/jobs/${job}`)).json()) as {
      job: { status: string; cost: { usd: number; calls: number } };
    };
    if (!['queued', 'running'].includes(view.job.status)) {
      console.log(
        `  tâche ${view.job.status}, ${view.job.cost.calls} appels, ${view.job.cost.usd} $`,
      );
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (/"type":"error"/.test(text))
    console.log(`  erreur dans le flux : ${/"errorText":"([^"]+)"/.exec(text)?.[1]}`);
}
const { recordings } = (await (await call('GET', '/popilot/api/_recordings')).json()) as {
  recordings: string[];
};
let written = 0;
let usd = 0;
for (const json of recordings) {
  const cassette = JSON.parse(json) as { task: string; fingerprint: string; costUsd: number };
  const file = path.join(ROOT, 'data', 'replay', cassette.task, `${cassette.fingerprint}.json`);
  if (existsSync(file)) continue;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(cassette, null, 2)}\n`);
  written++;
  usd += cassette.costUsd;
}
console.log(
  `${written} réponse(s) enregistrée(s) dans data/replay, ${usd.toFixed(4)} $ d'appels réels.`,
);
