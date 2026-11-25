/**
 * The records the orchestration keeps (in `v2.arrivals`, `v2.batches`, `v2.review`, `v2.history`):
 * what arrived and what POpilot read in it, each consolidation and what it changed, the groups of
 * « À valider » and their elements. Built by code only.
 */
import type { Reading } from '@popilot/ai/pipelines/orchestration/read.ts';
import type { Change, DraftMode, ReviewStake, ReviewTone } from '@popilot/popilot-api';
import type { Roadmap, Ticket } from '@popilot/world-data/popilot';
import type { FeedTool, Person, SourceItem } from './sources.ts';
import type { AccountInfo, Log, ProspectInfo } from './tools.ts';

/** What the enrichment found (back-office, journals, the existing product). */
export interface EnrichmentRecord {
  readonly match: 'source' | 'contact' | 'domain' | 'name' | null;
  readonly account: AccountInfo | null;
  readonly prospect: ProspectInfo | null;
  readonly amName: string | null;
  readonly salesName: string | null;
  /** Lines of the journals related to it (its account's last weeks, the releases of the last days). */
  readonly logs: readonly Log[];
  /** Facts in one line each (for the prompts and the screens). */
  readonly facts: readonly string[];
  /** Usage of the features of its areas (« Gantt : 58 % des utilisateurs actifs »). */
  readonly usage: ReadonlyArray<{ label: string; value: string }>;
  /** Pages of the product documentation of its areas. */
  readonly docs: ReadonlyArray<{ id: string; title: string }>;
}

/** An element in POpilot's inbox. */
export interface ArrivalRecord {
  readonly id: string;
  /** Order of POpilot's inbox. */
  readonly seq: number;
  readonly tool: FeedTool;
  /** The line of the tool's feed it came from. */
  readonly changeSeq: number;
  readonly source: SourceItem;
  /** Played by a live test. */
  readonly live: boolean;
  outcome: 'pending' | 'reading' | 'requests' | 'noise' | 'clarify' | 'churn' | 'error';
  reading: Reading | null;
  enrichment: EnrichmentRecord | null;
  requestIds: string[];
  groupIds: string[];
  newGroupIds: string[];
  readonly runId: string;
  batchId: string | null;
  error: string | null;
  /** The phase its task is in (`read`, `enrich`, `link`, `done`). */
  phase: 'read' | 'enrich' | 'link' | 'done';
  /** A signal for another team (a churn, for the customer success: 🔥 5), or none. */
  alert?: { id: string; title: string; detail: string; to: string } | null;
}

/** A ticket's job in a consolidation. */
export type TicketJob =
  | { readonly kind: 'create'; readonly groupId: string }
  | { readonly kind: 'update'; readonly ticketId: string; readonly groupIds: string[] };

/** What a consolidation did to a ticket (for « À valider » and the history). */
export interface TicketChange {
  readonly ticketId: string;
  readonly action: 'created' | 'updated' | 'moved';
  readonly before: Ticket | null;
  after: Ticket;
  changes: Change[];
  /** For an update: the new facts the model saw (they may move the priority). */
  newFacts: string[];
  /** The arrivals that touched it (none for a ticket moved for the capacity only). */
  readonly arrivalIds: string[];
  readonly groupIds: string[];
  /** The one reason of the change, said once (vague 3, 💣 3). */
  reason?: string | null;
}

/** A roadmap entry. */
export type RoadmapEntry = Roadmap['entries'][number];

/** A draft of reply, routed by the code and written by the model. */
export interface DraftRecord {
  readonly id: string;
  readonly arrivalId: string;
  readonly mode: DraftMode;
  readonly rule: string;
  readonly to: Person;
  readonly cc: readonly Person[];
  readonly via: {
    readonly tool: 'support' | 'inbox' | 'feedback' | 'backoffice';
    readonly label: string;
    readonly url: string;
  };
  /** Where it is delivered once validated. */
  readonly delivery: DraftDelivery;
  subject: string;
  body: string;
  customerReply: string | null;
  hypotheses: string[];
  readonly requestIds: string[];
  state: 'draft' | 'validated' | 'delivered' | 'rejected';
  deliveredAt: string | null;
  deliveredLabel: string | null;
  edited: boolean;
  /** Problems the code still sees after the repair (shown as a flag). */
  problems: string[];
  /** Sent on its own at the consolidation (`autoSend` of `@popilot/popilot-api`, 25/11). */
  auto?: boolean;
}

export type DraftDelivery =
  | { readonly kind: 'ticket_reply'; readonly ticketId: string }
  | { readonly kind: 'mail_draft'; readonly threadId: string | null; readonly to: Person[] }
  | { readonly kind: 'feedback_reply'; readonly itemId: string };

/** A consolidation (« à N en attente », « à l’heure », or asked by the MCP). */
export interface BatchRecord {
  readonly id: string;
  readonly at: string;
  readonly reason: string;
  readonly arrivalIds: string[];
  readonly runId: string;
  phase: 'group' | 'ticket' | 'reprioritize' | 'story' | 'draft' | 'review' | 'done';
  /** Tickets that entered the cycle without a user story: one is written for each (🔥 7). */
  storyJobs?: string[];
  storyIndex?: number;
  /** Groups touched, and created by its arrivals. */
  groupIds: string[];
  newGroupIds: string[];
  /** Groups that crossed the threshold of a ticket, or stay in observation. */
  watching: string[];
  ticketJobs: TicketJob[];
  ticketIndex: number;
  ticketChanges: TicketChange[];
  moves: Array<{
    ticketId: string;
    version: string;
    before: { horizon: string; moscow: string; priority: number | null; rank?: number | null };
    after: { horizon: string; moscow: string; priority: number | null; rank?: number | null };
    reason: string;
  }>;
  /** The roadmap when the batch started (a refusal puts a ticket's entries back). */
  roadmapBefore?: RoadmapEntry[];
  unchanged: Array<{ ticketId: string; reason: string }>;
  arbitration: string | null;
  drafts: DraftRecord[];
  draftIndex: number;
  reviewGroupIds: string[];
}

/** An element of a review group, as kept. */
export type ReviewItemRecord =
  | {
      readonly id: string;
      readonly kind: 'request';
      readonly requestId: string;
      readonly arrivalId: string;
      readonly groupId: string;
      readonly isNewGroup: boolean;
      readonly before: number;
      /** The note left in its tool once validated (« Note interne sur le ticket #48279 »). */
      delivered: string | null;
      /** Its status before a refusal (put back when the refusal is taken back). */
      statusBefore?: 'linked' | 'to_clarify' | 'rejected';
      /** A proposal of the PO's Claude Code (MCP): the request moves to this group once validated. */
      readonly move?: {
        readonly group: import('@popilot/world-data/popilot').Group;
        readonly isNew: boolean;
      } | null;
      validated: boolean;
      validatedAt: string | null;
      /** Refused by the PO (m19): undone, not posted, not counted. */
      rejected?: boolean;
      rejectedAt?: string | null;
      flag: string | null;
    }
  | {
      readonly id: string;
      readonly kind: 'ticket';
      readonly ticketId: string;
      readonly action: 'created' | 'updated';
      readonly changes: Change[];
      readonly before: { moscow: string | null; priority: number | null; horizon: string | null };
      readonly after: { moscow: string | null; priority: number | null; horizon: string | null };
      /** A proposal of the PO's Claude Code (MCP): applied only once validated. */
      readonly proposal: Ticket | null;
      /** The one reason of the change (said once). */
      readonly reason?: string | null;
      /** What a refusal puts back (the ticket before, null for a created one; its roadmap entries). */
      readonly undo?: { ticket: Ticket | null; entries: RoadmapEntry[] };
      /** What taking the refusal back applies again. */
      readonly redo?: { ticket: Ticket; entries: RoadmapEntry[] };
      validated: boolean;
      validatedAt: string | null;
      /** Refused by the PO (m19): undone, not posted, not counted. */
      rejected?: boolean;
      rejectedAt?: string | null;
      flag: string | null;
    }
  | {
      readonly id: string;
      readonly kind: 'draft';
      readonly draft: DraftRecord;
      validated: boolean;
      validatedAt: string | null;
      /** Refused by the PO (m19): undone, not posted, not counted. */
      rejected?: boolean;
      rejectedAt?: string | null;
      flag: string | null;
    };

export interface CommentRecord {
  readonly id: string;
  readonly author: string;
  readonly role: string | null;
  readonly agent: boolean;
  readonly at: string;
  readonly body: string;
  readonly itemId: string | null;
  readonly followUp: { label: string; ticketId: string | null } | null;
}

/** A group of « À valider ». */
export interface ReviewRecord {
  readonly id: string;
  readonly batchId: string | null;
  title: string;
  readonly category: string;
  readonly tone: ReviewTone;
  readonly isNew: boolean;
  summary: string;
  explanation: string;
  readonly since: string;
  updatedAt: string;
  validated: boolean;
  validatedAt: string | null;
  items: ReviewItemRecord[];
  comments: CommentRecord[];
  readonly groupIds: string[];
  readonly ticketIds: string[];
  readonly arrivalIds: string[];
  /** `batch` (a consolidation) or `mcp` (proposals of the PO's Claude Code). */
  readonly origin: 'batch' | 'mcp';
  /** Its stake (the list is ordered by it, 🔥 9), without the rank (computed on read). */
  stake?: Omit<ReviewStake, 'rank'>;
}

/** An event of a ticket's history. */
export interface HistoryRecord {
  readonly id: string;
  readonly ticketId: string;
  readonly at: string;
  readonly by: 'agent' | 'po' | 'team';
  readonly label: string;
}
