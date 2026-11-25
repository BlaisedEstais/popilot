/**
 * Reads a dataset directory from the disk (`data/demo/`, `tests/fixtures/demo/`) for the V1, the
 * evals and the scripts; the feedbacks are built by the pure `buildDataset` of `@popilot/ingest`.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { DatasetSource } from '@popilot/api/routes/comprendre.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import {
  buildDataset,
  type ChannelFiles,
  type Dataset,
  type DatasetFiles,
} from '@popilot/ingest/dataset.ts';

async function readIfExists(file: string): Promise<string | null> {
  return existsSync(file) ? readFile(file, 'utf8') : null;
}

async function readFolder(dir: string): Promise<ChannelFiles> {
  const emailsDir = path.join(dir, 'emails');
  const names = existsSync(emailsDir)
    ? (await readdir(emailsDir)).filter((f) => f.toLowerCase().endsWith('.eml'))
    : [];
  return {
    emails: await Promise.all(
      names.map(async (name) => ({
        name,
        content: await readFile(path.join(emailsDir, name), 'utf8'),
      })),
    ),
    tickets: await readIfExists(path.join(dir, 'tickets.csv')),
    comments: await readIfExists(path.join(dir, 'commentaires.json')),
    nps: await readIfExists(path.join(dir, 'nps.csv')),
    notes: await readIfExists(path.join(dir, 'notes-commerciales.json')),
  };
}

/** Reads the files of a dataset directory. */
export async function readDatasetFiles(dir: string): Promise<DatasetFiles> {
  return {
    sources: await readFolder(path.join(dir, 'sources')),
    live: await readFolder(path.join(dir, 'live')),
    order: await readIfExists(path.join(dir, 'live', 'ordre.json')),
  };
}

/** Reads and builds the feedbacks of a dataset directory. */
export async function readDataset(dir: string, workspace: Workspace): Promise<Dataset> {
  return buildDataset(await readDatasetFiles(dir), workspace);
}

/** The dataset source of the server: `data/demo`, or the small test dataset the state came from. */
export function datasetSource(dirs: { demoDir: string; fallbackDemoDir: string }): DatasetSource {
  return (source) => readDatasetFiles(source === 'demo' ? dirs.demoDir : dirs.fallbackDemoDir);
}
