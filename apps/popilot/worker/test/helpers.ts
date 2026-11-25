/**
 * What the Worker's tests share: a world's SQL on Node's SQLite with `AgentWorld`'s tables, and its
 * private static files read from the repository as `scripts/v2/popilot-assets.ts` composes them.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { migrate, type Sql } from '@popilot/platform/sql';
import { memorySql } from '../../../../packages/platform/test/helpers/sqlite.ts';
import { v1Files } from '../../../../src/node/popilot-files.ts';
import { LEDGER_TABLES, type PrivateFiles } from '../src/ai/worker-ai.ts';
import { JOURNAL_TABLE } from '../src/runs/journal.ts';
import { RUN_TABLES } from '../src/runs/runner.ts';
import { COLLECTION_TABLES } from '../src/store/sql-collections.ts';

export const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');

/** A world's SQL with the tables of `AgentWorld` (its migrations, less the foundation's). */
export function worldSql(): Sql & { close(): void } {
  const sql = memorySql();
  migrate(sql, [`${COLLECTION_TABLES} ${RUN_TABLES} ${JOURNAL_TABLE} ${LEDGER_TABLES}`]);
  return sql;
}

let v1: Promise<Map<string, string>> | null = null;

/** The Worker's private files, from `data/` (counts the reads). */
export function repoFiles(): PrivateFiles & { reads: string[] } {
  const reads: string[] = [];
  const files = async (file: string): Promise<string | null> => {
    reads.push(file);
    if (file.startsWith('_v1/')) {
      v1 ??= v1Files(ROOT);
      return (await v1).get(file) ?? null;
    }
    if (file === '_replay/index.json') return '{}';
    const match = /^_replay\/([a-z_]+)\/([0-9a-f]+)\.json$/.exec(file);
    if (!match) return null;
    try {
      return await readFile(
        path.join(ROOT, 'data', 'replay', match[1] ?? '', `${match[2]}.json`),
        'utf8',
      );
    } catch {
      return null;
    }
  };
  return Object.assign(files, { reads });
}

/** A question the copilot's recordings know (asked on « Priorisation », on the demo state of the morning; recorded on 23/11/2026 from the Worker, `record` mode). */
export const COPILOT_QUESTION = {
  id: 'q1',
  role: 'user',
  metadata: { page: { path: '/priorisation', search: '' } },
  parts: [
    {
      type: 'text',
      text: 'Pourquoi « Ouvrir et manipuler vite les grands plannings Gantt » est-il en tête ?',
    },
  ],
};
