/**
 * The bindings of Jalon's Worker, as `wrangler.jsonc` declares them: its Durable Object (one per
 * world and generation) and its front's built files.
 */
import type { JalonWorld } from './jalon-world.ts';

export interface Env {
  /** One `JalonWorld` per world and generation (`worldObjectName`). */
  readonly JALON_WORLD: DurableObjectNamespace<JalonWorld>;
  /** The front (`apps/jalon/dist`), built by Vite. */
  readonly ASSETS?: Fetcher;
}
