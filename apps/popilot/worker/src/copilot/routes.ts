/**
 * The V2 copilot's routes in `AgentWorld` (`/popilot/api/copilot…` seen from the browser), in place
 * of the V1's on the Worker (the V1's copilot stays the V1's, at the root):
 * - `GET /api/copilot`: what the screen shows before the first question (what it can read in this
 *   world, its tools, its model);
 * - `POST /api/copilot`: one answer, streamed (AI SDK UI message stream: text, tool calls and their
 *   results, then the code's checks and the call's cost); the conversation comes from the screen,
 *   questions and answers only, the last eight kept;
 * - `GET /api/copilot/questions`: the suggested questions that replay at 0 $ in this world.
 * Every answer reads one snapshot of the world (`CopilotSnapshot`) and writes nothing.
 */
import type { AiClient } from '@popilot/ai/client.ts';
import { TASKS } from '@popilot/ai/config.ts';
import { CHAT_LIMITS, CopilotRequestSchema } from '@popilot/core/tools/chat.ts';
import { json, problem } from '@popilot/platform/worker';
import {
  COPILOT_TOOL_LABEL,
  COPILOT_TOOL_NAMES,
  type CopilotOverview,
  modelName,
} from '@popilot/popilot-api';
import { backoffice } from '@popilot/world-data/backoffice';
import { createUIMessageStreamResponse, safeValidateUIMessages, type UIMessage } from 'ai';
import type { Orchestrator } from '../orchestration/engine.ts';
import { reviewCounts } from '../orchestration/review.ts';
import { COPILOT_INSTRUCTIONS, copilotStream } from './answer.ts';
import { copilotQuestions } from './questions.ts';
import { CopilotSnapshot } from './snapshot.ts';
import { copilotTools } from './tools.ts';

/** What a copilot route needs. */
export interface CopilotRouteContext {
  readonly o: Orchestrator;
  /** The model layer of this request (replay, or hybrid with the access code). */
  ai(): AiClient;
  readonly access: { granted: boolean };
}

function overview(s: CopilotSnapshot): CopilotOverview {
  const t = s.liveTest;
  const reviewed = reviewCounts(s.o);
  return {
    tools: COPILOT_TOOL_NAMES.map((name) => ({ name, label: COPILOT_TOOL_LABEL[name] })),
    model: TASKS.copilot.model,
    modelLabel: modelName(TASKS.copilot.model),
    data: {
      requests: s.c.requests.length,
      groups: s.c.groups.size,
      tickets: [...s.c.tickets.values()].filter(
        (x) => x.status !== 'dropped' && x.status !== 'merged',
      ).length,
      arrivals: s.arrivals().length,
      accounts: backoffice.accounts.length,
      review: reviewed.pending,
    },
    liveTest: t ? { scenarioName: t.scenarioName, state: t.state, arrived: t.arrived } : null,
  };
}

async function answer(request: Request, ctx: CopilotRouteContext): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return problem(400, 'invalid', 'Le corps de la requête n’est pas du JSON.');
  }
  const body = CopilotRequestSchema.safeParse(raw);
  if (!body.success) return problem(400, 'invalid', 'Conversation illisible.');
  const last = body.data.messages.at(-1);
  if (last?.role !== 'user')
    return problem(400, 'invalid', 'La conversation doit finir par une question.');
  const snapshot = new CopilotSnapshot(ctx.o);
  const tools = copilotTools(snapshot);
  const validated = await safeValidateUIMessages({ messages: body.data.messages, tools });
  if (!validated.success)
    return problem(
      400,
      'invalid',
      `Conversation illisible : ${validated.error.message.slice(0, 200)}`,
    );
  const messages = validated.data as UIMessage[];
  const question = (messages.at(-1)?.parts ?? [])
    .flatMap((p) => (p.type === 'text' ? [p.text] : []))
    .join('\n')
    .trim();
  if (question === '') return problem(400, 'invalid', 'La question est vide.');
  if (question.length > CHAT_LIMITS.maxQuestionChars)
    return problem(
      400,
      'invalid',
      `Question trop longue (${question.length} caractères, ${CHAT_LIMITS.maxQuestionChars} au plus).`,
    );
  const stream = copilotStream({
    ai: ctx.ai(),
    snapshot,
    tools,
    messages,
    abortSignal: request.signal,
  });
  return createUIMessageStreamResponse({ stream });
}

/** Handles a copilot route; null when the path is not one. */
export async function handleCopilot(
  request: Request,
  ctx: CopilotRouteContext,
): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path === '/api/copilot') {
    if (request.method === 'GET') return json(overview(new CopilotSnapshot(ctx.o)));
    if (request.method === 'POST') return answer(request, ctx);
    return null;
  }
  if (path === '/api/copilot/questions' && request.method === 'GET')
    return json(
      await copilotQuestions(new CopilotSnapshot(ctx.o), COPILOT_INSTRUCTIONS, ctx.access.granted),
    );
  return null;
}
