/**
 * The HTTP implementation of the client: POpilot's Worker behind the gateway (`/popilot/api/…`,
 * `/popilot/ws`), and the gateway's own reset (`/_world/reset`). Same origin, the world's cookie
 * travels by itself. Every answer is validated by the contract.
 */
import { DefaultChatTransport } from 'ai';
import { z } from 'zod';
import { ApiError, type CopilotMessage, type LiveSubscription, type PopilotApi } from './client.ts';
import { ApiErrorBodySchema } from './common.ts';
import { CopilotOverviewSchema } from './copilot.ts';
import {
  type ClientMessage,
  decodeEntry,
  type JournalEntry,
  JournalPageSchema,
  ServerMessageSchema,
} from './live.ts';
import { pathOf, ROUTES, type RouteSpec } from './routes.ts';
import {
  LedgerResponseSchema,
  PrioritizationViewSchema,
  RankingSnapshotSchema,
  WeightsUpdateSchema,
} from './v1.ts';
import {
  AccessStatusSchema,
  McpTokenCreatedSchema,
  McpTokenStateSchema,
  WorldInfoSchema,
} from './views.ts';

export interface HttpApiOptions {
  /** Where POpilot is mounted, with its trailing slash (Vite's `BASE_URL`): `/popilot/`. */
  base?: string;
  /** The gateway's root, for `/_world/reset`. */
  gateway?: string;
  fetch?: typeof fetch;
  /** The WebSocket constructor (a fake one in the tests). */
  WebSocket?: typeof WebSocket;
}

/** What `POST /api/prioritization/snapshots` answers (V1). */
const SnapshotMetaSchema = z.object({ id: z.string(), label: z.string() });

const NETWORK_MESSAGE =
  'POpilot ne répond pas. Vérifiez votre connexion, puis réessayez dans un instant.';

/** Reads an answer: its JSON validated, or the French error of the API. */
async function read<T>(res: Response, schema: z.ZodType<T> | null, what: string): Promise<T> {
  if (res.status === 204 || schema === null) {
    if (!res.ok) throw await problemOf(res);
    return undefined as T;
  }
  const body: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const parsed = ApiErrorBodySchema.safeParse(body);
    if (parsed.success)
      throw new ApiError(res.status, parsed.data.error.code, parsed.data.error.message);
    throw new ApiError(res.status, 'internal', `Erreur ${res.status} de POpilot (${what}).`);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    throw new ApiError(
      res.status,
      'invalid_response',
      `Réponse inattendue de POpilot pour ${what}.`,
    );
  return parsed.data;
}

async function problemOf(res: Response): Promise<ApiError> {
  const body: unknown = await res.json().catch(() => undefined);
  const parsed = ApiErrorBodySchema.safeParse(body);
  return parsed.success
    ? new ApiError(res.status, parsed.data.error.code, parsed.data.error.message)
    : new ApiError(res.status, 'internal', `Erreur ${res.status} de POpilot.`);
}

export function createHttpApi(options: HttpApiOptions = {}): PopilotApi {
  const base = options.base ?? '/popilot/';
  const gateway = options.gateway ?? '/';
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const Socket = options.WebSocket ?? (typeof WebSocket === 'undefined' ? undefined : WebSocket);

  async function call<T>(
    url: string,
    schema: z.ZodType<T> | null,
    what: string,
    init: RequestInit = {},
  ): Promise<T> {
    let res: Response;
    try {
      res = await doFetch(url, {
        ...init,
        headers: {
          accept: 'application/json',
          ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
          ...init.headers,
        },
      });
    } catch {
      throw new ApiError(0, 'network', NETWORK_MESSAGE);
    }
    return read(res, schema, what);
  }

  /** Calls a route of the contract (`routes.ts`). */
  function route<T>(
    spec: RouteSpec,
    options: { params?: Record<string, string>; query?: string; body?: unknown } = {},
  ): Promise<T> {
    const url = `${base}${pathOf(spec.path, options.params).slice(1)}${options.query ?? ''}`;
    const init: RequestInit = { method: spec.method };
    if (options.body !== undefined) init.body = JSON.stringify(options.body);
    return call(url, spec.response as z.ZodType<T> | null, spec.path, init);
  }

  const json = (method: string, body: unknown): RequestInit => ({
    method,
    body: JSON.stringify(body),
  });

  function subscribe({ since, onEvent, onState, onGeneration }: LiveSubscription): () => void {
    if (Socket === undefined) return () => {};
    let last = since;
    let socket: WebSocket | null = null;
    let closed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let attempts = 0;
    const send = (message: ClientMessage) => socket?.send(JSON.stringify(message));

    const connect = () => {
      onState?.('connecting');
      const origin = typeof location === 'undefined' ? 'http://localhost' : location.origin;
      const url = new URL(`${base}ws`, origin);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new Socket(url.toString());
      socket.addEventListener('open', () => {
        attempts = 0;
        onState?.('open');
        send({ type: 'since', seq: last });
        ping = setInterval(() => send({ type: 'ping' }), 20_000);
      });
      socket.addEventListener('message', (message) => {
        let data: unknown;
        try {
          data = JSON.parse(String(message.data));
        } catch {
          return;
        }
        const parsed = ServerMessageSchema.safeParse(data);
        if (!parsed.success) return;
        const m = parsed.data;
        if (m.type === 'hello') onGeneration?.(m.generation);
        const entries: JournalEntry[] =
          m.type === 'journal' ? [m.entry] : m.type === 'journal.since' ? m.entries : [];
        for (const entry of entries) {
          if (entry.seq <= last) continue;
          last = entry.seq;
          onEvent(decodeEntry(entry));
        }
      });
      socket.addEventListener('close', () => {
        clearInterval(ping);
        if (closed) return;
        onState?.('closed');
        attempts += 1;
        retry = setTimeout(connect, Math.min(15_000, 1_000 * 2 ** Math.min(attempts, 4)));
      });
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(ping);
      socket?.close();
    };
  }

  return {
    kind: 'http',
    dashboard: () => route(ROUTES.dashboard),
    journal: (since) =>
      call(`${base}api/journal?since=${since}`, JournalPageSchema, '/api/journal'),
    subscribe,
    scenarios: () => route(ROUTES.scenarios),
    liveTest: () => route(ROUTES.liveTest),
    startLiveTest: (scenarioId) => route(ROUTES.startLiveTest, { body: { scenarioId } }),
    reset: () =>
      call(`${gateway}_world/reset`, WorldInfoSchema, 'la réinitialisation', { method: 'POST' }),
    arrivals: () => route(ROUTES.arrivals),
    requests: () => route(ROUTES.requests),
    request: (id) => route(ROUTES.request, { params: { id } }),
    groups: () => route(ROUTES.groups),
    group: (id) => route(ROUTES.group, { params: { id } }),
    priorities: () => route(ROUTES.priorities),
    prioritization: () =>
      call(`${base}api/prioritization`, PrioritizationViewSchema, '/api/prioritization'),
    saveWeights: (update) =>
      call(
        `${base}api/prioritization/weights`,
        WeightsUpdateSchema,
        '/api/prioritization/weights',
        json('PUT', update),
      ),
    snapshot: (label) =>
      call(
        `${base}api/prioritization/snapshots`,
        SnapshotMetaSchema,
        '/api/prioritization/snapshots',
        json('POST', { label, trigger: 'manual' }),
      ),
    snapshotById: (id) =>
      call(
        `${base}api/prioritization/snapshots/${encodeURIComponent(id)}`,
        RankingSnapshotSchema,
        '/api/prioritization/snapshots/:id',
      ),
    tickets: () => route(ROUTES.tickets),
    ticket: (id) => route(ROUTES.ticket, { params: { id } }),
    review: () => route(ROUTES.review),
    validateGroup: (id, validated) =>
      route(ROUTES.validateGroup, { params: { id }, body: { validated } }),
    validateItem: (id, validated) =>
      route(ROUTES.validateItem, { params: { id }, body: { validated } }),
    rejectGroup: (id, request) => route(ROUTES.rejectGroup, { params: { id }, body: request }),
    rejectItem: (id, request) => route(ROUTES.rejectItem, { params: { id }, body: request }),
    comment: (id, request) => route(ROUTES.comment, { params: { id }, body: request }),
    editDraft: (id, edit) => route(ROUTES.editDraft, { params: { id }, body: edit }),
    settings: () => route(ROUTES.settings),
    saveSettings: (update) => route(ROUTES.saveSettings, { body: update }),
    mcpToken: () =>
      call(`${gateway}_world/mcp-token`, McpTokenStateSchema, 'le jeton du MCP').then(
        (r) => r.token,
      ),
    createMcpToken: () =>
      call(`${gateway}_world/mcp-token`, McpTokenCreatedSchema, 'le jeton du MCP', {
        method: 'POST',
      }),
    revokeMcpToken: () =>
      call(`${gateway}_world/mcp-token`, McpTokenStateSchema, 'le jeton du MCP', {
        method: 'DELETE',
      }).then(() => undefined),
    accessStatus: () => call(`${base}api/access`, AccessStatusSchema, '/api/access'),
    access: (code) => route(ROUTES.access, { body: { code } }),
    leaveAccess: () =>
      call(`${base}api/access`, AccessStatusSchema, '/api/access', { method: 'DELETE' }),
    costs: () => route(ROUTES.costs),
    ledger: (limit = 200) =>
      call(`${base}api/ledger?limit=${limit}`, LedgerResponseSchema, '/api/ledger'),
    copilotInfo: () => call(`${base}api/copilot`, CopilotOverviewSchema, '/api/copilot'),
    copilotQuestions: () => route(ROUTES.copilotQuestions),
    copilotTransport: () => new DefaultChatTransport<CopilotMessage>({ api: `${base}api/copilot` }),
  };
}
