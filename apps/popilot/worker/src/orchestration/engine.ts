/**
 * POpilot's orchestration for one world (cahier V2 § 3, architecture § 6): the inbox (the tools'
 * change feeds, read from a cursor per tool when the gateway signals a write, when the dashboard
 * connects and every hour), the per-item trigger (a task by steps: read, enrich and the requests word
 * for word, link to a group), the batch trigger (at N waiting, at the hour, or asked by the MCP: a
 * consolidation by steps, `batch.ts`), the live journal of the dashboard.
 *
 * Every step is one alarm of `AgentWorld` and one model call at most (`TaskRegistry`, `startTask`),
 * so a run survives a restart and stays within the free plan's limits. The order of the inbox is the
 * order of the processing (one lane), hence the same requests to the model for the same scenario:
 * the replay works.
 */
import type { AiClient } from '@popilot/ai/client.ts';
import { AiError } from '@popilot/ai/errors.ts';
import {
  type CatalogGroup,
  type LinkDecision,
  linkRequests,
} from '@popilot/ai/pipelines/orchestration/link.ts';
import { readArrival } from '@popilot/ai/pipelines/orchestration/read.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import type { Run } from '@popilot/popilot-api';
import { channelOf, type SourceKind } from '@popilot/popilot-api';
import type { Group, Request } from '@popilot/world-data/popilot';
import type { StepContext, StepOutcome, TaskRegistry } from '../runs/runner.ts';
import { batchStep, startBatch } from './batch.ts';
import { accountLine, accountMeta, enrich } from './enrich.ts';
import { type Events, modelLabel, pendingStep, setStep } from './events.ts';
import { DEMO_TODAY, euros, PLAN_LABELS, PRODUCT, parisIso, plural } from './product.ts';
import type { ArrivalRecord } from './records.ts';
import {
  FEED_TOOLS,
  type FeedTool,
  fromComment,
  fromForm,
  fromMail,
  fromMention,
  fromNote,
  fromNps,
  fromTicket,
  type SourceItem,
} from './sources.ts';
import type { PopilotStore } from './store.ts';
import type { ToolChange, Tools } from './tools.ts';
import { liveTestView, pipelineEvent } from './views.ts';

/** The lane of POpilot's tasks: one at a time, in the order of the inbox. */
export const LANE = 'popilot';
export const ARRIVAL_TASK = 'popilot.arrival';
export const BATCH_TASK = 'popilot.batch';

/** Runs kept on the dashboard's feed. */
const RUNS_KEPT = 60;
/** How often every feed is read again at most (dashboard reads). */
const PULL_ALL_EVERY_MS = 10_000;

/** What the orchestration needs from its Durable Object. */
export interface OrchestratorHost {
  readonly store: PopilotStore;
  readonly events: Events;
  /** The tools, reached by their API or their fakes (probed once per world). */
  tools(): Promise<Tools>;
  /** The model layer for the tasks (mode of the world: replay, or hybrid with the access code). */
  ai(): AiClient;
  /** Starts a task by steps (the runner). */
  startTask(kind: string, input: unknown): Promise<unknown>;
  /** Real time (ms). */
  now(): number;
}

/** What a step of the orchestration is given by the runner. */
export interface OrchestrationDeps {
  readonly orch: Orchestrator;
}

/** Registers POpilot's tasks. */
export function defineTasks(registry: TaskRegistry<OrchestrationDeps>): void {
  registry.define<{ arrivalId: string }, { arrivalId: string }>({
    kind: ARRIVAL_TASK,
    label: (i) => `Lecture de ${i.arrivalId}`,
    lane: () => LANE,
    ref: (i) => i.arrivalId,
    start: (i) => ({ arrivalId: i.arrivalId }),
    step: (state, ctx, deps) => deps.orch.arrivalStep(state.arrivalId, ctx),
  });
  registry.define<{ batchId: string }, { batchId: string }>({
    kind: BATCH_TASK,
    label: (i) => `Consolidation ${i.batchId}`,
    lane: () => LANE,
    ref: (i) => i.batchId,
    start: (i) => ({ batchId: i.batchId }),
    step: (state, ctx, deps) => batchStep(deps.orch, state.batchId, ctx),
  });
}

/** The orchestration of one world. */
export class Orchestrator {
  readonly host: OrchestratorHost;
  private pulling: Promise<number> = Promise.resolve(0);
  private turn: Promise<unknown> = Promise.resolve();

  constructor(host: OrchestratorHost) {
    this.host = host;
    host.events.worldNow = () => this.worldNow();
  }

  get store(): PopilotStore {
    return this.host.store;
  }

  // ─── the world's clock ────────────────────────────────────────────────────────────────────

  /** The world's instant (ms): its anchor plus the real time since, up to its stop if it has one. */
  worldMs(): number {
    const { clock } = this.store.state();
    const ms = clock.world + (this.host.now() - clock.real);
    return clock.until === undefined ? ms : Math.min(ms, clock.until);
  }

  worldNow(): string {
    return parisIso(this.worldMs());
  }

  /** Sets the world's clock (a live test starts at its scenario's nominal time); it runs on. */
  setClock(iso: string): void {
    this.store.update((s) => {
      s.clock = { world: Date.parse(iso), real: this.host.now() };
    });
  }

  // ─── runs of the dashboard ────────────────────────────────────────────────────────────────

  run(id: string): Run | undefined {
    return this.store.get<Run>('v2.runs', id);
  }

  saveRun(run: Run): void {
    this.store.put('v2.runs', [run], RUNS_KEPT);
    this.host.events.emit({ type: 'run', run });
  }

  /** A step started (the cockpit's current line says it). */
  startStep(runId: string, stepId: string, detail: string): void {
    const run = this.run(runId);
    if (!run) return;
    const step = run.steps.find((s) => s.id === stepId);
    this.saveRun(
      setStep({ ...run, status: 'running' }, stepId, {
        status: 'running',
        startedAt: this.worldNow(),
      }),
    );
    this.host.events.emit({
      type: 'pipeline',
      ...pipelineEvent(this),
      current: { label: step?.label ?? stepId, detail, runId },
    });
  }

  /** A step ended. */
  endStep(
    runId: string,
    stepId: string,
    patch: {
      status: 'done' | 'skipped' | 'warning' | 'error';
      meta?: AiCallMeta | null;
      durationMs?: number;
      detail?: string | null;
      input?: string | null;
      output?: string | null;
      log?: string[];
    },
  ): void {
    const run = this.run(runId);
    if (!run) return;
    this.saveRun(
      setStep(run, stepId, {
        status: patch.status,
        model: patch.meta
          ? modelLabel(patch.meta.model)
          : patch.status === 'skipped'
            ? null
            : 'code',
        durationMs: patch.meta?.durationMs ?? patch.durationMs ?? 0,
        costUsd: patch.meta?.costUsd ?? 0,
        replayed: patch.meta?.replayed ?? false,
        // A replayed answer shows what the original call cost and lasted (🔥 2).
        original:
          patch.meta?.replayed && patch.meta.original
            ? {
                model: modelLabel(patch.meta.model),
                usd: patch.meta.original.costUsd,
                ms: patch.meta.original.durationMs,
                tokens: {
                  input: patch.meta.tokens.input + patch.meta.tokens.cacheWrite,
                  output: patch.meta.tokens.output,
                  cacheRead: patch.meta.tokens.cacheRead,
                },
              }
            : null,
        detail: patch.detail ?? null,
        input: patch.input ?? null,
        output: patch.output ?? null,
        log: patch.log ?? [],
      }),
    );
  }

  /** A run ended. */
  endRun(runId: string, status: Run['status'], outcome: string): void {
    const run = this.run(runId);
    if (!run) return;
    const steps = run.steps.map((s) =>
      s.status === 'pending' ? { ...s, status: 'skipped' as const } : s,
    );
    this.saveRun({ ...run, steps, status, outcome });
    this.host.events.emit({ type: 'pipeline', ...pipelineEvent(this), current: null });
  }

  /** Counts a model call in the task's cost (the runner's view) and the world's spending today. */
  countCall(ctx: StepContext, meta: AiCallMeta): void {
    ctx.addCall(meta);
    if (meta.costUsd > 0) {
      const runs = this.store.list<Run>('v2.runs');
      const dayUsd = runs.reduce((n, r) => n + r.costUsd, 0) + meta.costUsd;
      this.host.events.emit({ type: 'costs', dayUsd: Math.round(dayUsd * 1e6) / 1e6 });
    }
  }

  // ─── the inbox ────────────────────────────────────────────────────────────────────────────

  /** The gateway's signal (`POST /internal/nudge { tool }`): read that tool's feed from its cursor. */
  async nudge(tool: string): Promise<number> {
    if (!(FEED_TOOLS as readonly string[]).includes(tool)) return 0;
    return this.pull(tool as FeedTool);
  }

  /** Reads every feed (the dashboard connects, the hourly check). */
  async pullAll(force = false): Promise<number> {
    const now = this.host.now();
    if (!force && now - this.store.state().lastPullAll < PULL_ALL_EVERY_MS) return 0;
    this.store.update((s) => {
      s.lastPullAll = now;
    });
    let added = 0;
    for (const tool of FEED_TOOLS) added += await this.pull(tool);
    return added;
  }

  /**
   * Reads a tool's feed from its cursor. One read at a time for all the tools (a single chain):
   * the inbox's order, and the order of the tasks it starts, are the order of the reads, whatever
   * the timing of the signals.
   */
  pull(tool: FeedTool): Promise<number> {
    const next = this.pulling.catch(() => 0).then(() => this.pullNow(tool));
    this.pulling = next.catch(() => 0);
    return next;
  }

  /** Runs `work` alone: the requester's turns never overlap (a request and an alarm). */
  exclusive<T>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.catch(() => undefined).then(work);
    this.turn = next.catch(() => undefined);
    return next;
  }

  private async pullNow(tool: FeedTool): Promise<number> {
    const tools = await this.host.tools();
    let added = 0;
    for (let round = 0; round < 5; round++) {
      const cursor = this.store.state().cursors[tool];
      const page = await tools[tool].changes(cursor);
      for (const change of page.changes) {
        if (!isArrival(tool, change)) continue;
        const id = arrivalId(tool, change.id);
        if (this.store.get('v2.arrivals', id)) continue;
        const source = await this.readSource(tools, tool, change);
        if (source === null || this.store.get('v2.arrivals', id)) continue;
        await this.addArrival(id, tool, change.seq, source);
        added++;
      }
      this.store.update((s) => {
        s.cursors[tool] = Math.max(s.cursors[tool], page.next);
      });
      if (!page.hasMore) break;
    }
    return added;
  }

  /** The record behind a change, as POpilot reads it (null: not an element to read). */
  private async readSource(
    tools: Tools,
    tool: FeedTool,
    change: ToolChange,
  ): Promise<SourceItem | null> {
    switch (tool) {
      case 'support': {
        const ticket = await tools.support.ticket(change.id);
        return ticket ? fromTicket(ticket) : null;
      }
      case 'inbox': {
        const message = await tools.inbox.message(change.id);
        // An original attached to a forward is read inside its forward, never alone.
        if (!message || message.deliveredVia === 'attached') return null;
        const attached = [];
        for (const a of message.attachments)
          if (a.kind === 'message') {
            const original = await tools.inbox.message(a.messageRef);
            if (original) attached.push(original);
          }
        return fromMail(message, attached);
      }
      case 'feedback': {
        const item = await tools.feedback.item(change.id);
        if (!item) return null;
        switch (item.kind) {
          case 'comment':
            return fromComment(item.record);
          case 'nps':
            return fromNps(item.record);
          case 'form':
            return fromForm(item.record);
          case 'mention':
            return fromMention(item.record);
        }
        return null;
      }
      case 'backoffice': {
        const note = await tools.backoffice.note(change.id);
        return note ? fromNote(note) : null;
      }
    }
  }

  private async addArrival(
    id: string,
    tool: FeedTool,
    changeSeq: number,
    source: SourceItem,
  ): Promise<void> {
    const seq = this.store.nextId('arrival', (n) => String(n));
    const live = this.store.state().liveTest?.state === 'running';
    const runId = `run-${id}`;
    const arrival: ArrivalRecord = {
      id,
      seq: Number(seq),
      tool,
      changeSeq,
      source,
      live,
      outcome: 'pending',
      reading: null,
      enrichment: null,
      requestIds: [],
      groupIds: [],
      newGroupIds: [],
      runId,
      batchId: null,
      error: null,
      phase: 'read',
    };
    this.store.put('v2.arrivals', [arrival]);
    const run: Run = {
      id: runId,
      kind: 'arrival',
      arrivalId: id,
      at: source.at,
      status: 'queued',
      channel: channelOf(source.kind as SourceKind),
      title: `${sourceLabel(source)} · ${source.author.name}`,
      meta: source.title,
      steps: [
        pendingStep('read', 'read', 'Lecture'),
        pendingStep('enrich', 'enrich', 'Enrichissement'),
        pendingStep('request', 'request', 'Demandes mot pour mot'),
        pendingStep('link', 'link', 'Rattachement et typologie'),
      ],
      durationMs: 0,
      costUsd: 0,
      original: null,
      outcome: null,
    };
    this.host.events.emit({ type: 'arrival', arrivalId: id });
    this.saveRun(run);
    if (this.store.state().triggers.perItem)
      await this.host.startTask(ARRIVAL_TASK, { arrivalId: id });
    this.host.events.emit({ type: 'pipeline', ...pipelineEvent(this), current: null });
  }

  arrival(id: string): ArrivalRecord | undefined {
    return this.store.get<ArrivalRecord>('v2.arrivals', id);
  }

  saveArrival(a: ArrivalRecord): void {
    this.store.put('v2.arrivals', [a]);
  }

  // ─── the per-item trigger ─────────────────────────────────────────────────────────────────

  /** One step of an arrival's task: read, then enrich (and the requests), then link. */
  async arrivalStep(id: string, ctx: StepContext): Promise<StepOutcome<{ arrivalId: string }>> {
    const a = this.arrival(id);
    if (!a) return { done: true, result: null, label: 'Élément inconnu' };
    try {
      if (a.phase === 'read') return await this.readStep(a, ctx);
      if (a.phase === 'enrich') return await this.enrichStep(a);
      if (a.phase === 'link') return await this.linkStep(a, ctx);
      return { done: true, result: null };
    } catch (error) {
      const current = this.arrival(id) ?? a;
      const step =
        current.phase === 'enrich' ? 'enrich' : current.phase === 'link' ? 'link' : 'read';
      // A text nobody recorded (a free feedback left in Jalon, in replay): not a failure, a wait for
      // the access code (💣 2); the screens say what to do, never « passez en Hybride ».
      const miss = error instanceof AiError && error.kind === 'replay_miss';
      const message = miss
        ? 'Pas encore lu : ce texte libre n’a pas de lecture enregistrée. Saisissez le code d’accès (Réglages › Code d’accès) pour que POpilot le lise avec le modèle, dans les plafonds de la démo.'
        : error instanceof Error
          ? error.message
          : String(error);
      this.endStep(current.runId, step, {
        status: miss ? 'warning' : 'error',
        detail: message,
        log: [message],
      });
      this.saveArrival({ ...current, outcome: 'error', error: message, phase: 'done' });
      this.endRun(
        current.runId,
        miss ? 'warning' : 'error',
        miss ? 'En attente du code d’accès' : 'Erreur : élément à relire à la main',
      );
      await this.arrivalEnded(current.id);
      return { done: true, result: { error: message }, label: 'Erreur' };
    }
  }

  private async readStep(
    a: ArrivalRecord,
    ctx: StepContext,
  ): Promise<StepOutcome<{ arrivalId: string }>> {
    this.startStep(a.runId, 'read', `${sourceLabel(a.source)} : y a-t-il une ou des demandes ?`);
    this.saveArrival({ ...a, outcome: 'reading' });
    const { reading, meta } = await readArrival(this.host.ai(), PRODUCT, {
      id: a.id,
      channel: a.source.channel,
      context: a.source.context,
      parts: a.source.parts,
    });
    this.countCall(ctx, meta);
    const current = this.arrival(a.id) ?? a;
    const count = reading.requests.length;
    this.endStep(a.runId, 'read', {
      status: 'done',
      meta,
      detail:
        count === 0
          ? (reading.noiseReason ?? 'Aucune demande')
          : `${count} demande${count > 1 ? 's' : ''}`,
      input: `${a.source.channel} · ${a.source.parts.reduce((n, p) => n + p.text.length, 0)} caractères${a.source.originals.length > 0 ? ` · ${a.source.originals.length} original joint` : ''}`,
      output: reading.summary,
      log: [
        ...reading.requests.map((r) => `« ${r.quote} »`),
        ...reading.rejectedQuotes.map((q) => `Citation écartée (absente du texte) : « ${q} »`),
      ],
    });
    if (reading.injection) {
      const run = this.run(a.runId);
      if (run && !run.steps.some((s) => s.id === 'injection')) {
        const steps = [...run.steps];
        steps.splice(1, 0, {
          ...pendingStep('injection', 'injection', 'Consigne cachée'),
          status: 'warning',
          model: 'code',
          durationMs: 0,
          costUsd: 0,
          detail: 'Lue comme du texte, sans effet',
          input: null,
          output: reading.injection.quote,
          log: [
            `Vue par : ${reading.injection.detectedBy === 'both' ? 'le modèle et le code' : reading.injection.detectedBy === 'model' ? 'le modèle' : 'le code'}`,
            ...reading.injection.asks.map((x) => `Cherchait : ${x}`),
          ],
        });
        this.saveRun({ ...run, steps });
      }
    }
    if (count === 0 && isChurn(a.source, reading)) return this.churnStep(a, reading);
    if (count === 0) {
      const run = this.run(a.runId);
      if (run) {
        const steps = run.steps
          .filter((s) => s.id !== 'enrich' && s.id !== 'request' && s.id !== 'link')
          .concat({
            ...pendingStep('noise', 'noise', 'Rien à faire'),
            status: 'done',
            model: 'code',
            durationMs: 0,
            costUsd: 0,
            detail: reading.noiseReason ?? 'Aucune demande',
          });
        this.saveRun({ ...run, steps });
      }
      this.saveArrival({ ...current, reading, outcome: 'noise', phase: 'done' });
      this.endRun(
        a.runId,
        reading.injection ? 'warning' : 'skipped',
        reading.injection
          ? 'Consigne cachée ignorée, rien de créé'
          : (reading.noiseReason ?? 'Aucune demande'),
      );
      await this.arrivalEnded(a.id);
      return { done: true, result: { requests: 0 }, label: 'Lecture : rien à faire' };
    }
    this.saveArrival({ ...current, reading, phase: 'enrich' });
    return { state: { arrivalId: a.id }, label: `Lecture : ${plural(count, 'demande')}` };
  }

  /**
   * A customer who leaves or cancels, without a request (🔥 5): not noise, not praise. Enriched all
   * the same (the account, its plan, its ARR, its AM), and signalled to the customer success on the
   * dashboard; no request, no ticket, no reply drafted by POpilot.
   */
  private async churnStep(
    a: ArrivalRecord,
    reading: NonNullable<ArrivalRecord['reading']>,
  ): Promise<StepOutcome<{ arrivalId: string }>> {
    const t0 = this.host.now();
    const tools = await this.host.tools();
    const e = await enrich(tools.backoffice, a.source, reading);
    const name = e.account?.name ?? e.prospect?.name ?? a.source.author.name;
    const to = e.amName
      ? `Customer success · ${e.amName} (AM)`
      : 'Customer success (compte self-serve)';
    // A form's answers are one line each: joined with « · », not run together.
    const said = a.source.parts
      .map((p) => p.text)
      .join('\n')
      .split(/\n+/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l !== '')
      .join(' · ')
      .slice(0, 240);
    const alert = {
      id: `alert-${a.id}`,
      title: `Résiliation : ${name}`,
      detail: `${e.account ? `${PLAN_LABELS[e.account.plan] ?? e.account.plan}, ${euros(e.account.arrEUR)} d’ARR. ` : ''}« ${said} » Aucune demande produit : signalé au customer success, aucun ticket ni brouillon.`,
      to,
    };
    const run = this.run(a.runId);
    if (run) {
      const steps = run.steps
        .filter((s) => s.id !== 'request' && s.id !== 'link')
        .concat({
          ...pendingStep('noise', 'noise', 'Départ annoncé'),
          status: 'warning',
          model: 'code',
          durationMs: 0,
          costUsd: 0,
          detail: `Signalé au ${to}`,
          output: alert.detail,
        });
      this.saveRun(
        setStep(
          {
            ...run,
            steps,
            title: `${sourceLabel(a.source)} · ${name}`,
            meta: accountMeta(e),
          },
          'enrich',
          {
            status: 'done',
            model: 'code',
            durationMs: this.host.now() - t0,
            detail: e.account?.name ?? e.prospect?.name ?? 'Aucun compte retrouvé',
            output: accountMeta(e),
            log: [...e.facts],
          },
        ),
      );
    }
    const current = this.arrival(a.id) ?? a;
    this.saveArrival({
      ...current,
      reading,
      enrichment: e,
      outcome: 'churn',
      alert,
      phase: 'done',
    });
    this.endRun(a.runId, 'warning', `Résiliation : signalée au customer success`);
    await this.arrivalEnded(a.id);
    return { done: true, result: { requests: 0 }, label: 'Lecture : résiliation signalée' };
  }

  private async enrichStep(a: ArrivalRecord): Promise<StepOutcome<{ arrivalId: string }>> {
    const reading = a.reading;
    if (!reading) throw new Error('Lecture absente.');
    this.startStep(a.runId, 'enrich', 'Back-office, journaux, existant');
    const t0 = this.host.now();
    const tools = await this.host.tools();
    const e = await enrich(tools.backoffice, a.source, reading);
    const current = this.arrival(a.id) ?? a;
    this.endStep(a.runId, 'enrich', {
      status: 'done',
      durationMs: this.host.now() - t0,
      detail: e.account?.name ?? e.prospect?.name ?? 'Aucun compte retrouvé',
      input: a.source.author.email ?? a.source.author.name,
      output: accountMeta(e),
      log: [
        ...e.facts,
        ...e.usage.map((u) => `${u.label} : ${u.value}`),
        ...e.docs.map((d) => `Doc : ${d.id} ${d.title}`),
      ],
    });
    const run = this.run(a.runId);
    if (run && (e.account || e.prospect))
      this.saveRun({
        ...run,
        title: `${sourceLabel(a.source)} · ${e.account?.name ?? e.prospect?.name}`,
        meta: accountMeta(e),
      });
    this.endStep(a.runId, 'request', {
      status: reading.rejectedQuotes.length > 0 ? 'warning' : 'done',
      durationMs: 0,
      detail: `${reading.requests.length} citation${reading.requests.length > 1 ? 's' : ''} vérifiée${reading.requests.length > 1 ? 's' : ''} mot pour mot`,
      output: reading.requests.map((r) => r.statement).join(' ; '),
      log: [
        ...reading.requests.map((r) => `« ${r.quote} » : trouvée dans la source`),
        ...reading.rejectedQuotes.map((q) => `« ${q} » : absente de la source, écartée`),
      ],
    });
    this.saveArrival({ ...current, enrichment: e, phase: 'link' });
    return { state: { arrivalId: a.id }, label: 'Enrichissement' };
  }

  /** The catalog of groups the model chooses from (examples: the newest quotes). */
  catalog(): CatalogGroup[] {
    const requests = this.store.requests();
    const tickets = new Map(this.store.tickets().map((t) => [t.id, t]));
    return this.store
      .groups()
      .filter((g) => g.status !== 'closed')
      .map((g) => {
        const reqs = requests
          .filter((r) => r.groupId === g.id)
          .sort((x, y) => (x.receivedAt < y.receivedAt ? 1 : -1));
        return {
          id: g.id,
          title: g.title,
          description: g.description,
          kind: g.kind,
          area: g.area,
          status: g.status,
          tickets: g.ticketIds.map((id) => {
            const t = tickets.get(id);
            return t ? `${t.id} ${t.title} (${t.status})` : id;
          }),
          examples: reqs
            .slice(0, 2)
            .map((r) => (r.quote.length > 160 ? `${r.quote.slice(0, 157)}…` : r.quote)),
          requestCount: reqs.length,
        };
      });
  }

  private async linkStep(
    a: ArrivalRecord,
    ctx: StepContext,
  ): Promise<StepOutcome<{ arrivalId: string }>> {
    const reading = a.reading;
    if (!reading) throw new Error('Lecture absente.');
    this.startStep(a.runId, 'link', 'Groupe existant ou nouveau, typologie');
    const from = `${a.source.channel} de ${accountLine(a.enrichment, a.source.author.name)}`;
    const { decisions, meta } = await linkRequests(this.host.ai(), PRODUCT, {
      from,
      requests: reading.requests.map((r) => ({
        quote: r.quote,
        statement: r.statement,
        type: r.type,
        area: r.area,
        vague: r.vague,
      })),
      groups: this.catalog(),
    });
    this.countCall(ctx, meta);
    const current = this.arrival(a.id) ?? a;
    const { requestIds, groupIds, newGroupIds, lines } = this.applyLinks(current, decisions);
    const clarify =
      reading.requests.some((r) => r.vague) || decisions.some((d) => d.needsClarification);
    this.endStep(a.runId, 'link', {
      status: 'done',
      meta,
      detail: lines.join(' ; '),
      input: `${plural(reading.requests.length, 'demande')}, ${this.catalog().length} groupes connus`,
      output: decisions.map((d) => d.rationale).join(' '),
      log: lines,
    });
    this.saveArrival({
      ...current,
      requestIds,
      groupIds,
      newGroupIds,
      outcome: clarify ? 'clarify' : 'requests',
      phase: 'done',
    });
    this.endRun(
      a.runId,
      reading.injection ? 'warning' : 'done',
      `${requestIds.length} demande${requestIds.length > 1 ? 's' : ''}${newGroupIds.length > 0 ? `, ${newGroupIds.length} nouveau groupe` : ''}${reading.injection ? ' · consigne cachée ignorée' : ''}`,
    );
    this.host.events.emit({ type: 'data', changed: ['requests', 'groups'] });
    await this.arrivalEnded(a.id);
    return { done: true, result: { requestIds }, label: 'Rattachement' };
  }

  /** The requests of an arrival, word for word, in their groups (new groups created). */
  private applyLinks(a: ArrivalRecord, decisions: LinkDecision[]) {
    const reading = a.reading;
    if (!reading) throw new Error('Lecture absente.');
    const e = a.enrichment;
    const groups = new Map(this.store.groups().map((g) => [g.id, g]));
    const created = new Map<string, Group>();
    const changedGroups = new Map<string, Group>();
    const newRequests: Request[] = [];
    const lines: string[] = [];
    const at = a.source.at;
    for (const d of decisions) {
      const r = reading.requests[d.request - 1];
      if (!r) continue;
      let group: Group | undefined;
      if ('groupId' in d) group = changedGroups.get(d.groupId) ?? groups.get(d.groupId);
      if (!group && 'newGroup' in d) {
        const same = [...created.values()].find((g) => g.title === d.newGroup.title);
        if (same) group = same;
        else {
          const id = this.store.nextId('group', (n) => `G-${String(n).padStart(2, '0')}`);
          group = {
            id,
            title: d.newGroup.title,
            description: d.newGroup.description,
            kind: d.newGroup.kind,
            area: d.newGroup.area,
            status: d.newGroup.kind === 'bug' ? 'open' : 'watching',
            ticketIds: [],
            createdAt: at,
            updatedAt: at,
            needsClarification: d.newGroup.kind === 'to_clarify' || d.needsClarification,
            note:
              d.newGroup.kind === 'to_clarify'
                ? 'Demande floue : groupe « à préciser », en observation, sans ticket tant que le client n’a pas répondu à la question.'
                : null,
          };
          created.set(id, group);
        }
      }
      if (!group) continue;
      const requestId = this.store.nextId('request', (n) => `D-${String(n).padStart(4, '0')}`);
      const signals = [...r.signals];
      newRequests.push({
        id: requestId,
        quote: r.quote,
        statement: r.statement,
        groupId: group.id,
        source: {
          tool: a.source.tool,
          kind: a.source.kind,
          id: r.part > 0 ? (a.source.originals[r.part - 1] ?? a.source.id) : a.source.id,
          via: r.part > 0 ? a.source.id : null,
        },
        expressedAt:
          r.part > 0 ? (a.source.parts[r.part]?.date ?? a.source.expressedAt) : a.source.at,
        receivedAt: at,
        createdAt: at,
        author: { name: a.source.author.name, email: a.source.author.email },
        accountId: e?.account?.id ?? null,
        prospectId: e?.account ? null : (e?.prospect?.id ?? null),
        type: r.type === 'noise' ? 'question' : r.type,
        urgency: r.urgency,
        sentiment: r.sentiment,
        signals,
        status: d.needsClarification || r.vague ? 'to_clarify' : 'linked',
        reply: null,
      });
      const updated: Group = {
        ...group,
        updatedAt: at,
        needsClarification: group.needsClarification || d.needsClarification,
      };
      if (created.has(group.id)) created.set(group.id, updated);
      else changedGroups.set(group.id, updated);
      lines.push(
        `${requestId} → ${group.id} ${group.title}${created.has(group.id) ? ' (nouveau groupe)' : ''}`,
      );
    }
    this.store.putGroups([...changedGroups.values(), ...created.values()]);
    this.store.putRequests(newRequests);
    return {
      requestIds: newRequests.map((r) => r.id),
      groupIds: [...new Set(newRequests.map((r) => r.groupId))],
      newGroupIds: [...created.keys()],
      lines,
    };
  }

  /** An arrival's task ended: the live test counts it, and the batch trigger is checked. */
  private async arrivalEnded(id: string): Promise<void> {
    const test = this.store.state().liveTest;
    const a = this.arrival(id);
    if (test && a?.live && (test.state === 'running' || test.state === 'consolidating')) {
      const processed = this.store
        .list<ArrivalRecord>('v2.arrivals')
        .filter((x) => x.live && x.phase === 'done').length;
      this.store.update((s) => {
        if (s.liveTest) s.liveTest.processed = processed;
      });
    }
    const updated = this.store.state().liveTest;
    if (updated) this.host.events.emit({ type: 'test', test: liveTestView(this, updated) });
    this.host.events.emit({ type: 'pipeline', ...pipelineEvent(this), current: null });
    await this.checkBatch('count');
  }

  /** Arrivals read and not consolidated yet. */
  waiting(): ArrivalRecord[] {
    return this.store
      .list<ArrivalRecord>('v2.arrivals')
      .filter((a) => a.batchId === null && a.phase === 'done' && a.outcome !== 'error');
  }

  /**
   * The batch trigger: during a live test, once every arrival of the test is read (N = the test's
   * size); otherwise when N read elements wait (`triggers.batchSize`), or at a scheduled time.
   */
  async checkBatch(reason: 'count' | 'schedule' | 'manual'): Promise<string | null> {
    const s = this.store.state();
    if (
      this.store.list<{ id: string; phase: string }>('v2.batches').some((b) => b.phase !== 'done')
    )
      return null;
    const waiting = this.waiting();
    if (waiting.length === 0) return null;
    const pending = this.store.list<ArrivalRecord>('v2.arrivals').some((a) => a.phase !== 'done');
    const test = s.liveTest;
    let why: string | null = null;
    const testRunning =
      test !== null && (test.state === 'running' || test.state === 'consolidating');
    if (reason === 'manual') why = 'Demandée (MCP ou tableau de bord)';
    else if (reason === 'schedule') {
      // At the world's schedule only, and never in the middle of a live test (its N decides).
      const slot = scheduleDue(s.triggers, Date.parse(s.lastBatchAt), this.worldMs());
      if (slot !== null && !testRunning && !pending) why = `Horaire du monde (${slot})`;
    } else if (testRunning && test) {
      // Counted from the inbox itself (not from counters): every arrival of the test posted, in
      // POpilot's inbox, and read. A tool slow to answer delays the batch, never cuts the test.
      const live = this.store.list<ArrivalRecord>('v2.arrivals').filter((a) => a.live);
      if (test.next >= test.size && live.length >= test.size && !pending)
        why = `Test en direct : les ${test.size} éléments sont lus`;
    } else if (waiting.length >= s.triggers.batchSize && !pending)
      why = `${waiting.length} éléments lus en attente (N = ${s.triggers.batchSize})`;
    if (why === null) return null;
    return startBatch(this, waiting, why);
  }
}

// ─── helpers ───────────────────────────────────────────────────────────────────────────────────

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/**
 * The last slot of the schedule (« lundi, mercredi et vendredi à 8 h 30 », Paris) passed between the
 * last consolidation and now (world instants, ms), or null. Pure.
 */
export function scheduleDue(
  triggers: { schedule: { enabled: boolean; days: readonly string[]; time: string } },
  since: number,
  now: number,
): string | null {
  const { schedule } = triggers;
  if (!schedule.enabled || schedule.days.length === 0 || now <= since) return null;
  const [hh, mm] = schedule.time.split(':').map(Number);
  for (let d = 0; d <= 8; d++) {
    const day = new Date(now + 3_600_000 - d * 86_400_000);
    const key = DAY_KEYS[day.getUTCDay()];
    if (!key || !schedule.days.includes(key)) continue;
    const at =
      Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh ?? 8, mm ?? 30) -
      3_600_000;
    if (at <= now && at > since) return parisIso(at);
    if (at <= since) return null;
  }
  return null;
}

/** Whether a line of a feed is an element to read (written from outside, created). */
export function isArrival(tool: FeedTool, change: ToolChange): boolean {
  if (change.actor !== 'outside' || change.op !== 'created') return false;
  if (tool === 'support') return change.type === 'ticket';
  if (tool === 'inbox') return change.type === 'message';
  if (tool === 'backoffice') return change.type === 'note';
  return ['comment', 'nps', 'form', 'mention'].includes(change.type);
}

/** The id of an arrival in POpilot's inbox. */
export function arrivalId(tool: FeedTool, id: string): string {
  return `arr-${tool}-${id}`;
}

/** « Ticket #48279 », « Mail de Julien Morel »… */
/**
 * A customer who leaves (🔥 5): the reading says so, or the element is a cancellation form (the code
 * does not rely on the model alone for it).
 */
export function isChurn(s: SourceItem, reading: { churn: boolean; praise: boolean }): boolean {
  if (s.kind === 'form' && /r[ée]siliation|d[ée]sabonnement/i.test(`${s.channel} ${s.title}`))
    return true;
  return reading.churn;
}

export function sourceLabel(s: SourceItem): string {
  switch (s.kind) {
    case 'ticket':
      return `Ticket #${s.id}`;
    case 'email':
      return `Mail ${ofName(s.sender.name)}`;
    case 'comment':
      return 'Commentaire in-app';
    case 'nps':
      return 'Réponse NPS';
    case 'form':
      return 'Formulaire';
    case 'mention':
      return 'Mention publique';
    case 'note':
      return `Note CRM ${ofName(s.sender.name)}`;
  }
}

/** « de Julien Morel », « d’Hélène Vidal ». */
function ofName(name: string): string {
  return /^[aeiouyàâéèêëîïôûh]/i.test(name) ? `d’${name}` : `de ${name}`;
}

export { DEMO_TODAY };
