/**
 * The dashboard's real time: `AgentWorld`'s numbered journal (architecture § 8, written by the
 * portage: `apps/popilot/worker/src/runs/journal.ts`). Each entry has a number (`seq`, 1, 2, 3…
 * within a world and generation), a type and its data. The dashboard reads a view at number `seq`
 * (`GET /api/dashboard`), then listens to `/ws` from there (`{ type: 'since', seq }`); after a cut
 * it asks again from its last number (the socket, or `GET /api/journal?since=`). Nothing is lost,
 * nothing is shown twice.
 *
 * On the wire, an entry is `{ seq, at, runId, type, data }`. The dashboard's own entries are typed
 * `popilot.<event>` (`popilot.run`, `popilot.test`…) and carry whole objects (a run, the live test,
 * the cockpit), not patches: the screen replaces what it has by id. The V1's long tasks write
 * `run.queued`, `run.started`, `run.step`, `run.log`, `run.ended` (portage): the screens read them
 * as a `task` event (their lists may have changed).
 */
import { z } from 'zod';
import { WorldDateTimeSchema } from './common.ts';
import { LiveTestSchema, PipelineStageSchema, RunSchema } from './views.ts';

/** An entry of the journal, as `AgentWorld` keeps and sends it. */
export const JournalEntrySchema = z.object({
  seq: z.number().int().positive(),
  at: z.string(),
  runId: z.string().nullable(),
  type: z.string().min(1),
  data: z.unknown(),
});
export type JournalEntry = z.infer<typeof JournalEntrySchema>;

const base = {
  seq: z.number().int().positive(),
  at: WorldDateTimeSchema,
  /**
   * The world's clock when the event was written (vague 3, 🔥 1): the header follows it, never `at`
   * (the journal's real time). Absent from entries written before.
   */
  worldAt: WorldDateTimeSchema.optional(),
};

/** The prefix of the dashboard's own entries. */
export const EVENT_PREFIX = 'popilot.';

/** One event of the journal, decoded for the screens. */
export const LiveEventSchema = z.discriminatedUnion('type', [
  /** The live test started, moved on, or ended (`popilot.test`, data: the test). */
  z.object({ ...base, type: z.literal('test'), test: LiveTestSchema }),
  /** A run was created or changed (`popilot.run`, data: the whole run). */
  z.object({ ...base, type: z.literal('run'), run: RunSchema }),
  /** The cockpit's stages and its current line (`popilot.pipeline`). */
  z.object({
    ...base,
    type: z.literal('pipeline'),
    pipeline: z.array(PipelineStageSchema),
    current: z
      .object({ label: z.string(), detail: z.string(), runId: z.string().nullable() })
      .nullable(),
  }),
  /** An element arrived in a tool and entered POpilot's inbox (`popilot.arrival`). */
  z.object({ ...base, type: z.literal('arrival'), arrivalId: z.string().min(1) }),
  /** « À valider » changed: written by a batch, validated, commented (`popilot.review`). */
  z.object({
    ...base,
    type: z.literal('review'),
    counts: z.object({
      groups: z.number().int().min(0),
      items: z.number().int().min(0),
      pending: z.number().int().min(0),
      drafts: z.number().int().min(0),
      /** Internal mails sent on their own at the consolidation (`autoSend`). */
      autoSent: z.number().int().min(0).default(0),
    }),
  }),
  /** Requests, groups or tickets changed: the lists to read again (`popilot.data`). */
  z.object({
    ...base,
    type: z.literal('data'),
    changed: z.array(z.enum(['requests', 'groups', 'tickets', 'prioritization'])),
  }),
  /** A paid call was made: the world's spending today, in dollars (`popilot.costs`). */
  z.object({ ...base, type: z.literal('costs'), dayUsd: z.number().min(0) }),
  /** Any other entry (a V1 long task's `run.*`…): the screens read their lists again. */
  z.object({
    seq: z.number().int().positive(),
    at: z.string(),
    type: z.literal('task'),
    runId: z.string().nullable(),
    entry: z.string(),
  }),
]);
export type LiveEvent = z.infer<typeof LiveEventSchema>;
export type LiveEventType = LiveEvent['type'];

/** A dashboard event as the journal keeps it (what the orchestration writes). */
export function encodeEvent(event: LiveEvent): JournalEntry {
  const { seq, at, type, ...data } = event;
  const runId = type === 'run' ? event.run.id : type === 'task' ? event.runId : null;
  return { seq, at, runId, type: `${EVENT_PREFIX}${type}`, data };
}

/** An entry of the journal, decoded (a `task` for entries that are not the dashboard's own). */
export function decodeEntry(entry: JournalEntry): LiveEvent {
  if (entry.type.startsWith(EVENT_PREFIX)) {
    const parsed = LiveEventSchema.safeParse({
      ...(typeof entry.data === 'object' && entry.data !== null ? entry.data : {}),
      seq: entry.seq,
      at: entry.at,
      type: entry.type.slice(EVENT_PREFIX.length),
    });
    if (parsed.success) return parsed.data;
  }
  return { seq: entry.seq, at: entry.at, type: 'task', runId: entry.runId, entry: entry.type };
}

/** `GET /api/journal?since=<seq>`: the entries after `since`, oldest first, and the last number. */
export const JournalPageSchema = z.object({
  entries: z.array(JournalEntrySchema),
  last: z.number().int().min(0),
});
export type JournalPage = z.infer<typeof JournalPageSchema>;

/**
 * What `/ws` sends (one JSON object per message), as `AgentWorld` writes it (portage). `visit`,
 * `run` (a V1 task's view) and `pong` are not used by the screens.
 */
export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('hello'),
    generation: z.number().int().min(0),
    listeners: z.number().int().min(0),
    /** The journal's last number when the socket opened. */
    journal: z.number().int().min(0).default(0),
  }),
  z.object({ type: z.literal('journal'), entry: JournalEntrySchema }),
  z.object({
    type: z.literal('journal.since'),
    entries: z.array(JournalEntrySchema),
    last: z.number().int().min(0),
  }),
  z.object({ type: z.literal('run'), view: z.unknown() }),
  z.object({ type: z.literal('pong'), at: z.string() }),
  z.object({ type: z.literal('visit'), visits: z.number() }),
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;

/** What the dashboard says on `/ws`. */
export const ClientMessageSchema = z.discriminatedUnion('type', [
  /** Send me every entry after this number (then the new ones as they come). */
  z.object({ type: z.literal('since'), seq: z.number().int().min(0) }),
  z.object({ type: z.literal('ping') }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

/** The state of the live channel, as the sidebar shows it. */
export type ChannelState = 'connecting' | 'open' | 'closed';
