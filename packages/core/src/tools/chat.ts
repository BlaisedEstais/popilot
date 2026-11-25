/**
 * The shapes shared by the copilot's server and its panel: the metadata of a message (the page a
 * question was asked from; the cost, duration and model of an answer), and the limits of a
 * conversation sent to the server. Pure.
 */
import { z } from 'zod';
import { AiCallMetaSchema } from '../api.ts';
import { PageContextSchema } from './page.ts';

/** Metadata of a message: the page of a question, the call summary of an answer. */
export const CopilotMetadataSchema = z.object({
  /** Page the question was asked from. */
  page: PageContextSchema.optional(),
  /** Cost, duration, model and « rejoué » of the answer. */
  ai: AiCallMetaSchema.optional(),
});
export type CopilotMetadata = z.infer<typeof CopilotMetadataSchema>;

/** Limits of what the server reads of a conversation. */
export const CHAT_LIMITS = {
  /** Messages kept (the oldest beyond are dropped, so a long conversation costs no more). */
  maxMessages: 8,
  /** Characters of one question. */
  maxQuestionChars: 2_000,
  /** Messages accepted in one request. */
  maxRequestMessages: 80,
} as const;

/** One message as the panel sends it (checked again in depth by the AI SDK). */
export const ChatMessageSchema = z.object({
  id: z.string().min(1).max(100),
  role: z.enum(['user', 'assistant']),
  metadata: z.unknown().optional(),
  parts: z.array(z.record(z.string(), z.unknown())).max(200),
});

/** `POST /api/copilot`: the conversation (the AI SDK's chat transport adds its own fields). */
export const CopilotRequestSchema = z.object({
  messages: z.array(ChatMessageSchema).min(1).max(CHAT_LIMITS.maxRequestMessages),
});

/** A tool of the copilot, as `GET /api/copilot` lists it. */
export const CopilotToolInfoSchema = z.object({
  name: z.string(),
  label: z.string(),
  kind: z.enum(['read', 'proposal']),
});

/** `GET /api/copilot`: what the panel shows before the first question. */
export const CopilotInfoSchema = z.object({
  suggestions: z.array(z.string()),
  tools: z.array(CopilotToolInfoSchema),
  /** Model of the answers. */
  model: z.string(),
  /** Feedbacks and items the copilot can read now. */
  data: z.object({ feedbacks: z.number().int(), needs: z.number().int(), items: z.number().int() }),
});
export type CopilotInfo = z.infer<typeof CopilotInfoSchema>;
