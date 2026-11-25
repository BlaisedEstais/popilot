import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MemoryStore, StoreError } from '@popilot/core/store.ts';
import { describe, expect, it } from 'vitest';
import { JsonFileStore } from '../../../src/node/store.ts';

const fixtureDir = path.resolve('tests/fixtures/demo');

function dirs() {
  const root = mkdtempSync(path.join(tmpdir(), 'boussole-store-'));
  return {
    root,
    runtimeDir: path.join(root, 'runtime'),
    demoDir: path.join(root, 'demo'),
    fallbackDemoDir: fixtureDir,
  };
}

describe('JsonFileStore', () => {
  it('se sème depuis le jeu factice quand data/demo manque', async () => {
    const d = dirs();
    const store = new JsonFileStore(d);
    const info = await store.info();
    expect(info).toMatchObject({
      initialized: true,
      seedSource: 'fixture',
      demoToday: '2026-11-27',
    });
    expect((await store.get('workspace')).company.name).toBe('Jalon (jeu de test)');
    expect(await store.get('feedbacks')).toEqual([]);
    expect(existsSync(path.join(d.runtimeDir, 'workspace.json'))).toBe(true);
  });

  it('préfère data/demo, et reprend son état pré-analysé (etat/)', async () => {
    const d = dirs();
    cpSync(path.join(fixtureDir, 'workspace.json'), path.join(d.demoDir, 'workspace.json'), {
      recursive: true,
    });
    mkdirSync(path.join(d.demoDir, 'etat'), { recursive: true });
    writeFileSync(path.join(d.demoDir, 'etat', 'needs.json'), '[]');
    const store = new JsonFileStore(d);
    expect((await store.info()).seedSource).toBe('demo');
    expect(existsSync(path.join(d.runtimeDir, 'needs.json'))).toBe(true);
  });

  it('quitte le jeu factice dès que data/demo arrive (l’ancien état est archivé)', async () => {
    const d = dirs();
    expect((await new JsonFileStore(d).info()).seedSource).toBe('fixture');
    cpSync(path.join(fixtureDir, 'workspace.json'), path.join(d.demoDir, 'workspace.json'), {
      recursive: true,
    });
    expect((await new JsonFileStore(d).info()).seedSource).toBe('demo');
    expect(readdirSync(path.join(d.runtimeDir, 'archives'))).toHaveLength(1);
  });

  it('refuse d’écrire une valeur invalide, sans toucher au fichier', async () => {
    const store = new JsonFileStore(dirs());
    const workspace = await store.get('workspace');
    const broken = { ...workspace, demoToday: 'demain' };
    await expect(store.set('workspace', broken)).rejects.toThrow(StoreError);
    expect((await store.get('workspace')).demoToday).toBe('2026-11-27');
  });

  it('signale clairement un fichier abîmé', async () => {
    const d = dirs();
    const store = new JsonFileStore(d);
    await store.info();
    writeFileSync(path.join(d.runtimeDir, 'workspace.json'), '{ pas du json');
    await expect(store.get('workspace')).rejects.toThrow(/JSON illisible/);
  });

  it('applique les mises à jour une par une', async () => {
    const store = new JsonFileStore(dirs());
    const base = await store.get('prioritization');
    await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        store.update('prioritization', (current) => ({
          ...current,
          weights: { ...current.weights, demand: current.weights.demand + n },
        })),
      ),
    );
    expect((await store.get('prioritization')).weights.demand).toBe(base.weights.demand + 15);
  });

  it('remet à zéro en archivant l’état et en gardant le ledger', async () => {
    const d = dirs();
    const store = new JsonFileStore(d);
    await store.set('needs', []);
    writeFileSync(path.join(d.runtimeDir, 'ledger.jsonl'), '{"x":1}\n');
    await store.reset();
    const archives = readdirSync(path.join(d.runtimeDir, 'archives'));
    expect(archives).toHaveLength(1);
    expect(readdirSync(path.join(d.runtimeDir, 'archives', archives[0] as string))).toContain(
      'needs.json',
    );
    expect(existsSync(path.join(d.runtimeDir, 'needs.json'))).toBe(false);
    expect(readFileSync(path.join(d.runtimeDir, 'ledger.jsonl'), 'utf8')).toBe('{"x":1}\n');
    expect((await store.info()).initialized).toBe(true);
  });

  it('échoue clairement sans aucun jeu de données', async () => {
    const d = dirs();
    const store = new JsonFileStore({ ...d, fallbackDemoDir: path.join(d.root, 'rien') });
    await expect(store.info()).rejects.toThrow(/Aucun jeu de données/);
  });
});

describe('MemoryStore', () => {
  it('se sème depuis des valeurs données et ne partage pas ses objets', async () => {
    const workspace = JSON.parse(
      readFileSync(path.join(fixtureDir, 'workspace.json'), 'utf8'),
    ) as unknown;
    const store = new MemoryStore({ workspace });
    const a = await store.get('workspace');
    a.company.name = 'modifié';
    expect((await store.get('workspace')).company.name).toBe('Jalon (jeu de test)');
  });
});
