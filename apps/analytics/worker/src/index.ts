/**
 * The analytics' Worker (`popilot-analytics`, P1), reached through the gateway under `/analytics/`,
 * in the visitor's world. Read only: usage by feature, metrics, funnels, retention, the usage of an
 * account, all in memory (`@popilot/world-data/analytics`); no Durable Object, nothing to reset.
 *
 * - `/` : the app (its front, `apps/analytics`);
 * - `/api/…` : the JSON API; `/api/changes` : an empty feed (nothing changes here);
 * - `/mcp` : the MCP for POpilot and the PO's Claude Code.
 */
import { APPS } from '@popilot/platform/apps';
import { json, problem } from '@popilot/platform/worker';
import { MOUNT_HEADER, readWorldHeaders } from '@popilot/platform/world';
import { serveFront } from '@popilot/worker-kit/front';
import { matchPath, methodNotAllowed } from '@popilot/worker-kit/http';
import { serveMcp } from '@popilot/worker-kit/mcp';
import { analytics } from '@popilot/world-data/analytics';
import { backoffice } from '@popilot/world-data/backoffice';
import { analyticsMcp } from './mcp.ts';
import {
  accountUsage,
  featureDetail,
  featureList,
  funnelWithRates,
  overview,
  retention,
  usageOfWeek,
} from './views.ts';

export interface Env {
  /** The front (`apps/analytics`), built by Vite. */
  readonly ASSETS?: Fetcher;
}

const notFound = (what: string) => problem(404, 'not_found', `${what} introuvable.`);

function api(path: string, url: URL, generation: number): Response {
  if (path === '/api/health')
    return json({
      ok: true,
      app: 'analytics',
      worker: APPS.analytics.worker,
      world: true,
      generation,
    });
  if (path === '/api/changes') {
    // The feed's shape of every tool (`@popilot/tool-kit/store`), always empty: nothing changes here.
    const since = Math.max(Math.trunc(Number(url.searchParams.get('since') ?? 0)) || 0, 0);
    return json({ since, next: since, hasMore: false, changes: [] });
  }
  if (path === '/api/overview') return json(overview(analytics));
  if (path === '/api/weeks') return json({ weeks: analytics.weeks });
  if (path === '/api/features')
    return json({ weeks: analytics.weeks, features: featureList(analytics) });
  let m = matchPath('/api/features/:key', path);
  if (m) {
    const d = featureDetail(analytics, m.key as string);
    return d ? json(d) : notFound(`La fonction ${m.key}`);
  }
  if (path === '/api/usage') {
    const week =
      url.searchParams.get('week') ?? analytics.weeks[analytics.weeks.length - 2]?.week ?? '';
    const u = usageOfWeek(analytics, week);
    return u ? json(u) : notFound(`La semaine ${week}`);
  }
  if (path === '/api/metrics') return json({ weeks: analytics.weeks, metrics: analytics.metrics });
  m = matchPath('/api/metrics/:key', path);
  if (m) {
    const metric = analytics.metrics.find((x) => x.key === m?.key);
    return metric ? json({ metric }) : notFound(`L’indicateur ${m.key}`);
  }
  if (path === '/api/funnels') return json({ funnels: analytics.funnels.map(funnelWithRates) });
  m = matchPath('/api/funnels/:id', path);
  if (m) {
    const funnel = analytics.funnels.find((x) => x.id === m?.id);
    return funnel ? json({ funnel: funnelWithRates(funnel) }) : notFound(`L’entonnoir ${m.id}`);
  }
  if (path === '/api/retention') return json(retention(analytics));
  m = matchPath('/api/accounts/:id/usage', path);
  if (m) {
    const u = accountUsage(analytics, backoffice, m.id as string);
    return u ? json(u) : notFound(`Le compte ${m.id}`);
  }
  if (path === '/api/accounts')
    return json({
      accounts: backoffice.accounts
        .filter((a) => a.status === 'active')
        .map((a) => ({ id: a.id, name: a.name, plan: a.plan, activeUsers30d: a.activeUsers30d })),
    });
  return problem(404, 'not_found', 'Rien à cette adresse de l’API des analytics.');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const ref = readWorldHeaders(request.headers);
    const mount = request.headers.get(MOUNT_HEADER) ?? APPS.analytics.mount;
    try {
      if (path === '/api/health' && ref === null)
        return json({
          ok: true,
          app: 'analytics',
          worker: APPS.analytics.worker,
          world: false,
          generation: null,
        });
      if (path.startsWith('/api/') || path === '/mcp') {
        if (ref === null)
          return problem(
            401,
            'no_world',
            'Aucun monde : les analytics ne répondent qu’à travers la démo.',
          );
        if (path === '/mcp') return serveMcp(request, analyticsMcp());
        if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed(['GET']);
        return api(path, url, ref.generation);
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed(['GET']);
      return serveFront(request, env.ASSETS, { app: 'analytics', ref, mount });
    } catch (error) {
      console.error('analytics', path, error instanceof Error ? error.message : String(error));
      return problem(
        500,
        'internal',
        'Les analytics n’ont pas pu répondre. Réessayez dans un instant.',
      );
    }
  },
} satisfies ExportedHandler<Env>;
