/**
 * The owner's local secrets file, outside the repository (the demo's access code is kept there,
 * docs/v2/architecture.md § 13). Its path is never written in the repository: it comes from
 * `POPILOT_SECRET_FILE`, in the environment or in `.env` (the main checkout's from a worktree).
 */
import { readFileSync } from 'node:fs';
import { findEnvFile } from '../../src/node/env.ts';

/** The path of the secrets file, or null when none is configured. */
export function secretsFilePath(root: string): string | null {
  const fromEnv = process.env.POPILOT_SECRET_FILE?.trim();
  if (fromEnv) return fromEnv;
  const file = findEnvFile(root);
  if (!file) return null;
  const match = /^\s*POPILOT_SECRET_FILE\s*=\s*(.*?)\s*$/m.exec(readFileSync(file, 'utf8'));
  const value = match?.[1]?.replace(/^["']|["']$/g, '').trim();
  return value ? value : null;
}
