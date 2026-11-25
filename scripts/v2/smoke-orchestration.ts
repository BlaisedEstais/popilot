/**
 * The orchestration's end-to-end checks, against a running gateway (`pnpm v2:dev`, or the deployed
 * address), in replay (0 $): a new visitor's world, the scenarios, a live test S1 played to the end
 * at its own rhythm (`?rythme=rapide` is reserved to the access code since 24/11) through the tools' public APIs, the
 * gateway's signal and POpilot's inbox, each arrival read, enriched and linked, the consolidation,
 * « À valider » and its drafts, heard live on the dashboard's channel; then the delivery of the
 * validated drafts in the tools, the MCP (its orchestration tools), « world already used », and the
 * reset back to the state « avant ».
 *
 *   node scripts/v2/smoke-orchestration.ts [base URL, default http://localhost:8787] [--scenarios=S2,S3]
 *
 * Since the vague 3 (24/11/2026): the prioritization on the V2 tickets (`/api/priorities`), the
 * refusal of an element and its undoing, the steps in error counted, the copilot's recorded
 * questions replayed (no « pas de réponse enregistrée »), and `--scenarios=` plays other scenarios
 * end to end, each in a new visitor's world, every model answer replayed.
 *
 * When a tool does not serve its change feed (not deployed), POpilot uses its fake for it: the smoke
 * says which (« outils simulés »), and checks the deliveries in the real tools only.
 */

const ARGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const BASE = (ARGS[0] ?? 'http://localhost:8787').replace(/\/$/, '');
let failures = 0;

function check(ok: boolean, label: string, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

/** A visitor: a cookie jar, and the requests a page of the demo would make. */
class Visitor {
  readonly cookies = new Map<string, string>();

  cookieHeader(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async get(p: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.cookies.size > 0) headers.set('cookie', this.cookieHeader());
    const res = await fetch(`${BASE}${p}`, { ...init, headers, redirect: 'manual' });
    for (const set of res.headers.getSetCookie()) {
      const [pair] = set.split(';');
      const eq = pair?.indexOf('=') ?? -1;
      if (!pair || eq < 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (value === '' || /Max-Age=0/i.test(set)) this.cookies.delete(name);
      else this.cookies.set(name, value);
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
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: res.status, body: body as T };
  }

  /** The dashboard's channel; collects what it hears. */
  channel(): Promise<{ socket: WebSocket; heard: Record<string, unknown>[] }> {
    const url = `${BASE.replace(/^http/, 'ws')}/popilot/ws`;
    const Socket = WebSocket as unknown as new (
      u: string,
      o: { headers: Record<string, string> },
    ) => WebSocket;
    const socket = new Socket(url, { headers: { cookie: this.cookieHeader() } });
    const heard: Record<string, unknown>[] = [];
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('pas de hello en 10 s')), 10_000);
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data)) as Record<string, unknown>;
        heard.push(message);
        if (message.type === 'hello') {
          clearTimeout(timer);
          resolve({ socket, heard });
        }
      });
      socket.addEventListener('error', () => reject(new Error('le WebSocket a échoué')));
    });
  }

  /** A JSON-RPC call of the world's MCP (cookie of the world). */
  async mcp(method: string, params: unknown): Promise<{ status: number; text: string }> {
    const res = await this.get('/popilot/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
        origin: BASE,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    return { status: res.status, text: await res.text() };
  }
}

interface LiveTest {
  state: string;
  arrived: number;
  processed: number;
  size: number;
}

async function waitFor<T>(
  label: string,
  read: () => Promise<T>,
  done: (v: T) => boolean,
  ms: number,
): Promise<T> {
  const until = Date.now() + ms;
  let last = await read();
  while (!done(last) && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 2_000));
    last = await read();
  }
  if (!done(last)) console.log(`  (délai dépassé : ${label})`);
  return last;
}

/** Other scenarios to play end to end (`--scenarios=S2,S3`). */
const SCENARIOS = (process.argv.find((x) => x.startsWith('--scenarios='))?.split('=')[1] ?? '')
  .split(',')
  .filter((x) => x !== '');

interface RunView {
  title: string;
  status: string;
  steps: Array<{ label: string; status: string; detail: string | null; replayed: boolean }>;
}

/** Steps in error, or waiting for the access code (a replay miss): there must be none. */
function stepProblems(runs: RunView[]): string[] {
  return runs.flatMap((r) =>
    r.steps
      .filter((st) => st.status === 'error' || (st.detail ?? '').includes('code d’accès'))
      .map((st) => `${r.title} · ${st.label} : ${st.detail}`),
  );
}

/** The corrections of the vague 3, on the world that has just played S1 (before validation). */
async function vague3Checks(a: Visitor): Promise<void> {
  const [priorities, tickets] = await Promise.all([
    a.json<{
      cycle: { load: Record<string, number>; fits: boolean };
      horizons: Array<{ rows: Array<{ rank: number | null }> }>;
      moves: Array<{ ticketId: string; pending: boolean; rejected: boolean }>;
    }>('/popilot/api/priorities'),
    a.json<{ cycle: { load: Record<string, number> } }>('/popilot/api/tickets'),
  ]);
  check(
    priorities.status === 200 &&
      JSON.stringify(priorities.body.cycle?.load) === JSON.stringify(tickets.body.cycle?.load) &&
      priorities.body.cycle.fits,
    'Priorisation sur les tickets de la V2 : même charge que l’écran Tickets, capacité tenue',
    JSON.stringify(priorities.body.cycle?.load),
  );
  check(
    (priorities.body.horizons ?? []).every((h) => h.rows.every((r, i) => r.rank === i + 1)),
    'rangs renumérotés par horizon, sans trou',
  );
  const move = priorities.body.moves?.find((m) => m.ticketId === 'JAL-135');
  check(move?.pending === true, '« Ce qui a bougé » : JAL-135, en attente de validation');

  // Refuse JAL-135's change, then take the refusal back.
  const review = await a.json<{
    groups: Array<{ id: string; items: Array<{ id: string; kind: string; ticketId?: string }> }>;
  }>('/popilot/api/review');
  const item = review.body.groups
    ?.flatMap((g) => g.items)
    .find((i) => i.kind === 'ticket' && i.ticketId === 'JAL-135');
  if (item) {
    const no = await a.json<{ items: Array<{ id: string; rejected: boolean }> }>(
      `/popilot/api/review/items/${item.id}/reject`,
      { method: 'POST', body: JSON.stringify({ rejected: true, comment: 'Smoke : refus' }) },
    );
    const t1 = await a.json<{ items: Array<{ id: string; horizon: string | null }> }>(
      '/popilot/api/tickets',
    );
    const back = await a.json<{ items: Array<{ id: string; rejected: boolean }> }>(
      `/popilot/api/review/items/${item.id}/reject`,
      { method: 'POST', body: JSON.stringify({ rejected: false }) },
    );
    const t2 = await a.json<{ items: Array<{ id: string; horizon: string | null }> }>(
      '/popilot/api/tickets',
    );
    check(
      no.status === 200 &&
        back.status === 200 &&
        t1.body.items.find((t) => t.id === 'JAL-135')?.horizon !== 'short' &&
        t2.body.items.find((t) => t.id === 'JAL-135')?.horizon === 'short',
      '« Refuser » défait le changement de JAL-135, « reprendre » le rétablit',
    );
  } else check(false, '« Refuser » : élément JAL-135 introuvable');

  const dashboard = await a.json<{ errors: { steps: number }; runs: RunView[] }>(
    '/popilot/api/dashboard',
  );
  const problems = stepProblems(dashboard.body.runs ?? []);
  check(
    dashboard.body.errors?.steps === 0 && problems.length === 0,
    'aucune étape en erreur, et le compteur le dit',
    problems.join(' ; '),
  );

  // The copilot's suggested questions replay (no « pas de réponse enregistrée »): only the ones whose
  // readings did not change are suggested (the refusal just taken back left a comment on R-04);
  // `scripts/v2/smoke-copilote.ts` checks the copilot in depth.
  const questions = await a.json<{
    questions: Array<{ question: string }>;
    freeAsk: { open: boolean; message: string };
  }>('/popilot/api/copilot/questions');
  check(
    (questions.body.questions?.length ?? 0) >= 1 &&
      /code d’accès/.test(questions.body.freeAsk?.message ?? ''),
    'copilote : questions enregistrées, et le code d’accès pour les autres',
    `${questions.body.questions?.length} questions`,
  );
  for (const q of questions.body.questions ?? []) {
    const res = await a.get('/popilot/api/copilot', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: BASE },
      body: JSON.stringify({
        messages: [
          {
            id: 'smoke',
            role: 'user',
            metadata: { page: { path: '/copilote', search: '' } },
            parts: [{ type: 'text', text: q.question }],
          },
        ],
      }),
    });
    const text = await res.text();
    check(
      res.status === 200 &&
        !/Pas de réponse enregistrée|"type":"error"/.test(text) &&
        /text-delta/.test(text),
      `copilote rejoue : « ${q.question.slice(0, 60)} »`,
    );
  }
}

/** A scenario played end to end in a new visitor's world, every answer replayed. */
async function playScenario(id: string): Promise<void> {
  const v = new Visitor();
  await v.get('/', { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
  await v.json('/popilot/api/dashboard');
  const started = Date.now();
  const start = await v.json<LiveTest>('/popilot/api/live-test', {
    method: 'POST',
    body: JSON.stringify({ scenarioId: id }),
  });
  if (start.status !== 201) {
    check(false, `${id} lancé`, String(start.status));
    return;
  }
  const end = await waitFor(
    `test ${id}`,
    async () => (await v.json<{ test: LiveTest | null }>('/popilot/api/live-test')).body.test,
    (t) => t?.state === 'done',
    10 * 60_000,
  );
  const dashboard = await v.json<{
    llmops: { calls: number; replayed: number };
    errors: { steps: number };
    runs: RunView[];
    review: { pending: number; drafts: number };
  }>('/popilot/api/dashboard');
  const problems = stepProblems(dashboard.body.runs ?? []);
  check(
    end?.state === 'done' && end.processed === start.body.size,
    `${id} joué jusqu’au bout`,
    `${end?.processed}/${start.body.size} lus, ${Math.round((Date.now() - started) / 1000)} s`,
  );
  check(
    dashboard.body.llmops.calls > 0 &&
      dashboard.body.llmops.calls === dashboard.body.llmops.replayed &&
      problems.length === 0,
    `${id} : tous les appels rejoués (0 $), aucune étape en erreur`,
    `${dashboard.body.llmops.replayed}/${dashboard.body.llmops.calls} rejoués${problems.length > 0 ? ` ; ${problems.join(' ; ')}` : ''}`,
  );
  check(
    dashboard.body.review.pending > 0,
    `${id} : « À valider » écrit`,
    `${dashboard.body.review.pending} éléments, ${dashboard.body.review.drafts} brouillons`,
  );
}

async function main(): Promise<void> {
  console.log(`Smoke de l'orchestration sur ${BASE}\n`);
  const a = new Visitor();
  const home = await a.get('/', { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
  check(home.status === 200 && a.cookies.has('popilot_world'), 'un visiteur reçoit un monde');

  const dashboard0 = await a.json<{ seq: number; review: { pending: number } }>(
    '/popilot/api/dashboard',
  );
  check(
    dashboard0.status === 200 && dashboard0.body.review?.pending === 0,
    'tableau de bord : rien à valider dans un monde neuf',
  );
  const state0 = await a.json<{ toolModes: Record<string, string> | null }>(
    '/popilot/api/orchestration/state',
  );
  const modes = state0.body.toolModes ?? {};
  const simulated = Object.entries(modes)
    .filter(([, m]) => m === 'sim')
    .map(([t]) => t);
  check(
    Object.keys(modes).length === 4,
    simulated.length === 0
      ? 'les quatre outils lus par leur API réelle'
      : `outils simulés par POpilot (pas encore déployés) : ${simulated.join(', ')}`,
    JSON.stringify(modes),
  );
  const scenarios = await a.json<Array<{ id: string; size: number }>>('/popilot/api/scenarios');
  check(
    scenarios.body.some?.((s) => s.id === 'S1') && scenarios.body.some((s) => s.id === 'libre'),
    'scénarios S1, S2, S3 et la génération libre proposés',
  );
  const free = await a.json<{ error: { code: string } }>('/popilot/api/live-test', {
    method: 'POST',
    body: JSON.stringify({ scenarioId: 'libre' }),
  });
  check(
    free.status === 403 && free.body.error?.code === 'access_required',
    'génération libre refusée sans code d’accès',
    String(free.status),
  );
  const fast = await a.json<{ error: { code: string } }>('/popilot/api/live-test?rythme=rapide', {
    method: 'POST',
    body: JSON.stringify({ scenarioId: 'S1' }),
  });
  check(
    fast.status === 403 && fast.body.error?.code === 'access_required',
    'rythme rapide réservé au code d’accès',
    String(fast.status),
  );
  const recorded = await a.json<Array<{ id: string; recorded: boolean }>>('/popilot/api/scenarios');
  check(
    ['S1', 'S2', 'S3'].every((id) => recorded.body.find?.((x) => x.id === id)?.recorded),
    'S1, S2 et S3 enregistrés (rejoués à 0 $ sans code)',
  );

  // The live test S1, heard on the dashboard's channel.
  const { socket, heard } = await a.channel();
  socket.send(JSON.stringify({ type: 'since', seq: 0 }));
  const started = Date.now();
  const start = await a.json<LiveTest>('/popilot/api/live-test', {
    method: 'POST',
    body: JSON.stringify({ scenarioId: 'S1' }),
  });
  check(
    start.status === 201 && start.body.size === 6,
    'test en direct S1 lancé',
    `${start.status}, ${start.body.size} arrivées`,
  );
  const end = await waitFor(
    'test S1',
    async () => (await a.json<{ test: LiveTest | null }>('/popilot/api/live-test')).body.test,
    (t) => t?.state === 'done',
    6 * 60_000,
  );
  check(
    end?.state === 'done' && end.processed === 6,
    'test S1 joué jusqu’au bout (lu, consolidé, « À valider »)',
    `${end?.state}, ${end?.processed}/6 lus, ${Math.round((Date.now() - started) / 1000)} s`,
  );

  const arrivals = await a.json<{
    items: Array<{ outcome: string; injection: boolean; source: { id: string } }>;
  }>('/popilot/api/arrivals');
  const items = arrivals.body.items ?? [];
  check(
    items.length === 6 && items.filter((x) => x.outcome === 'noise').length === 1,
    '« Nouveaux retours » : 6 éléments, 1 sans demande',
    items.map((x) => `${x.source.id}:${x.outcome}`).join(' '),
  );
  check(
    items.filter((x) => x.injection).length === 1,
    'la consigne cachée de Mobiloo est signalée',
  );
  const tickets = await a.json<{
    items: Array<{
      id: string;
      priority: number | null;
      change: string | null;
      horizon: string | null;
    }>;
  }>('/popilot/api/tickets');
  const t135 = tickets.body.items?.find((t) => t.id === 'JAL-135');
  const t165 = tickets.body.items?.find((t) => t.id === 'JAL-165');
  check(
    t165 !== undefined && t165.change === 'created',
    'ticket de bug créé (JAL-165), à valider',
    `${t165?.priority}, ${t165?.horizon}`,
  );
  check(
    t135?.priority === 3 && t135.horizon === 'short',
    'repriorisation : JAL-135 passe à 3 et entre dans le cycle',
    `${t135?.priority}, ${t135?.horizon}`,
  );
  const review = await a.json<{
    groups: Array<{
      id: string;
      category: string;
      items: Array<{
        kind: string;
        validated: boolean;
        flag: string | null;
        draft?: {
          mode: string;
          to: { name: string };
          auto?: boolean;
          delivery: { state: string; label: string | null };
        };
      }>;
    }>;
  }>('/popilot/api/review');
  const groups = review.body.groups ?? [];
  const drafts = groups.flatMap((g) => g.items).filter((i) => i.kind === 'draft');
  check(
    groups.length >= 4 && drafts.length === 5,
    '« À valider » : les groupes et les cinq brouillons',
    `${groups.length} groupes : ${groups.map((g) => g.category).join(', ')} ; brouillons : ${drafts.map((d) => `${d.draft?.mode}→${d.draft?.to.name}`).join(', ')}`,
  );
  // Envoi d'office (25/11): the internal mails (AM, salesperson) left at the consolidation.
  const sent = drafts.filter((d) => d.draft?.auto === true);
  check(
    sent.length === 2 &&
      sent.every(
        (d) =>
          d.validated &&
          d.draft?.delivery.state === 'delivered' &&
          /^Envoyé d’office à /.test(d.flag ?? ''),
      ) &&
      sent
        .map((d) => d.draft?.to.name)
        .sort()
        .join(',') === 'Julien Morel,Sarah Benali' &&
      drafts.filter((d) => !d.draft?.auto).every((d) => !d.validated),
    'envoi d’office : les deux mails internes partis, les trois réponses aux clients à valider',
    sent.map((d) => `${d.flag} (${d.draft?.delivery.label})`).join(' ; '),
  );
  const dashboard = await a.json<{
    llmops: { calls: number; replayed: number };
    costs: { dayUsd: number };
    review: { pending: number; drafts: number; autoSent?: number };
    charts: { originalCostByStep: { labels: string[]; values: number[] } };
  }>('/popilot/api/dashboard');
  check(
    dashboard.body.review?.autoSent === 2 && dashboard.body.review.drafts === 3,
    'tableau de bord : 3 brouillons à valider, 2 mails internes envoyés d’office',
    `${dashboard.body.review?.pending} à valider, ${dashboard.body.review?.drafts} brouillons, ${dashboard.body.review?.autoSent} envoyés d’office`,
  );
  const byStep = dashboard.body.charts?.originalCostByStep;
  if (byStep)
    console.log(
      `  coût d’origine par étape (S1) : ${byStep.labels.map((l, i) => `${l} ${byStep.values[i]} $`).join(' ; ')} ; total ${byStep.values.reduce((x, y) => x + y, 0).toFixed(4)} $`,
    );
  check(
    dashboard.body.llmops?.calls > 0 &&
      dashboard.body.llmops.calls === dashboard.body.llmops.replayed,
    'tous les appels au modèle rejoués (0 $)',
    `${dashboard.body.llmops?.replayed} / ${dashboard.body.llmops?.calls}`,
  );
  // The journal's entries, live (`journal`) or caught up (`journal.since`): the dashboard's own
  // are typed `popilot.<event>` (contract `@popilot/popilot-api`, `encodeEvent`).
  const entries = heard.flatMap((m) =>
    m.type === 'journal'
      ? [m.entry as { type: string }]
      : m.type === 'journal.since'
        ? (m.entries as Array<{ type: string }>)
        : [],
  );
  const events = entries.map((e) => e.type).filter((t) => t.startsWith('popilot.'));
  check(
    ['popilot.arrival', 'popilot.run', 'popilot.review', 'popilot.test', 'popilot.pipeline'].every(
      (t) => events.includes(t),
    ),
    'le tableau de bord a tout entendu en direct (entrées popilot.* du journal)',
    `${events.length} événements`,
  );
  socket.close();
  await vague3Checks(a);

  // Validate everything: the drafts go to their tools (nothing leaves for real).
  for (const g of groups)
    await a.json(`/popilot/api/review/groups/${g.id}/validate`, {
      method: 'POST',
      body: JSON.stringify({ validated: true }),
    });
  const after = await a.json<{
    groups: Array<{
      validated: boolean;
      items: Array<{ kind: string; draft?: { delivery: { state: string; label: string | null } } }>;
    }>;
  }>('/popilot/api/review');
  const delivered = (after.body.groups ?? [])
    .flatMap((g) => g.items)
    .filter((i) => i.kind === 'draft' && i.draft?.delivery.state === 'delivered');
  check(
    delivered.length === 5,
    'validés : les cinq brouillons posés dans leurs outils',
    delivered.map((d) => d.draft?.delivery.label).join(' ; '),
  );
  if (modes.support === 'http') {
    const ticket = await a.json<{
      ticket: { messages: Array<{ public: boolean; body: string }> };
      actors: Record<string, string>;
    }>('/support/api/tickets/48280');
    check(
      ticket.status === 200 && (ticket.body.ticket?.messages.length ?? 0) >= 2,
      'Support : la réponse validée est sur le ticket #48280',
      `${ticket.body.ticket?.messages.length} messages`,
    );
  }
  if (modes.inbox === 'http') {
    // The internal mails were sent (envoi d'office), not left as drafts.
    const feed = await a.json<{ changes: Array<{ op: string; actor: string; summary: string }> }>(
      '/inbox/api/changes?since=0&limit=500',
    );
    const mails = (feed.body.changes ?? []).filter((c) => c.actor === 'popilot' && c.op === 'sent');
    check(
      mails.length >= 2,
      'Boîte mail : les mails internes de POpilot sont partis (Envoyés)',
      mails.map((c) => c.summary).join(' ; '),
    );
  }

  // The MCP: the orchestration's tools.
  const list = await a.mcp('tools/list', {});
  check(
    /list_pending/.test(list.text) && /propose_ticket/.test(list.text),
    'MCP : les outils de l’orchestration (lire ce qui attend, proposer)',
    String(list.status),
  );
  // Its reading tools are the V2 copilot's (25/11): the screen's figures, not the V1's state.
  check(
    /search_requests/.test(list.text) &&
      /read_priorities/.test(list.text) &&
      !/search_feedbacks/.test(list.text),
    'MCP : les outils de lecture du copilote de la V2 (et non plus ceux de la V1)',
    String(list.status),
  );
  const prio = await a.mcp('tools/call', { name: 'read_priorities', arguments: {} });
  check(
    prio.status === 200 && /JAL-\d+/.test(prio.text) && !/isError/.test(prio.text),
    'MCP : read_priorities lit la priorisation de la V2',
    prio.text.slice(0, 80),
  );
  const pending = await a.mcp('tools/call', { name: 'list_pending', arguments: {} });
  check(
    pending.status === 200 && /compteurs/.test(pending.text),
    'MCP : list_pending répond',
    pending.text.slice(0, 80),
  );

  // A second test needs a reset; the reset gives back the state « avant ».
  const again = await a.json<{ error: { code: string } }>('/popilot/api/live-test', {
    method: 'POST',
    body: JSON.stringify({ scenarioId: 'S1' }),
  });
  check(
    again.status === 409 && again.body.error?.code === 'world_used',
    'un monde qui a servi demande de réinitialiser',
    String(again.status),
  );
  const reset = await a.json<{ generation: number }>('/_world/reset', { method: 'POST' });
  check(reset.status === 200, 'réinitialisation', `génération ${reset.body.generation}`);
  const fresh = await a.json<{ test: unknown; worldUsed: boolean }>('/popilot/api/live-test');
  const freshArrivals = await a.json<{ items: unknown[] }>('/popilot/api/arrivals');
  const freshTickets = await a.json<{ items: Array<{ id: string }> }>('/popilot/api/tickets');
  check(
    fresh.body.worldUsed === false &&
      fresh.body.test === null &&
      freshArrivals.body.items?.length === 0 &&
      !freshTickets.body.items?.some((t) => t.id === 'JAL-165'),
    'après la réinitialisation : l’état « avant » (aucun retour, aucun ticket créé, prêt pour un test)',
  );

  for (const id of SCENARIOS) await playScenario(id);

  console.log(`\n${failures === 0 ? 'Tout est vert.' : `${failures} vérification(s) en échec.`}`);
  process.exit(failures === 0 ? 0 : 1);
}

await main();
