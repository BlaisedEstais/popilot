/**
 * The mailbox's API as its front sees it (the shapes come from the Worker's own types).
 */
import { createApi } from '@popilot/tool-kit/client';
import type { MailMessage } from '@popilot/world-data/inbox';
import type { Address, Draft, FolderId, ThreadSummary } from '../worker/src/store.ts';

export type { Address, Draft, FolderId, MailMessage, ThreadSummary };

export const api = createApi(import.meta.env.BASE_URL);

interface Count {
  total: number;
  unread: number;
}

export interface Mailbox {
  tool: 'inbox';
  clock: string;
  head: number;
  owner: { name: string; email: string; employeeId: string };
  folders: ({ id: FolderId; label: string } & Count)[];
  lists: ({
    address: string;
    name: string;
    since: string;
    reason: string;
    readOnly: boolean;
  } & Count)[];
  labels: ({ id: string; name: string } & Count)[];
}

export interface ThreadDetail {
  summary: ThreadSummary;
  messages: MailMessage[];
  attached: Record<string, MailMessage>;
  drafts: Draft[];
  actors: Record<string, string>;
  clock: string;
}

/** Where the list comes from: a folder, a label, or a shared mailbox. */
export type Source =
  | { kind: 'folder'; folder: FolderId }
  | { kind: 'label'; label: string }
  | { kind: 'list'; list: string };

export const getMailbox = () => api.get<Mailbox>('/api/mailbox');

export function getThreads(
  source: Source,
  q: string,
): Promise<{ clock: string; threads: ThreadSummary[] }> {
  const params = new URLSearchParams();
  if (source.kind === 'folder') params.set('folder', source.folder);
  if (source.kind === 'label') params.set('label', source.label);
  if (source.kind === 'list') params.set('list', source.list);
  if (q.trim() !== '') params.set('q', q.trim());
  return api.get(`/api/threads?${params}`);
}

export const getThread = (id: string) =>
  api.get<ThreadDetail>(`/api/threads/${encodeURIComponent(id)}`);

export const getMessage = (id: string) =>
  api.get<{ message: MailMessage }>(`/api/messages/${encodeURIComponent(id)}`);

/**
 * Where a mail is read (`mail.app/messages/mail-202`, the address POpilot cites): its thread, or,
 * for an original attached to a forward, the forward's thread (it is never shown alone).
 */
export async function locateMessage(id: string): Promise<{ mailId: string; threadId: string }> {
  const { message } = await getMessage(id);
  if (message.deliveredVia === 'attached' && message.embeddedIn) {
    const { message: forward } = await getMessage(message.embeddedIn);
    return { mailId: id, threadId: forward.threadId };
  }
  return { mailId: id, threadId: message.threadId };
}

export const patchThread = (
  id: string,
  patch: Partial<{ read: boolean; starred: boolean; archived: boolean }>,
) => api.patch<ThreadDetail>(`/api/threads/${encodeURIComponent(id)}`, patch);

export const reply = (id: string, body: string) =>
  api.post<ThreadDetail & { message: MailMessage }>(
    `/api/threads/${encodeURIComponent(id)}/reply`,
    { body },
  );

export const getDrafts = () => api.get<{ clock: string; drafts: Draft[] }>('/api/drafts');

export const createDraft = (threadId: string, body: string) =>
  api.post<{ draft: Draft }>('/api/drafts', { threadId, body });

export const updateDraft = (id: string, body: string) =>
  api.put<{ draft: Draft }>(`/api/drafts/${id}`, { body });

export const deleteDraft = (id: string) => api.delete<{ deleted: string }>(`/api/drafts/${id}`);

export const sendDraft = (id: string) =>
  api.post<ThreadDetail & { message: MailMessage }>(`/api/drafts/${id}/send`);
