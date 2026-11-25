/**
 * The V2 copilot end to end, against a running gateway (`pnpm v2:dev`, or the deployed address), in
 * replay: in a new visitor's world, what the screen shows before the first question (the V2's
 * counts and tools), the suggested questions and each one replayed at 0 $ with the code's checks
 * passing; then the live test S1 (« Petit ») played at its own rhythm, and again: the question
 * about the test comes first, each suggested question replays on the world the test changed, and
 * the answer cites what the test added. No real model call, no access code.
 *
 *   node scripts/v2/smoke-copilote.ts [base URL, default http://localhost:8787] [--sans-test]
 */

const ARGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const BASE = (ARGS[0] ?? 'http://localhost:8787').replace(/\/$/, '');
const WITH_TEST = !process.argv.includes('--sans-test');
let failures = 0;

function check(ok: boolean, label: string, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

class Visitor {
  readonly cookies = new Map<string, string>();

  async get(p: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.cookies.size > 0)
      headers.set('cookie', [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await fetch(`${BASE}${p}`, { ...init, headers, redirect: 'manual' });
    for (const set of res.headers.getSetCookie()) {
      const [pair] = set.split(';');
      const eq = pair?.indexOf('=') ?? -1;
      if (!pair || eq < 0) continue;
      this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    return res;
  }

  async json<T>(
    p: string,
    init: RequestInit & { body?: string } = {},
  ): Promise<{ status: number; body: T }> {
    const headers = new Headers(init.headers);
    if (init.body !== undefined) headers.set('content-type', 'application/json');
    if (init.method && init.method !== 'GET') headers.set('origin', BASE);
    const res = await this.get(p, { ...init, headers });
    const text = await res.text();
    try {
      return { status: res.status, body: JSON.parse(text) as T };
    } catch {
      return { status: res.status, body: text as T };
    }
  }

  /** A question, as the screen asks it; the stream read to its end. */
  async ask(question: string): Promise<{ status: number; chunks: Array<Record<string, unknown>> }> {
    const res = await this.get('/popilot/api/copilot', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: BASE },
      body: JSON.stringify({
        messages: [
          {
            id: 'smoke',
            role: 'user',
            metadata: { page: { path: '/copilote', search: '' } },
            parts: [{ type: 'text', text: question }],
          },
        ],
      }),
    });
    const text = await res.text();
    const chunks = text
      .split('\n')
      .filter((l) => l.startsWith('data: ') && l !== 'data: [DONE]')
      .map((l) => JSON.parse(l.slice(6)) as Record<string, unknown>);
    return { status: res.status, chunks };
  }
}

interface Overview {
  tools: Array<{ name: string }>;
  modelLabel: string;
  data: {
    requests: number;
    groups: number;
    tickets: number;
    arrivals: number;
    accounts: number;
    review: number;
  };
  liveTest: { scenarioName: string; state: string } | null;
}
interface Questions {
  questions: Array<{ question: string }>;
  freeAsk: { open: boolean; message: string };
}

/** Every suggested question replays: a text, 0 $, no error, the checks passing. */
async function replaysAll(v: Visitor, state: string): Promise<string[]> {
  const q = await v.json<Questions>('/popilot/api/copilot/questions');
  const list = (q.body.questions ?? []).map((x) => x.question);
  check(
    list.length >= 4 && /code d’accès/.test(q.body.freeAsk?.message ?? ''),
    `${state} : ${list.length} questions suggérées, et le code d’accès pour les autres`,
    list.map((x) => x.slice(0, 40)).join(' | '),
  );
  const texts: string[] = [];
  for (const question of list) {
    const { status, chunks } = await v.ask(question);
    const text = chunks
      .filter((c) => c.type === 'text-delta')
      .map((c) => String(c.delta))
      .join('');
    const finish = chunks.find((c) => c.type === 'finish') as
      | { messageMetadata?: { ai?: { replayed: boolean; costUsd: number } } }
      | undefined;
    const checks = chunks.find((c) => c.type === 'data-checks') as
      | { data: { ok: boolean; citations: unknown[] } }
      | undefined;
    const tools = chunks
      .filter((c) => c.type === 'tool-input-available')
      .map((c) => String(c.toolName));
    const error = chunks.find((c) => c.type === 'error');
    check(
      status === 200 &&
        !error &&
        text.length > 50 &&
        finish?.messageMetadata?.ai?.replayed === true &&
        finish.messageMetadata.ai.costUsd === 0 &&
        checks?.data.ok === true,
      `${state} : « ${question.slice(0, 55)}… » rejouée à 0 $, contrôles OK`,
      error
        ? String(error.errorText)
        : `${tools.join(' → ')} · ${checks?.data.citations.length ?? 0} réf.`,
    );
    texts.push(text);
  }
  return texts;
}

async function main(): Promise<void> {
  console.log(`Smoke du copilote V2 sur ${BASE}\n`);
  const v = new Visitor();
  await v.get('/', { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
  check(v.cookies.has('popilot_world'), 'un visiteur reçoit un monde');

  const info = await v.json<Overview>('/popilot/api/copilot');
  check(
    info.status === 200 &&
      info.body.tools?.length === 11 &&
      info.body.tools.some((t) => t.name === 'list_arrivals') &&
      !info.body.tools.some((t) => t.name === 'search_feedbacks'),
    'GET /api/copilot : les onze outils de la V2, aucun de la V1',
    info.body.tools?.map((t) => t.name).join(', '),
  );
  check(
    info.body.data?.requests >= 120 && info.body.data.groups >= 20 && info.body.data.tickets >= 30,
    'ce qu’il peut lire : les demandes, les groupes, les tickets de la V2',
    JSON.stringify(info.body.data),
  );
  const before = await replaysAll(v, 'avant');
  check(
    before.every((t) => !/\[(?:FB|N)-\d+\]/.test(t)),
    'avant : aucune référence de la V1 (FB-…, N-…) dans les réponses',
  );

  if (!WITH_TEST) return;
  const start = await v.json<{ size: number }>('/popilot/api/live-test', {
    method: 'POST',
    body: JSON.stringify({ scenarioId: 'S1' }),
  });
  check(start.status === 201, 'test en direct S1 lancé', String(start.status));
  const started = Date.now();
  let state = '';
  while (Date.now() - started < 10 * 60_000) {
    const t = await v.json<{ test: { state: string } | null }>('/popilot/api/live-test');
    state = t.body.test?.state ?? '';
    if (state === 'done') break;
    await new Promise((r) => setTimeout(r, 3_000));
  }
  check(
    state === 'done',
    'test S1 joué jusqu’au bout',
    `${Math.round((Date.now() - started) / 1000)} s`,
  );
  const after = await v.json<Overview>('/popilot/api/copilot');
  check(
    after.body.data?.arrivals === 6 &&
      after.body.data.review > 0 &&
      after.body.liveTest?.scenarioName === 'Petit',
    'après S1, ce qu’il peut lire compte les six arrivées et « À valider »',
    JSON.stringify(after.body.data),
  );
  const q = await v.json<Questions>('/popilot/api/copilot/questions');
  check(
    /test en direct/.test(q.body.questions?.[0]?.question ?? ''),
    'après S1, la question sur le test en direct vient en premier',
    q.body.questions?.[0]?.question,
  );
  const texts = await replaysAll(v, 'après S1');
  const test = texts[0] ?? '';
  check(
    /\[(?:#48280|#48279|mail-202|c-1088|rep-005|D-01(?:2[7-9]|3[0-2]))\]/.test(test),
    'la réponse sur le test cite ce que le test a ajouté (arrivées, demandes D-0127 à D-0132)',
  );
}

await main();
console.log(failures === 0 ? '\nTout est bon.' : `\n${failures} vérification(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
