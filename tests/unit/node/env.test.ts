import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findEnvFile, readConfig } from '../../../src/node/env.ts';

describe('configuration', () => {
  it('a des valeurs par défaut, et une variable vide compte comme absente', () => {
    const config = readConfig({ ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '  ' }, '/repo');
    expect(config).toMatchObject({
      anthropicApiKey: undefined,
      openaiApiKey: undefined,
      llmMode: 'live',
      llmConcurrency: 4,
      openaiMonthlyCapUsd: 30,
      replayDir: '/repo/data/replay',
      runtimeDir: '/repo/data/runtime',
      demoDir: '/repo/data/demo',
      fallbackDemoDir: '/repo/tests/fixtures/demo',
      port: 4173,
    });
  });

  it('lit les réglages donnés', () => {
    const config = readConfig(
      { LLM_MODE: 'replay', LLM_CONCURRENCY: '2', OPENAI_MONTHLY_CAP_USD: '10', PORT: '4174' },
      '/repo',
    );
    expect(config).toMatchObject({
      llmMode: 'replay',
      llmConcurrency: 2,
      openaiMonthlyCapUsd: 10,
      port: 4174,
    });
  });

  it('refuse un mode inconnu avec un message clair', () => {
    expect(() => readConfig({ LLM_MODE: 'demo' }, '/repo')).toThrow(/Configuration invalide/);
  });
});

describe('fichier .env', () => {
  it('le trouve dans le dossier courant', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'boussole-env-'));
    writeFileSync(path.join(dir, '.env'), 'X=1\n');
    expect(findEnvFile(dir)).toBe(path.join(dir, '.env'));
  });

  it('dans un worktree, le prend dans le dépôt principal', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'boussole-env-'));
    const main = path.join(root, 'boussole');
    const worktree = path.join(root, 'boussole-wt', 'comprendre');
    mkdirSync(path.join(main, '.git', 'worktrees', 'comprendre'), { recursive: true });
    mkdirSync(worktree, { recursive: true });
    writeFileSync(path.join(main, '.env'), 'X=1\n');
    writeFileSync(
      path.join(worktree, '.git'),
      `gitdir: ${path.join(main, '.git', 'worktrees', 'comprendre')}\n`,
    );
    expect(findEnvFile(worktree)).toBe(path.join(main, '.env'));
  });

  it('rien quand il n’y en a pas', () => {
    expect(findEnvFile(mkdtempSync(path.join(tmpdir(), 'boussole-env-')))).toBeUndefined();
  });
});
