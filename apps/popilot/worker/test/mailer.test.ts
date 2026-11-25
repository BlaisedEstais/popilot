import { type CostAlert, capReachedAlert, DEFAULT_CAPS } from '@popilot/platform/costs';
import { describe, expect, it } from 'vitest';
import { alertMime, encodeHeader, gmailMailer, mailerFromEnv } from '../src/mailer.ts';

const alert: CostAlert = capReachedAlert(
  { day: '2026-11-23', week: '2026-W48', dayUsd: 19.9, weekUsd: 30 },
  'day_cap',
  DEFAULT_CAPS,
);

const decodeWords = (header: string) =>
  header
    .split('\r\n ')
    .map((w) => Buffer.from(/^=\?UTF-8\?B\?(.*)\?=$/.exec(w)?.[1] ?? '', 'base64').toString('utf8'))
    .join('');

describe('the sender of the guard’s mails', () => {
  it('is none until MAIL=gmail has its four secrets', () => {
    expect(mailerFromEnv({})).toBeNull();
    expect(mailerFromEnv({ MAIL: 'none' })).toBeNull();
    expect(mailerFromEnv({ MAIL: 'gmail' })).toBeNull();
    const secrets = {
      ALERT_MAIL_TO: 'po@example.org',
      GMAIL_CLIENT_ID: 'id',
      GMAIL_CLIENT_SECRET: 'secret',
      GMAIL_REFRESH_TOKEN: 'refresh',
    };
    expect(
      mailerFromEnv({ MAIL: 'gmail', ...secrets, ALERT_MAIL_TO: 'pas une adresse' }),
    ).toBeNull();
    expect(mailerFromEnv({ MAIL: 'gmail', ...secrets })?.name).toBe('gmail');
  });

  it('encodes a French subject in words of at most 75 characters', () => {
    const header = encodeHeader(alert.subject);
    for (const word of header.split('\r\n ')) expect(word.length).toBeLessThanOrEqual(75);
    expect(decodeWords(header)).toBe(alert.subject);
    expect(decodeWords(encodeHeader(''))).toBe('');
  });

  it('writes a mail with a plain and an HTML part', () => {
    const mime = alertMime(alert, 'po@example.org', 'b1');
    expect(mime).toContain('To: po@example.org');
    expect(mime).toContain('Content-Type: multipart/alternative; boundary="b1"');
    const parts = mime.split('--b1').slice(1, 3);
    const decode = (part: string) =>
      Buffer.from(part.split('\r\n\r\n')[1]?.replaceAll('\r\n', '') ?? '', 'base64').toString(
        'utf8',
      );
    expect(decode(parts[0] ?? '')).toBe(alert.body);
    expect(decode(parts[1] ?? '')).toContain('<p style="margin:0 0 14px">Un appel au modèle');
    for (const line of mime.split('\r\n')) expect(line.length).toBeLessThanOrEqual(998);
  });

  it('asks Google for a token, keeps it, and sends through Gmail’s API', async () => {
    const calls: { url: string; body: string }[] = [];
    const fetcher = async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      if (url.includes('oauth2')) return Response.json({ access_token: 'a1', expires_in: 3600 });
      return new Response('{}', { status: 200 });
    };
    const mailer = gmailMailer(
      { clientId: 'id', clientSecret: 's', refreshToken: `r-${Math.random()}` },
      'po@example.org',
      fetcher,
    );
    await mailer.send(alert);
    await mailer.send(alert);
    expect(calls.map((c) => new URL(c.url).hostname)).toEqual([
      'oauth2.googleapis.com',
      'gmail.googleapis.com',
      'gmail.googleapis.com',
    ]);
    const raw = (JSON.parse(calls[1]?.body ?? '{}') as { raw: string }).raw;
    expect(Buffer.from(raw, 'base64url').toString('utf8')).toContain('To: po@example.org');
  });

  it('asks for a fresh token once when Gmail refuses one, then gives up with a short code', async () => {
    let tokenCalls = 0;
    const fetcher = async (url: string) => {
      if (url.includes('oauth2')) {
        tokenCalls++;
        return Response.json({ access_token: `a${tokenCalls}` });
      }
      return new Response('', { status: 401 });
    };
    const mailer = gmailMailer(
      { clientId: 'id', clientSecret: 's', refreshToken: `r-${Math.random()}` },
      'po@example.org',
      fetcher,
    );
    await expect(mailer.send(alert)).rejects.toThrow('gmail-401');
    expect(tokenCalls).toBe(2);
  });
});
