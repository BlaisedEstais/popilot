/**
 * What the shell keeps about one world, in its `World` Durable Object (one per world id): when it
 * was made, when it was last seen, and its generation, which « Réinitialiser » raises. Plain logic
 * over SQL, so that the tests run it on Node's SQLite (`apps/shell/worker/test/`).
 */
import { migrate, type Sql } from '@popilot/platform/sql';

/** The world, as the gateway and the fake browser see it. */
export interface WorldInfo {
  readonly world: string;
  readonly generation: number;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly resets: number;
}

/** Each step applied once, in order; a change is a new step at the end (never an edit). */
export const WORLD_MIGRATIONS: readonly string[] = [
  `CREATE TABLE world (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     world TEXT NOT NULL,
     generation INTEGER NOT NULL,
     created_at TEXT NOT NULL,
     last_seen_at TEXT NOT NULL,
     resets INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE resets (generation INTEGER PRIMARY KEY, at TEXT NOT NULL);`,
  // 23/11/2026, portage: the token of the world's MCP (its SHA-256 only), one at a time.
  `CREATE TABLE mcp_token (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     hash TEXT NOT NULL,
     created_at TEXT NOT NULL,
     last_used_at TEXT
   );`,
];

/**
 * « Réinitialiser », at most `max` times per `windowMs` and world (seconde revue jury du 25/11,
 * 🔥 13 b). Each reset makes every app seed a new generation, a few hundred rows written: a script
 * looping resets would use up the plan's writes for everyone. The `RESET_LIMIT` binding of the
 * gateway filters first, per address, but it is approximate (counted per Cloudflare location: 13
 * calls in a row all passed on 25/11); this count is exact, kept in the world's own object.
 */
export const RESET_LIMIT = { max: 10, windowMs: 60_000 } as const;

/** What the visitor reads past the limit (the 429 of `POST /_world/reset`). */
export function resetLimitMessage(retryAfterSec: number): string {
  return `Trop de réinitialisations : ${RESET_LIMIT.max} par minute au plus pour une même démo. Réessayez dans ${retryAfterSec} s.`;
}

/** A visit within this time of the last one is not written again (rows written are counted). */
export const SEEN_GRANULARITY_MS = 60 * 60 * 1000;

interface Row extends Record<string, string | number> {
  world: string;
  generation: number;
  created_at: string;
  last_seen_at: string;
  resets: number;
}

function toInfo(row: Row): WorldInfo {
  return {
    world: row.world,
    generation: row.generation,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    resets: row.resets,
  };
}

/** One world's registry. */
export class WorldRegistry {
  private readonly sql: Sql;
  private readonly now: () => Date;

  constructor(sql: Sql, now: () => Date = () => new Date()) {
    this.sql = sql;
    this.now = now;
    migrate(sql, WORLD_MIGRATIONS);
  }

  /** The world, or null when it was never made (or was forgotten). */
  info(): WorldInfo | null {
    const row = this.sql.exec<Row>('SELECT * FROM world WHERE id = 1').toArray()[0];
    return row === undefined ? null : toInfo(row);
  }

  /** Makes the world at its first generation; returns it as it is when it already exists. */
  create(world: string): WorldInfo {
    const at = this.now().toISOString();
    this.sql.exec(
      `INSERT INTO world (id, world, generation, created_at, last_seen_at, resets)
       VALUES (1, ?, 1, ?, ?, 0) ON CONFLICT (id) DO NOTHING`,
      world,
      at,
      at,
    );
    return this.info() as WorldInfo;
  }

  /** Notes a visit (written at most once an hour); null when the world does not exist. */
  touch(): WorldInfo | null {
    const info = this.info();
    if (info === null) return null;
    const now = this.now();
    if (now.getTime() - Date.parse(info.lastSeenAt) < SEEN_GRANULARITY_MS) return info;
    this.sql.exec('UPDATE world SET last_seen_at = ? WHERE id = 1', now.toISOString());
    return { ...info, lastSeenAt: now.toISOString() };
  }

  /**
   * « Réinitialiser » : the next generation. Every app's object for this world is named after the
   * generation, so each app starts again from the fixed state « avant » at its next request.
   */
  reset(): WorldInfo {
    const info = this.info();
    if (info === null) throw new Error('No world to reset.');
    const at = this.now().toISOString();
    const generation = info.generation + 1;
    this.sql.exec(
      'UPDATE world SET generation = ?, resets = resets + 1, last_seen_at = ? WHERE id = 1',
      generation,
      at,
    );
    this.sql.exec('INSERT INTO resets (generation, at) VALUES (?, ?)', generation, at);
    return this.info() as WorldInfo;
  }

  /**
   * How long before the next reset is allowed, in milliseconds (0: now). A sliding window over the
   * history of the resets (the `resets` table, one row per generation): with `max` of them in the
   * last `windowMs`, the wait is until the oldest of those leaves the window.
   */
  resetWait(limit: { max: number; windowMs: number } = RESET_LIMIT): number {
    const now = this.now().getTime();
    const recent = this.sql
      .exec<{ at: string }>(
        'SELECT at FROM resets WHERE at > ? ORDER BY at DESC LIMIT ?',
        new Date(now - limit.windowMs).toISOString(),
        limit.max,
      )
      .toArray();
    const oldest = recent.at(-1);
    if (recent.length < limit.max || oldest === undefined) return 0;
    return Math.max(1, Date.parse(oldest.at) + limit.windowMs - now);
  }

  /** Whether the world has gone unseen for that long (its data may then be forgotten). */
  isStale(ttlMs: number): boolean {
    const info = this.info();
    return info !== null && this.now().getTime() - Date.parse(info.lastSeenAt) >= ttlMs;
  }

  /** Keeps the SHA-256 of the world's new MCP token (the previous one stops working). */
  setMcpToken(hash: string): { createdAt: string } {
    const at = this.now().toISOString();
    this.sql.exec(
      `INSERT INTO mcp_token (id, hash, created_at, last_used_at) VALUES (1, ?, ?, NULL)
       ON CONFLICT (id) DO UPDATE SET hash = excluded.hash, created_at = excluded.created_at, last_used_at = NULL`,
      hash,
      at,
    );
    return { createdAt: at };
  }

  /** Whether a token's SHA-256 is the world's (its use noted at most once an hour). */
  checkMcpToken(hash: string): boolean {
    const row = this.sql
      .exec<{ hash: string; last_used_at: string | null }>(
        'SELECT hash, last_used_at FROM mcp_token WHERE id = 1',
      )
      .toArray()[0];
    if (row === undefined || row.hash.length !== hash.length) return false;
    let diff = 0;
    for (let i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ row.hash.charCodeAt(i);
    if (diff !== 0) return false;
    const now = this.now();
    if (
      row.last_used_at === null ||
      now.getTime() - Date.parse(row.last_used_at) >= SEEN_GRANULARITY_MS
    )
      this.sql.exec('UPDATE mcp_token SET last_used_at = ? WHERE id = 1', now.toISOString());
    return true;
  }

  /** The world's MCP token: when made, when last used (never the token), or null. */
  mcpTokenInfo(): { createdAt: string; lastUsedAt: string | null } | null {
    const row = this.sql
      .exec<{ created_at: string; last_used_at: string | null }>(
        'SELECT created_at, last_used_at FROM mcp_token WHERE id = 1',
      )
      .toArray()[0];
    return row === undefined ? null : { createdAt: row.created_at, lastUsedAt: row.last_used_at };
  }

  /** Revokes the world's MCP token. */
  revokeMcpToken(): void {
    this.sql.exec('DELETE FROM mcp_token WHERE id = 1');
  }
}
