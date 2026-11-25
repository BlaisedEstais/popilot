/**
 * The Worker of a tool that has no screens nor data yet: its « bientôt » page and `/api/health`,
 * both in the visitor's world. Each tool's chantier replaces it with its own Worker (its Durable
 * Object, its API, its MCP), keeping these two answers.
 */
import { APPS, type AppId } from '../apps.ts';
import { readWorldHeaders } from '../world.ts';
import { html, json, newNonce, problem } from './http.ts';
import { comingSoonPage } from './pages.ts';

/** The handler of a « bientôt » tool. */
export function comingSoonWorker(app: AppId): ExportedHandler {
  const info = APPS[app];
  return {
    async fetch(request) {
      const url = new URL(request.url);
      const world = readWorldHeaders(request.headers);
      if (url.pathname === '/api/health')
        return json({
          ok: true,
          app,
          worker: info.worker,
          world: world !== null,
          generation: world?.generation ?? null,
        });
      if (url.pathname === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
        const nonce = newNonce();
        return html(
          comingSoonPage({
            title: info.label,
            label: `Un outil du monde simulé de la démo, priorité ${info.priority} du cahier`,
            world,
            nonce,
          }),
          nonce,
        );
      }
      return problem(404, 'not_found', 'Rien à cette adresse (pas encore).');
    },
  };
}
