/**
 * The back-office's live channel (`/backoffice/ws`): a CRM note that arrives in this world (the
 * requester's « note commerciale », or a colleague's) is told at once to the open page.
 */
import { useEffect, useRef } from 'react';

export interface LiveNote {
  readonly id: string;
  readonly authorName: string;
  readonly accountId: string | null;
  readonly prospectId: string | null;
  readonly text: string;
}

export type LiveMessage =
  | { type: 'hello'; cursor: number }
  | { type: 'change'; change: { seq: number; summary: string }; note: LiveNote }
  | { type: 'pong' };

export function useLive(onMessage: (m: LiveMessage) => void): void {
  const handler = useRef(onMessage);
  handler.current = onMessage;
  useEffect(() => {
    let socket: WebSocket | null = null;
    let closed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const connect = () => {
      const url = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}${import.meta.env.BASE_URL}ws`;
      socket = new WebSocket(url);
      socket.addEventListener('message', (e) => {
        try {
          handler.current(JSON.parse(String(e.data)) as LiveMessage);
        } catch {
          // Not for us.
        }
      });
      socket.addEventListener('close', () => {
        if (!closed) retry = setTimeout(connect, 3000);
      });
    };
    connect();
    const ping = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send('{"type":"ping"}');
    }, 25_000);
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(ping);
      socket?.close();
    };
  }, []);
}
