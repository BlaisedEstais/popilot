/**
 * The JSON API (Hono). Routes of the skeleton: `/api/health`, `/api/workspace`, `/api/ledger`,
 * `/api/reset`. Each block adds its routes in its own file (`src/server/routes/<bloc>.ts`,
 * mounted below) so that the three blocks never edit the same lines. Errors answer
 * `{ error: { code, message } }` with a French message; a route that calls the model answers
 * `{ data, ai: AiCallMeta[] }`.
 */

import type { AiClient } from '@popilot/ai/client.ts';
import { AiError } from '@popilot/ai/errors.ts';
import {
  type ApiErrorBody,
  type Health,
  type LedgerResponse,
  LlmModeRequestSchema,
} from '@popilot/core/api.ts';
import { type AiErrorKind, summarizeLedger } from '@popilot/core/ledger.ts';
import { type Store, StoreError } from '@popilot/core/store.ts';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import { jobRoutes } from './jobs.ts';
import { arbitrerRoutes } from './routes/arbitrer.ts';
import { briefRoutes } from './routes/brief.ts';
import { comprendreRoutes, type DatasetSource } from './routes/comprendre.ts';
import { copilotRoutes } from './routes/copilot.ts';
import { courrierRoutes } from './routes/courrier.ts';
import { formaliserRoutes } from './routes/formaliser.ts';

/** What the routes need. */
export interface AppDeps {
  /** App state. */
  store: Store;
  /** Model layer. */
  ai: AiClient;
  /** App version (package.json). */
  version: string;
  /**
   * Clock of the app (the dates of the state: analyses, photos, stories, courrier, briefs). The
   * server passes the clock of the demo (`createAppContext`), the same as the recording script's;
   * real time by default (tests).
   */
  clock?: () => Date;
  /** Real time, for the ledger (real money: cost of the day, month of spending); `clock` by default. */
  realClock?: () => Date;
  /** The dataset's files (import of the sources, live arrivals); see `DatasetSource`. */
  datasetFiles?: DatasetSource;
}

/** HTTP status of each model failure. */
const AI_STATUS: Record<AiErrorKind, ContentfulStatusCode> = {
  billing: 503,
  budget: 503,
  rate_limit: 503,
  overloaded: 503,
  timeout: 504,
  server: 502,
  network: 502,
  auth: 500,
  bad_request: 502,
  refused: 422,
  invalid_output: 502,
  replay_miss: 409,
  config: 500,
  other: 500,
};

/** The error answer of any thrown error. */
export function errorResponse(error: unknown): {
  status: ContentfulStatusCode;
  body: ApiErrorBody;
} {
  if (error instanceof AiError) {
    return {
      status: AI_STATUS[error.kind],
      body: { error: { code: error.kind, message: error.message } },
    };
  }
  if (error instanceof StoreError) {
    return { status: 500, body: { error: { code: 'store_error', message: error.message } } };
  }
  if (error instanceof z.ZodError) {
    const details = error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || '(racine)'} : ${i.message}`);
    return {
      status: 400,
      body: {
        error: { code: 'invalid_request', message: `Requête invalide : ${details.join(' ; ')}` },
      },
    };
  }
  if (error instanceof HTTPException) {
    const code =
      error.status === 404 ? 'not_found' : error.status < 500 ? 'invalid_request' : 'internal';
    return {
      status: error.status as ContentfulStatusCode,
      body: { error: { code, message: error.message } },
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  return {
    status: 500,
    body: { error: { code: 'internal', message: `Erreur interne : ${message}` } },
  };
}

/** Creates the app with its API routes. Static files (production) are added by `main.ts`. */
export function createApp(given: AppDeps): Hono {
  const clock = given.clock ?? (() => new Date());
  // Every route reads the same clocks (a route without one would fall back to the real time).
  const deps: AppDeps = { ...given, clock, realClock: given.realClock ?? clock };
  const realClock = deps.realClock ?? clock;
  const app = new Hono();

  app.get('/api/health', async (c) => {
    const body: Health = {
      ok: true,
      version: deps.version,
      now: clock().toISOString(),
      llm: await deps.ai.status(),
      store: await deps.store.info(),
    };
    return c.json(body);
  });

  // The mode of the model calls, switched from Réglages until the server restarts.
  app.put('/api/llm/mode', async (c) => {
    const { mode } = LlmModeRequestSchema.parse(await c.req.json().catch(() => ({})));
    try {
      deps.ai.setMode(mode);
    } catch (error) {
      if (error instanceof AiError) throw new HTTPException(409, { message: error.message });
      throw error;
    }
    return c.json(await deps.ai.status());
  });

  app.get('/api/workspace', async (c) => c.json(await deps.store.get('workspace')));

  app.get('/api/ledger', async (c) => {
    const limit = z.coerce
      .number()
      .int()
      .min(1)
      .max(2000)
      .catch(200)
      .parse(c.req.query('limit') ?? 200);
    const entries = await deps.ai.ledger.readAll();
    const body: LedgerResponse = {
      summary: summarizeLedger(entries, realClock()),
      entries: entries.slice(-limit).reverse(),
    };
    return c.json(body);
  });

  app.post('/api/reset', async (c) => c.json(await deps.store.reset()));

  // Routes of the blocks are mounted here, one line each (e.g. `app.route('/api', feedbackRoutes(deps))`).
  app.route('/api', jobRoutes(deps));
  app.route('/api', comprendreRoutes(deps));
  app.route('/api', arbitrerRoutes(deps));
  app.route('/api', formaliserRoutes(deps));
  app.route('/api', briefRoutes(deps));
  app.route('/api', copilotRoutes(deps));
  // The courrier du jour chains the blocks, and the brief when the app has one (same app).
  app.route('/api', courrierRoutes({ ...deps, callApi: (path, init) => app.request(path, init) }));

  app.all('/api/*', (c) => {
    const body: ApiErrorBody = {
      error: { code: 'not_found', message: `Route inconnue : ${c.req.method} ${c.req.path}` },
    };
    return c.json(body, 404);
  });

  app.onError((error, c) => {
    const { status, body } = errorResponse(error);
    if (status >= 500) console.error(`[api] ${c.req.method} ${c.req.path} : ${body.error.message}`);
    return c.json(body, status);
  });

  return app;
}
