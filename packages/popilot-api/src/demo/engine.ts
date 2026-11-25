/**
 * The demo's engine: one world in the browser, its numbered journal, and a live test played at the
 * real rhythm (scenario S1): each arrival lands in its tool, is read, enriched, turned into
 * requests and linked, one at a time; when the N elements of the test are read, the batch groups,
 * updates the tickets, reprioritizes, writes the drafts and « À valider ». What the agent decides
 * is scripted (`s1.ts`); the figures (counts, ARR, loads, costs) are computed from the data.
 */
import {
  arrivalText,
  type Arrival as ScenarioArrival,
  scenario,
} from '@popilot/world-data/scenarios';
import { ApiError } from '../client.ts';
import type { AccountRef, SourceKind, SourceTool } from '../common.ts';
import { channelOf } from '../common.ts';
import type { LiveEvent } from '../live.ts';
import type {
  Arrival,
  Dashboard,
  Draft,
  LiveTest,
  McpTokenInfo,
  PipelineStage,
  ReviewComment,
  ReviewGroup,
  ReviewItem,
  Run,
  Step,
  StepKind,
  Triggers,
} from '../views.ts';
import { autoSend, autoSentFlag } from '../views.ts';
import { DemoClock, worldClockTime, worldIso, worldMs } from './clock.ts';
import {
  JAL_157_CRITERION,
  type ModelCall,
  NEW_GROUPS,
  S1_ARRIVALS,
  S1_BATCH_CALLS,
  S1_DRAFTS,
  S1_NEW_TICKET,
  S1_REVIEW,
  type ScriptedArrival,
  s1TicketChanges,
} from './s1.ts';
import {
  accountRef,
  DEMO_TODAY,
  enrichment,
  initialModel,
  type Model,
  ownerOf,
  PO,
  planLabel,
  requestView,
  sourceOf,
  sourceRef,
} from './world.ts';

/** The world's clock before a test: the morning of the demo, after the validation of 9 h. */
const IDLE_START = `${DEMO_TODAY}T10:58:30+01:00`;

type EventBody = LiveEvent extends infer E
  ? E extends { seq: number; at: string }
    ? Omit<E, 'seq' | 'at'>
    : never
  : never;

/** A quote's exact place in a text, spaces and no-break spaces aside (the source keeps its own). */
export function exactQuote(text: string, quote: string): string {
  if (text.includes(quote)) return quote;
  const norm = (s: string) => s.replace(/[  \s]+/g, ' ').replace(/[’]/g, "'");
  const target = norm(quote);
  const chars: string[] = [];
  const map: number[] = [];
  let prevSpace = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ?? '';
    const isSpace = /[  \s]/.test(c);
    if (isSpace) {
      if (prevSpace) continue;
      chars.push(' ');
      prevSpace = true;
    } else {
      chars.push(c === '’' ? "'" : c);
      prevSpace = false;
    }
    map.push(i);
  }
  const at = chars.join('').indexOf(target);
  if (at < 0) throw new Error(`citation absente de sa source : « ${quote} »`);
  const start = map[at] ?? 0;
  const end = (map[at + target.length - 1] ?? start) + 1;
  return text.slice(start, end);
}

function step(kind: StepKind, label: string): Step {
  return {
    id: kind,
    kind,
    label,
    status: 'pending',
    model: null,
    startedAt: null,
    durationMs: null,
    costUsd: null,
    replayed: false,
    original: null,
    detail: null,
    input: null,
    output: null,
    log: [],
  };
}

const MODEL_ID: Record<string, string> = {
  Haiku: 'claude-haiku',
  Sonnet: 'claude-sonnet',
  Opus: 'claude-opus',
};

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
}

export class DemoEngine {
  model: Model = initialModel();
  readonly clock: DemoClock;
  private seq = 0;
  private events: LiveEvent[] = [];
  private readonly listeners = new Set<(event: LiveEvent) => void>();
  private runs: Run[] = [];
  review: ReviewGroup[] = [];
  private liveTest: LiveTest | null = null;
  private testStartedReal = 0;
  private worldUsed = false;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private queue: Promise<void> = Promise.resolve();
  private current: { label: string; detail: string; runId: string | null } | null = null;
  private dayCostUsd = 0;
  private nextRequest = 127;
  private nextTicket = 166;
  private generation = 1;
  triggers: Triggers = {
    perItem: true,
    batchSize: 6,
    schedule: { enabled: true, days: ['mon', 'wed', 'fri'], time: '08:30' },
    weeklyReview: { enabled: true, day: 'fri', time: '17:00' },
  };
  mcpToken: McpTokenInfo | null = null;
  access = { granted: false, expiresAt: null as string | null };
  private readonly realNow: () => number;

  constructor(options: { speed?: number; realNow?: () => number } = {}) {
    this.realNow = options.realNow ?? (() => Date.now());
    this.clock = new DemoClock(IDLE_START, options.speed ?? 1, this.realNow);
  }

  // ─── Journal ───────────────────────────────────────────────────────────────────────────────

  private emit(body: EventBody): void {
    this.seq += 1;
    const event = { ...body, seq: this.seq, at: this.clock.iso() } as LiveEvent;
    this.events.push(event);
    for (const listener of this.listeners) listener(event);
  }

  lastSeq(): number {
    return this.seq;
  }

  eventsSince(since: number): LiveEvent[] {
    return this.events.filter((e) => e.seq > since);
  }

  listen(listener: (event: LiveEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private later(worldMsDelay: number, fn: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      fn();
    }, this.clock.real(worldMsDelay));
    this.timers.add(timer);
  }

  private wait(worldMsDelay: number): Promise<void> {
    return new Promise((resolve) => this.later(worldMsDelay, resolve));
  }

  /** Stops every timer (a reset, a test's end). */
  dispose(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.listeners.clear();
  }

  /** « Réinitialiser » : the state « avant », a new generation, an empty journal. */
  reset(): { world: string; generation: number } {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.model = initialModel();
    this.events = [];
    this.seq = 0;
    this.runs = [];
    this.review = [];
    this.liveTest = null;
    this.worldUsed = false;
    this.current = null;
    this.dayCostUsd = 0;
    this.nextRequest = 127;
    this.nextTicket = 166;
    this.queue = Promise.resolve();
    this.clock.set(IDLE_START);
    this.generation += 1;
    return { world: 'demo', generation: this.generation };
  }

  isWorldUsed(): boolean {
    return this.worldUsed;
  }

  // ─── Live test ─────────────────────────────────────────────────────────────────────────────

  testView(): LiveTest | null {
    if (!this.liveTest) return null;
    const running = this.liveTest.state === 'running' || this.liveTest.state === 'consolidating';
    return {
      ...this.liveTest,
      elapsedMs: running
        ? Math.round((this.realNow() - this.testStartedReal) * this.clock.speed)
        : this.liveTest.elapsedMs,
    };
  }

  startLiveTest(scenarioId: string): LiveTest {
    if (scenarioId !== 'S1')
      throw new ApiError(
        400,
        'scenario_unavailable',
        'Le jeu de démonstration ne joue que le scénario « Petit » (S1) : les autres arrivent avec l’orchestration.',
      );
    if (this.worldUsed)
      throw new ApiError(
        409,
        'world_used',
        'Ce monde a déjà servi : réinitialisez-le avant un nouveau test, pour que les mêmes arrivées partent du même état.',
      );
    if (this.liveTest && this.liveTest.state !== 'done')
      throw new ApiError(409, 'test_running', 'Un test est déjà en cours.');
    const s = scenario('S1');
    this.worldUsed = true;
    this.clock.set(s.nominalStart);
    this.testStartedReal = this.realNow();
    const tools = [...new Set(s.arrivals.map((a) => a.tool))] as SourceTool[];
    this.liveTest = {
      id: `test-${this.generation}-1`,
      scenarioId: s.id,
      scenarioName: s.name,
      state: 'running',
      size: s.arrivals.length,
      arrived: 0,
      processed: 0,
      startedAt: s.nominalStart,
      elapsedMs: 0,
      playDurationSec: s.playDurationSec,
      tools,
    };
    this.current = {
      label: 'Test en direct lancé',
      detail: `${s.arrivals.length} éléments vont arriver dans ${tools.length} outils`,
      runId: null,
    };
    this.emit({ type: 'test', test: this.testView() as LiveTest });
    this.emitPipeline();
    for (const arrival of s.arrivals)
      this.later(arrival.offsetMs + 600, () => this.deliver(arrival));
    return this.testView() as LiveTest;
  }

  /** An arrival lands in its tool: POpilot's inbox gets it, its run is queued. */
  private deliver(arrival: ScenarioArrival): void {
    const script = S1_ARRIVALS.find((a) => a.id === arrival.id);
    if (!script || !this.liveTest) return;
    const record = this.registerSource(arrival);
    const at = this.clock.iso();
    const owner = this.ownerAccount(arrival, script);
    const item: Arrival = {
      id: `arr-${arrival.id}`,
      seq: this.model.arrivals.length + 1,
      receivedAt: at,
      channel: channelOf(record.kind),
      source: sourceRef(record.tool, record.kind, record.id, null),
      title: record.title,
      author: record.author,
      account: owner,
      text: arrivalText(arrival),
      outcome: 'pending',
      noiseReason: null,
      alertId: null,
      requestIds: [],
      groups: [],
      injection: false,
      isNew: true,
      live: true,
      runId: `run-${arrival.id}`,
    };
    this.model.arrivals.unshift(item);
    this.liveTest.arrived += 1;
    const run: Run = {
      id: `run-${arrival.id}`,
      kind: 'arrival',
      arrivalId: item.id,
      at,
      status: 'queued',
      channel: item.channel,
      title: `${item.source.label} · ${owner?.name ?? item.author.name}`,
      meta: owner ? accountMeta(owner) : item.title,
      steps: [step('read', 'Lecture')],
      durationMs: 0,
      costUsd: 0,
      original: null,
      outcome: null,
    };
    this.runs.unshift(run);
    this.emit({ type: 'arrival', arrivalId: item.id });
    this.emit({ type: 'run', run });
    this.emit({ type: 'test', test: this.testView() as LiveTest });
    this.emitPipeline();
    this.queue = this.queue.then(() => this.process(run, item, script, arrival));
  }

  private registerSource(arrival: ScenarioArrival) {
    const p = arrival.payload;
    const put = (r: Parameters<Model['sources']['set']>[1]) =>
      this.model.sources.set(`${r.kind}:${r.id}`, r);
    switch (arrival.kind) {
      case 'ticket':
        put({
          tool: 'support',
          kind: 'ticket',
          id: arrival.payload.id,
          title: arrival.payload.subject,
          text: arrival.payload.messages[0]?.body ?? '',
          author: {
            name: arrival.payload.requester.name ?? arrival.payload.requester.email ?? 'Inconnu',
            email: arrival.payload.requester.email,
            role: null,
          },
          at: arrival.at,
          accountId: arrival.payload.organization?.accountId ?? null,
        });
        break;
      case 'email':
        for (const m of arrival.attached)
          put({
            tool: 'inbox',
            kind: 'email',
            id: m.id,
            title: m.subject,
            text: m.body,
            author: { name: m.from.name ?? m.from.email, email: m.from.email, role: null },
            at: m.date,
            accountId: null,
          });
        put({
          tool: 'inbox',
          kind: 'email',
          id: arrival.payload.id,
          title: arrival.payload.subject,
          text: arrivalText(arrival),
          author: {
            name: arrival.payload.from.name ?? arrival.payload.from.email,
            email: arrival.payload.from.email,
            role: null,
          },
          at: arrival.at,
          accountId: null,
        });
        break;
      case 'comment':
        put({
          tool: 'feedback',
          kind: 'comment',
          id: arrival.payload.id,
          title: arrival.payload.text.split(/[.!?]/)[0]?.trim() || arrival.payload.text,
          text: arrival.payload.text,
          author: {
            name: arrival.payload.user.name ?? arrival.payload.user.email ?? 'Inconnu',
            email: arrival.payload.user.email,
            role: null,
          },
          at: arrival.at,
          accountId: arrival.payload.accountId,
        });
        break;
      case 'form':
        put({
          tool: 'feedback',
          kind: 'form',
          id: arrival.payload.id,
          title: String(arrival.payload.answers.title ?? 'Formulaire'),
          text: arrivalText(arrival),
          author: {
            name: arrival.payload.user.name ?? arrival.payload.user.email ?? 'Inconnu',
            email: arrival.payload.user.email,
            role: null,
          },
          at: arrival.at,
          accountId: arrival.payload.accountId,
        });
        break;
      default:
        put({
          tool: arrival.tool as SourceTool,
          kind: arrival.kind as SourceKind,
          id: p.id,
          title: arrival.id,
          text: arrivalText(arrival),
          author: { name: arrival.id, email: null, role: null },
          at: arrival.at,
          accountId: null,
        });
    }
    const kind = arrival.kind as SourceKind;
    return (
      sourceOf(this.model, kind, p.id) ?? {
        tool: arrival.tool as SourceTool,
        kind,
        id: p.id,
        title: arrival.id,
        text: '',
        author: { name: arrival.id, email: null, role: null },
        at: arrival.at,
        accountId: null,
      }
    );
  }

  private ownerAccount(arrival: ScenarioArrival, script: ScriptedArrival): AccountRef | null {
    if (script.prospectId) return accountRef(null, script.prospectId);
    const p = arrival.payload as { accountId?: string; organization?: { accountId?: string } };
    const id = p.accountId ?? p.organization?.accountId ?? null;
    return id ? accountRef(id, null) : null;
  }

  private async callStep(
    run: Run,
    s: Step,
    call: ModelCall | null,
    detail: string,
    output?: string,
  ) {
    s.status = 'running';
    s.startedAt = this.clock.iso();
    s.model = call ? call.model : 'code';
    run.status = 'running';
    this.current = { label: s.label, detail: `${run.title}`, runId: run.id };
    this.emit({ type: 'run', run });
    this.emitPipeline();
    const duration = call ? call.durationMs : 120;
    await this.wait(duration);
    s.status = s.kind === 'injection' ? 'warning' : 'done';
    s.durationMs = duration;
    s.costUsd = call ? call.costUsd : 0;
    s.detail = detail;
    s.output = output ?? null;
    if (call && call.model !== ('code' as string)) {
      s.log = [
        `${worldClockTime(worldMs(s.startedAt))}  ${s.kind.padEnd(9)} modèle ${MODEL_ID[call.model] ?? call.model}`,
        `${' '.repeat(10)}jetons  entrée ${call.tokens.input} (cache ${call.tokens.cacheRead}) · sortie ${call.tokens.output}`,
        `${' '.repeat(10)}sortie  ${output ?? detail}`,
      ];
      this.dayCostUsd += call.costUsd;
    }
    run.durationMs += duration;
    run.costUsd = Math.round((run.costUsd + (s.costUsd ?? 0)) * 1e6) / 1e6;
    this.emit({ type: 'run', run });
    if (s.costUsd) this.emit({ type: 'costs', dayUsd: this.dayCostUsd });
  }

  private async process(
    run: Run,
    item: Arrival,
    script: ScriptedArrival,
    arrival: ScenarioArrival,
  ): Promise<void> {
    if (!this.liveTest) return;
    item.outcome = 'reading';
    const text = arrivalText(arrival);
    const read = run.steps[0] as Step;
    read.input = `${item.source.label}, ${text.length} caractères, en français`;
    await this.callStep(run, read, script.read, script.read.detail, script.read.output);
    if (script.outcome === 'noise') {
      const s = step('noise', 'Rien n’est créé');
      s.status = 'skipped';
      s.model = 'code';
      s.detail = `${script.noiseReason ?? 'Sans demande'} : aucune demande, aucun brouillon`;
      run.steps.push(s);
      run.status = 'skipped';
      run.outcome = 'Aucune demande';
      item.outcome = 'noise';
      item.noiseReason = script.noiseReason ?? 'Sans demande';
      this.finishArrival(run);
      return;
    }
    if (script.injection) {
      const s = step('injection', 'Consigne cachée ignorée');
      run.steps.push(s);
      const quote = exactQuote(text, script.injection);
      await this.callStep(
        run,
        s,
        null,
        `« ${quote} » : lue comme du texte, sans effet sur le classement ni la réponse`,
      );
      item.injection = true;
    }
    const enrich = step('enrich', 'Enrichissement');
    run.steps.push(enrich);
    const owner = item.account;
    enrich.input = owner
      ? `Compte ${owner.id}`
      : `Expéditeur ${item.author.email ?? item.author.name}`;
    await this.callStep(
      run,
      enrich,
      null,
      owner
        ? owner.prospect
          ? `Back-office : prospect, ${owner.arrEur.toLocaleString('fr-FR')} € d’ARR potentiel, commercial ${ownerOf(null, owner.id) ?? '—'}`
          : `Back-office : ${planLabel(owner.plan)}, ${owner.arrEur.toLocaleString('fr-FR')} €, ${owner.am ? `AM ${owner.am}` : 'self-serve'}`
        : 'Aucun compte retrouvé',
      owner ? `${owner.name} · santé ${owner.health ?? '—'}/100` : undefined,
    );
    const create = step(
      'request',
      script.requests.length > 1 ? 'Demandes créées' : 'Demande créée',
    );
    run.steps.push(create);
    const created = script.requests.map((r) => {
      const quote = exactQuote(text, r.quote);
      const id = `D-${String(this.nextRequest++).padStart(4, '0')}`;
      const src = this.requestSource(arrival);
      this.model.requests.push({
        id,
        quote,
        statement: r.statement,
        groupId: r.group.startsWith('G-') ? r.group : 'G-01',
        source: src,
        expressedAt: arrival.attached[0]?.date ?? arrival.at,
        receivedAt: this.clock.iso(),
        createdAt: this.clock.iso(),
        author: {
          name: item.author.name,
          email: item.author.email ?? `${item.author.name}@inconnu.example`,
        },
        accountId: owner && !owner.prospect ? owner.id : null,
        prospectId: owner?.prospect ? owner.id : null,
        type: r.type,
        urgency: r.urgency,
        sentiment: r.sentiment,
        signals: r.signals,
        status: r.status,
        reply: null,
      } as Model['requests'][number]);
      return { id, quote, script: r };
    });
    item.requestIds = created.map((c) => c.id);
    await this.callStep(
      run,
      create,
      null,
      created.map((c) => `« ${c.quote} »`).join(' · '),
      `${created.length} ${created.length > 1 ? 'demandes' : 'demande'} : ${created.map((c) => c.id).join(', ')}`,
    );
    const link = step('link', 'Rattachement');
    run.steps.push(link);
    for (const c of created) {
      let groupId = c.script.group;
      const fresh = NEW_GROUPS.find((g) => g.key === groupId);
      if (fresh) {
        groupId = fresh.id;
        if (!this.model.groups.some((g) => g.id === fresh.id))
          this.model.groups.push({
            id: fresh.id,
            title: fresh.title,
            description: fresh.description,
            kind: fresh.kind,
            area: fresh.area,
            status: fresh.status,
            ticketIds: [],
            createdAt: this.clock.iso(),
            updatedAt: this.clock.iso(),
            needsClarification: fresh.needsClarification,
            note: fresh.note,
          });
      }
      const r = this.model.requests.find((x) => x.id === c.id);
      if (r) r.groupId = groupId;
      const g = this.model.groups.find((x) => x.id === groupId);
      if (g) g.updatedAt = this.clock.iso();
      item.groups.push({ id: groupId, title: g?.title ?? groupId, isNew: Boolean(fresh) });
    }
    await this.callStep(run, link, script.link ?? null, script.link?.detail ?? 'Rattachée');
    run.status = item.injection ? 'warning' : 'done';
    run.outcome = item.injection
      ? 'Consigne cachée ignorée'
      : `${created.length} ${created.length > 1 ? 'demandes' : 'demande'}`;
    item.outcome = script.outcome === 'clarify' ? 'clarify' : 'requests';
    this.finishArrival(run);
  }

  private requestSource(arrival: ScenarioArrival) {
    if (arrival.kind === 'email' && arrival.attached[0])
      return {
        tool: 'inbox' as const,
        kind: 'email' as const,
        id: arrival.attached[0].id,
        via: arrival.payload.id,
      };
    return {
      tool: arrival.tool,
      kind: arrival.kind,
      id: arrival.payload.id,
      via: null,
    } as Model['requests'][number]['source'];
  }

  private finishArrival(run: Run): void {
    if (!this.liveTest) return;
    this.liveTest.processed += 1;
    this.emit({ type: 'run', run });
    this.emit({ type: 'data', changed: ['requests', 'groups'] });
    const waiting = this.liveTest.processed;
    if (
      waiting >= Math.min(this.triggers.batchSize, this.liveTest.size) &&
      waiting === this.liveTest.size
    ) {
      this.liveTest.state = 'consolidating';
      this.current = {
        label: 'Consolidation',
        detail: `${waiting} éléments lus attendent : regroupement, tickets, repriorisation, brouillons`,
        runId: null,
      };
      this.emit({ type: 'test', test: this.testView() as LiveTest });
      this.emitPipeline();
      this.queue = this.queue.then(() => this.batch());
    } else {
      this.current = {
        label: 'En attente',
        detail: `${waiting} sur ${this.liveTest.size} lus ; la consolidation part à ${Math.min(this.triggers.batchSize, this.liveTest.size)}`,
        runId: null,
      };
      this.emit({ type: 'test', test: this.testView() as LiveTest });
      this.emitPipeline();
    }
  }

  // ─── The batch (N elements read) ───────────────────────────────────────────────────────────

  private async batch(): Promise<void> {
    if (!this.liveTest) return;
    const run: Run = {
      id: `run-batch-${this.generation}`,
      kind: 'batch',
      arrivalId: null,
      at: this.clock.iso(),
      status: 'running',
      channel: null,
      title: `Consolidation des ${this.liveTest.size} éléments du test`,
      meta: `Déclencheur : ${this.triggers.batchSize} éléments lus en attente`,
      steps: (['group', 'ticket', 'reprioritize', 'draft', 'review'] as const).map((k) =>
        step(k, S1_BATCH_CALLS[k].label),
      ),
      durationMs: 0,
      costUsd: 0,
      original: null,
      outcome: null,
    };
    this.runs.unshift(run);
    this.emit({ type: 'run', run });
    for (const s of run.steps) {
      const call = S1_BATCH_CALLS[s.kind as keyof typeof S1_BATCH_CALLS];
      s.input =
        s.kind === 'group'
          ? '6 demandes nouvelles, 23 groupes'
          : s.kind === 'ticket'
            ? 'Groupes touchés, tickets liés, doc produit'
            : s.kind === 'reprioritize'
              ? 'Roadmap, capacité du cycle (64 points), règle d’équilibre'
              : s.kind === 'draft'
                ? '5 demandes à répondre, règles de routage'
                : 'Tout ce qui a changé depuis la validation de 9 h';
      await this.callStep(
        run,
        s,
        call.model === ('code' as string) ? null : call,
        call.detail,
        call.output,
      );
      if (s.kind === 'ticket') this.applyTickets();
      if (s.kind === 'reprioritize') this.applyRoadmap();
      if (s.kind === 'review') this.writeReview();
    }
    run.status = 'done';
    run.outcome = '15 éléments à valider';
    this.liveTest.state = 'done';
    this.liveTest.elapsedMs = Math.round(
      (this.realNow() - this.testStartedReal) * this.clock.speed,
    );
    this.current = {
      label: 'Test terminé',
      detail: `${this.review.length} groupes, ${this.review.reduce((s, g) => s + g.items.length, 0)} éléments attendent votre validation`,
      runId: null,
    };
    this.emit({ type: 'run', run });
    this.emit({ type: 'test', test: this.testView() as LiveTest });
    this.emit({ type: 'data', changed: ['requests', 'groups', 'tickets', 'prioritization'] });
    this.emitReview();
    this.emitPipeline();
  }

  private ticket(id: string) {
    return this.model.tickets.find((t) => t.id === id);
  }

  private applyTickets(): void {
    const nereis = accountRef('ACC-004', null);
    const jal157 = this.ticket('JAL-157');
    const jal135 = this.ticket('JAL-135');
    const changes = s1TicketChanges({
      jal157: jal157?.justification ?? '',
      jal135: jal135?.justification ?? '',
      nereisArr: `${(nereis?.arrEur ?? 0).toLocaleString('fr-FR')} €`,
    });
    const now = this.clock.iso();
    const today = now.slice(0, 10);
    if (jal157?.story) {
      jal157.justification = changes['JAL-157']?.[0]?.after ?? jal157.justification;
      jal157.story.acceptanceCriteria.push({
        title: JAL_157_CRITERION.title,
        kind: JAL_157_CRITERION.kind,
        steps: JAL_157_CRITERION.steps,
        requestIds: [this.requestOf('S1-01')].filter((x): x is string => x !== null),
      });
      jal157.updatedAt = today;
      if (jal157.rice) {
        // One more account (Néréis): the reach and the score move with it, computed.
        const rice = jal157.rice;
        rice.reach += 1;
        rice.score =
          Math.round(((rice.reach * rice.impact * rice.confidence) / rice.effortWeeks) * 10) / 10;
      }
      this.model.newCriteria.set('JAL-157', new Set([JAL_157_CRITERION.title]));
    }
    if (jal135) {
      jal135.priority = 3;
      jal135.moscow = 'must';
      jal135.horizon = 'short';
      const v1 = jal135.versions.find((v) => v.label === 'V1');
      if (v1) {
        v1.horizon = 'short';
        v1.moscow = 'must';
      }
      jal135.justification = changes['JAL-135']?.[2]?.after ?? jal135.justification;
      jal135.updatedAt = today;
    }
    const jal147 = this.ticket('JAL-147');
    if (jal147) {
      const v1 = jal147.versions.find((v) => v.label === 'V1');
      if (v1) v1.horizon = 'medium';
      jal147.horizon = 'medium';
      jal147.updatedAt = today;
    }
    const group = NEW_GROUPS.find((g) => g.key === S1_NEW_TICKET.group);
    const reqId = this.requestOf('S1-05');
    if (group && !this.ticket(S1_NEW_TICKET.id)) {
      const reach = 1;
      this.model.tickets.push({
        id: S1_NEW_TICKET.id,
        title: S1_NEW_TICKET.title,
        summary: S1_NEW_TICKET.summary,
        description: S1_NEW_TICKET.description,
        type: 'bug',
        area: group.area,
        status: 'ready',
        priority: 3,
        moscow: 'must',
        horizon: 'short',
        justification: S1_NEW_TICKET.justification.replace('[D-0131]', `[${reqId ?? 'D-0131'}]`),
        groupIds: [group.id],
        parentId: null,
        mergedInto: null,
        dependsOn: [],
        objectiveIds: [],
        storyPoints: 2,
        versions: [
          {
            label: 'V1',
            title: S1_NEW_TICKET.version.title,
            scope: null,
            points: 2,
            horizon: 'short',
            moscow: 'must',
            status: 'todo',
            costEstimateUSD: S1_NEW_TICKET.version.costEstimateUSD,
          },
        ],
        rice: {
          reach,
          impact: 1,
          confidence: 0.8,
          effortPoints: 2,
          effortWeeks: Math.round((2 / 13) * 100) / 100,
          score: Math.round(((reach * 1 * 0.8) / (2 / 13)) * 10) / 10,
        },
        costEstimateUSD: S1_NEW_TICKET.version.costEstimateUSD,
        costActualUSD: null,
        isReference: false,
        labels: ['régression', 'export'],
        createdAt: today,
        updatedAt: today,
        deliveredAt: null,
        origin: 'popilot',
        story: null,
      } as Model['tickets'][number]);
      const g = this.model.groups.find((x) => x.id === group.id);
      if (g) g.ticketIds = [S1_NEW_TICKET.id];
    }
    for (const [id, list] of Object.entries(changes)) {
      this.model.ticketChanges.set(id, {
        action: id === S1_NEW_TICKET.id ? 'created' : 'updated',
        changes: list,
      });
      this.model.ticketHistory.set(id, [
        {
          at: now,
          by: 'agent',
          label:
            id === S1_NEW_TICKET.id
              ? 'Créé par l’agent, à valider'
              : 'Mis à jour par l’agent, à valider',
        },
      ]);
    }
  }

  private applyRoadmap(): void {
    const entries = this.model.roadmap.entries;
    const v147 = entries.find((e) => e.ticketId === 'JAL-147' && e.version === 'V1');
    const v135 = entries.find((e) => e.ticketId === 'JAL-135' && e.version === 'V1');
    if (v147 && v135) {
      const shortRank = v147.rank;
      v147.horizon = 'medium';
      v147.rank = v135.rank - 0.5;
      v135.horizon = 'short';
      v135.moscow = 'must';
      v135.rank = shortRank - 0.5;
    }
    if (!entries.some((e) => e.ticketId === S1_NEW_TICKET.id))
      entries.push({
        horizon: 'short',
        rank: 2.5,
        ticketId: S1_NEW_TICKET.id,
        version: 'V1',
        points: 2,
        moscow: 'must',
      });
    for (const horizon of ['short', 'medium', 'long'] as const) {
      entries
        .filter((e) => e.horizon === horizon)
        .sort((a, b) => a.rank - b.rank)
        .forEach((e, i) => {
          e.rank = i + 1;
        });
    }
  }

  private requestOf(arrivalId: string, index = 0): string | null {
    return this.model.arrivals.find((a) => a.id === `arr-${arrivalId}`)?.requestIds[index] ?? null;
  }

  private writeReview(): void {
    const at = this.clock.iso();
    this.review = S1_REVIEW.map((def, gi) => {
      const items: ReviewItem[] = [];
      const links = (ids: string[]) =>
        ids.map((id) => ({
          label: id,
          url: `popilot.app/${id.startsWith('JAL-') ? 'tickets' : id.startsWith('G-') ? 'groupes' : 'demandes'}/${id}`,
        }));
      for (const arrivalId of def.arrivals) {
        const arrival = this.model.arrivals.find((a) => a.id === `arr-${arrivalId}`);
        for (const requestId of arrival?.requestIds ?? []) {
          const r = this.model.requests.find((x) => x.id === requestId);
          if (!r) continue;
          const view = requestView(this.model, r);
          const fresh = NEW_GROUPS.some((g) => g.id === r.groupId);
          const before = this.model.requests.filter(
            (x) =>
              x.groupId === r.groupId &&
              worldMs(x.createdAt) <= worldMs(this.model.lastValidationAt),
          ).length;
          items.push({
            kind: 'request',
            id: `ri-${requestId}`,
            groupId: def.id,
            validated: false,
            validatedAt: null,
            rejected: false,
            rejectedAt: null,
            flag: r.signals.includes('injection')
              ? (def.flags.request ?? 'Consigne cachée signalée')
              : null,
            links: links([r.id, r.groupId]),
            request: view,
            joined: { groupId: r.groupId, groupTitle: view.groupTitle, isNewGroup: fresh, before },
            sourceText: sourceOf(this.model, r.source.kind, r.source.id)?.text ?? r.quote,
            enrichment: enrichment(this.model, r),
          });
        }
      }
      for (const ticketId of def.tickets) {
        const t = this.ticket(ticketId);
        const change = this.model.ticketChanges.get(ticketId);
        if (!t || !change) continue;
        const original =
          ticketId === 'JAL-135' ? { moscow: 'should', priority: 2, horizon: 'medium' } : null;
        items.push({
          kind: 'ticket',
          id: `ti-${ticketId}`,
          groupId: def.id,
          validated: false,
          validatedAt: null,
          rejected: false,
          rejectedAt: null,
          flag: def.flags[ticketId] ?? null,
          links: links([ticketId, ...t.groupIds]),
          ticketId,
          title: t.title,
          action: change.action,
          changes: change.changes,
          reason: change.changes[0]?.why ?? null,
          moscow: {
            before:
              change.action === 'created'
                ? null
                : ((original?.moscow ?? t.moscow) as typeof t.moscow),
            after: t.moscow,
          },
          priority: {
            before:
              change.action === 'created'
                ? null
                : ((original?.priority ?? t.priority) as typeof t.priority),
            after: t.priority,
          },
          horizon: {
            before:
              change.action === 'created'
                ? null
                : ticketId === 'JAL-147'
                  ? 'short'
                  : ((original?.horizon ?? t.horizon) as typeof t.horizon),
            after: t.horizon,
          },
        });
      }
      for (const arrivalId of def.arrivals) {
        const d = S1_DRAFTS.find((x) => x.arrival === arrivalId);
        if (!d) continue;
        const arrival = this.model.arrivals.find((a) => a.id === `arr-${arrivalId}`);
        const draft: Draft = {
          mode: d.mode,
          rule: d.rule,
          to: d.to,
          account: arrival?.account ?? null,
          via: d.via,
          subject: d.subject,
          body: d.body,
          hypotheses: d.hypotheses,
          requestIds: arrival?.requestIds ?? [],
          // An internal mail leaves on its own (`autoSend`, 25/11): shown, nothing to decide.
          delivery: autoSend(d)
            ? { state: 'delivered', at, label: `Envoyé d’office : ${d.via.label}` }
            : { state: 'draft', at: null, label: null },
          edited: false,
          auto: autoSend(d),
        };
        items.push({
          kind: 'draft',
          id: `di-${arrivalId}`,
          groupId: def.id,
          validated: draft.auto,
          validatedAt: draft.auto ? at : null,
          rejected: false,
          rejectedAt: null,
          flag: draft.auto ? autoSentFlag(d.to) : null,
          links: links(arrival?.requestIds ?? []),
          draft,
        });
      }
      const accounts = new Map<string, AccountRef>();
      for (const it of items)
        if (it.kind === 'request' && it.request.account)
          accounts.set(it.request.account.id, it.request.account);
      const comments: ReviewComment[] = [];
      if (def.id === 'rg-audit-varenne')
        comments.push({
          id: `c-${def.id}-agent`,
          author: 'Agent POpilot',
          role: 'Agent',
          agent: true,
          at,
          body: 'J’ai gardé le SSO tel quel : il était déjà en Must. Si vous préférez sortir autre chose du cycle que le masquage des temps aux invités, dites-le ici : je recalcule la capacité.',
          itemId: null,
          followUp: null,
        });
      return {
        id: def.id,
        title: def.title,
        category: def.category,
        tone: def.tone,
        isNew: def.isNew,
        summary: def.summary,
        explanation: def.explanation,
        since: this.model.lastValidationAt,
        updatedAt: worldIso(worldMs(at) - gi * 1000),
        validated: false,
        validatedAt: null,
        rejected: false,
        stake: null,
        items,
        comments,
        stats: {
          requests: items.filter((i) => i.kind === 'request').length,
          ticketsCreated: items.filter((i) => i.kind === 'ticket' && i.action === 'created').length,
          ticketsUpdated: items.filter((i) => i.kind === 'ticket' && i.action === 'updated').length,
          drafts: items.filter((i) => i.kind === 'draft' && !i.draft.auto).length,
          autoSent: items.filter((i) => i.kind === 'draft' && i.draft.auto).length,
          accounts: [...accounts.values()].filter((a) => !a.prospect).map((a) => a.name),
          arrEur: [...accounts.values()]
            .filter((a) => !a.prospect)
            .reduce((s, a) => s + a.arrEur, 0),
          prospects: [...accounts.values()].filter((a) => a.prospect).map((a) => a.name),
          prospectArrEur: [...accounts.values()]
            .filter((a) => a.prospect)
            .reduce((s, a) => s + a.arrEur, 0),
          pending: items.filter((i) => !i.validated).length,
          rejected: 0,
        },
      };
    });
  }

  // ─── À valider ─────────────────────────────────────────────────────────────────────────────

  private groupOf(itemId: string): { group: ReviewGroup; item: ReviewItem } {
    for (const group of this.review) {
      const item = group.items.find((i) => i.id === itemId);
      if (item) return { group, item };
    }
    throw new ApiError(404, 'not_found', `Élément inconnu : ${itemId}.`);
  }

  private setValidated(item: ReviewItem, validated: boolean): void {
    if (validated && item.rejected) this.setRejected(item, false);
    item.validated = validated;
    item.validatedAt = validated ? this.clock.iso() : null;
    if (item.kind === 'draft')
      item.draft.delivery = validated
        ? {
            state: 'delivered',
            at: this.clock.iso(),
            label: `Posé : ${item.draft.via.label} (rien ne part de la démo)`,
          }
        : { state: 'draft', at: null, label: null };
    if (item.kind === 'ticket') {
      const change = this.model.ticketChanges.get(item.ticketId);
      const history = this.model.ticketHistory.get(item.ticketId) ?? [];
      if (validated && change) {
        this.model.ticketChanges.delete(item.ticketId);
        this.validatedChanges.set(item.ticketId, change);
        history.unshift({ at: this.clock.iso(), by: 'po', label: 'Validé par Camille' });
      } else if (!validated) {
        const kept = this.validatedChanges.get(item.ticketId);
        if (kept) this.model.ticketChanges.set(item.ticketId, kept);
        history.shift();
      }
      this.model.ticketHistory.set(item.ticketId, history);
    }
  }

  private validatedChanges = new Map<
    string,
    { action: 'created' | 'updated'; changes: import('../views.ts').Change[] }
  >();

  /** A refusal in the demo: the element is marked, its draft not posted (the figures stay). */
  private setRejected(item: ReviewItem, rejected: boolean): void {
    if (rejected && item.validated) this.setValidated(item, false);
    item.rejected = rejected;
    item.rejectedAt = rejected ? this.clock.iso() : null;
    if (item.kind === 'draft')
      item.draft.delivery = rejected
        ? { state: 'rejected', at: this.clock.iso(), label: 'Refusé : rien ne part' }
        : { state: 'draft', at: null, label: null };
  }

  private settle(group: ReviewGroup): void {
    const decided = group.items.every((i) => i.validated || i.rejected);
    group.validated = decided && group.items.some((i) => i.validated);
    group.validatedAt = group.validated ? this.clock.iso() : null;
    group.rejected = group.items.length > 0 && group.items.every((i) => i.rejected);
    group.stats.pending = group.items.filter((i) => !i.validated && !i.rejected).length;
    group.stats.rejected = group.items.filter((i) => i.rejected).length;
  }

  private refusalNote(group: ReviewGroup, comment: string | null, itemId: string | null): void {
    if (!comment) return;
    group.comments.push({
      id: `c-${group.id}-${group.comments.length + 1}`,
      author: 'Camille Martin',
      role: 'Product Owner',
      agent: false,
      at: this.clock.iso(),
      body: comment,
      itemId,
      followUp: { label: 'Refus noté : repris à la prochaine consolidation', ticketId: null },
    });
  }

  rejectItem(itemId: string, rejected: boolean, comment: string | null): ReviewGroup {
    const { group, item } = this.groupOf(itemId);
    if (item.kind === 'draft' && item.draft.auto)
      throw new ApiError(
        409,
        'auto_sent',
        `Mail interne envoyé d’office à ${item.draft.to.name} : il est parti, rien à refuser.`,
      );
    this.setRejected(item, rejected);
    if (rejected) this.refusalNote(group, comment, itemId);
    this.settle(group);
    this.afterReviewChange();
    return group;
  }

  rejectGroup(groupId: string, rejected: boolean, comment: string | null): ReviewGroup {
    const group = this.review.find((g) => g.id === groupId);
    if (!group) throw new ApiError(404, 'not_found', `Groupe inconnu : ${groupId}.`);
    for (const item of group.items)
      if (item.rejected !== rejected && !(item.kind === 'draft' && item.draft.auto))
        this.setRejected(item, rejected);
    if (rejected) this.refusalNote(group, comment, null);
    this.settle(group);
    this.afterReviewChange();
    return group;
  }

  validateItem(itemId: string, validated: boolean): ReviewGroup {
    const { group, item } = this.groupOf(itemId);
    if (!validated && item.kind === 'draft' && item.draft.auto)
      throw new ApiError(
        409,
        'auto_sent',
        `Mail interne envoyé d’office à ${item.draft.to.name} : il est parti, rien à reprendre.`,
      );
    this.setValidated(item, validated);
    group.validated = group.items.every((i) => i.validated);
    group.validatedAt = group.validated ? this.clock.iso() : null;
    this.afterReviewChange();
    return group;
  }

  validateGroup(groupId: string, validated: boolean): ReviewGroup {
    const group = this.review.find((g) => g.id === groupId);
    if (!group) throw new ApiError(404, 'not_found', `Groupe inconnu : ${groupId}.`);
    for (const item of group.items)
      if (item.validated !== validated && !(item.kind === 'draft' && item.draft.auto))
        this.setValidated(item, validated);
    group.validated = validated;
    group.validatedAt = validated ? this.clock.iso() : null;
    this.afterReviewChange();
    return group;
  }

  comment(groupId: string, body: string, itemId: string | null): ReviewGroup {
    const group = this.review.find((g) => g.id === groupId);
    if (!group) throw new ApiError(404, 'not_found', `Groupe inconnu : ${groupId}.`);
    const id = `JAL-${this.nextTicket++}`;
    const tickets = group.items.flatMap((i) => (i.kind === 'ticket' ? [i.ticketId] : []));
    const groupIds = [
      ...new Set(group.items.flatMap((i) => (i.kind === 'request' ? [i.request.groupId] : []))),
    ];
    const today = this.clock.iso().slice(0, 10);
    const area = this.model.groups.find((g) => g.id === groupIds[0])?.area ?? 'plateforme';
    this.model.tickets.push({
      id,
      title: `Suite : ${body.length > 70 ? `${body.slice(0, 67)}…` : body}`,
      summary: body,
      description: `**Origine.** Commentaire de Camille sur « ${group.title} » (${this.clock.iso().slice(11, 16)}), mot pour mot :\n\n> ${body}\n\n**Lié à** : ${[...tickets, ...groupIds].join(', ') || group.title}.`,
      type: 'improvement',
      area,
      status: 'idea',
      priority: null,
      moscow: null,
      horizon: null,
      justification: null,
      groupIds,
      parentId: tickets[0] ?? null,
      mergedInto: null,
      dependsOn: [],
      objectiveIds: [],
      storyPoints: null,
      versions: [],
      rice: null,
      costEstimateUSD: null,
      costActualUSD: null,
      isReference: false,
      labels: ['suite'],
      createdAt: today,
      updatedAt: today,
      deliveredAt: null,
      origin: 'popilot',
      story: null,
    } as unknown as Model['tickets'][number]);
    this.model.ticketChanges.set(id, { action: 'created', changes: [] });
    group.comments.push({
      id: `c-${group.id}-${group.comments.length + 1}`,
      author: PO.name,
      role: 'PO',
      agent: false,
      at: this.clock.iso(),
      body,
      itemId,
      followUp: {
        label: `Suite notée : ${id}, liée au groupe, sans bloquer la validation`,
        ticketId: id,
      },
    });
    this.afterReviewChange();
    this.emit({ type: 'data', changed: ['tickets'] });
    return group;
  }

  editDraft(itemId: string, subject: string, body: string): ReviewGroup {
    const { group, item } = this.groupOf(itemId);
    if (item.kind !== 'draft')
      throw new ApiError(400, 'not_a_draft', 'Seul un brouillon se modifie.');
    // « Enregistrer » without a change marks nothing (25/11).
    if (subject === item.draft.subject && body === item.draft.body) return group;
    item.draft.subject = subject;
    item.draft.body = body;
    item.draft.edited = true;
    this.afterReviewChange();
    return group;
  }

  private afterReviewChange(): void {
    this.worldUsed = true;
    this.emitReview();
    this.emitPipeline();
  }

  reviewCounts() {
    const items = this.review.flatMap((g) => g.items);
    return {
      groups: this.review.length,
      items: items.length,
      pending: items.filter((i) => !i.validated).length,
      drafts: items.filter((i) => i.kind === 'draft' && !i.validated).length,
      autoSent: items.filter((i) => i.kind === 'draft' && i.draft.auto).length,
    };
  }

  private emitReview(): void {
    this.emit({ type: 'review', counts: this.reviewCounts() });
  }

  // ─── Dashboard ─────────────────────────────────────────────────────────────────────────────

  private pipeline(): PipelineStage[] {
    const t = this.liveTest;
    const live = this.model.arrivals.filter((a) => a.live);
    const read = live.filter((a) => a.outcome !== 'pending' && a.outcome !== 'reading');
    const noise = read.filter((a) => a.outcome === 'noise').length;
    const enriched = read.filter((a) => a.outcome !== 'noise' && a.account).length;
    const requests = live.reduce((s, a) => s + a.requestIds.length, 0);
    const groups = new Set(live.flatMap((a) => a.groups.map((g) => g.id)));
    const newGroups = live.flatMap((a) => a.groups).filter((g) => g.isNew).length;
    const changes = [...this.model.ticketChanges.values(), ...this.validatedChanges.values()];
    const created = changes.filter((c) => c.action === 'created' && c.changes.length > 0).length;
    const updated = changes.filter((c) => c.action === 'updated').length;
    const counts = this.reviewCounts();
    const batchDone = t?.state === 'done';
    const consolidating = t?.state === 'consolidating';
    const state = (done: boolean, running: boolean) =>
      done ? 'done' : running ? 'running' : ('pending' as const);
    const arrivedAll = t ? t.arrived === t.size : false;
    const readAll = t ? t.processed === t.size : false;
    return [
      {
        id: 'arrived',
        label: 'Arrivés',
        value: t?.arrived ?? 0,
        note: t ? `${t.size} prévus` : 'aucun test',
        state: state(arrivedAll, Boolean(t) && !arrivedAll),
      },
      {
        id: 'read',
        label: 'Lus',
        value: read.length,
        note: noise ? `${noise} bruit écarté` : 'demande ou bruit ?',
        state: state(readAll, Boolean(t) && !readAll),
      },
      {
        id: 'enriched',
        label: 'Enrichis',
        value: enriched,
        note: 'back-office, usage',
        state: state(readAll, Boolean(t) && !readAll),
      },
      {
        id: 'requests',
        label: 'Demandes',
        value: requests,
        note: 'mot pour mot',
        state: state(readAll, Boolean(t) && !readAll),
      },
      {
        id: 'groups',
        label: 'Groupes',
        value: groups.size,
        note: newGroups ? `dont ${newGroups} nouveau${newGroups > 1 ? 'x' : ''}` : 'rattachements',
        state: state(batchDone || (consolidating && false), Boolean(consolidating)),
      },
      {
        id: 'tickets',
        label: 'Tickets',
        value: created + updated,
        note: created + updated ? `${created} créé · ${updated} mis à jour` : 'à la consolidation',
        state: state(batchDone, Boolean(consolidating)),
      },
      {
        id: 'review',
        label: 'À valider',
        value: counts.pending,
        note: counts.items
          ? `${counts.groups} groupes · ${counts.drafts} brouillons`
          : 'rien en attente',
        state: state(batchDone, false),
      },
    ];
  }

  private emitPipeline(): void {
    this.emit({ type: 'pipeline', pipeline: this.pipeline(), current: this.current });
  }

  dashboard(): Dashboard {
    const today = this.model.arrivals.filter((a) => a.receivedAt.startsWith(DEMO_TODAY));
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = worldIso(worldMs(`${DEMO_TODAY}T12:00:00+01:00`) - (6 - i) * 86_400_000).slice(
        0,
        10,
      );
      return this.model.arrivals.filter((a) => a.receivedAt.startsWith(d));
    });
    const reqToday = today.reduce((s, a) => s + a.requestIds.length, 0);
    const noiseToday = today.filter((a) => a.outcome === 'noise').length;
    const counts = this.reviewCounts();
    const steps = this.runs
      .flatMap((r) => r.steps)
      .filter((s) => s.status !== 'pending' && s.status !== 'running');
    const modelSteps = steps.filter((s) => s.model && s.model !== 'code');
    const hours = ['8 h', '9 h', '10 h', '11 h', '12 h', '13 h', '14 h'];
    const throughput = hours.map(
      (_, i) => today.filter((a) => Number(a.receivedAt.slice(11, 13)) === 8 + i).length,
    );
    const costByLabel = new Map<string, number>();
    for (const s of steps)
      if (s.costUsd) costByLabel.set(s.label, (costByLabel.get(s.label) ?? 0) + s.costUsd);
    const week = days.flat();
    const channelCounts = new Map<string, number>();
    for (const a of week) channelCounts.set(a.channel, (channelCounts.get(a.channel) ?? 0) + 1);
    const CHANNEL_LABEL: Record<string, string> = {
      support: 'Tickets support',
      mail: 'Mails',
      inapp: 'Commentaires in-app',
      nps: 'Réponses NPS',
      note: 'Notes commerciales',
      social: 'Mentions publiques',
      form: 'Formulaires',
    };
    const models = new Map<string, number>();
    for (const s of modelSteps) models.set(s.model ?? '', (models.get(s.model ?? '') ?? 0) + 1);
    const calls = [
      ...S1_ARRIVALS.flatMap((a) => [a.read, ...(a.link ? [a.link] : [])]),
      ...Object.values(S1_BATCH_CALLS),
    ];
    const done = new Set(modelSteps.map((s) => s.durationMs));
    const usedCalls = calls.filter((c) => done.has(c.durationMs));
    const input = usedCalls.reduce((s, c) => s + c.tokens.input, 0);
    const cache = usedCalls.reduce((s, c) => s + c.tokens.cacheRead, 0);
    const quotes = this.model.requests.filter(
      (r) => worldMs(r.createdAt) > worldMs(this.model.lastValidationAt),
    );
    const scheduleNext = this.triggers.schedule.enabled
      ? `${DEMO_TODAY.slice(0, 8)}30T${this.triggers.schedule.time}:00+01:00`
      : null;
    const pendingRead =
      this.liveTest && this.liveTest.state === 'running' ? this.liveTest.processed : 0;
    return {
      seq: this.seq,
      now: this.clock.iso(),
      po: PO,
      lastValidationAt: this.model.lastValidationAt,
      liveTest: this.testView(),
      pipeline: this.pipeline(),
      current: this.current,
      runs: this.runs.map((r) => structuredClone(r)),
      kpis: {
        read: {
          value: today.length,
          trend: days.map((d) => d.length),
          delta: this.liveTest ? `+${this.liveTest.arrived}` : null,
          note: this.liveTest ? 'dont le test en direct' : 'depuis minuit',
        },
        requests: {
          value: reqToday,
          trend: days.map((d) => d.reduce((s, a) => s + a.requestIds.length, 0)),
          delta: `${noiseToday} ${noiseToday > 1 ? 'bruits' : 'bruit'}`,
          note: 'écartés sans rien créer',
        },
        toValidate: {
          value: counts.pending,
          trend: [0, 0, 0, 0, 0, 0, counts.pending],
          delta: counts.items ? `${counts.groups} groupes` : null,
          note: counts.items ? `dont ${counts.drafts} brouillons` : 'tout est validé',
        },
        costTodayUsd: {
          value: Math.round(this.dayCostUsd * 10_000) / 10_000,
          trend: [0, 0, 0, 0, 0, 0, this.dayCostUsd],
          delta: `${(Math.round((this.dayCostUsd / 20) * 1000) / 10).toLocaleString('fr-FR')} %`,
          note: 'du plafond de 20 $ (simulé)',
        },
      },
      charts: {
        throughput: { labels: hours, values: throughput },
        costByStep: {
          labels: [...costByLabel.keys()],
          values: [...costByLabel.values()].map((v) => Math.round(v * 10_000) / 10_000),
        },
        originalCostByStep: { labels: [], values: [] },
        arrivalsByChannel: [...channelCounts]
          .sort((a, b) => b[1] - a[1])
          .map(([channel, value]) => ({
            channel: channel as Arrival['channel'],
            label: CHANNEL_LABEL[channel] ?? channel,
            value,
          })),
      },
      llmops: {
        calls: modelSteps.length,
        replayed: 0,
        errors: 0,
        models: [...models].map(([model, n]) => ({ model, calls: n })),
        latency: {
          p50Ms: percentile(
            modelSteps.map((s) => s.durationMs ?? 0),
            50,
          ),
          p95Ms: percentile(
            modelSteps.map((s) => s.durationMs ?? 0),
            95,
          ),
        },
        cacheRatio: input === 0 ? 0 : cache / input,
        quotes: { exact: quotes.length, total: quotes.length },
        injections: this.model.arrivals.filter((a) => a.live && a.injection).length,
        original: null,
        mode: 'demo',
      },
      triggers: { ...this.triggers, pending: pendingRead, nextScheduledAt: scheduleNext },
      costs: { dayUsd: this.dayCostUsd, dayCapUsd: 20, weekUsd: this.dayCostUsd, weekCapUsd: 50 },
      review: counts,
      errors: { steps: 0, runs: 0, last: null },
      alerts: [],
    };
  }
}

function accountMeta(a: AccountRef): string {
  const arr = `${a.arrEur.toLocaleString('fr-FR')} €`;
  if (a.prospect) return `Prospect · ${arr} d’ARR potentiel`;
  return `${planLabel(a.plan)} · ${arr}${a.am ? ` · AM : ${a.am}` : ' · self-serve'}`;
}
