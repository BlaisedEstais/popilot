/**
 * The tool's live channel from its page: a WebSocket to `/<tool>/ws` (through the gateway, to the
 * world's object), reopened after a cut, with a ping now and then. Each change of the tool comes
 * as `{ type: 'change', change }`, so the page reloads what it shows and flags what is new.
 */
import { useEffect, useRef, useState } from 'react';

/** One line of a tool's change feed (`@popilot/tool-kit/store`, `Change`). */
export interface LiveChange {
  readonly seq: number;
  readonly at: string;
  readonly type: string;
  readonly id: string;
  readonly op: string;
  readonly ref: string | null;
  readonly actor: string;
  readonly summary: string;
}

export type LiveEvent =
  | ({ type: 'hello'; head: number; clock: string } & Record<string, unknown>)
  | { type: 'change'; change: LiveChange }
  | { type: 'pong' };

export type LiveStatus = 'connecting' | 'live' | 'down';

/** Opens the channel while the page is open; `onEvent` hears every message. */
export function useLive(base: string, onEvent: (event: LiveEvent) => void): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const handler = useRef(onEvent);
  handler.current = onEvent;
  useEffect(() => {
    let socket: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const root = base.endsWith('/') ? base : `${base}/`;
    const connect = () => {
      const scheme = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
      socket = new WebSocket(`${scheme}${window.location.host}${root}ws`);
      socket.addEventListener('open', () => {
        retry = 0;
        setStatus('live');
      });
      socket.addEventListener('message', (event) => {
        try {
          handler.current(JSON.parse(String(event.data)) as LiveEvent);
        } catch {
          // Not for us.
        }
      });
      socket.addEventListener('close', () => {
        if (closed) return;
        setStatus('down');
        retry += 1;
        timer = setTimeout(connect, Math.min(1000 * 2 ** retry, 15_000));
      });
    };
    connect();
    const ping = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }));
    }, 25_000);
    return () => {
      closed = true;
      clearInterval(ping);
      if (timer) clearTimeout(timer);
      socket?.close();
    };
  }, [base]);
  return status;
}
