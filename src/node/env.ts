/**
 * Configuration of the server side, read once from the environment (and the `.env` file).
 * Every setting has a default, so that `pnpm dev` works with no configuration at all; the keys
 * are never logged nor sent to the browser. Paths are relative to the repo root (the commands
 * run from there).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { LlmModeSchema } from '@popilot/core/api.ts';
import { z } from 'zod';

/** How model calls are made: for real, for real and recorded, or replayed from recordings. */
export type LlmMode = z.infer<typeof LlmModeSchema>;

/** An empty variable (`OPENAI_API_KEY=`) counts as unset. */
const optionalString = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v.trim() === '' ? undefined : v.trim()));

const EnvSchema = z.object({
  ANTHROPIC_API_KEY: optionalString,
  OPENAI_API_KEY: optionalString,
  LLM_MODE: optionalString.pipe(LlmModeSchema.optional()).transform((v) => v ?? 'live'),
  LLM_REPLAY_DIR: optionalString.transform((v) => v ?? 'data/replay'),
  LLM_CONCURRENCY: optionalString
    .transform((v) => (v === undefined ? 4 : Number(v)))
    .pipe(z.number().int().min(1).max(16)),
  OPENAI_MONTHLY_CAP_USD: optionalString
    .transform((v) => (v === undefined ? 30 : Number(v)))
    .pipe(z.number().min(0)),
  BOUSSOLE_RUNTIME_DIR: optionalString.transform((v) => v ?? 'data/runtime'),
  BOUSSOLE_DEMO_DIR: optionalString.transform((v) => v ?? 'data/demo'),
  PORT: optionalString
    .transform((v) => (v === undefined ? 4173 : Number(v)))
    .pipe(z.number().int().min(1).max(65535)),
});

/** The server-side configuration. */
export interface AppConfig {
  /** Anthropic key (default provider), or undefined. */
  anthropicApiKey: string | undefined;
  /** OpenAI key (backup after a 402 only), or undefined. */
  openaiApiKey: string | undefined;
  /** Mode of the model calls. */
  llmMode: LlmMode;
  /** Absolute path of the recordings (record / replay). */
  replayDir: string;
  /** Model calls running at the same time, at most. */
  llmConcurrency: number;
  /** Monthly cap of the OpenAI backup, in dollars. */
  openaiMonthlyCapUsd: number;
  /** Absolute path of the app state (`data/runtime`), ledger included. */
  runtimeDir: string;
  /** Absolute path of the demo dataset (`data/demo`). */
  demoDir: string;
  /** Absolute path of the small dataset used when `data/demo` is missing (tests, first start). */
  fallbackDemoDir: string;
  /** Port of `pnpm start`. */
  port: number;
}

/** Reads the configuration from an environment (by default `process.env`). Throws a clear error. */
export function readConfig(
  env: NodeJS.ProcessEnv = process.env,
  root: string = process.cwd(),
): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.')} : ${i.message}`)
      .join(' ; ');
    throw new Error(`Configuration invalide (.env ou variables d'environnement) : ${details}`);
  }
  const e = parsed.data;
  return {
    anthropicApiKey: e.ANTHROPIC_API_KEY,
    openaiApiKey: e.OPENAI_API_KEY,
    llmMode: e.LLM_MODE,
    replayDir: path.resolve(root, e.LLM_REPLAY_DIR),
    llmConcurrency: e.LLM_CONCURRENCY,
    openaiMonthlyCapUsd: e.OPENAI_MONTHLY_CAP_USD,
    runtimeDir: path.resolve(root, e.BOUSSOLE_RUNTIME_DIR),
    demoDir: path.resolve(root, e.BOUSSOLE_DEMO_DIR),
    fallbackDemoDir: path.resolve(root, 'tests/fixtures/demo'),
    port: e.PORT,
  };
}

/**
 * Finds the `.env` file: in the current directory, or, inside a git worktree
 * (`../boussole-wt/<name>`), in the main checkout the worktree belongs to.
 */
export function findEnvFile(dir: string = process.cwd()): string | undefined {
  const local = path.join(dir, '.env');
  if (existsSync(local)) return local;
  const gitFile = path.join(dir, '.git');
  if (!existsSync(gitFile)) return undefined;
  try {
    // In a worktree, `.git` is a file: « gitdir: /path/to/main/.git/worktrees/<name> ».
    const match = /^gitdir:\s*(.+)$/m.exec(readFileSync(gitFile, 'utf8'));
    const gitdir = match?.[1]?.trim();
    if (!gitdir) return undefined;
    const marker = `${path.sep}.git${path.sep}worktrees${path.sep}`;
    const at = gitdir.indexOf(marker);
    if (at < 0) return undefined;
    const main = path.join(gitdir.slice(0, at), '.env');
    return existsSync(main) ? main : undefined;
  } catch {
    // `.git` is a directory (main checkout without .env): nothing to load.
    return undefined;
  }
}

/** Loads the `.env` file into `process.env` (variables already set win). Returns the file used. */
export function loadDotEnv(dir: string = process.cwd()): string | undefined {
  const file = findEnvFile(dir);
  if (file) process.loadEnvFile(file);
  return file;
}
