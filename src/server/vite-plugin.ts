/**
 * Vite plugin of `pnpm dev`: requests to `/api/*` go to the Hono app, loaded through Vite's
 * server module runner (so a change of server code is picked up without restarting), the rest
 * is the React app with hot reload. One process, one port, no proxy.
 */
import { getRequestListener } from '@hono/node-server';
import { isRunnableDevEnvironment, type Plugin } from 'vite';

/** Mounts the API on the Vite dev server. */
export function boussoleApi(): Plugin {
  return {
    name: 'boussole-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          next();
          return;
        }
        const ssr = server.environments.ssr;
        if (!ssr || !isRunnableDevEnvironment(ssr)) {
          next(new Error('Environnement serveur de Vite indisponible'));
          return;
        }
        ssr.runner
          .import('/src/server/dev.ts')
          .then(
            (mod: {
              devApp: () => { fetch: (request: Request) => Response | Promise<Response> };
            }) => getRequestListener((request) => mod.devApp().fetch(request))(req, res),
          )
          .catch(next);
      });
    },
  };
}
