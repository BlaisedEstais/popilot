/**
 * The client of POpilot's API, as the screens use it. Two implementations:
 *
 * - `createHttpApi()` (`http.ts`): the Worker's API under `/popilot/api`, its WebSocket `/popilot/ws`
 *   and the gateway's reset. The only one built for production.
 * - `createDemoApi()` (`@popilot/popilot-api/demo`): the world of `@popilot/world-data` in the
 *   browser, with a live test played at the real rhythm, to build and test the screens before the
 *   orchestration chantier delivers. Never in a production build (`VITE_POPILOT_API=demo` only).
 *
 * Every answer is validated by the contract's schemas: a drift between the Worker and the screens
 * shows as a clear French error, not as a blank screen.
 */
import type { ChatTransport, UIMessage } from 'ai';
import type { CopilotOverview } from './copilot.ts';
import type { ChannelState, JournalPage, LiveEvent } from './live.ts';
import type {
  AnswerChecks,
  CopilotMetadata,
  LedgerResponse,
  PrioritizationView,
  RankingSnapshot,
  WeightsUpdate,
} from './v1.ts';
import type {
  AccessStatus,
  Arrivals,
  CommentRequest,
  CopilotQuestions,
  Dashboard,
  DraftEdit,
  GroupDetail,
  Groups,
  GuardStatus,
  LiveTest,
  LiveTestStatus,
  McpTokenCreated,
  McpTokenInfo,
  Priorities,
  RejectRequest,
  RequestDetail,
  Requests,
  Review,
  ReviewGroup,
  ScenarioInfo,
  Settings,
  SettingsUpdate,
  TicketDetail,
  Tickets,
  WorldInfo,
} from './views.ts';

/**
 * A message of the copilot (V2, `copilot.ts`): its metadata (the cost and the model of an answer),
 * its data part (the code's checks); its tools' parts are read through the contract
 * (`describeCopilotCall`, `copilotResultSummary`).
 */
export type CopilotMessage = UIMessage<CopilotMetadata, { checks: AnswerChecks }>;

/** An error of the API, with its French message. */
export class ApiError extends Error {
  /** HTTP status (0 when nothing answered). */
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** Listens to the live journal: events after `since`, then the new ones, decoded. Returns the unsubscribe. */
export interface LiveSubscription {
  since: number;
  onEvent: (event: LiveEvent) => void;
  onState?: (state: ChannelState) => void;
  /**
   * The world's generation the channel opened on (its `hello`): a newer one than the page's means
   * the world was reset elsewhere, and the journal's numbers start again (25/11).
   */
  onGeneration?: (generation: number) => void;
}

export interface PopilotApi {
  /** `http` in production; `demo` for the front's demo dataset. */
  readonly kind: 'http' | 'demo';

  // Pilotage
  dashboard(): Promise<Dashboard>;
  /** The journal after `since` (wire entries; `decodeEntry` reads them). */
  journal(since: number): Promise<JournalPage>;
  subscribe(subscription: LiveSubscription): () => void;
  scenarios(): Promise<ScenarioInfo[]>;
  liveTest(): Promise<LiveTestStatus>;
  startLiveTest(scenarioId: string): Promise<LiveTest>;
  /** « Réinitialiser » : the gateway's `POST /_world/reset` (every app back to the state « avant »). */
  reset(): Promise<WorldInfo>;
  arrivals(): Promise<Arrivals>;

  // Comprendre
  requests(): Promise<Requests>;
  request(id: string): Promise<RequestDetail>;
  groups(): Promise<Groups>;
  group(id: string): Promise<GroupDetail>;

  // Arbitrer: the V2 tickets and roadmap (the figures), and the V1 view (its scores, a lighting)
  priorities(): Promise<Priorities>;
  prioritization(): Promise<PrioritizationView>;
  saveWeights(update: WeightsUpdate): Promise<WeightsUpdate>;
  snapshot(label: string): Promise<{ id: string; label: string }>;
  snapshotById(id: string): Promise<RankingSnapshot>;

  // Formaliser
  tickets(): Promise<Tickets>;
  ticket(id: string): Promise<TicketDetail>;

  // À valider
  review(): Promise<Review>;
  validateGroup(groupId: string, validated: boolean): Promise<ReviewGroup>;
  validateItem(itemId: string, validated: boolean): Promise<ReviewGroup>;
  /** Refuses (or takes back the refusal of) a group or an element, with an optional comment. */
  rejectGroup(groupId: string, request: RejectRequest): Promise<ReviewGroup>;
  rejectItem(itemId: string, request: RejectRequest): Promise<ReviewGroup>;
  comment(groupId: string, request: CommentRequest): Promise<ReviewGroup>;
  editDraft(itemId: string, edit: DraftEdit): Promise<ReviewGroup>;

  // Réglages, coûts
  settings(): Promise<Settings>;
  saveSettings(update: SettingsUpdate): Promise<Settings>;
  /** The world's MCP token (the gateway's `/_world/mcp-token`): its dates, or null. */
  mcpToken(): Promise<McpTokenInfo | null>;
  /** A new token, shown once; the previous one stops working. */
  createMcpToken(): Promise<McpTokenCreated>;
  revokeMcpToken(): Promise<void>;
  accessStatus(): Promise<AccessStatus>;
  access(code: string): Promise<AccessStatus>;
  leaveAccess(): Promise<AccessStatus>;
  costs(): Promise<GuardStatus>;
  /** The world's model calls (V1 ledger). */
  ledger(limit?: number): Promise<LedgerResponse>;

  // Copilote (V2: it reads POpilot's world)
  copilotInfo(): Promise<CopilotOverview>;
  /** The questions whose answer is recorded (0 $ without the code), and how to ask another. */
  copilotQuestions(): Promise<CopilotQuestions>;
  copilotTransport(): ChatTransport<CopilotMessage>;
}
