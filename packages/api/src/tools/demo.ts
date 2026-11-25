/**
 * The copilot's questions of the demo, asked exactly as the panel asks them: the questions to
 * start with of a page (`GET /api/copilot`), then each one (`POST /api/copilot`) from that page,
 * one conversation each. In `LLM_MODE=record`, the answers kept are the very ones the panel
 * replays when the PO clicks these questions on the same page and the same state (the prompt
 * holds the page note and the tools' results, not the ids of the messages).
 * For `scripts/demo-enregistrer.ts`, at the place kept for the copilot.
 */

import { CopilotInfoSchema } from '@popilot/core/tools/chat.ts';
import type { PageContext } from '@popilot/core/tools/page.ts';
import { type AnswerChecks, AnswerChecksSchema } from '@popilot/core/tools/verify.ts';
import type { Hono } from 'hono';

/** What one recorded question gave. */
export interface RecordedQuestion {
  question: string;
  page: PageContext;
  ok: boolean;
  /** The answer's text, or the error in French. */
  text: string;
  error: string | null;
  checks: AnswerChecks | null;
  costUsd: number;
  replayed: boolean;
}

/** Reads a UI message stream (server-sent events) to its end. */
async function readStream(response: Response): Promise<Array<Record<string, unknown>>> {
  const body = await response.text();
  return body
    .split('\n')
    .filter((line) => line.startsWith('data: ') && line !== 'data: [DONE]')
    .flatMap((line) => {
      try {
        return [JSON.parse(line.slice(6)) as Record<string, unknown>];
      } catch {
        return [];
      }
    });
}

/** Asks one question from a page, as the panel does, and reads the answer to the end. */
export async function askOverApi(
  app: Hono,
  question: string,
  page: PageContext,
): Promise<RecordedQuestion> {
  const res = await app.request('/api/copilot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'demo',
      trigger: 'submit-message',
      messages: [
        { id: 'q1', role: 'user', metadata: { page }, parts: [{ type: 'text', text: question }] },
      ],
    }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    const error = body?.error?.message ?? `HTTP ${res.status}`;
    return {
      question,
      page,
      ok: false,
      text: error,
      error,
      checks: null,
      costUsd: 0,
      replayed: false,
    };
  }
  const chunks = await readStream(res);
  const error = chunks.find((c) => c.type === 'error');
  const text = chunks
    .filter((c) => c.type === 'text-delta')
    .map((c) => String(c.delta ?? ''))
    .join('');
  const checks = AnswerChecksSchema.safeParse(chunks.find((c) => c.type === 'data-checks')?.data);
  const meta = chunks.find((c) => c.type === 'finish')?.messageMetadata as
    | { ai?: { costUsd?: number; replayed?: boolean } }
    | undefined;
  return {
    question,
    page,
    ok: error === undefined,
    text: error ? String(error.errorText ?? 'erreur') : text,
    error: error ? String(error.errorText ?? 'erreur') : null,
    checks: checks.success ? checks.data : null,
    costUsd: meta?.ai?.costUsd ?? 0,
    replayed: meta?.ai?.replayed ?? false,
  };
}

/**
 * Records the questions to start with of a page (and any other question given), one at a time:
 * the first one writes the prompt cache, the next ones read it.
 */
export async function recordCopilotQuestions(
  app: Hono,
  page: PageContext,
  extra: readonly string[] = [],
): Promise<RecordedQuestion[]> {
  const query = `?path=${encodeURIComponent(page.path)}&search=${encodeURIComponent(page.search)}`;
  const info = CopilotInfoSchema.parse(await (await app.request(`/api/copilot${query}`)).json());
  const results: RecordedQuestion[] = [];
  for (const question of [...info.suggestions, ...extra]) {
    results.push(await askOverApi(app, question, page));
  }
  return results;
}
