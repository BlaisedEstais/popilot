/**
 * The API in development: loaded by the Vite plugin (`vite-plugin.ts`) inside the Vite dev
 * server, so that `pnpm dev` runs one process and one port. Vite reloads this module when a
 * server file changes; the context is then built again.
 */

import { createApp } from '@popilot/api/app.ts';
import type { Hono } from 'hono';
import { loadDotEnv } from '../node/env.ts';
import { type AppContext, createAppContext } from './context.ts';

let context: AppContext | undefined;

/** The Hono app of the API (the context is built at the first request). */
export function devApp(): Hono {
  if (!context) {
    loadDotEnv();
    context = createAppContext();
  }
  return createApp(context);
}
