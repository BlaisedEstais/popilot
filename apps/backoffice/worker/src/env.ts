/**
 * The bindings of the back-office's Worker, as `wrangler.jsonc` declares them: its Durable Object
 * (the notes added in a world, its change feed and its live channel) and its front's built files.
 */
import type { BackofficeWorld } from './backoffice-world.ts';

export interface Env {
  readonly BACKOFFICE_WORLD: DurableObjectNamespace<BackofficeWorld>;
  readonly ASSETS?: Fetcher;
}
