/**
 * The back-office's Worker (`popilot-backoffice`), reached through the gateway under
 * `/backoffice/`, in the visitor's world. Jalon's internal tool: every customer account, the
 * prospects, the team, the logs, the settings and their history, the CRM notes. Where POpilot
 * enriches a request (find an account by e-mail or domain, read its usage, settings, history).
 *
 * - `/` : the app (its front, `apps/backoffice`), plain on purpose;
 * - `/api/…` : the JSON API; `POST /api/notes` adds a CRM note (a scenario's « note commerciale »);
 * - `/api/changes?since=` : the change feed (the notes added); `/ws` : the live channel;
 * - `/mcp` : the MCP for POpilot and the PO's Claude Code.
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
import { backoffice, JALON_BASE } from '@popilot/world-data/backoffice';
import { z } from 'zod';
import type { Env } from './env.ts';
import { backofficeMcp } from './mcp.ts';
import {
  accountDetail,
  findAccount,
  listAccounts,
  listLogs,
  listNotes,
  prospectSummary,
  settingsHistory,
  stats,
} from './views.ts';

export { BackofficeWorld } from './backoffice-world.ts';

/** A note as the API takes it: a scenario's full note, or a hand-written one (author, target, text). */
const NoteInputSchema = z
  .object({
    id: z
      .string()
      .regex(/^note-\d{2}$/)
      .optional(),
    at: z.iso.datetime({ offset: true }).optional(),
    authorId: z.string().regex(/^EMP-\d{2}$/),
    authorName: z.string().min(1).max(120).optional(),
    authorRole: z.enum(['sales', 'csm']).optional(),
    accountId: z
      .string()
      .regex(/^ACC-\d{3}$/)
      .nullable()
      .optional(),
    prospectId: z
      .string()
      .regex(/^PRO-\d{2}$/)
      .nullable()
      .optional(),
    text: z.string().min(1).max(4000),
  })
  .refine(
    (n) => (n.accountId ?? null) !== null || (n.prospectId ?? null) !== null || n.id !== undefined,
    {
      message: 'une note porte sur un compte ou un prospect',
    },
  );

function world(env: Env, ref: WorldRef) {
  return env.BACKOFFICE_WORLD.get(env.BACKOFFICE_WORLD.idFromName(worldObjectName(ref)));
}

const notFound = (what: string) => problem(404, 'not_found', `${what} introuvable.`);

async function api(
  request: Request,
  env: Env,
  ref: WorldRef,
  path: string,
  url: URL,
): Promise<Response> {
  const db = world(env, ref);
  const q = (name: string) => url.searchParams.get(name) ?? undefined;
  const get = request.method === 'GET' || request.method === 'HEAD';

  if (path === '/api/health')
    return json({
      ok: true,
      app: 'backoffice',
      worker: APPS.backoffice.worker,
      world: true,
      generation: ref.generation,
    });
  if (path === '/api/notes' && request.method === 'POST') {
    const body = await readJson(request, NoteInputSchema);
    if (!body.ok) return body.response;
    const result = await db.addNote(body.value, actorOf(request, path));
    if (!result.ok) return problem(result.status, result.code, result.message);
    return json(result.value, { status: result.value.created ? 201 : 200 });
  }
  if (!get) return methodNotAllowed(path === '/api/notes' ? ['GET', 'POST'] : ['GET']);

  if (path === '/api/changes')
    return json(
      await db.changes(Number(url.searchParams.get('since') ?? 0), readLimit(url, 100, 500)),
    );
  if (path === '/api/stats') return json(stats(backoffice));
  if (path === '/api/staff') return json({ staff: backoffice.staff });
  if (path === '/api/accounts') {
    const accounts = listAccounts(backoffice, {
      q: q('q'),
      plan: q('plan'),
      followUp: q('followUp'),
      health: q('health'),
      status: q('status'),
      am: q('am'),
      sort: q('sort') as 'arr' | 'name' | 'renewal' | 'health' | undefined,
    });
    return json({
      accounts: accounts.slice(0, readLimit(url, 100, 100)),
      total: accounts.length,
      // « 53 comptes suivis sur 1 060 »: the back-office follows part of the base (🔥 4).
      followed: backoffice.accounts.length,
      base: JALON_BASE.accounts,
    });
  }
  if (path === '/api/accounts/lookup') {
    const email = q('email');
    const domain = q('domain');
    const name = q('name');
    if (!email && !domain && !name)
      return problem(400, 'invalid', 'Donner ?email=, ?domain= ou ?name=.');
    return json(findAccount(backoffice, { email, domain, name }));
  }
  const m = matchPath('/api/accounts/:id', path) ?? matchPath('/api/accounts/:id/:part', path);
  if (m) {
    const d = accountDetail(backoffice, m.id as string, await db.notes());
    if (!d) return notFound(`Le compte ${m.id}`);
    if (m.part === undefined) return json(d);
    if (m.part === 'usage')
      return json({
        accountId: m.id,
        activeUsers30d: d.account.activeUsers30d,
        seats: d.account.seats,
        usagePct: d.usage,
      });
    if (m.part === 'settings')
      return json({ accountId: m.id, settings: d.settings, history: d.settingsHistory });
    if (m.part === 'logs') return json({ accountId: m.id, logs: d.logs });
    if (m.part === 'notes') return json({ accountId: m.id, notes: d.notes });
    if (m.part === 'projects') return json({ accountId: m.id, projects: d.projects });
    return notFound('Cette partie du compte');
  }
  if (path === '/api/prospects')
    return json({ prospects: backoffice.prospects.map((p) => prospectSummary(backoffice, p)) });
  const p = matchPath('/api/prospects/:id', path);
  if (p) {
    const prospect = backoffice.prospects.find((x) => x.id === p.id);
    return prospect
      ? json({
          prospect: prospectSummary(backoffice, prospect),
          notes: listNotes(backoffice, await db.notes(), { prospectId: prospect.id }),
        })
      : notFound(`Le prospect ${p.id}`);
  }
  if (path === '/api/notes')
    return json({
      notes: listNotes(backoffice, await db.notes(), {
        accountId: q('account'),
        prospectId: q('prospect'),
        authorId: q('author'),
      }),
    });
  if (path === '/api/logs')
    return json({
      logs: listLogs(backoffice, {
        accountId: q('account'),
        category: q('category'),
        level: q('level'),
        related: q('related'),
      }),
    });
  if (path === '/api/settings-history')
    return json({ history: settingsHistory(backoffice, q('account')) });
  const project = matchPath('/api/projects/:id', path);
  if (project) {
    const found = backoffice.projects.find((x) => x.id === project.id);
    return found
      ? json({
          project: found,
          account: listAccounts(backoffice).find((a) => a.id === found.accountId) ?? null,
        })
      : notFound(`Le projet ${project.id}`);
  }
  return problem(404, 'not_found', 'Rien à cette adresse de l’API du back-office.');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const ref = readWorldHeaders(request.headers);
    const mount = request.headers.get(MOUNT_HEADER) ?? APPS.backoffice.mount;
    try {
      if (path === '/api/health' && ref === null)
        return json({
          ok: true,
          app: 'backoffice',
          worker: APPS.backoffice.worker,
          world: false,
          generation: null,
        });
      if (path.startsWith('/api/') || path === '/mcp' || path === '/ws') {
        if (ref === null)
          return problem(
            401,
            'no_world',
            'Aucun monde : le back-office ne répond qu’à travers la démo.',
          );
        if (path === '/ws') return world(env, ref).fetch(request);
        if (path === '/mcp') {
          const db = world(env, ref);
          return serveMcp(
            request,
            backofficeMcp({
              notes: () => db.notes(),
              addNote: async (input) => {
                const result = await db.addNote(input, 'mcp');
                if (!result.ok) throw new McpToolError(result.message);
                return result.value;
              },
            }),
          );
        }
        return await api(request, env, ref, path, url);
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed(['GET']);
      return serveFront(request, env.ASSETS, { app: 'backoffice', ref, mount });
    } catch (error) {
      console.error('backoffice', path, error instanceof Error ? error.message : String(error));
      return problem(
        500,
        'internal',
        'Le back-office n’a pas pu répondre. Réessayez dans un instant.',
      );
    }
  },
} satisfies ExportedHandler<Env>;
