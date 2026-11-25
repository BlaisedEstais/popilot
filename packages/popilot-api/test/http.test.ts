/**
 * The HTTP client against fakes of the Worker: answers validated, French errors kept, the gateway's
 * routes (reset, MCP token), and the live channel reading `AgentWorld`'s journal as the portage
 * writes it (`journal.since`, then `journal`, each number once, the dashboard's entries decoded).
 */
import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/client.ts';
import { createHttpApi } from '../src/http.ts';
import { decodeEntry, encodeEvent, type LiveEvent } from '../src/live.ts';

function fakeFetch(routes: Record<string, (init?: RequestInit) => Response>) {
  const calls: string[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    const handler = routes[url];
    if (!handler)
      return Response.json({ error: { code: 'not_found', message: 'Rien.' } }, { status: 404 });
    return handler(init);
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const GUARD = {
  day: { key: '2026-11-27', spentUsd: 0.4, capUsd: 20, warnUsd: 12 },
  week: { key: '2026-W48', spentUsd: 2.1, capUsd: 50, warnUsd: 30 },
  mode: 'live',
  reason: null,
  unsentAlerts: 0,
};

describe('client HTTP', () => {
  it('valide les réponses et garde le message français des erreurs', async () => {
    const { fetch, calls } = fakeFetch({
      '/popilot/api/costs': () => Response.json(GUARD),
      '/popilot/api/access': () =>
        Response.json(
          { error: { code: 'bad_code', message: 'Code d’accès inconnu.' } },
          { status: 401 },
        ),
      '/_world/mcp-token': (init) =>
        init?.method === 'POST'
          ? Response.json({
              token: 'pp_w123_secretsecretsecret',
              createdAt: '2026-11-27T10:00:00.000Z',
              url: 'http://localhost/popilot/mcp',
              command: 'claude mcp add …',
            })
          : Response.json({ token: null }),
      '/_world/reset': () => Response.json({ world: 'w1', generation: 2 }),
    });
    const api = createHttpApi({ fetch });
    expect((await api.costs()).day.capUsd).toBe(20);
    await expect(api.access('nope')).rejects.toMatchObject({
      status: 401,
      code: 'bad_code',
      message: 'Code d’accès inconnu.',
    });
    expect(await api.mcpToken()).toBeNull();
    expect((await api.createMcpToken()).token).toMatch(/^pp_/);
    expect((await api.reset()).generation).toBe(2);
    await expect(api.dashboard()).rejects.toBeInstanceOf(ApiError);
    expect(calls).toContain('POST /popilot/api/access');
    expect(calls).toContain('POST /_world/reset');
  });

  it('refuse une réponse qui ne suit pas le contrat', async () => {
    const { fetch } = fakeFetch({ '/popilot/api/costs': () => Response.json({ day: 1 }) });
    await expect(createHttpApi({ fetch }).costs()).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('lit le journal du WebSocket : rattrapage, puis direct, chaque numéro une fois', async () => {
    const sockets: FakeSocket[] = [];
    class FakeSocket extends EventTarget {
      sent: string[] = [];
      readonly url: string;
      constructor(url: string) {
        super();
        this.url = url;
        sockets.push(this);
        queueMicrotask(() => this.dispatchEvent(new Event('open')));
      }
      send(text: string) {
        this.sent.push(text);
      }
      close() {}
      emit(data: unknown) {
        this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) }));
      }
    }
    const api = createHttpApi({ WebSocket: FakeSocket as unknown as typeof WebSocket });
    const got: LiveEvent[] = [];
    const stop = api.subscribe({ since: 3, onEvent: (e) => got.push(e) });
    await new Promise((r) => setTimeout(r, 0));
    const socket = sockets[0];
    if (!socket) throw new Error('pas de socket');
    expect(socket.url).toBe('ws://localhost/popilot/ws');
    expect(JSON.parse(socket.sent[0] ?? '{}')).toEqual({ type: 'since', seq: 3 });
    const costs = encodeEvent({
      seq: 4,
      at: '2026-11-27T11:00:01+01:00',
      type: 'costs',
      dayUsd: 0.01,
    });
    socket.emit({
      type: 'journal.since',
      entries: [{ seq: 3, at: 'x', runId: null, type: 'run.started', data: {} }, costs],
      last: 4,
    });
    socket.emit({ type: 'journal', entry: costs });
    socket.emit({
      type: 'journal',
      entry: { seq: 5, at: 'y', runId: 'r1', type: 'run.ended', data: {} },
    });
    socket.emit({ type: 'pong', at: 'z' });
    stop();
    expect(got.map((e) => [e.seq, e.type])).toEqual([
      [4, 'costs'],
      [5, 'task'],
    ]);
  });

  it('encode et décode les événements du tableau de bord', () => {
    const event: LiveEvent = {
      seq: 9,
      at: '2026-11-27T11:00:00+01:00',
      type: 'arrival',
      arrivalId: 'arr-1',
    };
    const entry = encodeEvent(event);
    expect(entry.type).toBe('popilot.arrival');
    expect(decodeEntry(entry)).toEqual(event);
    expect(decodeEntry({ ...entry, type: 'popilot.arrival', data: { wrong: true } }).type).toBe(
      'task',
    );
  });
});
