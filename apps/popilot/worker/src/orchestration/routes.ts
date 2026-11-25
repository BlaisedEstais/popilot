/**
 * The routes of the orchestration in `AgentWorld` (the contract of the front, `@popilot/popilot-api` `routes.ts`,
 * under `/popilot/api/…` seen from the browser), plus the gateway's signal (`POST /internal/nudge`,
 * never routed from outside) and two helpers for the smoke (`GET /api/orchestration/state`,
 * `POST /api/orchestration/consolidate`). Any other path is the V1's (null: not ours).
 */
import type { AiClient } from '@popilot/ai/client.ts';
import { json, problem } from '@popilot/platform/worker';
import {
  CommentRequestSchema,
  DraftEditSchema,
  LiveTestRequestSchema,
  RejectRequestSchema,
  SettingsUpdateSchema,
  ValidateRequestSchema,
} from '@popilot/popilot-api';
import type { z } from 'zod';
import { handleCopilot } from '../copilot/routes.ts';
import type { Orchestrator } from './engine.ts';
import { MCP_TOOLS } from './mcp.ts';
import { cycleLimits } from './product.ts';
import { startLiveTest, worldUsed } from './requester.ts';
import {
  comment,
  editDraft,
  ReviewError,
  rejectGroup,
  rejectItem,
  reviewCounts,
  validateGroup,
  validateItem,
} from './review.ts';
import {
  arrivalsView,
  type DashboardExtras,
  dashboardView,
  groupDetail,
  groupsView,
  liveTestView,
  prioritiesView,
  requestDetail,
  requestsView,
  reviewGroupView,
  reviewView,
  scenariosView,
  ticketDetail,
  ticketsView,
} from './views.ts';

/** What a route needs besides the orchestration. */
export interface RouteContext {
  readonly o: Orchestrator;
  /** The figures of the dashboard that are not the orchestration's (journal, guard, ledger). */
  extras(): Promise<Omit<DashboardExtras, 'current'>>;
  /** What the cockpit says it is doing now. */
  current(): DashboardExtras['current'];
  /** The visitor's access code (real calls, free generation). */
  readonly access: { granted: boolean; expiresAt: string | null };
  /** The MCP's address, as the visitor sees it. */
  readonly mcpUrl: string;
  /** The caps of the guard. */
  readonly caps: { dayUsd: number; weekUsd: number; warnRatio: number };
  /** Asks the object for an alarm soon (the requester's next arrival). */
  wake(): void;
  /** The model layer of this request (the copilot: replay, or hybrid with the access code). */
  ai(): AiClient;
}

async function body<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ReviewError(400, 'invalid', 'Le corps de la requête n’est pas du JSON.');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    throw new ReviewError(
      400,
      'invalid',
      `Requête invalide : ${parsed.error.issues.map((i) => `${i.path.join('.') || 'corps'} ${i.message}`).join(' ; ')}`,
    );
  return parsed.data;
}

const PO = { name: 'Camille Martin', email: 'camille.martin@jalon.example', role: 'Product Owner' };

function settings(ctx: RouteContext) {
  return {
    triggers: ctx.o.store.state().triggers,
    mcp: {
      url: ctx.mcpUrl,
      tools: MCP_TOOLS,
    },
    access: ctx.access,
    caps: ctx.caps,
    po: PO,
  };
}

/** Handles a route of the orchestration; null when the path is not one. */
export async function handleV2(request: Request, ctx: RouteContext): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const o = ctx.o;
  try {
    if (path === '/internal/nudge' && method === 'POST') {
      const raw = (await request.json().catch(() => null)) as { tool?: unknown } | null;
      const added = await o.nudge(typeof raw?.tool === 'string' ? raw.tool : '');
      return json({ ok: true, added });
    }
    if (!path.startsWith('/api/')) return null;
    // The copilot of the V2 (`../copilot/`), in place of the V1's on the Worker.
    if (path === '/api/copilot' || path.startsWith('/api/copilot/')) {
      const copilot = await handleCopilot(request, ctx);
      if (copilot) return copilot;
    }
    if (path === '/api/dashboard' && method === 'GET') {
      await o.pullAll().catch(() => 0);
      return json(dashboardView(o, { ...(await ctx.extras()), current: ctx.current() }));
    }
    if (path === '/api/scenarios' && method === 'GET') return json(scenariosView());
    if (path === '/api/live-test') {
      if (method === 'GET') {
        const t = o.store.state().liveTest;
        return json({ test: t ? liveTestView(o, t) : null, worldUsed: worldUsed(o) });
      }
      if (method === 'POST') {
        const { scenarioId } = await body(request, LiveTestRequestSchema);
        // The smoke plays fast (`?rythme=rapide`): the same arrivals in the same order, no wait.
        // Reserved to the access code (🔥 13): a script could otherwise loop tests very fast.
        const fast = url.searchParams.get('rythme') === 'rapide';
        if (fast && !ctx.access.granted)
          throw new ReviewError(
            403,
            'access_required',
            'Le rythme rapide est réservé aux tests avec le code d’accès (Réglages › Code d’accès).',
          );
        const speed = fast ? 1_000 : 1;
        const test = await startLiveTest(o, scenarioId, { access: ctx.access.granted, speed });
        // The arrivals are posted by the alarm only (one requester at a time, in order).
        ctx.wake();
        return json(test, { status: 201 });
      }
    }
    if (path === '/api/arrivals' && method === 'GET') return json(arrivalsView(o));
    if (path === '/api/requests' && method === 'GET') return json(requestsView(o));
    let m = /^\/api\/requests\/([\w-]+)$/.exec(path);
    if (m?.[1] && method === 'GET') {
      const r = requestDetail(o, m[1]);
      return r ? json(r) : problem(404, 'not_found', `Demande inconnue : ${m[1]}.`);
    }
    if (path === '/api/groups' && method === 'GET') return json(groupsView(o));
    m = /^\/api\/groups\/([\w-]+)$/.exec(path);
    if (m?.[1] && method === 'GET') {
      const g = groupDetail(o, m[1]);
      return g ? json(g) : problem(404, 'not_found', `Groupe inconnu : ${m[1]}.`);
    }
    if (path === '/api/tickets' && method === 'GET') return json(ticketsView(o));
    m = /^\/api\/tickets\/([\w-]+)$/.exec(path);
    if (m?.[1] && method === 'GET') {
      const t = ticketDetail(o, m[1]);
      return t ? json(t) : problem(404, 'not_found', `Ticket inconnu : ${m[1]}.`);
    }
    if (path === '/api/priorities' && method === 'GET') return json(prioritiesView(o));
    if (path === '/api/review' && method === 'GET') return json(reviewView(o));
    m = /^\/api\/review\/groups\/([\w-]+)\/reject$/.exec(path);
    if (m?.[1] && method === 'POST') {
      const r = await body(request, RejectRequestSchema);
      return json(reviewGroupView(o, rejectGroup(o, m[1], r.rejected, r.comment)));
    }
    m = /^\/api\/review\/items\/([\w-]+)\/reject$/.exec(path);
    if (m?.[1] && method === 'POST') {
      const r = await body(request, RejectRequestSchema);
      return json(reviewGroupView(o, rejectItem(o, m[1], r.rejected, r.comment)));
    }
    m = /^\/api\/review\/groups\/([\w-]+)\/validate$/.exec(path);
    if (m?.[1] && method === 'POST') {
      const { validated } = await body(request, ValidateRequestSchema);
      return json(reviewGroupView(o, await validateGroup(o, m[1], validated)));
    }
    m = /^\/api\/review\/items\/([\w-]+)\/validate$/.exec(path);
    if (m?.[1] && method === 'POST') {
      const { validated } = await body(request, ValidateRequestSchema);
      return json(reviewGroupView(o, await validateItem(o, m[1], validated)));
    }
    m = /^\/api\/review\/groups\/([\w-]+)\/comments$/.exec(path);
    if (m?.[1] && method === 'POST') {
      const c = await body(request, CommentRequestSchema);
      return json(reviewGroupView(o, comment(o, m[1], c.body, c.itemId)));
    }
    m = /^\/api\/review\/items\/([\w-]+)$/.exec(path);
    if (m?.[1] && method === 'PATCH') {
      const d = await body(request, DraftEditSchema);
      return json(reviewGroupView(o, editDraft(o, m[1], d.subject, d.body)));
    }
    if (path === '/api/settings') {
      if (method === 'GET') return json(settings(ctx));
      if (method === 'PUT') {
        const { triggers } = await body(request, SettingsUpdateSchema);
        o.store.update((s) => {
          s.triggers = triggers;
        });
        await o.checkBatch('count');
        return json(settings(ctx));
      }
    }
    if (path === '/api/orchestration/state' && method === 'GET') {
      const s = o.store.state();
      return json({
        cursors: s.cursors,
        toolModes: s.toolModes,
        counters: s.counters,
        lastValidationAt: s.lastValidationAt,
        lastBatchAt: s.lastBatchAt,
        mode: s.mode,
        waiting: o.waiting().length,
        review: reviewCounts(o),
        capacity: cycleLimits(),
      });
    }
    if (path === '/api/orchestration/consolidate' && method === 'POST')
      return json({ batchId: await o.checkBatch('manual') });
    return null;
  } catch (error) {
    if (error instanceof ReviewError) return problem(error.status, error.code, error.message);
    throw error;
  }
}
