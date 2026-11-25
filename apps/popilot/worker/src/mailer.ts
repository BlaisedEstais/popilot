/**
 * Who sends the cost guard's mails (docs/v2/architecture.md § « Le mail d'alerte »). `MAIL`:
 *
 * - `gmail` (no domain needed, the foundation's choice): Gmail's API as the owner's address, with a
 *   refresh token whose only scope is `gmail.send` (it can send, never read). It needs four
 *   secrets on `popilot-agent`: `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` and
 *   `ALERT_MAIL_TO`, put by `node scripts/v2/mail-gmail.ts <adresse>` (the owner's consent, once).
 *   Until they are there, no sender: the mails wait in the outbox.
 * - `none`: nothing is sent; the mails wait in the guard's outbox (shown in POpilot's « Coûts »).
 * - `cloudflare` (once a domain is on the account): the `send_email` binding, free to a verified
 *   destination address on every plan. Not built: the account has no domain (checked 23/11/2026).
 *
 * A sender's refusal throws with a short code (`gmail-401`), never an address nor a mail.
 */
import type { CostAlert } from '@popilot/platform/costs';

/** A sender of the guard's mails. */
export interface Mailer {
  readonly name: string;
  send(alert: CostAlert): Promise<void>;
}

/** What the sender reads from the Worker's environment (variables and secrets). */
export interface MailEnv {
  readonly MAIL?: string;
  readonly ALERT_MAIL_TO?: string;
  readonly GMAIL_CLIENT_ID?: string;
  readonly GMAIL_CLIENT_SECRET?: string;
  readonly GMAIL_REFRESH_TOKEN?: string;
}

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

const ADDRESS = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

/** The sender the Worker's variables ask for, or null (the mails then wait in the outbox). */
export function mailerFromEnv(env: MailEnv, fetcher?: Fetch): Mailer | null {
  const kind = (env.MAIL ?? 'none').trim().toLowerCase();
  if (kind !== 'gmail') return null;
  const to = (env.ALERT_MAIL_TO ?? '').trim();
  const creds = {
    clientId: (env.GMAIL_CLIENT_ID ?? '').trim(),
    clientSecret: (env.GMAIL_CLIENT_SECRET ?? '').trim(),
    refreshToken: (env.GMAIL_REFRESH_TOKEN ?? '').trim(),
  };
  if (!ADDRESS.test(to) || !creds.clientId || !creds.clientSecret || !creds.refreshToken)
    return null;
  return gmailMailer(creds, to, fetcher);
}

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

const utf8 = (text: string) => new TextEncoder().encode(text);

/** A header value in RFC 2047 encoded words of at most 45 bytes each (75 characters a word). */
export function encodeHeader(text: string): string {
  const words: string[] = [];
  let chunk = '';
  for (const char of text) {
    if (utf8(chunk + char).length > 45) {
      words.push(chunk);
      chunk = '';
    }
    chunk += char;
  }
  if (chunk !== '' || words.length === 0) words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${base64(utf8(w))}?=`).join('\r\n ');
}

const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * The mail as RFC 5322 text: the subject encoded, a plain part and an HTML part (Gmail cuts the
 * lines of a plain-text-only mail at about 76 characters: Blaise's rule asks for HTML), each in
 * base64 lines of 76.
 */
export function alertMime(alert: CostAlert, to: string, boundary: string): string {
  const paragraphs = alert.body.trim().split(/\n{2,}/);
  const htmlBody = `<!doctype html><html><body style="margin:0;padding:24px;font:15px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;color:#1b1f24">${paragraphs
    .map((p) => `<p style="margin:0 0 14px">${escapeHtml(p).replaceAll('\n', '<br>')}</p>`)
    .join('')}</body></html>`;
  const part = (type: string, body: string) =>
    [
      `--${boundary}`,
      `Content-Type: ${type}; charset=UTF-8`,
      'Content-Transfer-Encoding: base64',
      '',
      base64(utf8(body)).replace(/.{76}/g, '$&\r\n'),
    ].join('\r\n');
  return [
    `From: ${encodeHeader('POpilot, garde des coûts')} <${to}>`,
    `To: ${to}`,
    `Subject: ${encodeHeader(alert.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    part('text/plain', alert.body),
    part('text/html', htmlBody),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

/** Access tokens, by refresh token, kept in this isolate until a little before their end. */
const tokens = new Map<string, { value: string; until: number }>();

/**
 * Gmail's API as the refresh token's address: an access token asked of Google's token endpoint
 * (kept while it lasts), then one `messages.send` per mail; a refused token is asked again once.
 */
export function gmailMailer(
  creds: { clientId: string; clientSecret: string; refreshToken: string },
  to: string,
  fetcher: Fetch = (input, init) => fetch(input, init),
  now: () => number = () => Date.now(),
): Mailer {
  async function access(fresh: boolean): Promise<string> {
    const kept = tokens.get(creds.refreshToken);
    if (!fresh && kept !== undefined && kept.until > now()) return kept.value;
    const res = await fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        refresh_token: creds.refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
    });
    if (!res.ok) throw new Error(`gmail-token-${res.status}`);
    const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== 'string') throw new Error('gmail-token');
    const seconds = typeof body.expires_in === 'number' ? body.expires_in : 3600;
    tokens.set(creds.refreshToken, {
      value: body.access_token,
      until: now() + Math.max(60, seconds - 300) * 1000,
    });
    return body.access_token;
  }
  return {
    name: 'gmail',
    async send(alert) {
      const raw = base64(utf8(alertMime(alert, to, `popilot-${now().toString(36)}`)))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '');
      for (const fresh of [false, true]) {
        const res = await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${await access(fresh)}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ raw }),
        });
        if (res.ok) return;
        if (res.status !== 401 || fresh) throw new Error(`gmail-${res.status}`);
      }
    },
  };
}
