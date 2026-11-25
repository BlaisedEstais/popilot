/**
 * The private files of POpilot's Worker made from the V1's data (docs/v2/architecture.md § 9):
 * the demo state validated by the Store's schemas and written as parsed (`_v1/seed/…`), the
 * dataset's files (`_v1/dataset-demo.json`), the demo's day and the latest date of its state
 * (`_v1/meta.json`). Written into the Worker's static files by `scripts/v2/popilot-assets.ts`, and
 * read the same way by the Worker's tests under Node.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { latestDateOn } from '@popilot/core/demo-clock.ts';
import { type CollectionName, SEEDABLE, validateCollection } from '@popilot/core/store.ts';
import { readDatasetFiles } from './dataset.ts';

/** `_v1/…` files, by path, as text. */
export async function v1Files(root: string): Promise<Map<string, string>> {
  const demo = path.join(root, 'data', 'demo');
  const files = new Map<string, string>();
  const workspace = validateCollection(
    'workspace',
    JSON.parse(readFileSync(path.join(demo, 'workspace.json'), 'utf8')),
    'jeu demo',
  );
  files.set('_v1/seed/workspace.json', JSON.stringify(workspace));
  const seeded: CollectionName[] = [];
  const texts: string[] = [];
  for (const name of SEEDABLE) {
    const file = path.join(demo, 'etat', `${name}.json`);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    texts.push(text);
    files.set(
      `_v1/seed/${name}.json`,
      JSON.stringify(validateCollection(name, JSON.parse(text), 'jeu demo')),
    );
    seeded.push(name);
  }
  files.set('_v1/dataset-demo.json', JSON.stringify(await readDatasetFiles(demo)));
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    version?: string;
  };
  files.set(
    '_v1/meta.json',
    JSON.stringify({
      version: pkg.version ?? '0.0.0',
      demoToday: workspace.demoToday,
      notBefore: latestDateOn(workspace.demoToday, texts),
      seeded,
    }),
  );
  return files;
}
