/**
 * Deploys the V2 Workers to the Cloudflare account of `wrangler login`, each after the Workers it
 * binds to (`DEPLOY_ORDER`: a service binding to a Worker that does not exist yet fails the
 * deployment), then the short address, the Pages project `popilot` (`pages`: https://popilot.pages.dev,
 * which hands every request to the gateway; docs/v2/architecture.md § 14). Nothing here creates an
 * account or a secret; the Pages project was made once, on 25/11/2026, by
 * `pnpm exec wrangler pages project create popilot --production-branch=main`.
 *
 *   scripts/lourd.sh pnpm v2:deploy               every Worker, in order, then `pages`
 *   scripts/lourd.sh pnpm v2:deploy --dry-run     bundles each one, uploads nothing
 *   scripts/lourd.sh pnpm v2:deploy --only=shell,popilot
 *   scripts/lourd.sh pnpm v2:deploy --only=pages  the short address alone (the gateway must exist)
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DEPLOY_ORDER } from '../../packages/platform/src/apps.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const only = args
  .find((a) => a.startsWith('--only='))
  ?.slice('--only='.length)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

/** The Pages project of the short address, deployed after the gateway it binds to. */
const PAGES = 'pages';
const KNOWN = [...DEPLOY_ORDER, PAGES];
const unknown = only?.filter((name) => !KNOWN.includes(name)) ?? [];
if (unknown.length > 0) {
  console.error(`Unknown target(s): ${unknown.join(', ')}. Known: ${KNOWN.join(', ')}.`);
  process.exit(2);
}

const targets = KNOWN.filter((name) => only === undefined || only.includes(name));

/**
 * The short address: `apps/shell/pages/dist/_worker.js` written from `pages-proxy.ts` (types
 * stripped, nothing else: the file imports nothing), then `wrangler pages deploy` of that folder to
 * the production branch. With `--dry-run`, the file is written and checked, nothing is uploaded.
 */
function deployPages(): number {
  const dir = path.join(ROOT, 'apps', 'shell', 'pages');
  const source = readFileSync(
    path.join(ROOT, 'apps', 'shell', 'worker', 'src', 'pages-proxy.ts'),
    'utf8',
  );
  const code = stripTypeScriptTypes(source);
  if (/^\s*import\s/m.test(code)) {
    console.error('✗ pages-proxy.ts must import nothing: it is deployed as a single file.');
    return 1;
  }
  mkdirSync(path.join(dir, 'dist'), { recursive: true });
  writeFileSync(path.join(dir, 'dist', '_worker.js'), code);
  console.log(
    `\n▶ ${dryRun ? 'write' : 'deploy'} pages (apps/shell/pages, https://popilot.pages.dev)`,
  );
  if (dryRun) return 0;
  const result = spawnSync(
    'pnpm',
    ['exec', 'wrangler', 'pages', 'deploy', '--branch=main', '--commit-dirty=true'],
    { cwd: dir, stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
  );
  return result.status ?? 1;
}
const out = dryRun ? mkdtempSync(path.join(tmpdir(), 'v2-socle-bundle-')) : null;

try {
  for (const name of targets) {
    if (name === PAGES) {
      const status = deployPages();
      if (status !== 0) {
        console.error(`\n✗ pages failed (exit ${status}).`);
        process.exit(1);
      }
      continue;
    }
    const config = path.join('apps', name, 'worker', 'wrangler.jsonc');
    if (name === 'popilot') {
      // POpilot's static files (front when built, the V1's recordings and demo state).
      const assets = spawnSync('node', [path.join('scripts', 'v2', 'popilot-assets.ts')], {
        cwd: ROOT,
        stdio: 'inherit',
      });
      if (assets.status !== 0) process.exit(assets.status ?? 1);
    }
    const extra = out === null ? [] : ['--dry-run', '--outdir', path.join(out, name)];
    console.log(`\n▶ ${dryRun ? 'bundle' : 'deploy'} ${name} (${config})`);
    const result = spawnSync('pnpm', ['exec', 'wrangler', 'deploy', '-c', config, ...extra], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    });
    if (result.status !== 0) {
      console.error(
        `\n✗ ${name} failed (exit ${result.status ?? result.signal}); the Workers after it were not deployed.`,
      );
      process.exit(1);
    }
  }
  console.log(
    `\n✓ ${targets.length} target(s) ${dryRun ? 'bundled' : 'deployed'}: ${targets.join(', ')}`,
  );
} finally {
  if (out !== null) rmSync(out, { recursive: true, force: true });
}
