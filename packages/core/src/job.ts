/**
 * Long tasks run by the server (« Tout analyser », « Importer le courrier du jour », « Tout
 * scorer »…): what the browser sees of them while they run (`src/server/jobs.ts`, routes
 * `/api/jobs/*`). Shared by the blocks: a job has a kind, a progress, a cost (the model calls it
 * made), a short log, and a result or an error.
 */
import { z } from 'zod';
import { IsoDateTimeSchema } from './common.ts';

/** Where a job stands. */
export const JobStatusSchema = z.enum(['queued', 'running', 'succeeded', 'failed', 'cancelled']);
export type JobStatus = z.infer<typeof JobStatusSchema>;

/** One line of the log of a job. */
export const JobLogEntrySchema = z.object({
  /** When. */
  at: IsoDateTimeSchema,
  /** Importance. */
  level: z.enum(['info', 'warning', 'error']),
  /** What happened, in French. */
  message: z.string(),
});
export type JobLogEntry = z.infer<typeof JobLogEntrySchema>;

/** One named step of a job (a chain: « Rédaction », « Relecture »…), when the job has steps. */
export const JobStepSchema = z.object({
  /** Step id (`write`). */
  id: z.string().min(1),
  /** French label (« Rédaction »). */
  label: z.string().min(1),
  /** Where it stands. */
  status: z.enum(['pending', 'running', 'done', 'skipped', 'error']),
  /** What happened, in a few words (« 4 remarques, dont 2 importantes »). */
  note: z.string(),
  /** Cost of the step, in dollars. */
  costUsd: z.number().min(0),
  /** Duration of the step, in milliseconds (0 until it ends). */
  durationMs: z.number().int().min(0),
});
export type JobStep = z.infer<typeof JobStepSchema>;

/** A job as the browser sees it. */
export const JobViewSchema = z.object({
  /** Job id. */
  id: z.string().min(1),
  /** Kind (`comprendre.analyze`, `arbitrer.score`…). */
  kind: z.string().min(1),
  /** What it does, in French (« Analyse des feedbacks »). */
  label: z.string().min(1),
  /** Jobs of the same lane run one after the other. */
  lane: z.string().min(1),
  /** What the job is about (an item `JAL-134`, a story `US-002`), or null. */
  ref: z.string().nullable().default(null),
  /** Named steps, for a chain whose stages matter to the PO (empty otherwise). */
  steps: z.array(JobStepSchema).default([]),
  /** Where it stands. */
  status: JobStatusSchema,
  /** When it was asked for. */
  createdAt: IsoDateTimeSchema,
  /** When it started, or null while queued. */
  startedAt: IsoDateTimeSchema.nullable(),
  /** When it ended, or null. */
  finishedAt: IsoDateTimeSchema.nullable(),
  /** Progress. */
  progress: z.object({
    /** Steps done. */
    done: z.number().int().min(0),
    /** Steps planned, or null when unknown. */
    total: z.number().int().min(0).nullable(),
    /** Current step, in French. */
    message: z.string(),
  }),
  /** Model calls made by the job (from their `AiCallMeta`). */
  cost: z.object({
    /** Dollars. */
    usd: z.number().min(0),
    /** Task calls. */
    calls: z.number().int().min(0),
    /** Task calls replayed from recordings (free). */
    replayed: z.number().int().min(0),
  }),
  /** Last lines of the log, oldest first. */
  log: z.array(JobLogEntrySchema),
  /** What it produced (its shape depends on the kind), or null. */
  result: z.unknown().nullable(),
  /** Why it failed, or null. */
  error: z.object({ code: z.string(), message: z.string() }).nullable(),
});
export type JobView = z.infer<typeof JobViewSchema>;

/** Answer of the routes that start or read a job. */
export const JobResponseSchema = z.object({ job: JobViewSchema });
/** `GET /api/jobs`. */
export const JobListResponseSchema = z.object({ jobs: z.array(JobViewSchema) });

/** True while the job is not over. */
export function isJobActive(job: Pick<JobView, 'status'>): boolean {
  return job.status === 'queued' || job.status === 'running';
}
