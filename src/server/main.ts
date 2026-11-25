/**
 * `pnpm start`: serves the built app (`dist/web`, from `pnpm build`) and the API on one port.
 * Runs with Node's own TypeScript support (no build of the server).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from '@popilot/api/app.ts';
import { loadDotEnv } from '../node/env.ts';
import { createAppContext } from './context.ts';

loadDotEnv();
const context = createAppContext();
const webDir = path.relative(process.cwd(), path.resolve('dist/web'));
if (!existsSync(path.join(webDir, 'index.html'))) {
  console.error('Appli non construite : lancez « pnpm build » avant « pnpm start ».');
  process.exit(1);
}

const app = createApp(context);
app.use('/*', serveStatic({ root: webDir }));
// Every other path is a page of the single-page app.
app.get('*', serveStatic({ path: path.join(webDir, 'index.html') }));

const server = serve({ fetch: app.fetch, port: context.config.port }, (info) => {
  console.log(
    `Boussole : http://localhost:${info.port} (appels au modèle : ${context.config.llmMode})`,
  );
});

const stop = () => {
  server.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
