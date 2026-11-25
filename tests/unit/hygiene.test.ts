/**
 * The repository is sent to Thiga: no versioned text file may hold the owner's personal address,
 * another real webmail address, a path of the owner's computer (`/Users/<name>`), or the name of
 * the local secrets folder. The demo's fictional data (`*.example` addresses only) is left out,
 * and so are binary files (screenshots: checked by eye and OCR, docs/journal/2026-11-25-v2-hygiene.md).
 * The forbidden strings are assembled here, so that this file does not hold them either.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** The demo's fictional data: generated, `*.example` addresses only. */
const DEMO_DATA = ['data/', 'packages/world-data/data/', 'tests/fixtures/'];
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|otf|zip|gz)$/i;

const FORBIDDEN: { label: string; pattern: RegExp }[] = [
  {
    label: "l'adresse personnelle",
    pattern: new RegExp(['btdestais', 'gmail\\.com'].join('@'), 'i'),
  },
  {
    label: 'une adresse de messagerie réelle',
    pattern:
      /[\w.+-]+@(?:gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|proton|protonmail|orange|free|laposte|wanadoo|sfr)\.(?!example\b)[a-z]{2,}\b/i,
  },
  { label: 'un chemin du Mac', pattern: /\/Users\/[\w.-]+/ },
  {
    label: 'le dossier de secrets',
    pattern: new RegExp(['_SECRETS', 'ne', 'jamais'].join('_'), 'i'),
  },
];

function versionedTextFiles(): string[] {
  return execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
    .split('\0')
    .filter((f) => f !== '' && !BINARY.test(f) && !DEMO_DATA.some((d) => f.startsWith(d)));
}

describe('hygiène du dépôt', () => {
  it('aucun fichier versionné ne contient d’adresse réelle, de chemin local ni de chemin de secrets', () => {
    const files = versionedTextFiles();
    expect(files.length).toBeGreaterThan(100);
    const found: string[] = [];
    for (const file of files) {
      let text: string;
      try {
        text = readFileSync(path.join(ROOT, file), 'utf8');
      } catch {
        continue; // deleted in the working tree, not yet committed
      }
      for (const { label, pattern } of FORBIDDEN)
        if (pattern.test(text)) found.push(`${file} : ${label}`);
    }
    expect(found).toEqual([]);
  });

  it('les motifs attrapent bien ce qu’ils doivent attraper', () => {
    const samples = [
      ['btdestais', 'gmail.com'].join('@'),
      ['quelqu.un', 'outlook.fr'].join('@'),
      `${'/Users'}/quelquun/Documents`,
      ['~/Documents/_SECRETS', 'ne', 'jamais', 'committer'].join('_'),
    ];
    for (const [i, sample] of samples.entries())
      expect(FORBIDDEN[i]?.pattern.test(sample)).toBe(true);
    for (const ok of [
      'camille.martin@jalon.example',
      'po@live.example',
      '`/Users/…`',
      'POPILOT_SECRET_FILE',
    ])
      expect(FORBIDDEN.some(({ pattern }) => pattern.test(ok))).toBe(false);
  });
});
