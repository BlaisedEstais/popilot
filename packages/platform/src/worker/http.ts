/**
 * Responses of the Workers: JSON, errors in French, HTML pages with their security headers.
 * Every page of the demo is framed by the fake browser at the same address, so `frame-ancestors`
 * allows the site itself and nothing else. Inline scripts and styles carry a nonce made per
 * response; nothing comes from another origin.
 */

/** A random nonce for one response's inline scripts and styles. */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/=+$/, '');
}

/**
 * The security headers of every answer (pages, JSON, errors). `origin`, when given, is allowed for
 * WebSockets too (`wss://` of the same host: older browsers do not count it in 'self').
 */
export function securityHeaders(nonce?: string, origin?: string): Record<string, string> {
  const inline = nonce === undefined ? '' : ` 'nonce-${nonce}'`;
  const socket = origin === undefined ? '' : ` ${origin.replace(/^http/, 'ws')}`;
  return {
    'content-security-policy': [
      "default-src 'self'",
      `script-src 'self'${inline}`,
      `style-src 'self'${inline}`,
      "img-src 'self' data:",
      "font-src 'self'",
      `connect-src 'self'${socket}`,
      "frame-src 'self'",
      "frame-ancestors 'self'",
      "base-uri 'none'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; '),
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'cross-origin-opener-policy': 'same-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'strict-transport-security': 'max-age=31536000',
    'x-robots-tag': 'noindex, nofollow',
  };
}

/** A JSON answer. */
export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  for (const [k, v] of Object.entries(securityHeaders())) if (!headers.has(k)) headers.set(k, v);
  return new Response(JSON.stringify(data), { ...init, headers });
}

/** An error in French, as JSON: `{ error: { code, message } }`. */
export function problem(status: number, code: string, message: string): Response {
  return json({ error: { code, message } }, { status });
}

/** An HTML page (no cache: it may show the visitor's world). */
export function html(
  body: string,
  nonce: string,
  init: ResponseInit = {},
  origin?: string,
): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-store');
  for (const [k, v] of Object.entries(securityHeaders(nonce, origin))) headers.set(k, v);
  return new Response(body, { ...init, headers });
}

/** Escapes text for HTML. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Whether a state-changing request comes from a page of this site (a check against cross-site forms). */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return request.headers.get('sec-fetch-site') === 'same-origin';
  return origin === new URL(request.url).origin;
}
