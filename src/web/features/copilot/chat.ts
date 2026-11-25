/**
 * The conversation of the copilot, kept for the whole session (one `Chat` for the app): it
 * survives the panel being closed and the PO moving from page to page. Each question carries the
 * page it was asked from (`metadata.page`), so the copilot knows what is open. Answers come from
 * `POST /api/copilot` (AI SDK UI message stream).
 */
import { Chat } from '@ai-sdk/react';
import type { CopilotMetadata } from '@popilot/core/tools/chat.ts';
import type { ToolTypes } from '@popilot/core/tools/registry.ts';
import type { AnswerChecks } from '@popilot/core/tools/verify.ts';
import { DefaultChatTransport, type UIMessage } from 'ai';

/** A message of the copilot, typed: its metadata, its data part (the checks), its tools. */
export type CopilotMessage = UIMessage<CopilotMetadata, { checks: AnswerChecks }, ToolTypes>;

/** A part of a message. */
export type CopilotPart = CopilotMessage['parts'][number];

/** Callbacks set by the panel (the ledger to refresh after an answer). */
const listeners = { onFinish: () => {} };

/** Sets what happens when an answer ends. */
export function onAnswerFinished(callback: () => void): void {
  listeners.onFinish = callback;
}

/** The conversation of the session. */
export const copilotChat = new Chat<CopilotMessage>({
  id: 'copilote',
  transport: new DefaultChatTransport({ api: '/api/copilot' }),
  onFinish: () => listeners.onFinish(),
});

/** The French message of an error of the chat (the API answers `{ error: { message } }`). */
export function chatErrorMessage(error: Error | undefined): string | null {
  if (!error) return null;
  try {
    const body = JSON.parse(error.message) as { error?: { message?: string } };
    if (body.error?.message) return body.error.message;
  } catch {
    // Not JSON: the message of the stream, already in French.
  }
  if (/fetch|network|Failed to/i.test(error.message))
    return 'Le serveur ne répond pas. Vérifiez qu’il tourne, puis réessayez.';
  return error.message || 'Le copilote n’a pas pu répondre.';
}
