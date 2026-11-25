/**
 * Every V2 Worker on this computer, in one workerd process (wrangler's multi-config mode): the
 * shell first (the only one reachable, http://localhost:8787), the apps behind it through their
 * service bindings, the Durable Objects in `.wrangler/state`. Nothing reaches Cloudflare.
 *
 *   scripts/lourd.sh pnpm v2:dev [-- --port 8788]
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { DEPLOY_ORDER } from '../../packages/platform/src/apps.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

// POpilot's static files first (front when built, the V1's recordings and demo state).
const assets = spawnSync('node', [path.join('scripts', 'v2', 'popilot-assets.ts')], {
  cwd: ROOT,
  stdio: 'inherit',
});
if (assets.status !== 0) process.exit(assets.status ?? 1);
// The primary Worker (the one with the port) comes first: the shell; then the apps it binds to.
const order = ['shell', ...DEPLOY_ORDER.filter((name) => name !== 'shell')];
const configs = order.flatMap((name) => [
  '-c',
  path.join('apps', name, 'worker', 'wrangler.jsonc'),
]);
const extra = process.argv.slice(2).filter((a) => a !== '--');
const hasPort = extra.some((a) => a === '--port' || a.startsWith('--port='));

const result = spawnSync(
  'pnpm',
  [
    'exec',
    'wrangler',
    'dev',
    ...configs,
    '--persist-to',
    '.wrangler/state',
    ...(hasPort ? [] : ['--port', '8787']),
    ...extra,
  ],
  { cwd: ROOT, stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
);
process.exit(result.status ?? 1);
