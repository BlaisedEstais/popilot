/**
 * A world: the state of the demo for one visitor (docs/v2/architecture.md § « Un monde par
 * visiteur »). Its id is a random bearer value (130 bits): who holds it reads and writes that world,
 * nobody can guess one. The gateway keeps it in a cookie, checks it against the shell's `World`
 * Durable Object, and passes it to the apps, with the world's generation, in two headers that only
 * the gateway can set (the apps have no public address). « Réinitialiser » raises the generation:
 * every app's Durable Object for that world is named after both, so the next request of each app
 * opens a fresh one, seeded from the fixed state « avant ».
 * Pure: runs in Workers, in Node (tests) and in the browser.
 */

/** Cookie of the world id (HttpOnly: the pages never read it). */
export const WORLD_COOKIE = 'popilot_world';
/** How long a world is kept without a visit (cookie and Durable Objects), in days. */
export const WORLD_TTL_DAYS = 30;

/** Header the gateway sets for the apps: the world id. */
export const WORLD_HEADER = 'x-popilot-world';
/** Header the gateway sets for the apps: the world's generation (1, then +1 at each reset). */
export const GENERATION_HEADER = 'x-popilot-generation';
/** Header the gateway sets for the apps: the path where the app is mounted (`/jalon/`). */
export const MOUNT_HEADER = 'x-popilot-mount';
/** Prefix of every header only the gateway may set: removed from what a browser sends. */
export const INTERNAL_HEADER_PREFIX = 'x-popilot-';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
const ID_PATTERN = /^w[a-z2-7]{26}$/;

/** A new world id: `w` and 26 characters of base32 (130 random bits, from 17 random bytes). */
export function newWorldId(random: (bytes: Uint8Array) => Uint8Array = defaultRandom): string {
  const bytes = random(new Uint8Array(17));
  let out = 'w';
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5 && out.length < 27) {
      out += ALPHABET[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
  }
  return out;
}

function defaultRandom(bytes: Uint8Array): Uint8Array {
  return crypto.getRandomValues(bytes);
}

/** Whether a value has the shape of a world id (it may still be unknown). */
export function isWorldId(value: string | null | undefined): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

/** What an app learns about the world of a request. */
export interface WorldRef {
  readonly world: string;
  readonly generation: number;
}

/**
 * The name of an app's Durable Object for a world at a generation. Each app derives the id of its
 * own object from it (`env.DB.idFromName(worldObjectName(ref))`): a reset (a new generation) gives
 * every app a fresh object at once, with nothing to delete first.
 */
export function worldObjectName(ref: WorldRef): string {
  return `${ref.world}:${ref.generation}`;
}

/** The world of a request, from the gateway's headers (null when they are missing or malformed). */
export function readWorldHeaders(headers: Headers): WorldRef | null {
  const world = headers.get(WORLD_HEADER);
  const generation = Number(headers.get(GENERATION_HEADER));
  if (!isWorldId(world) || !Number.isSafeInteger(generation) || generation < 1) return null;
  return { world, generation };
}

/** A short form of a world id for screens (`w4k2…x7q`): enough to tell two worlds apart. */
export function shortWorldId(world: string): string {
  return world.length > 8 ? `${world.slice(0, 4)}…${world.slice(-3)}` : world;
}

/** Prefix of a token of the world's MCP (for the Claude Code of the PO: `pp_<world>_<secret>`). */
export const MCP_TOKEN_PREFIX = 'pp_';
const MCP_SECRET = /^[A-Za-z0-9_-]{43}$/;

/**
 * The world and secret of an MCP token in an `Authorization` header (`Bearer pp_<world>_<secret>`,
 * docs/v2/architecture.md § 12), or null when the header is missing or malformed. The gateway
 * then checks the secret against the world's `World` object, which keeps only its SHA-256.
 */
export function parseMcpToken(
  authorization: string | null,
): { world: string; secret: string } | null {
  const match = /^Bearer\s+pp_(w[a-z2-7]{26})_([A-Za-z0-9_-]+)$/.exec(authorization?.trim() ?? '');
  const world = match?.[1];
  const secret = match?.[2];
  if (!isWorldId(world) || secret === undefined || !MCP_SECRET.test(secret)) return null;
  return { world, secret };
}

/** Whether an app's path is its MCP (`/mcp`, `/mcp/…`, with or without a query). */
export function isMcpPath(path: string): boolean {
  return /^\/mcp(?:[/?]|$)/.test(path);
}
