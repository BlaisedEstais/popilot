/**
 * `World`, the first Durable Object of each world (one per world id, SQLite storage): the
 * registry of `world-registry.ts`, reached by the gateway through RPC. A world unseen for
 * `WORLD_TTL_DAYS` forgets itself (an alarm, pushed back at each written visit); the apps' own
 * objects for it expire the same way, each on its own.
 */

import { DurableObject } from 'cloudflare:workers';
import { MCP_TOKEN_PREFIX, WORLD_TTL_DAYS } from '@popilot/platform/world';
import type { Env } from './env.ts';
import { type WorldInfo, WorldRegistry } from './world-registry.ts';

const TTL_MS = WORLD_TTL_DAYS * 86_400_000;

export class World extends DurableObject<Env> {
  private registry: WorldRegistry;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // The constructor runs before any call: the migrations are applied first, synchronously.
    this.registry = new WorldRegistry(ctx.storage.sql);
  }

  /** The world, noted as seen; made first when `create` names its id and it does not exist. */
  async open(create: string | null): Promise<WorldInfo | null> {
    const before = this.registry.info();
    if (before === null) {
      if (create === null) return null;
      const made = this.registry.create(create);
      await this.pushTtl();
      return made;
    }
    const seen = this.registry.touch();
    if (seen !== null && seen.lastSeenAt !== before.lastSeenAt) await this.pushTtl();
    return seen;
  }

  /**
   * « Réinitialiser » : the next generation (null when the world does not exist), or, past
   * `RESET_LIMIT` (10 a minute), how many seconds to wait. The object runs one call at a time and
   * nothing awaits between the count and the reset: the count is exact.
   */
  async reset(): Promise<WorldInfo | { limited: true; retryAfterSec: number } | null> {
    if (this.registry.info() === null) return null;
    const wait = this.registry.resetWait();
    if (wait > 0) return { limited: true, retryAfterSec: Math.ceil(wait / 1000) };
    const info = this.registry.reset();
    await this.pushTtl();
    return info;
  }

  /** A new token for the world's MCP, shown once (only its SHA-256 is kept); null without world. */
  async newMcpToken(): Promise<{ token: string; createdAt: string } | null> {
    const info = this.registry.info();
    if (info === null) return null;
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    let text = '';
    for (const b of bytes) text += String.fromCharCode(b);
    const secret = btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    const { createdAt } = this.registry.setMcpToken(await sha256Hex(secret));
    return { token: `${MCP_TOKEN_PREFIX}${info.world}_${secret}`, createdAt };
  }

  /** The world when the secret is its MCP token's, else null. */
  async checkMcpToken(secret: string): Promise<WorldInfo | null> {
    if (this.registry.info() === null) return null;
    if (!this.registry.checkMcpToken(await sha256Hex(secret))) return null;
    return this.registry.touch();
  }

  /** When the world's MCP token was made and last used (never the token itself). */
  async mcpTokenInfo(): Promise<{ createdAt: string; lastUsedAt: string | null } | null> {
    return this.registry.mcpTokenInfo();
  }

  async revokeMcpToken(): Promise<void> {
    this.registry.revokeMcpToken();
  }

  override async alarm(): Promise<void> {
    if (this.registry.isStale(TTL_MS)) {
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      // The tables are gone with the rest: start again from an empty registry.
      this.registry = new WorldRegistry(this.ctx.storage.sql);
      return;
    }
    await this.pushTtl();
  }

  private async pushTtl(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + TTL_MS);
  }
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
