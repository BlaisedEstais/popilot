/**
 * Jalon's Worker (`popilot-jalon`), reached through the gateway under `/jalon/`, in the visitor's
 * world (docs/v2/architecture.md § 5):
 *
 * - `/` : the app (its front, `apps/jalon`), with the world written in the page;
 * - `/api/…` : the JSON API (projects, planning, tasks, members, time, workload, settings, AI
 *   features, incident, release notes), `PATCH /api/tasks/:id` to change a task;
 * - `/api/changes?since=` : the change feed; `/mcp` : the MCP for the PO's Claude Code.
 *
 * The state « avant » is in memory (`@popilot/world-data/jalon`); the tasks, which the demo can
 * move, are in the world's Durable Object.
 */
import { APPS } from '@popilot/platform/apps';
import { json, problem } from '@popilot/platform/worker';
import {
  MOUNT_HEADER,
  readWorldHeaders,
  type WorldRef,
  worldObjectName,
} from '@popilot/platform/world';
import { actorOf } from '@popilot/tool-kit/worker';
import { serveFront } from '@popilot/worker-kit/front';
import { matchPath, methodNotAllowed, readJson, readLimit } from '@popilot/worker-kit/http';
import { McpToolError, serveMcp } from '@popilot/worker-kit/mcp';
import { jalon } from '@popilot/world-data/jalon';
import { z } from 'zod';
import type { Env } from './env.ts';
import { jalonMcp } from './mcp.ts';
import { planningJsonOf } from './planning.ts';
import {
  bootstrap,
  progressSummary,
  projectDetail,
  projectSummaries,
  searchTasks,
  slippageAlerts,
  splitSuggestions,
} from './views.ts';

export { JalonWorld } from './jalon-world.ts';

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date attendue au format AAAA-MM-JJ');

const TaskPatchSchema = z
  .strictObject({
    status: z.enum(['todo', 'in_progress', 'blocked', 'done']).optional(),
    kanbanColumn: z.string().min(1).max(80).optional(),
    startDate: DATE.optional(),
    endDate: DATE.optional(),
    assigneeId: z
      .string()
      .regex(/^USR-\d{3}$/)
      .nullable()
      .optional(),
  })
  .refine((p) => Object.keys(p).length > 0, 'rien à changer');

function world(env: Env, ref: WorldRef) {
  return env.JALON_WORLD.get(env.JALON_WORLD.idFromName(worldObjectName(ref)));
}

function notFound(what: string): Response {
  return problem(404, 'not_found', `${what} introuvable.`);
}

async function api(
  request: Request,
  env: Env,
  ref: WorldRef,
  path: string,
  url: URL,
): Promise<Response> {
  const db = world(env, ref);
  const get = request.method === 'GET' || request.method === 'HEAD';

  if (path === '/api/health')
    return json({
      ok: true,
      app: 'jalon',
      worker: APPS.jalon.worker,
      world: true,
      generation: ref.generation,
    });
  if (path === '/api/changes') {
    if (!get) return methodNotAllowed(['GET']);
    return json(
      await db.changes(Number(url.searchParams.get('since') ?? 0), readLimit(url, 100, 500)),
    );
  }

  let m = matchPath('/api/tasks/:id', path);
  if (m) {
    const id = m.id as string;
    if (request.method === 'PATCH') {
      const body = await readJson(request, TaskPatchSchema);
      if (!body.ok) return body.response;
      const result = await db.updateTask(id, body.value, actorOf(request, path));
      if (!result.ok) return problem(result.status, result.code, result.message);
      return json(result.value);
    }
    if (!get) return methodNotAllowed(['GET', 'PATCH']);
    const task = await db.task(id);
    return task ? json({ task }) : notFound(`La tâche ${id}`);
  }
  if (!get) return methodNotAllowed(['GET']);

  if (path === '/api/bootstrap') return json(bootstrap(jalon, await db.tasks()));
  if (path === '/api/organization') return json({ organization: jalon.organization });
  if (path === '/api/projects')
    return json({ projects: projectSummaries(jalon, await db.tasks()) });
  m = matchPath('/api/projects/:id', path);
  if (m) {
    const detail = projectDetail(jalon, await db.tasks(), m.id as string);
    return detail ? json(detail) : notFound(`Le projet ${m.id}`);
  }
  m = matchPath('/api/projects/:id/planning', path);
  if (m) {
    const project = jalon.projects.find((p) => p.id === m?.id);
    if (!project) return notFound(`Le projet ${m.id}`);
    const body = planningJsonOf(project, await db.tasks(project.id));
    return new Response(body, { headers: json(null).headers });
  }
  if (path === '/api/tasks') {
    const p = url.searchParams;
    const found = searchTasks(await db.tasks(), {
      q: p.get('q') ?? undefined,
      projectId: p.get('project') ?? undefined,
      status: p.get('status') ?? undefined,
      assigneeId: p.get('assignee') ?? undefined,
    });
    return json({ tasks: found.slice(0, readLimit(url, 200, 500)), total: found.length });
  }
  if (path === '/api/members') return json({ members: jalon.members });
  m = matchPath('/api/members/:id', path);
  if (m) {
    const member = jalon.members.find((x) => x.id === m?.id);
    return member ? json({ member }) : notFound(`Le membre ${m.id}`);
  }
  if (path === '/api/workload')
    return json({ workload: jalon.workload, capacity: jalon.settings.workload });
  if (path === '/api/time-entries') {
    const p = url.searchParams;
    const entries = jalon.timeEntries.filter(
      (e) =>
        (p.get('project') === null || e.projectId === p.get('project')) &&
        (p.get('user') === null || e.userId === p.get('user')),
    );
    return json({ timeEntries: entries, totalHours: entries.reduce((s, e) => s + e.hours, 0) });
  }
  if (path === '/api/dashboards') return json({ dashboards: jalon.dashboards });
  if (path === '/api/settings') return json({ settings: jalon.settings });
  if (path === '/api/permissions')
    return json({
      roles: jalon.settings.roles,
      permissions: jalon.settings.permissions,
      customRoles: jalon.settings.customRoles,
    });
  if (path === '/api/status') return json({ statusBanner: jalon.statusBanner });
  if (path === '/api/whats-new') return json({ whatsNew: jalon.whatsNew });
  if (path === '/api/feedback-widget') return json({ feedbackWidget: jalon.feedbackWidget });
  if (path === '/api/ai/features') return json({ aiFeatures: jalon.aiFeatures });
  if (path === '/api/ai/summary') {
    const summary = progressSummary(jalon, await db.tasks(), url.searchParams.get('project') ?? '');
    return summary ? json(summary) : notFound('Le projet');
  }
  if (path === '/api/ai/slippage') return json({ alerts: slippageAlerts(jalon, await db.tasks()) });
  if (path === '/api/ai/split') {
    const task = await db.task(url.searchParams.get('task') ?? '');
    return task ? json(splitSuggestions(task)) : notFound('La tâche');
  }
  return problem(404, 'not_found', 'Rien à cette adresse de l’API de Jalon.');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const ref = readWorldHeaders(request.headers);
    const mount = request.headers.get(MOUNT_HEADER) ?? APPS.jalon.mount;
    try {
      if (path === '/api/health' && ref === null)
        return json({
          ok: true,
          app: 'jalon',
          worker: APPS.jalon.worker,
          world: false,
          generation: null,
        });
      if (path.startsWith('/api/') || path === '/mcp') {
        if (ref === null)
          return problem(401, 'no_world', 'Aucun monde : Jalon ne répond qu’à travers la démo.');
        if (path === '/mcp') {
          const db = world(env, ref);
          return serveMcp(
            request,
            jalonMcp({
              tasks: () => db.tasks(),
              updateTask: async (id, patch) => {
                const result = await db.updateTask(id, patch, 'mcp');
                if (!result.ok) throw new McpToolError(result.message);
                return result.value;
              },
            }),
          );
        }
        return await api(request, env, ref, path, url);
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed(['GET']);
      return serveFront(request, env.ASSETS, { app: 'jalon', ref, mount });
    } catch (error) {
      console.error('jalon', path, error instanceof Error ? error.message : String(error));
      return problem(500, 'internal', 'Jalon n’a pas pu répondre. Réessayez dans un instant.');
    }
  },
} satisfies ExportedHandler<Env>;
