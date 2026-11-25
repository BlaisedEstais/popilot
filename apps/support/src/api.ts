/**
 * The help desk's API as its front sees it (the shapes come from the Worker's own types).
 */
import { createApi } from '@popilot/tool-kit/client';
import type { SupportTicket } from '@popilot/world-data/support';
import type { TicketPriority, TicketStatus, TicketSummary, ViewId } from '../worker/src/store.ts';

export type { SupportTicket, TicketPriority, TicketStatus, TicketSummary, ViewId };
export type TicketMessage = SupportTicket['messages'][number];

export const api = createApi(import.meta.env.BASE_URL);

export interface Meta {
  tool: 'support';
  clock: string;
  head: number;
  viewer: { agentId: string; employeeId: string; name: string; email: string; role: string };
  agents: { id: string; name: string; email: string; role: 'lead' | 'agent'; groupIds: string[] }[];
  lightAgents: Record<string, { name: string; role: string }>;
  groups: { id: string; name: string; description: string }[];
  macros: { id: string; title: string; body: string }[];
  views: { id: ViewId; label: string; count: number }[];
  satisfaction: { good: number; bad: number };
  awaitingReply: number;
  statusLabels: Record<TicketStatus, string>;
}

export interface TicketDetail {
  ticket: SupportTicket;
  actors: Record<string, string>;
  related: { requester: TicketSummary[]; organization: TicketSummary[] };
  clock: string;
}

export const getMeta = () => api.get<Meta>('/api/meta');

export function getTickets(
  view: ViewId,
  q: string,
): Promise<{ clock: string; tickets: TicketSummary[] }> {
  const params = new URLSearchParams({ view });
  if (q.trim() !== '') params.set('q', q.trim());
  return api.get(`/api/tickets?${params}`);
}

export const getTicket = (id: string) => api.get<TicketDetail>(`/api/tickets/${id}`);

export const postMessage = (
  id: string,
  body: { body: string; public: boolean; status?: TicketStatus; macroId?: string },
) => api.post<TicketDetail>(`/api/tickets/${id}/messages`, body);

export const patchTicket = (
  id: string,
  patch: Partial<{
    status: TicketStatus;
    priority: TicketPriority;
    assigneeId: string | null;
    groupId: string;
    tags: string[];
  }>,
) => api.patch<TicketDetail>(`/api/tickets/${id}`, patch);
