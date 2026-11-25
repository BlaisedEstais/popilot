/**
 * End-to-end checks of the « outils maison » (Jalon, back-office, analytics) against a running
 * gateway (`pnpm v2:dev`, or the deployed address): each app serves its page in the visitor's
 * world, its API, its change feed and its MCP; a task moved in Jalon pushes what depends on it; a
 * scenario's CRM note lands in the back-office once, live; « Réinitialiser » brings everything
 * back; two visitors never share a world. The widget's call to the feedback tool is checked
 * against its contract when the feedback tool answers (reported, not failed, before it exists).
 * No model call, no cost.
 *
 *   node scripts/v2/smoke-outils-jalon.ts [base URL, default http://localhost:8787]
 */
import { scenario } from '../../packages/world-data/src/scenarios.ts';

const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
let failures = 0;
let warnings = 0;

function check(ok: boolean, label: string, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

function warn(label: string, detail = ''): void {
  warnings++;
  console.log(`⚠ ${label}${detail ? ` — ${detail}` : ''}`);
}

/** A visitor: the world cookie, and the requests a page would make. */
class Visitor {
  cookie: string | null = null;

  async get(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.cookie !== null) headers.set('cookie', this.cookie);
    const res = await fetch(`${BASE}${path}`, { ...init, headers, redirect: 'manual' });
    const match = /popilot_world=([^;]+)/.exec(res.headers.get('set-cookie') ?? '');
    if (match?.[1] !== undefined) this.cookie = `popilot_world=${match[1]}`;
    return res;
  }

  page(path: string) {
    return this.get(path, { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
  }

  async json<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
    const res = await this.get(path, init);
    const text = await res.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text.slice(0, 200) };
    }
    return { status: res.status, body: body as T };
  }

  send<T>(method: string, path: string, data: unknown) {
    return this.json<T>(path, {
      method,
      headers: { 'content-type': 'application/json', origin: BASE },
      body: JSON.stringify(data),
    });
  }

  /** One MCP request (JSON-RPC over HTTP); the answer whether JSON or a one-event SSE stream. */
  async mcp(
    app: string,
    method: string,
    params?: unknown,
    id = 1,
  ): Promise<Record<string, unknown>> {
    const res = await this.get(`/${app}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        ...(params === undefined ? {} : { params }),
      }),
    });
    const text = await res.text();
    const data = (res.headers.get('content-type') ?? '').includes('text/event-stream')
      ? text
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim())
          .join('')
      : text;
    return JSON.parse(data) as Record<string, unknown>;
  }

  async tool<T>(app: string, name: string, args: Record<string, unknown>): Promise<T> {
    const answer = await this.mcp(app, 'tools/call', { name, arguments: args });
    const result = answer.result as { content?: { text: string }[]; isError?: boolean } | undefined;
    const text = result?.content?.[0]?.text ?? '';
    if (result?.isError) throw new Error(text);
    return JSON.parse(text) as T;
  }

  /** The back-office's live channel; resolves once « hello » arrived. */
  channel(
    path: string,
  ): Promise<{ socket: WebSocket; next: () => Promise<Record<string, unknown>> }> {
    const Socket = WebSocket as unknown as new (
      u: string,
      o: { headers: Record<string, string> },
    ) => WebSocket;
    const socket = new Socket(`${BASE.replace(/^http/, 'ws')}${path}`, {
      headers: { cookie: this.cookie ?? '' },
    });
    const queue: Record<string, unknown>[] = [];
    const waiters: ((m: Record<string, unknown>) => void)[] = [];
    socket.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data)) as Record<string, unknown>;
      const w = waiters.shift();
      if (w) w(m);
      else queue.push(m);
    });
    const next = () =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const q = queue.shift();
        if (q) return resolve(q);
        const timer = setTimeout(() => reject(new Error('no message within 10 s')), 10_000);
        waiters.push((m) => {
          clearTimeout(timer);
          resolve(m);
        });
      });
    return new Promise((resolve, reject) => {
      socket.addEventListener('error', () => reject(new Error('the WebSocket failed')));
      next().then(
        (hello) =>
          hello.type === 'hello' ? resolve({ socket, next }) : reject(new Error('no hello')),
        reject,
      );
    });
  }
}

async function pages(v: Visitor): Promise<void> {
  for (const app of ['jalon', 'backoffice', 'analytics']) {
    const res = await v.page(`/${app}/`);
    const html = await res.text();
    const csp = res.headers.get('content-security-policy') ?? '';
    check(
      res.status === 200 &&
        html.includes('id="root"') &&
        html.includes('id="popilot-world"') &&
        html.includes('génération 1'),
      `/${app}/ serves its front in the visitor’s world`,
    );
    check(
      /frame-ancestors 'self'/.test(csp) && /script-src 'self' 'nonce-/.test(csp),
      `/${app}/ carries the security policy`,
    );
    const asset = new RegExp(`/${app}/assets/[^"]+\\.js`).exec(html)?.[0];
    const file = asset ? await v.get(asset) : null;
    check(
      file?.status === 200 && (file.headers.get('content-type') ?? '').includes('javascript'),
      `/${app}/ serves its built files`,
      asset ?? 'none',
    );
    await file?.arrayBuffer();
    const health = await v.json<{ ok: boolean; generation: number }>(`/${app}/api/health`);
    check(
      health.status === 200 && health.body.ok && health.body.generation === 1,
      `/${app}/api/health answers in generation 1`,
    );
  }
}

async function jalon(v: Visitor): Promise<void> {
  const projects = await v.json<{ projects: { id: string; taskCount: number }[] }>(
    '/jalon/api/projects',
  );
  check(projects.body.projects?.length === 7, 'Jalon lists its 7 projects');
  const planning = await v.json<{ taskCount: number; linkCount: number; lots: string[] }>(
    '/jalon/api/projects/9101/planning',
  );
  check(
    planning.body.taskCount === 1240 && planning.body.lots.length === 4,
    'the Gantt of « Les Hauts de Vèze » holds its 1 240 tasks',
    `${planning.body.linkCount} links`,
  );
  const found = await v.json<{ tasks: { id: string }[] }>('/jalon/api/tasks?q=menuiseries');
  check((found.body.tasks?.length ?? 0) >= 2, 'tasks are found by words, accents ignored');
  const moved = await v.send<{ task: { startDate: string }; pushed: { id: string }[] }>(
    'PATCH',
    '/jalon/api/tasks/9102-003',
    {
      startDate: '2026-11-23',
      endDate: '2027-01-15',
    },
  );
  check(
    moved.status === 200 && moved.body.pushed?.some((t) => t.id === '9102-004'),
    'a task moved on the Gantt pushes what depends on it',
    moved.body.pushed?.map((t) => t.id).join(', '),
  );
  const after = await v.json<{ task: { startDate: string } }>('/jalon/api/tasks/9102-004');
  check(
    after.body.task?.startDate === '2027-01-18',
    'the pushed task starts the working day after',
    after.body.task?.startDate,
  );
  const kanban = await v.send<{ task: { status: string } }>('PATCH', '/jalon/api/tasks/9103-006', {
    kanbanColumn: 'En pose',
  });
  check(
    kanban.body.task?.status === 'in_progress',
    'a card moved on the Kanban takes its column’s status',
  );
  const feed = await v.json<{ changes: { id: string; at: string; actor: string }[]; next: number }>(
    '/jalon/api/changes?since=0',
  );
  check(
    (feed.body.changes?.length ?? 0) >= 3 &&
      feed.body.changes[0]?.at.startsWith('2026-11-27T10:') === true &&
      feed.body.changes[0]?.actor === 'po',
    'the change feed has the moves, on the demo’s calendar, by the PO (browser)',
    `next ${feed.body.next}, actor ${feed.body.changes?.[0]?.actor}`,
  );
  const refused = await v.send<{ error: { message: string } }>(
    'PATCH',
    '/jalon/api/tasks/9103-006',
    { kanbanColumn: 'Nulle part' },
  );
  check(
    refused.status === 400 && /n’existe pas/.test(refused.body.error?.message ?? ''),
    'a wrong change is refused in French',
  );
  const detail = await v.send<{ error: { message: string } }>(
    'PATCH',
    '/jalon/api/tasks/9101-d0001',
    { status: 'done' },
  );
  check(detail.status === 404, 'a detail task of the planning stays read only');
  const alerts = await v.json<{ alerts: { causes: { id: string }[] }[] }>('/jalon/api/ai/slippage');
  check(
    alerts.body.alerts?.some((a) => a.causes.some((c) => c.id === '9101-015')),
    'Jalon IA flags the milestones a blocked task threatens',
  );

  const init = await v.mcp('jalon', 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'smoke', version: '1' },
  });
  check(
    (init.result as { serverInfo?: { name: string } })?.serverInfo?.name === 'jalon',
    'Jalon’s MCP answers initialize',
  );
  const tools = await v.mcp('jalon', 'tools/list', undefined, 2);
  const names = ((tools.result as { tools?: { name: string }[] })?.tools ?? []).map((t) => t.name);
  check(
    names.includes('get_planning') && names.includes('update_task'),
    'Jalon’s MCP lists its tools',
    names.join(', '),
  );
  const viaMcp = await v.tool<{ taskCount: number }>('jalon', 'get_planning', {
    projectId: '9101',
  });
  check(viaMcp.taskCount === 1240, 'Jalon’s MCP reads a planning');
}

async function backoffice(v: Visitor): Promise<number> {
  const accounts = await v.json<{ total: number }>('/backoffice/api/accounts');
  check(accounts.body.total === 53, 'the back-office lists its 53 accounts');
  const byContact = await v.json<{
    match: string;
    account: { id: string; accountManager: { name: string } };
  }>('/backoffice/api/accounts/lookup?email=nathalie.brun%40ardanel.example');
  check(
    byContact.body.match === 'contact' &&
      byContact.body.account?.id === 'ACC-001' &&
      byContact.body.account.accountManager?.name === 'Sarah Benali',
    'an e-mail finds its account and its AM',
  );
  const nobody = await v.json<{ match: null }>(
    '/backoffice/api/accounts/lookup?email=franck%40microblog.example',
  );
  check(nobody.body.match === null, 'an unknown e-mail finds nothing (no guess)');
  const card = await v.json<{
    usage: { gantt: number };
    settings: unknown;
    settingsHistory: unknown[];
    logs: unknown[];
  }>('/backoffice/api/accounts/ACC-004');
  check(
    card.body.usage?.gantt > 0 && card.body.settings !== null && Array.isArray(card.body.logs),
    'an account reads in full: usage, settings, history, logs',
  );

  const live = await v.channel('/backoffice/ws');
  const arrival = scenario('S3').arrivals.find((a) => a.tool === 'backoffice');
  const payload = arrival?.kind === 'note' ? arrival.payload : null;
  const posted = await v.send<{ note: { id: string }; created: boolean }>(
    'POST',
    '/backoffice/api/notes',
    payload,
  );
  check(
    posted.status === 201 && posted.body.note?.id === 'note-12',
    'a scenario’s CRM note lands in the back-office',
  );
  const heard = await live.next();
  check(
    heard.type === 'change' && (heard.note as { id?: string })?.id === 'note-12',
    'the open back-office hears it live',
  );
  live.socket.close();
  const again = await v.send<{ created: boolean }>('POST', '/backoffice/api/notes', payload);
  check(
    again.status === 200 && again.body.created === false,
    'the same note sent again creates nothing',
  );
  const feed = await v.json<{ changes: unknown[] }>('/backoffice/api/changes?since=0');
  check(feed.body.changes?.length === 1, 'the back-office’s change feed has the note once');
  const found = await v.tool<{ account: { id: string } | null }>('backoffice', 'find_account', {
    domain: 'nereis-ingenierie.example',
  });
  check(found.account?.id === 'ACC-004', 'the back-office’s MCP finds an account by domain');
  const notes = await v.tool<{ id: string }[]>('backoffice', 'list_notes', {
    prospectId: 'PRO-05',
  });
  check(
    notes.some((n) => n.id === 'note-12'),
    'the back-office’s MCP reads the added note',
  );
  return feed.body.changes?.length ?? 0;
}

async function analytics(v: Visitor): Promise<void> {
  const features = await v.json<{ features: { key: string }[] }>('/analytics/api/features');
  check(features.body.features?.length === 15, 'the analytics list their 15 features');
  const gantt = await v.json<{ metrics: { key: string }[]; funnels: { id: string }[] }>(
    '/analytics/api/features/gantt',
  );
  check(
    gantt.body.metrics?.some((m) => m.key === 'gantt.openP95.gt1000') &&
      gantt.body.funnels?.[0]?.id === 'FUN-GANTT',
    'the Gantt’s usage comes with its opening time and its funnel',
  );
  const funnels = await v.json<{ funnels: { segments: { conversionPct: number }[] }[] }>(
    '/analytics/api/funnels',
  );
  check(
    funnels.body.funnels?.length === 3 &&
      funnels.body.funnels[0]?.segments[0]?.conversionPct === 38.1,
    'the funnels carry their rates (activation 38,1 %)',
  );
  const account = await v.json<{ features: { key: string; pct: number | null }[] }>(
    '/analytics/api/accounts/ACC-001/usage',
  );
  check(
    account.body.features?.find((f) => f.key === 'gantt')?.pct === 88,
    'an account’s usage matches the back-office’s',
  );
  const viaMcp = await v.tool<{ feature: { key: string } }>('analytics', 'feature_usage', {
    feature: 'gantt',
  });
  check(viaMcp.feature?.key === 'gantt', 'the analytics’ MCP reads a feature');
}

/** The widget's contract with the feedback tool (written by another chantier the same day). */
async function widgetContract(v: Visitor): Promise<void> {
  const res = await v.send<{
    record?: { id: string };
    comment?: { id: string };
    id?: string;
    error?: { message: string };
  }>('POST', '/feedback/api/comments', {
    user: { name: 'Jérôme Paris', email: 'jerome.paris@ardanel.example' },
    accountId: 'ACC-001',
    platform: 'web',
    page: '/projets/9101/gantt',
    projectId: null,
    text: 'Le planning met encore 30 secondes à s’ouvrir ce matin (vérification automatique).',
    rating: 2,
  });
  const id = res.body.record?.id ?? res.body.comment?.id ?? res.body.id;
  if (res.status === 201 || res.status === 200)
    check(
      typeof id === 'string' && /^c-\d{4}$/.test(id),
      'the « Votre avis » widget’s comment lands in Retours clients (contract)',
      id,
    );
  else if (res.status === 404)
    warn(
      'the feedback tool’s API is not there yet: the widget’s contract is not checked',
      res.body.error?.message ?? '404',
    );
  else
    check(
      false,
      'the « Votre avis » widget’s comment lands in Retours clients (contract)',
      `${res.status} ${res.body.error?.message ?? ''}`,
    );
}

async function main(): Promise<void> {
  console.log(`Smoke test of the « outils maison » at ${BASE}\n`);
  const a = new Visitor();
  await a.page('/');
  check(a.cookie !== null, 'the visitor gets a world');
  const stranger = await fetch(`${BASE}/jalon/api/projects`);
  check(stranger.status === 401, 'an API call without a world is refused');

  await pages(a);
  await jalon(a);
  await backoffice(a);
  await analytics(a);
  await widgetContract(a);

  const b = new Visitor();
  await b.page('/');
  const bTask = await b.json<{ task: { startDate: string } }>('/jalon/api/tasks/9102-004');
  check(
    bTask.body.task?.startDate === '2027-01-04',
    'a second visitor sees none of the first one’s moves',
  );
  const bNotes = await b.json<{ changes: unknown[] }>('/backoffice/api/changes?since=0');
  check(bNotes.body.changes?.length === 0, 'nor their notes');

  const reset = await a.json<{ generation: number }>('/_world/reset', {
    method: 'POST',
    headers: { origin: BASE, 'content-type': 'application/json' },
    body: '{}',
  });
  check(
    reset.status === 200 && reset.body.generation === 2,
    '« Réinitialiser » moves the world to generation 2',
  );
  const back = await a.json<{ task: { startDate: string; kanbanColumn: string } }>(
    '/jalon/api/tasks/9102-004',
  );
  check(
    back.body.task?.startDate === '2027-01-04',
    'Jalon’s tasks are back to the state « avant »',
  );
  const card = await a.json<{ task: { kanbanColumn: string } }>('/jalon/api/tasks/9103-006');
  check(card.body.task?.kanbanColumn === 'À valider par le client', 'and its Kanban too');
  const notes = await a.json<{ notes: { id: string }[] }>('/backoffice/api/notes');
  check(!notes.body.notes?.some((n) => n.id === 'note-12'), 'the back-office’s added note is gone');
  const page = await (await a.page('/jalon/')).text();
  check(page.includes('génération 2'), 'Jalon’s page says the new generation');

  console.log(
    failures === 0
      ? `\nAll checks passed${warnings > 0 ? ` (${warnings} warning${warnings > 1 ? 's' : ''})` : ''}.`
      : `\n${failures} check(s) failed.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error('✗ smoke test stopped:', error instanceof Error ? error.message : error);
  process.exit(1);
});
