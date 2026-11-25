/**
 * API of the copilot (`/api/copilot`):
 * - `GET /copilot`: what the panel shows before the first question (questions to start with, built
 *   from the data and the open page `?path=…&search=…`; the list of the tools; the model).
 * - `POST /copilot`: one answer, streamed (AI SDK UI message stream: text, tool calls and their
 *   results, then the checks of the answer and its cost). The conversation comes from the panel;
 *   only questions and answers are accepted (no system message), the last ones are kept.
 * The tools read one snapshot of the Store per answer and never write: the cards they return are
 * applied by the PO through the APIs of the blocks (`PUT /api/prioritization/items/:id/inputs`,
 * `PUT /api/prioritization/weights`, `POST /api/stories/drafts`).
 */

import { TASKS } from '@popilot/ai/config.ts';
import { copilotAnswer } from '@popilot/ai/pipelines/copilot/stream.ts';
import { CHAT_LIMITS, type CopilotInfo, CopilotRequestSchema } from '@popilot/core/tools/chat.ts';
import { PageContextSchema, suggestedQuestions } from '@popilot/core/tools/page.ts';
import { TOOL_NAMES, TOOLS } from '@popilot/core/tools/registry.ts';
import { createUIMessageStreamResponse, safeValidateUIMessages, type UIMessage } from 'ai';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppDeps } from '../app.ts';
import { copilotTools, loadToolIndex } from '../tools/index.ts';

/** The routes, mounted under `/api`. */
export function copilotRoutes(deps: AppDeps): Hono {
  const app = new Hono();

  app.get('/copilot', async (c) => {
    const page = PageContextSchema.safeParse({
      path: c.req.query('path') ?? '/',
      search: c.req.query('search') ?? '',
    });
    const index = await loadToolIndex(deps.store);
    const body: CopilotInfo = {
      suggestions: suggestedQuestions(index, page.success ? page.data : null),
      tools: TOOL_NAMES.map((name) => ({
        name,
        label: TOOLS[name].label,
        kind: TOOLS[name].kind,
      })),
      model: TASKS.copilot.model,
      data: {
        feedbacks: index.data.feedbacks.length,
        needs: index.needViews.length,
        items: index.items.length,
      },
    };
    return c.json(body);
  });

  app.post('/copilot', async (c) => {
    const body = CopilotRequestSchema.parse(await c.req.json());
    const last = body.messages.at(-1);
    if (last?.role !== 'user')
      throw new HTTPException(400, { message: 'La conversation doit finir par une question.' });
    const index = await loadToolIndex(deps.store);
    const tools = copilotTools(index);
    const validated = await safeValidateUIMessages({ messages: body.messages, tools });
    if (!validated.success) {
      throw new HTTPException(400, {
        message: `Conversation illisible : ${validated.error.message.slice(0, 200)}`,
      });
    }
    const messages = validated.data as UIMessage[];
    const question = (messages.at(-1)?.parts ?? [])
      .flatMap((p) => (p.type === 'text' ? [p.text] : []))
      .join('\n')
      .trim();
    if (question === '') throw new HTTPException(400, { message: 'La question est vide.' });
    if (question.length > CHAT_LIMITS.maxQuestionChars) {
      throw new HTTPException(400, {
        message: `Question trop longue (${question.length} caractères, ${CHAT_LIMITS.maxQuestionChars} au plus).`,
      });
    }
    const stream = copilotAnswer({
      ai: deps.ai,
      index,
      tools,
      messages,
      abortSignal: c.req.raw.signal,
    });
    return createUIMessageStreamResponse({ stream });
  });

  return app;
}
