/**
 * POpilot's Worker (`popilot-agent`), reached only through the gateway under `/popilot/`:
 *
 * - `GET /api/health` : POpilot (the V1's health: version, mode of the calls, state) and each
 *   tool, reached through its service binding, in this world;
 * - `GET /api/costs` : the cost guard (spent today and this week, caps, live or replay);
 * - `GET|POST|DELETE /api/access` : the access code (real model calls), docs/v2/architecture.md § 13;
 * - `GET /api/world`, `GET /api/journal?since=` , `GET /api/runs/:id/steps` : POpilot's object for
 *   this world and generation, its journal, the steps of a run;
 * - `/api/…` : the V1's API (`@popilot/api`) on the world's state, in `AgentWorld`;
 * - `GET /ws` : the dashboard's real-time channel (WebSocket, hibernation);
 * - `/mcp` : the world's MCP for the PO's Claude Code (the V2 copilot's reading tools and the orchestration's), § 12;
 * - `/`, `/docs/` : the pages (the front's files when built, `frontPage`, else the « bientôt » pages).
 *
 * The private static files (`/_replay/…`, `/_v1/…`) are never served to a browser.
 */
import type { LlmMode } from '@popilot/core/api.ts';
import { APP_IDS, APPS, type AppId } from '@popilot/platform/apps';
import { formatUsd } from '@popilot/platform/costs';
import { readCookie } from '@popilot/platform/gateway';
import {
  comingSoonPage,
  html,
  isSameOrigin,
  json,
  newNonce,
  problem,
  securityHeaders,
} from '@popilot/platform/worker';
import {
  GENERATION_HEADER,
  MOUNT_HEADER,
  readWorldHeaders,
  WORLD_HEADER,
  type WorldRef,
  worldObjectName,
} from '@popilot/platform/world';
import {
  ACCESS_COOKIE,
  ACCESS_TTL_MS,
  accessCookie,
  isValidCode,
  signAccess,
  verifyAccess,
} from './access.ts';
import { ACCESS_HEADER, MCP_URL_HEADER, MODE_HEADER } from './agent-world.ts';
import { COST_GUARD_NAME } from './cost-guard.ts';
import type { Env } from './env.ts';

export { AgentWorld } from './agent-world.ts';
export { CostGuard } from './cost-guard.ts';

type ToolId = Exclude<AppId, 'popilot'>;

function toolBinding(env: Env, tool: ToolId): Fetcher {
  const bindings: Record<ToolId, Fetcher> = {
    jalon: env.JALON,
    support: env.SUPPORT,
    inbox: env.INBOX,
    feedback: env.FEEDBACK,
    backoffice: env.BACKOFFICE,
    analytics: env.ANALYTICS,
  };
  return bindings[tool];
}

const TOOLS = APP_IDS.filter((id): id is ToolId => id !== 'popilot');

/** Paths of the static files only the Worker reads. */
const PRIVATE = /^\/_(?:replay|v1)(?:\/|$)/;

function guard(env: Env) {
  return env.COST_GUARD.get(env.COST_GUARD.idFromName(COST_GUARD_NAME));
}

function agentWorld(env: Env, ref: WorldRef) {
  return env.AGENT_WORLD.get(env.AGENT_WORLD.idFromName(worldObjectName(ref)));
}

/** Each tool's `/api/health`, called like an integration: its API, in the same world. */
async function toolsHealth(env: Env, ref: WorldRef): Promise<Record<ToolId, boolean>> {
  const entries = await Promise.all(
    TOOLS.map(async (tool) => {
      try {
        const res = await toolBinding(env, tool).fetch('https://tool.internal/api/health', {
          headers: { [WORLD_HEADER]: ref.world, [GENERATION_HEADER]: String(ref.generation) },
        });
        const body = (await res.json()) as { ok?: unknown; generation?: unknown };
        return [tool, res.ok && body.ok === true && body.generation === ref.generation] as const;
      } catch {
        return [tool, false] as const;
      }
    }),
  );
  return Object.fromEntries(entries) as Record<ToolId, boolean>;
}

/** The expiry of the visitor's access, or null. */
async function accessOf(request: Request, env: Env): Promise<number | null> {
  return verifyAccess(
    env.ACCESS_COOKIE_SECRET,
    readCookie(request.headers.get('cookie'), ACCESS_COOKIE),
    Date.now(),
  );
}

/**
 * The mode of the model calls for a request: replay for everyone; hybrid (recorded answer if any,
 * else a real call, within the guard's caps) with the access code and a key; `record` only on the
 * developer's computer.
 */
async function modeOf(request: Request, env: Env): Promise<LlmMode> {
  if (env.ALLOW_RECORD === '1' && env.LLM_MODE === 'record') return 'record';
  if (!env.ANTHROPIC_API_KEY) return 'replay';
  return (await accessOf(request, env)) === null ? 'replay' : 'hybrid';
}

/** Wrong codes allowed per minute and per address. */
const ACCESS_TRIES_PER_MINUTE = 10;
/** Live tests allowed per address (10 minutes), and for the whole demo (a day). */
const TESTS_PER_IP = { limit: 6, windowSec: 600 };
const TESTS_PER_DAY = { limit: 400, windowSec: 86_400 };

/**
 * A live test writes some fifty rows in its world: a script looping « Réinitialiser » and a test
 * could spend the free plan's Durable Object writes for every visitor (🔥 13). Six tests per ten
 * minutes per address, four hundred a day for the demo; the access code lifts the first limit.
 */
async function liveTestLimit(request: Request, env: Env): Promise<Response | null> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'inconnue';
  const day = await guard(env).hit(
    'tests:all',
    TESTS_PER_DAY.limit,
    TESTS_PER_DAY.windowSec,
    false,
  );
  if (!day.ok)
    return problem(
      429,
      'too_many',
      'La démo a joué beaucoup de tests aujourd’hui : elle en rejoue de nouveaux demain. Le dernier test reste consultable.',
    );
  if ((await accessOf(request, env)) !== null) return null;
  const mine = await guard(env).hit(
    `tests:${ip}`,
    TESTS_PER_IP.limit,
    TESTS_PER_IP.windowSec,
    false,
  );
  if (!mine.ok)
    return problem(
      429,
      'too_many',
      `Beaucoup de tests d’affilée : le prochain est possible dans ${Math.ceil(mine.retryAfterSec / 60)} min (ou tout de suite avec le code d’accès).`,
    );
  return null;
}

/** A live test that started counts in both limits (a refused one does not). */
async function countLiveTest(request: Request, env: Env): Promise<void> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'inconnue';
  await guard(env).hit('tests:all', TESTS_PER_DAY.limit, TESTS_PER_DAY.windowSec);
  if ((await accessOf(request, env)) === null)
    await guard(env).hit(`tests:${ip}`, TESTS_PER_IP.limit, TESTS_PER_IP.windowSec);
}

/** `/api/access`: the state of the access, the code, leaving. */
async function access(request: Request, env: Env): Promise<Response> {
  const now = Date.now();
  if (request.method === 'GET') {
    const expiresAt = await accessOf(request, env);
    return json({
      granted: expiresAt !== null,
      expiresAt: expiresAt === null ? null : new Date(expiresAt).toISOString(),
      available: Boolean(env.ACCESS_CODES_SHA256 && env.ACCESS_COOKIE_SECRET),
      mode: await modeOf(request, env),
    });
  }
  if (request.method === 'DELETE')
    return json({ granted: false }, { headers: { 'set-cookie': accessCookie(null, null, now) } });
  if (request.method !== 'POST') return problem(405, 'method', 'Méthode non prise en charge.');
  if (!isSameOrigin(request))
    return problem(403, 'cross_site', 'Code refusé : il doit être saisi dans la démo elle-même.');
  if (!env.ACCESS_CODES_SHA256 || !env.ACCESS_COOKIE_SECRET)
    return problem(503, 'no_code', 'Aucun code d’accès n’est configuré sur cette démo.');
  const ip = request.headers.get('cf-connecting-ip') ?? 'inconnue';
  if (env.ACCESS_LIMIT !== undefined) {
    const { success } = await env.ACCESS_LIMIT.limit({ key: ip });
    if (!success)
      return problem(429, 'too_many_tries', 'Trop d’essais : réessayez dans une minute.');
  }
  // The binding above is approximate (per location): the guard counts every try exactly (🔥 13).
  const tries = await guard(env).hit(`access:${ip}`, ACCESS_TRIES_PER_MINUTE, 60);
  if (!tries.ok)
    return problem(
      429,
      'too_many_tries',
      `Trop d’essais : réessayez dans ${tries.retryAfterSec} s.`,
    );
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === 'string' ? body.code : '';
  if (!(await isValidCode(code, env.ACCESS_CODES_SHA256)))
    return problem(401, 'bad_code', 'Code d’accès inconnu.');
  const expiresAt = now + ACCESS_TTL_MS;
  const value = await signAccess(env.ACCESS_COOKIE_SECRET, expiresAt);
  return json(
    {
      granted: true,
      expiresAt: new Date(expiresAt).toISOString(),
      mode: env.ANTHROPIC_API_KEY ? 'hybrid' : 'replay',
    },
    { headers: { 'set-cookie': accessCookie(value, expiresAt, now) } },
  );
}

/**
 * A request for the world's object, with the mode of its calls, the visitor's access (until when)
 * and the MCP's public address — never what the browser sent.
 */
async function toWorld(request: Request, env: Env, ref: WorldRef): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.set(MODE_HEADER, await modeOf(request, env));
  const access = await accessOf(request, env);
  headers.set(ACCESS_HEADER, access === null ? '' : new Date(access).toISOString());
  // The app's URL carries the gateway's own origin (appRequestUrl).
  const origin = new URL(request.url).origin;
  const mount = request.headers.get(MOUNT_HEADER) ?? APPS.popilot.mount;
  headers.set(MCP_URL_HEADER, `${origin}${mount}mcp`);
  return agentWorld(env, ref).fetch(new Request(request, { headers }));
}

/** POpilot's health and the tools'. */
async function health(request: Request, env: Env, ref: WorldRef): Promise<Response> {
  const [v1, tools] = await Promise.all([
    toWorld(new Request(request.url, { headers: request.headers }), env, ref).then(async (res) =>
      res.ok ? ((await res.json()) as Record<string, unknown>) : null,
    ),
    toolsHealth(env, ref),
  ]);
  return json({ ...(v1 ?? {}), ok: true, app: 'popilot', generation: ref.generation, tools });
}

/** The live channel's script on the « bientôt » page: connects, shows visits from other tabs. */
function liveScript(mount: string): string {
  return `
const mount = ${JSON.stringify(mount).replaceAll('<', '\\u003c')};
const live = document.querySelector('[data-fact=live] dd');
const visits = document.querySelector('[data-fact=visits] dd');
let socket;
function connect() {
  socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + mount + 'ws');
  socket.addEventListener('message', (event) => {
    const m = JSON.parse(event.data);
    if (m.type === 'hello') live.textContent = 'connecté (' + m.listeners + ' à l’écoute)';
    if (m.type === 'visit') visits.textContent = String(m.visits);
    if (m.type === 'pong') live.dataset.pong = m.at;
  });
  socket.addEventListener('close', () => { live.textContent = 'coupé, reconnexion…'; setTimeout(connect, 3000); });
}
connect();
setInterval(() => { if (socket && socket.readyState === 1) socket.send(JSON.stringify({ type: 'ping' })); }, 20000);
`;
}

async function home(request: Request, env: Env, ref: WorldRef): Promise<Response> {
  const mount = request.headers.get(MOUNT_HEADER) ?? APPS.popilot.mount;
  const [visit, costs] = await Promise.all([agentWorld(env, ref).visit(ref), guard(env).status()]);
  const nonce = newNonce();
  const page = comingSoonPage({
    title: 'POpilot',
    label:
      'Your backlog on autopilot : l’agent du Product Owner, son tableau de bord temps réel, « À valider »',
    world: ref,
    nonce,
    facts: [
      { label: 'Visites de cette page dans ce monde', value: String(visit.visits), id: 'visits' },
      { label: 'Temps réel', value: 'connexion…', id: 'live' },
      {
        label: 'Appels au modèle aujourd’hui',
        value: `${formatUsd(costs.day.spentUsd)} sur ${formatUsd(costs.day.capUsd)}`,
        id: 'costs-day',
      },
      {
        label: 'Cette semaine',
        value: `${formatUsd(costs.week.spentUsd)} sur ${formatUsd(costs.week.capUsd)}`,
        id: 'costs-week',
      },
      {
        label: 'Mode',
        value: costs.mode === 'live' ? 'appels réels possibles' : 'rejeu (plafond atteint)',
        id: 'mode',
      },
    ],
    script: liveScript(mount),
  });
  return html(page, nonce, {}, new URL(request.url).origin);
}

function docsPage(ref: WorldRef | null): Response {
  const nonce = newNonce();
  return html(
    comingSoonPage({
      title: 'Doc et présentation',
      label:
        'La démarche, l’architecture, l’usage de l’IA, le tuto Claude Code et le deck de POpilot',
      world: ref,
      nonce,
    }),
    nonce,
  );
}

/** A built file of the front (as the gateway's `STATIC_FILE`, private files excluded above). */
const FRONT_FILE =
  /^\/(?:assets\/|favicon)|\.(?:js|mjs|css|map|woff2?|png|svg|ico|webp|jpg|jpeg|gif)$/i;

/**
 * A page of POpilot's front (`apps/popilot/dist`, copied into the static files), or null while it
 * is not built: the « bientôt » pages answer then. Never cached (it opens the visitor's world);
 * the platform's security headers, inline styles allowed (the charts and the toasts set some).
 */
async function frontPage(request: Request, env: Env, file: string): Promise<Response | null> {
  if (env.ASSETS === undefined) return null;
  const res = await env.ASSETS.fetch(new Request(new URL(file, request.url)));
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) return null;
  const out = new Response(res.body, res);
  const origin = new URL(request.url).origin;
  for (const [name, value] of Object.entries(securityHeaders(undefined, origin)))
    out.headers.set(
      name,
      name === 'content-security-policy'
        ? value.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
        : value,
    );
  out.headers.set('cache-control', 'no-store');
  return out;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (PRIVATE.test(path)) return problem(404, 'not_found', 'Rien à cette adresse.');
    // The front's built files (scripts, styles, fonts, images): the gateway passes them without
    // a world (they are the same for everyone), so they are served before the world is checked.
    if (env.ASSETS !== undefined && FRONT_FILE.test(path)) return env.ASSETS.fetch(request);
    if (path === '/api/costs') return json(await guard(env).status());
    const ref = readWorldHeaders(request.headers);
    if (ref === null)
      return problem(401, 'no_world', 'Aucun monde : POpilot ne répond qu’à travers la démo.');
    if (path === '/ws') return agentWorld(env, ref).fetch(request);
    // The gateway's signal after a write to a tool (architecture § 6): the gateway never routes
    // `/internal/…` from outside, only its own calls reach it.
    if (path === '/internal/nudge' && request.method === 'POST')
      return agentWorld(env, ref).fetch(request);
    if (path === '/api/access') return access(request, env);
    if (path === '/api/world') return json({ ...ref, ...(await agentWorld(env, ref).info()) });
    if (path === '/api/journal') {
      const since = Math.max(0, Number(url.searchParams.get('since') ?? 0) || 0);
      return json(await agentWorld(env, ref).journalSince(since));
    }
    const steps = /^\/api\/runs\/([\w-]{1,64})\/steps$/.exec(path);
    if (steps?.[1]) return json({ steps: await agentWorld(env, ref).runSteps(steps[1]) });
    if (path === '/api/_recordings' && env.ALLOW_RECORD === '1')
      return json({ recordings: await agentWorld(env, ref).takeRecordings() });
    if (path === '/api/health') return health(request, env, ref);
    // The world's MCP (the gateway has checked the cookie or the token of the world).
    if (path === '/mcp' || path.startsWith('/mcp/')) return agentWorld(env, ref).fetch(request);
    if (path === '/api/live-test' && request.method === 'POST') {
      const limited = await liveTestLimit(request, env);
      if (limited) return limited;
      const res = await toWorld(request, env, ref);
      if (res.status === 201) await countLiveTest(request, env);
      return res;
    }
    if (path.startsWith('/api/')) return toWorld(request, env, ref);
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return problem(405, 'method', 'Méthode non prise en charge.');
    if (path === '/') {
      const front = await frontPage(request, env, '/');
      if (front === null) return home(request, env, ref);
      // A visit of the built front counts as the « bientôt » page's did: the counter, the date that
      // keeps the world from being forgotten, and the « visit » told to the open dashboards.
      await agentWorld(env, ref).visit(ref);
      return front;
    }
    if (path === '/docs/' || path === '/docs')
      return (await frontPage(request, env, '/docs/')) ?? docsPage(ref);
    if (env.ASSETS !== undefined) return env.ASSETS.fetch(request);
    return problem(404, 'not_found', 'Rien à cette adresse (pas encore).');
  },
} satisfies ExportedHandler<Env>;
