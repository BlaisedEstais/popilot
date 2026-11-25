/**
 * The requester of a live test (cahier V2 § 3, architecture § 7): it plays the world outside. A
 * scenario of `@popilot/world-data/scenarios` (the end-to-end cases, always the same), one arrival at
 * a time at its rhythm, posted by the public API of its tool (`x-popilot-actor: outside`), then the
 * tool's feed is read as the gateway's signal would make it. POpilot learns nothing more than from a
 * human's write. The free generation asks the model for the arrivals (behind the access code and the
 * cost guard, said non deterministic), then plays them the same way.
 *
 * A module of POpilot's Worker paced by `AgentWorld`'s alarm (not a Durable Object of its own: one
 * object per world is enough, and the separation is in the tools' APIs).
 */
import { generateArrivals } from '@popilot/ai/pipelines/orchestration/generate.ts';
import type { LiveTest } from '@popilot/popilot-api';
import { backoffice } from '@popilot/world-data/backoffice';
import { CommentSchema } from '@popilot/world-data/feedback';
import { MailMessageSchema } from '@popilot/world-data/inbox';
import { type Arrival, scenario, scenarios } from '@popilot/world-data/scenarios';
import { SupportTicketSchema, support } from '@popilot/world-data/support';
import type { Orchestrator } from './engine.ts';
import { PRODUCT, parisIso } from './product.ts';
import type { ArrivalRecord, ReviewRecord } from './records.ts';
import { ReviewError } from './review.ts';
import type { LiveTestState } from './store.ts';
import type { Tools } from './tools.ts';
import { liveTestView } from './views.ts';

/** Whether this world has already served (a test, an element read, a validation). */
export function worldUsed(o: Orchestrator): boolean {
  const s = o.store.state();
  return (
    s.worldUsed ||
    s.liveTest !== null ||
    o.store.list<ArrivalRecord>('v2.arrivals').length > 0 ||
    o.store.list<ReviewRecord>('v2.review').length > 0
  );
}

/** The arrivals of a test (a scenario's, or the generated ones). */
function arrivalsOf(t: LiveTestState): Arrival[] {
  if (t.generated) return t.generated as Arrival[];
  return scenario(t.scenarioId).arrivals;
}

/** Starts a live test (`POST /api/live-test`). */
/**
 * The scenarios whose every model answer is recorded in `data/replay` (they replay at 0 $ without
 * the access code). Checked by `test/orchestration-replay.test.ts`, which plays each one with no
 * real call; a scenario added here without its recordings fails that test.
 */
export const RECORDED_SCENARIOS: readonly string[] = ['S1', 'S2', 'S3'];

export async function startLiveTest(
  o: Orchestrator,
  scenarioId: string,
  options: { readonly access: boolean; readonly speed: number },
): Promise<LiveTest> {
  if (scenarioId === 'libre' && !options.access)
    throw new ReviewError(
      403,
      'access_required',
      'La génération libre fait des appels réels au modèle : saisissez d’abord le code d’accès (Réglages).',
    );
  const s = o.store.state();
  if (s.liveTest && (s.liveTest.state === 'running' || s.liveTest.state === 'consolidating'))
    throw new ReviewError(409, 'test_running', 'Un test est déjà en cours dans ce monde.');
  if (worldUsed(o))
    throw new ReviewError(
      409,
      'world_used',
      'Ce monde a déjà servi : réinitialisez-le d’abord (« Réinitialiser »), pour que le test parte de l’état « avant » et que les réponses enregistrées se rejouent.',
    );
  const known = scenarios.find((x) => x.id === scenarioId);
  if (!known && scenarioId !== 'libre')
    throw new ReviewError(404, 'unknown_scenario', `Scénario inconnu : ${scenarioId}.`);
  // A scenario whose answers are not all recorded would call the model (💣 2).
  if (known && !RECORDED_SCENARIOS.includes(known.id) && !options.access)
    throw new ReviewError(
      403,
      'access_required',
      `Le scénario « ${known.name} » n’est pas enregistré : saisissez le code d’accès (Réglages › Code d’accès) pour le jouer avec le modèle.`,
    );
  const start = known?.nominalStart ?? o.worldNow();
  let generated: Arrival[] | null = null;
  if (scenarioId === 'libre') generated = await generate(o, start);
  const arrivals = generated ?? known?.arrivals ?? [];
  o.setClock(start);
  const now = o.host.now();
  const test: LiveTestState = {
    id: `test-${scenarioId}`,
    scenarioId,
    scenarioName: known?.name ?? 'Génération libre',
    state: 'running',
    size: arrivals.length,
    arrived: 0,
    processed: 0,
    startedAt: start,
    startedReal: now,
    endedReal: null,
    playDurationSec: known?.playDurationSec ?? 60,
    tools: [...new Set(arrivals.map((a) => a.tool))],
    next: 0,
    nextAt: now + Math.round((arrivals[0]?.delayMs ?? 0) / options.speed),
    speed: options.speed,
    generated,
  };
  o.store.update((st) => {
    st.liveTest = test;
    st.worldUsed = true;
  });
  o.host.events.emit({ type: 'test', test: liveTestView(o, test) });
  return liveTestView(o, test);
}

/** Posts one arrival in its tool, as the world outside would. */
export async function post(tools: Tools, a: Arrival): Promise<void> {
  switch (a.kind) {
    case 'ticket':
      await tools.support.createTicket(a.payload);
      return;
    case 'email':
      await tools.inbox.postMessage(a.payload, a.attached);
      return;
    case 'comment':
      await tools.feedback.post({ kind: 'comment', record: a.payload });
      return;
    case 'nps':
      await tools.feedback.post({ kind: 'nps', record: a.payload });
      return;
    case 'form':
      await tools.feedback.post({ kind: 'form', record: a.payload });
      return;
    case 'mention':
      await tools.feedback.post({ kind: 'mention', record: a.payload });
      return;
    case 'note':
      await tools.backoffice.postNote(a.payload);
      return;
  }
}

/**
 * The requester's turn (each alarm): posts the arrivals that are due, then reads their tool's feed
 * (the signal of the gateway, for its own writes). Returns when it wants to be woken next, or null.
 */
export function requesterTick(o: Orchestrator): Promise<number | null> {
  return o.exclusive(() => requesterTurn(o));
}

async function requesterTurn(o: Orchestrator): Promise<number | null> {
  // Three arrivals at most per alarm: one invocation stays short (CPU, sub-requests).
  for (let guard = 0; guard < 3; guard++) {
    const t = o.store.state().liveTest;
    if (t?.state !== 'running') return null;
    const arrivals = arrivalsOf(t);
    if (t.next >= arrivals.length) {
      // Everything posted: until each arrival is in POpilot's inbox (a signal lost), read the feeds.
      const inInbox = o.store.list<{ live: boolean }>('v2.arrivals').filter((a) => a.live).length;
      const due = inInbox >= arrivals.length ? 0 : o.host.now() + 2_000;
      if (t.nextAt !== due)
        o.store.update((st) => {
          if (st.liveTest) st.liveTest.nextAt = due;
        });
      if (due === 0) return null;
      await o.pullAll(true).catch(() => 0);
      return due;
    }
    const now = o.host.now();
    if (t.nextAt > now) return t.nextAt;
    const a = arrivals[t.next] as Arrival;
    // Counted before the write: a second alarm meanwhile does not post it twice (the tools are
    // idempotent anyway: the same record answers 200 « déjà là »).
    o.store.update((s) => {
      if (!s.liveTest) return;
      s.liveTest.next = t.next + 1;
      s.liveTest.arrived = t.next + 1;
      const following = arrivals[t.next + 1];
      s.liveTest.nextAt = now + Math.round((following?.delayMs ?? 0) / Math.max(1, t.speed));
    });
    const tools = await o.host.tools();
    await post(tools, a);
    const fresh = o.store.state().liveTest;
    if (fresh) o.host.events.emit({ type: 'test', test: liveTestView(o, fresh) });
    // The signal of its own write; a tool slow to answer is read again at the next alarm.
    await o.nudge(a.tool).catch(() => 0);
  }
  return o.host.now();
}

// ─── the free generation ───────────────────────────────────────────────────────────────────────

let freeSeq = 0;

async function generate(o: Orchestrator, start: string): Promise<Arrival[]> {
  const accounts = backoffice.accounts
    .filter((a) => a.status === 'active' && a.contacts.length > 0)
    .slice(0, 30)
    .map((a) => {
      const c = a.contacts[0] as { name: string; email: string };
      return `${a.id} ${a.name} · ${a.plan} · contact ${c.name} <${c.email}>`;
    });
  const needs = o.store.groups().map((g) => g.title);
  const { output } = await generateArrivals(o.host.ai(), PRODUCT, { count: 5, accounts, needs });
  const t0 = Date.parse(start);
  const out: Arrival[] = [];
  output.arrivals.slice(0, 8).forEach((g, i) => {
    const account = backoffice.accounts.find((a) => a.id === g.accountId) ?? backoffice.accounts[0];
    if (!account) return;
    freeSeq += 1;
    const n = Date.now() % 900;
    const at = parisIso(t0 + i * 10_000);
    const base = {
      seq: i + 1,
      id: `S9-${String(i + 1).padStart(2, '0')}`,
      at,
      offsetMs: i * 10_000,
      delayMs: i === 0 ? 0 : 10_000,
    };
    const email = g.contactEmail.includes('@')
      ? g.contactEmail
      : `${g.contactName.split(' ')[0]?.toLowerCase() ?? 'client'}@${account.domain}`;
    if (g.tool === 'support') {
      const id = String(48_900 + ((n + freeSeq) % 99));
      const ticket = SupportTicketSchema.safeParse({
        id,
        subject: g.subject,
        status: 'new',
        priority: 'normal',
        via: 'web',
        tags: [],
        requester: { name: g.contactName, email },
        organization: { name: account.name, accountId: account.id },
        assigneeId: null,
        groupId: support.groups[0]?.id ?? 'GRP-N1',
        createdAt: at,
        updatedAt: at,
        solvedAt: null,
        closedAt: null,
        satisfaction: null,
        linkedTicketIds: [],
        followerIds: [],
        inFeedbackWindow: true,
        messages: [
          {
            id: `${id}-1`,
            at,
            author: { kind: 'customer', name: g.contactName, email },
            public: true,
            channel: 'web',
            body: g.text,
          },
        ],
      });
      if (ticket.success)
        out.push({ ...base, tool: 'support', kind: 'ticket', payload: ticket.data, attached: [] });
    } else if (g.tool === 'inbox') {
      const id = `mail-${900 + ((n + freeSeq) % 99)}`;
      const mail = MailMessageSchema.safeParse({
        id,
        messageId: `<libre-${id}@mail.example>`,
        threadId: `thr-${id}`,
        from: { name: g.contactName, email },
        to: [{ name: 'Camille Martin', email: 'camille.martin@jalon.example' }],
        cc: [],
        subject: g.subject,
        date: at,
        inReplyTo: null,
        references: [],
        autoSubmitted: null,
        listUnsubscribe: false,
        body: g.text,
        attachments: [],
        labels: ['INBOX'],
        read: false,
        starred: false,
        deliveredVia: 'direct',
        listAddress: null,
        embeddedIn: null,
      });
      if (mail.success)
        out.push({ ...base, tool: 'inbox', kind: 'email', payload: mail.data, attached: [] });
    } else {
      const id = `c-${9000 + ((n + freeSeq) % 999)}`;
      const comment = CommentSchema.safeParse({
        id,
        createdAt: at,
        user: { name: g.contactName, email },
        accountId: account.id,
        platform: 'web',
        page: '/projets',
        projectId: null,
        text: g.text,
        rating: null,
        status: 'new',
      });
      if (comment.success)
        out.push({
          ...base,
          tool: 'feedback',
          kind: 'comment',
          payload: comment.data,
          attached: [],
        });
    }
  });
  if (out.length === 0)
    throw new ReviewError(
      502,
      'generation_failed',
      'Le modèle n’a rien produit d’utilisable : réessayez.',
    );
  return out;
}
