/**
 * The access code (docs/v2/architecture.md § 13): the visit and the replay are open to anyone;
 * real model calls (the « hybride » mode: replayed when recorded, else asked to the model) need
 * the code Blaise gives to Thiga. `POST /popilot/api/access` checks it against its SHA-256
 * (secret `ACCESS_CODES_SHA256`, several separated by commas, never the code itself) and gives a
 * cookie signed by HMAC (secret `ACCESS_COOKIE_SECRET`), valid 12 hours, for POpilot's path only.
 * Ten tries a minute per address (binding `ACCESS_LIMIT`). Web Crypto only: pure, tested in Node.
 */

/** Name of the cookie. */
export const ACCESS_COOKIE = 'popilot_access';
/** How long a granted access lasts. */
export const ACCESS_TTL_MS = 12 * 60 * 60 * 1000;

const encoder = new TextEncoder();

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A code as typed: lower case, accents and spaces folded, words joined by « - ». */
export function normalizeCode(code: string): string {
  return code
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join('-');
}

/** SHA-256 of a normalized code, in hex (what the secret holds). */
export async function codeHash(code: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(normalizeCode(code))));
}

/** Compares two strings in a time that does not depend on where they differ. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Whether a code is one of the codes whose hashes the secret holds. */
export async function isValidCode(code: string, hashes: string | undefined): Promise<boolean> {
  if (!hashes || code.length === 0 || code.length > 100) return false;
  const hash = await codeHash(code);
  let ok = false;
  for (const known of hashes.split(',').map((h) => h.trim().toLowerCase()))
    if (known.length === 64 && sameText(known, hash)) ok = true;
  return ok;
}

function hmacKey(secret: string) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

/** The cookie's value: `v1.<expiry in ms>.<HMAC of « v1.<expiry> »>`. */
export async function signAccess(secret: string, expiresAt: number): Promise<string> {
  const payload = `v1.${expiresAt}`;
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${hex(mac)}`;
}

/** The expiry of a valid cookie value, or null (unsigned, forged, expired, or no secret). */
export async function verifyAccess(
  secret: string | undefined,
  value: string | null,
  now: number,
): Promise<number | null> {
  if (!secret || !value) return null;
  const match = /^v1\.(\d{10,16})\.([0-9a-f]{64})$/.exec(value);
  if (!match) return null;
  const expiresAt = Number(match[1]);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return null;
  const expected = await signAccess(secret, expiresAt);
  return sameText(expected, value) ? expiresAt : null;
}

/** The `Set-Cookie` of a granted access (or of its removal, `expiresAt` null). */
export function accessCookie(value: string | null, expiresAt: number | null, now: number): string {
  const maxAge = expiresAt === null ? 0 : Math.max(0, Math.floor((expiresAt - now) / 1000));
  return `${ACCESS_COOKIE}=${value ?? ''}; Path=/popilot/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}
