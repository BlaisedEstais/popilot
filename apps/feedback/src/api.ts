/**
 * The feedback tool's API as its front sees it (the shapes come from the Worker's own types).
 */
import { createApi } from '@popilot/tool-kit/client';
import type { Comment, FormResponse, Mention, NpsResponse } from '@popilot/world-data/feedback';
import type {
  FeedbackStatus,
  FeedbackSummary,
  Kind,
  Plan,
  Reply,
  Tone,
} from '../worker/src/store.ts';

export type { FeedbackStatus, FeedbackSummary, Kind, Plan, Reply, Tone };
export type FeedbackRecord = Comment | NpsResponse | FormResponse | Mention;

export const api = createApi(import.meta.env.BASE_URL);

type Count = { total: number; new: number };

export interface Campaign {
  id: string;
  name: string;
  sentAt: string;
  audience: string;
  sent: number;
  answered: number;
  npsScore: number;
  listed: number;
  promoters: number;
  passives: number;
  detractors: number;
}

export interface Meta {
  tool: 'feedback';
  clock: string;
  head: number;
  viewer: { name: string; email: string; role: string };
  statusLabels: Record<FeedbackStatus, string>;
  kindLabels: Record<Kind, string>;
  counts: Record<'all' | Kind, Count> & { archived: number };
  campaigns: ({ id: string; name: string; sentAt: string; npsScore: number } & Count)[];
  forms: ({ id: string; name: string; placement: string; status: 'open' | 'closed' } & Count)[];
  platforms: { id: string; name: string }[];
  accounts: { id: string; name: string; plan: Plan; count: number }[];
}

export interface Overview {
  clock: string;
  total: number;
  newCount: number;
  archived: number;
  byKind: Record<Kind, Count>;
  campaigns: Campaign[];
  comments: { rated: number; averageRating: number | null; perWeek: number[] };
  weeks: string[];
  perWeek: Record<Kind, number[]>;
  recentNegative: FeedbackSummary[];
  latest: FeedbackSummary[];
  topAccounts: {
    account: NonNullable<FeedbackSummary['account']>;
    count: number;
    negative: number;
  }[];
}

export interface FormField {
  key: string;
  label: string;
  type: 'text' | 'long_text' | 'select' | 'rating_1_5';
  value: string | number | null;
}

export interface ItemDetail {
  kind: Kind;
  kindLabel: string;
  record: FeedbackRecord;
  status: FeedbackStatus;
  summary: FeedbackSummary;
  context: {
    campaign: Campaign | null;
    form: { id: string; name: string; placement: string } | null;
    answers: FormField[];
    platform: { id: string; name: string } | null;
    account: FeedbackSummary['account'];
  };
  replyChannel: { id: string; label: string; via: string };
  replies: Reply[];
  clock: string;
}

export interface ListQuery {
  source?: Kind;
  campaign?: string;
  form?: string;
  account?: string;
  score?: Tone;
  status?: FeedbackStatus | 'active';
  q?: string;
}

export const getMeta = () => api.get<Meta>('/api/meta');
export const getOverview = () => api.get<Overview>('/api/overview');

export function getItems(query: ListQuery): Promise<{ clock: string; items: FeedbackSummary[] }> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query))
    if (v !== undefined && v !== '') params.set(k, String(v));
  return api.get(`/api/items?${params}`);
}

export const getItem = (id: string) => api.get<ItemDetail>(`/api/items/${id}`);
export const postReply = (id: string, body: string) =>
  api.post<ItemDetail>(`/api/items/${id}/replies`, { body });
export const patchStatus = (id: string, status: FeedbackStatus) =>
  api.patch<ItemDetail>(`/api/items/${id}`, { status });
