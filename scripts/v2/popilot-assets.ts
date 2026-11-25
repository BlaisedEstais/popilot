/**
 * Composes the static files of POpilot's Worker (`apps/popilot/worker/public/`, not committed),
 * before `wrangler dev` and `wrangler deploy` (run by `pnpm v2:dev` and `pnpm v2:deploy`):
 *
 * - the front of POpilot (`apps/popilot/dist/`, chantier « front »), built first with the HTTP
 *   client, as the tools' fronts are by their `wrangler` build (`--sans-front`: copy it as it is);
 * - `_replay/<task>/<fingerprint>.json`: the V1's recorded answers (`data/replay`), and
 *   `_replay/index.json` (how many per task, for the message of a replay miss);
 * - `_v1/…`: the V1 demo state validated by the Store's schemas, the dataset's files, the demo's
 *   day (`src/node/popilot-files.ts`).
 *
 * The Worker never serves `_replay/` nor `_v1/` to a browser (`apps/popilot/worker/src/index.ts`).
 *
 *   node scripts/v2/popilot-assets.ts
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { v1Files } from '../../src/node/popilot-files.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT = path.join(ROOT, 'apps', 'popilot', 'worker', 'public');
const FRONT = path.join(ROOT, 'apps', 'popilot', 'dist');
const REPLAY = path.join(ROOT, 'data', 'replay');

// The front, built for production (HTTP client) unless told not to.
if (!process.argv.includes('--sans-front')) {
  const build = spawnSync('pnpm', ['--filter', '@popilot/popilot', 'build'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// The front, when built.
const front = existsSync(path.join(FRONT, 'index.html'));
if (front) cpSync(FRONT, OUT, { recursive: true });

// The recordings.
const index: Record<string, number> = {};
let recordings = 0;
for (const task of readdirSync(REPLAY)) {
  const files = readdirSync(path.join(REPLAY, task)).filter((f) => f.endsWith('.json'));
  if (files.length === 0) continue;
  mkdirSync(path.join(OUT, '_replay', task), { recursive: true });
  for (const f of files) cpSync(path.join(REPLAY, task, f), path.join(OUT, '_replay', task, f));
  index[task] = files.length;
  recordings += files.length;
}
writeFileSync(path.join(OUT, '_replay', 'index.json'), JSON.stringify(index));

// The V1's state, dataset and day.
for (const [file, text] of await v1Files(ROOT)) {
  mkdirSync(path.dirname(path.join(OUT, file)), { recursive: true });
  writeFileSync(path.join(OUT, file), text);
}

console.log(
  `apps/popilot/worker/public : ${recordings} réponses enregistrées, état et jeu de démo de la V1${front ? ', front de POpilot' : ' (front pas encore construit)'}.`,
);
