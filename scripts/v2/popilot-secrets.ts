/**
 * The secrets of POpilot's Worker (`popilot-agent`), never shown, never in the repository
 * (docs/v2/architecture.md § 13):
 *
 *   node scripts/v2/popilot-secrets.ts keys --remote     ANTHROPIC_API_KEY, OPENAI_API_KEY from .env
 *   node scripts/v2/popilot-secrets.ts access --remote   the access code's hash and the cookie's key
 *   node scripts/v2/popilot-secrets.ts access --new      a new access code (two words, four digits)
 *   … --local                                            the same into apps/popilot/worker/.dev.vars
 *
 * The access code lives in the owner's local secrets file, outside the repository, whose path is
 * given by `POPILOT_SECRET_FILE` (environment or `.env`, see scripts/v2/secrets-file.ts), section
 * « POpilot, code d'accès de la démo »: `--new` writes it there, the other commands read it from
 * there; the Worker only gets its SHA-256. Values go to wrangler on its standard input, never on a
 * command line nor in a log.
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { normalizeCode } from '../../apps/popilot/worker/src/access.ts';
import { findEnvFile } from '../../src/node/env.ts';
import { secretsFilePath } from './secrets-file.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CONFIG = path.join('apps', 'popilot', 'worker', 'wrangler.jsonc');
const DEV_VARS = path.join(ROOT, 'apps', 'popilot', 'worker', '.dev.vars');
const SECRETS_FILE = secretsFilePath(ROOT);
const SECTION = "## POpilot, code d'accès de la démo (23/11/2026)";

/** Words of the codes: short, French, easy to say over the phone, no accents. */
const WORDS = [
  'balise',
  'boussole',
  'cap',
  'carene',
  'chenal',
  'cordage',
  'escale',
  'etrave',
  'falaise',
  'goelette',
  'hublot',
  'jusant',
  'lagune',
  'maree',
  'mouillage',
  'phare',
  'ponton',
  'quille',
  'recif',
  'sillage',
  'sextant',
  'tribord',
  'vigie',
  'voilier',
];

const [command, ...flags] = process.argv.slice(2);
const local = flags.includes('--local');
const remote = flags.includes('--remote');

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Puts a secret on the Worker (value on wrangler's standard input). */
function putRemote(name: string, value: string): void {
  const result = spawnSync('pnpm', ['exec', 'wrangler', 'secret', 'put', name, '-c', CONFIG], {
    cwd: ROOT,
    input: value,
    stdio: ['pipe', 'ignore', 'inherit'],
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  if (result.status !== 0) fail(`wrangler secret put ${name} : échec (${result.status}).`);
  console.log(`✓ ${name} posé sur popilot-agent`);
}

/** Puts a variable in `.dev.vars` (local `wrangler dev`), replacing its old value. */
function putLocal(name: string, value: string): void {
  const lines = existsSync(DEV_VARS) ? readFileSync(DEV_VARS, 'utf8').split('\n') : [];
  const kept = lines.filter((l) => l.trim() !== '' && !l.startsWith(`${name}=`));
  kept.push(`${name}=${JSON.stringify(value)}`);
  writeFileSync(DEV_VARS, `${kept.join('\n')}\n`, { mode: 0o600 });
  chmodSync(DEV_VARS, 0o600);
  console.log(`✓ ${name} écrit dans apps/popilot/worker/.dev.vars`);
}

function put(name: string, value: string): void {
  if (remote) putRemote(name, value);
  if (local) putLocal(name, value);
}

/** The variables of `.env` (the main checkout's from a worktree). */
function dotEnv(): Record<string, string> {
  const file = findEnvFile(ROOT);
  if (!file) fail('Fichier .env introuvable.');
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match?.[1] && match[2]) out[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

/** The access code kept in the secrets file, or null. */
function keptCode(): string | null {
  if (!SECRETS_FILE || !existsSync(SECRETS_FILE)) return null;
  const text = readFileSync(SECRETS_FILE, 'utf8');
  const at = text.indexOf(SECTION);
  if (at < 0) return null;
  const match = /POPILOT_ACCESS_CODE=([a-z0-9-]+)/.exec(text.slice(at));
  return match?.[1] ?? null;
}

function newCode(): string {
  const a = WORDS[randomInt(WORDS.length)] as string;
  let b = WORDS[randomInt(WORDS.length)] as string;
  while (b === a) b = WORDS[randomInt(WORDS.length)] as string;
  return `${a}-${b}-${String(randomInt(10_000)).padStart(4, '0')}`;
}

function keepCode(code: string): void {
  if (!SECRETS_FILE)
    fail('Fichier de secrets non configuré : POPILOT_SECRET_FILE (environnement ou .env).');
  if (!existsSync(SECRETS_FILE)) fail(`Fichier de secrets introuvable : ${SECRETS_FILE}`);
  const text = readFileSync(SECRETS_FILE, 'utf8');
  const block = `${SECTION}

\`\`\`
POPILOT_ACCESS_CODE=${code}
\`\`\`

- Le code que Blaise donne à Thiga pour la démo en ligne (https://popilot.pages.dev) : il ouvre les appels réels au modèle (mode hybride : réponse enregistrée si elle existe, sinon appel réel, dans les plafonds de la garde, 20 $ par jour et 50 $ par semaine). Sans lui, la démo rejoue.
- Le Worker \`popilot-agent\` n'en garde que l'empreinte (secret \`ACCESS_CODES_SHA256\`), plus la clé qui signe le cookie (\`ACCESS_COOKIE_SECRET\`).
- Le changer : \`node scripts/v2/popilot-secrets.ts access --new --remote\` dans le dépôt POpilot (écrit le nouveau code ici, pose son empreinte ; l'ancien ne marche plus).
`;
  const at = text.indexOf(SECTION);
  let next: string;
  if (at < 0) next = `${text.trimEnd()}\n\n${block}`;
  else {
    const end = text.indexOf('\n## ', at + SECTION.length);
    next = `${text.slice(0, at)}${block}${end < 0 ? '' : `\n${text.slice(end + 1)}`}`;
  }
  // The file has no history: a copy first, in its own folder (never anywhere else).
  const archives = path.join(path.dirname(SECRETS_FILE), 'archives');
  mkdirSync(archives, { recursive: true });
  copyFileSync(
    SECRETS_FILE,
    path.join(archives, `${path.basename(SECRETS_FILE)}.${Date.now()}.avant-popilot`),
  );
  writeFileSync(SECRETS_FILE, next.endsWith('\n') ? next : `${next}\n`);
  console.log(
    `✓ Code d'accès écrit dans ${SECRETS_FILE} (section « POpilot, code d'accès de la démo »).`,
  );
}

if (!local && !remote && !flags.includes('--new'))
  fail('Préciser --local (wrangler dev) et/ou --remote (Worker déployé).');

if (command === 'keys') {
  const env = dotEnv();
  for (const name of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY']) {
    const value = env[name];
    if (value) put(name, value);
    else console.log(`– ${name} absent de .env : non posé`);
  }
} else if (command === 'access') {
  let code = keptCode();
  if (flags.includes('--new') || code === null) {
    code = newCode();
    keepCode(code);
  }
  const hash = createHash('sha256').update(normalizeCode(code)).digest('hex');
  put('ACCESS_CODES_SHA256', hash);
  put('ACCESS_COOKIE_SECRET', randomBytes(32).toString('base64url'));
} else {
  fail('Commande : keys | access (voir l’en-tête du script).');
}
