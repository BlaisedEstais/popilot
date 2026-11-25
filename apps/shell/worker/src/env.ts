/**
 * The bindings of the shell's Worker (`popilot`), as `wrangler.jsonc` declares them: its `World`
 * Durable Object, a service binding to each app's Worker, and later the fake browser's built files.
 */
import type { World } from './world.ts';

export interface Env {
  /** One `World` per world id. */
  readonly WORLD: DurableObjectNamespace<World>;
  /** The apps' Workers (private: reached only through these bindings). */
  readonly POPILOT: Fetcher;
  readonly JALON: Fetcher;
  readonly SUPPORT: Fetcher;
  readonly INBOX: Fetcher;
  readonly FEEDBACK: Fetcher;
  readonly BACKOFFICE: Fetcher;
  readonly ANALYTICS: Fetcher;
  /** New worlds per address and minute (the `ratelimits` block of `wrangler.jsonc`). */
  readonly WORLD_LIMIT?: RateLimit;
  /** « Réinitialiser », 10 a minute per address (each new generation seeds the apps again). */
  readonly RESET_LIMIT?: RateLimit;
  /**
   * The fake browser's front-end, built by `@popilot/shell` (Vite, `build:gateway`) into
   * `apps/shell/dist` (the `assets` block of `wrangler.jsonc`, since 23/11/2026). Without it (a
   * configuration without that block), the Worker serves its minimal page.
   */
  readonly ASSETS?: Fetcher;
}
