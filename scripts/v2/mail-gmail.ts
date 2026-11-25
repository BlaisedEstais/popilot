/**
 * Plugs the cost guard's mail sender (docs/v2/architecture.md § « Le mail d'alerte »): the owner
 * runs it once and clicks « Autoriser » on Google's page. It asks Gmail for the `gmail.send` scope
 * only (the Worker may send, never read), with an installed-app OAuth client (a published
 * « Desktop » client, whose refresh tokens do not expire after 7 days; its JSON file is
 * `GOOGLE_OAUTH_CLIENT_FILE`, by default the one the Google Workspace MCP server keeps in the home
 * folder), sends one test mail to the address to prove the token works, then puts the four secrets
 * on `popilot-agent` through a file only its owner reads, deleted right after. Nothing is printed
 * nor written to the repository; the address itself is never in the repository either.
 *
 *   node scripts/v2/mail-gmail.ts <adresse>     (the address the alerts go to, the one consenting)
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CONFIG = path.join('apps', 'popilot', 'worker', 'wrangler.jsonc');
const CLIENT_FILE =
  process.env.GOOGLE_OAUTH_CLIENT_FILE?.trim() ||
  path.join(homedir(), '.google_workspace_mcp', 'client_secret.json');
const SCOPE = 'https://www.googleapis.com/auth/gmail.send';

const b64url = (buf: Buffer) => buf.toString('base64url');

function putSecrets(secrets: Record<string, string>): void {
  const dir = mkdtempSync(path.join(tmpdir(), 'v2-socle-secrets-'));
  const file = path.join(dir, 'secrets.json');
  try {
    writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
    const r = spawnSync('pnpm', ['exec', 'wrangler', 'secret', 'bulk', file, '-c', CONFIG], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    });
    if (r.status !== 0)
      throw new Error(`wrangler secret bulk failed (exit ${r.status ?? r.signal}).`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The loopback flow of an installed app (RFC 8252, with PKCE): consent in the browser, code on 127.0.0.1. */
async function consent(address: string, client: { client_id: string; client_secret: string }) {
  const verifier = b64url(randomBytes(48));
  const state = b64url(randomBytes(16));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  const code = await new Promise<{ code: string; redirect: string }>((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname !== '/') return void res.writeHead(404).end();
      const got = url.searchParams.get('code');
      const ok = url.searchParams.get('state') === state && got !== null;
      res
        .writeHead(ok ? 200 : 400, { 'content-type': 'text/plain; charset=utf-8' })
        .end(
          ok
            ? 'C’est bon : tu peux fermer cet onglet.'
            : 'Refusé ou incomplet : rien n’a été gardé.',
        );
      const port = (server.address() as { port: number }).port;
      server.close();
      if (ok) resolve({ code: got, redirect: `http://127.0.0.1:${port}` });
      else reject(new Error(`Consent not given (${url.searchParams.get('error') ?? 'no code'}).`));
    });
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as { port: number }).port;
      const page = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      const params: Record<string, string> = {
        client_id: client.client_id,
        redirect_uri: `http://127.0.0.1:${port}`,
        response_type: 'code',
        scope: SCOPE,
        access_type: 'offline',
        prompt: 'consent',
        login_hint: address,
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
      };
      for (const [k, v] of Object.entries(params)) page.searchParams.set(k, v);
      console.log(
        `The consent page opens in the browser (Gmail: send only). If it does not, open:\n${page.href}\n`,
      );
      spawnSync('open', [page.href]);
    });
    setTimeout(() => reject(new Error('No answer within 10 minutes.')), 600_000).unref();
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: code.code,
      client_id: client.client_id,
      client_secret: client.client_secret,
      redirect_uri: code.redirect,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }).toString(),
  });
  const token = (await res.json()) as {
    refresh_token?: string;
    access_token?: string;
    scope?: string;
    error?: string;
  };
  if (!res.ok || !token.refresh_token || !token.access_token)
    throw new Error(`Google gave no refresh token (${token.error ?? res.status}).`);
  if (token.scope !== SCOPE)
    throw new Error(`Unexpected scopes granted (${token.scope}): nothing kept.`);
  return { refreshToken: token.refresh_token, accessToken: token.access_token };
}

/** One test mail, said so in its subject, to prove the token before the Worker relies on it. */
async function testMail(address: string, accessToken: string): Promise<void> {
  const subject =
    '[Cloudflare · POpilot] Mail de test : l’expéditeur des alertes de coût est branché';
  const body = [
    'Ceci est un mail de test, envoyé une fois par scripts/v2/mail-gmail.ts (dépôt popilot).',
    'Le Worker popilot-agent enverra désormais les alertes de la garde des coûts à cette adresse : à 60 % du plafond du jour (20 $) ou de la semaine (50 $), et quand un plafond fait passer la démo en rejeu.',
    'À faire : rien.',
  ].join('\n\n');
  const mime = [
    `To: ${address}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(
      body
        .split('\n\n')
        .map((p) => `<p>${p}</p>`)
        .join(''),
    ).toString('base64'),
  ].join('\r\n');
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ raw: Buffer.from(mime).toString('base64url') }),
  });
  if (!res.ok) throw new Error(`The test mail was refused (Gmail ${res.status}): nothing kept.`);
}

const address = process.argv[2] ?? '';
try {
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address))
    throw new Error('Usage: node scripts/v2/mail-gmail.ts <adresse>');
  const client = (
    JSON.parse(readFileSync(CLIENT_FILE, 'utf8')) as {
      installed: { client_id: string; client_secret: string };
    }
  ).installed;
  const token = await consent(address, client);
  await testMail(address, token.accessToken);
  putSecrets({
    GMAIL_CLIENT_ID: client.client_id,
    GMAIL_CLIENT_SECRET: client.client_secret,
    GMAIL_REFRESH_TOKEN: token.refreshToken,
    ALERT_MAIL_TO: address,
  });
  console.log(
    `Done: a test mail went to ${address}, and popilot-agent now sends the cost guard's alerts there (MAIL=gmail).`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
