/**
 * `pnpm reset`: puts the app state back to the start of the demo. The current state is archived
 * in `data/runtime/archives/<date>/` (nothing is lost), then seeded again from `data/demo/`
 * (or `tests/fixtures/demo/`). The ledger and the provider state are kept, unless `--all`
 * (used by the e2e tests on their own runtime directory) archives them too.
 */
import { existsSync } from 'node:fs';
import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { loadDotEnv, readConfig } from '../src/node/env.ts';
import { JsonFileStore } from '../src/node/store.ts';

loadDotEnv();
const config = readConfig();
const all = process.argv.includes('--all');

if (all) {
  const stamp = new Date().toISOString().replaceAll(':', '-');
  const target = path.join(config.runtimeDir, 'archives', `${stamp}-ledger`);
  for (const file of ['ledger.jsonl', 'ai-state.json']) {
    const from = path.join(config.runtimeDir, file);
    if (!existsSync(from)) continue;
    await mkdir(target, { recursive: true });
    await cp(from, path.join(target, file));
    await rm(from);
  }
}

const store = new JsonFileStore({
  runtimeDir: config.runtimeDir,
  demoDir: config.demoDir,
  fallbackDemoDir: config.fallbackDemoDir,
});
const info = await store.reset();
const source =
  info.seedSource === 'demo' ? 'jeu de démo (data/demo)' : 'jeu factice de test (data/demo absent)';
console.log(
  `État remis à zéro depuis le ${source}, jour de la démo ${info.demoToday}.${all ? ' Ledger archivé aussi.' : ' Ledger conservé.'}`,
);
