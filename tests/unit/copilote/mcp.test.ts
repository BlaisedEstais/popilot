/**
 * The MCP server as a client sees it: `node src/mcp/main.ts` started on a state directory, spoken
 * to in JSON-RPC over stdio with a 2025 opening (the one of today's clients), and nothing but
 * protocol messages on stdout.
 */
import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JsonFileStore } from '../../../src/node/store.ts';
import { fixtureData } from './helpers.ts';

let child: ChildProcessWithoutNullStreams;
const pending = new Map<number, (message: Record<string, unknown>) => void>();
const stray: string[] = [];
let nextId = 1;

function request(method: string, params: unknown): Promise<Record<string, unknown>> {
  const id = nextId;
  nextId += 1;
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`pas de réponse à ${method}`)), 20_000);
    pending.set(id, (m) => {
      clearTimeout(timer);
      resolve(m);
    });
  });
}

function textOf(result: unknown): string {
  const content = (result as { content?: Array<{ text?: string }> }).content ?? [];
  return content.map((c) => c.text ?? '').join('\n');
}

beforeAll(async () => {
  const runtimeDir = mkdtempSync(path.join(tmpdir(), 'boussole-mcp-'));
  const data = fixtureData({ live: true });
  const store = new JsonFileStore({
    runtimeDir,
    demoDir: path.resolve('data/demo'),
    fallbackDemoDir: path.resolve('tests/fixtures/demo'),
  });
  await store.set('workspace', data.workspace);
  await store.set('feedbacks', [...data.feedbacks]);
  await store.set('analyses', [...data.analyses]);
  await store.set('needs', [...data.needs]);
  await store.set('prioritization', data.prioritization);
  child = spawn(process.execPath, [path.resolve('src/mcp/main.ts')], {
    cwd: tmpdir(),
    env: { ...process.env, BOUSSOLE_RUNTIME_DIR: runtimeDir, LLM_MODE: 'replay' },
  });
  let buffer = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    buffer += chunk;
    for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
      const line = buffer.slice(0, at).trim();
      buffer = buffer.slice(at + 1);
      if (line === '') continue;
      try {
        const message = JSON.parse(line) as Record<string, unknown>;
        if (typeof message.id === 'number') pending.get(message.id)?.(message);
      } catch {
        stray.push(line);
      }
    }
  });
  const init = await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'test', version: '1.0.0' },
  });
  expect(init.result).toMatchObject({ serverInfo: { name: 'boussole' } });
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
}, 60_000);

afterAll(() => {
  child?.kill();
});

describe('serveur MCP', () => {
  it('liste les neuf outils, tous en lecture seule', async () => {
    const res = await request('tools/list', {});
    const tools = (res.result as { tools: Array<Record<string, unknown>> }).tools;
    expect(tools.map((t) => t.name)).toEqual([
      'search_feedbacks',
      'read_feedback',
      'list_needs',
      'read_need',
      'list_backlog',
      'explain_rank',
      'simulate_weights',
      'prepare_story',
      'propose_change',
    ]);
    for (const t of tools) expect(t.annotations).toMatchObject({ readOnlyHint: true });
    const search = tools.find((t) => t.name === 'search_feedbacks');
    expect(JSON.stringify(search?.inputSchema)).toContain('account');
  });

  it('lit les données, textes des clients balisés', async () => {
    const res = await request('tools/call', {
      name: 'read_need',
      arguments: { id: 'N-002' },
    });
    const text = textOf(res.result);
    expect(text).toContain('"potentialArrEUR":577536');
    expect(text).toContain('<feedback id=\\"FB-');
  });

  it('une proposition dit comment l’appliquer, sans rien écrire', async () => {
    const res = await request('tools/call', {
      name: 'propose_change',
      arguments: { item: 'JAL-124', input: 'moscow', value: 'must', note: 'Essai MCP.' },
    });
    const text = textOf(res.result);
    expect(text).toContain('"card":"change"');
    expect(text).toContain('Rien n’est appliqué');
  });

  it('une entrée inconnue est une erreur en mots', async () => {
    const res = await request('tools/call', { name: 'read_need', arguments: { id: 'N-999' } });
    expect((res.result as { isError?: boolean }).isError).toBe(true);
    expect(textOf(res.result)).toContain('Besoin inconnu');
  });

  it('n’écrit rien d’autre que le protocole sur stdout', () => {
    expect(stray).toEqual([]);
  });
});
