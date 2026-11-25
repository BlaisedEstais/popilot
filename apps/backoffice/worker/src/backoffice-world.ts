/**
 * `BackofficeWorld`, the back-office's Durable Object for one world at one generation: the envelope
 * around `NotesStore` (tested on Node), and the live channel of the back-office's screens (a
 * WebSocket kept by the Hibernation API: a note that arrives shows at once in the open tab).
 */
import { DurableObject } from 'cloudflare:workers';
import { migrate } from '@popilot/platform/sql';
import { WORLD_TTL_DAYS } from '@popilot/platform/world';
import { type Actor, type Change, Feed } from '@popilot/tool-kit/store';
import { backoffice } from '@popilot/world-data/backoffice';
import type { Env } from './env.ts';
import { MIGRATIONS, NoteError, type NoteInput, NotesStore } from './notes.ts';
import type { Note } from './views.ts';

const TTL_MS = WORLD_TTL_DAYS * 86_400_000;

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; code: string; message: string };

/** What the screens hear on the live channel. */
export type LiveMessage =
  | { type: 'hello'; cursor: number }
  | { type: 'change'; change: Change; note: Note }
  | { type: 'pong' };

export class BackofficeWorld extends DurableObject<Env> {
  private readonly store: NotesStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    migrate(ctx.storage.sql, MIGRATIONS);
    this.store = new NotesStore(ctx.storage.sql, backoffice);
  }

  async notes(): Promise<Note[]> {
    return this.store.all();
  }

  async addNote(
    input: NoteInput,
    actor: Actor = 'po',
  ): Promise<Result<{ note: Note; created: boolean }>> {
    try {
      const result = this.ctx.storage.transactionSync(() => this.store.add(input, actor));
      if (result.change) {
        await this.ctx.storage.setAlarm(Date.now() + TTL_MS);
        this.broadcast({ type: 'change', change: result.change, note: result.note });
      }
      return { ok: true, value: { note: result.note, created: result.created } };
    } catch (error) {
      if (error instanceof NoteError)
        return { ok: false, status: error.status, code: error.code, message: error.message };
      throw error;
    }
  }

  async changes(since: number, limit?: number) {
    return this.store.changes(since, limit);
  }

  private broadcast(message: LiveMessage): void {
    const text = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(text);
      } catch {
        // A socket closing meanwhile: the others still get it.
      }
    }
  }

  /** The live channel: a WebSocket upgrade, accepted for hibernation. */
  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket')
      return new Response('WebSocket attendu.', { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.send(
      JSON.stringify({
        type: 'hello',
        cursor: new Feed(this.ctx.storage.sql).head(),
      } satisfies LiveMessage),
    );
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > 200) return;
    if (message.includes('"ping"'))
      socket.send(JSON.stringify({ type: 'pong' } satisfies LiveMessage));
  }

  override async webSocketClose(socket: WebSocket, code: number): Promise<void> {
    try {
      socket.close([1005, 1006, 1015].includes(code) ? 1000 : code, 'Fermé');
    } catch {
      // Already closed.
    }
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
    migrate(this.ctx.storage.sql, MIGRATIONS);
  }
}
