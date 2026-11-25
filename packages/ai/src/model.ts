/**
 * The model seen by the AI SDK for one task call (`TaskModel`, a `LanguageModelV4`). Behind it:
 * replay or record of the answer, Anthropic by default, the OpenAI backup only after a 402
 * (Anthropic then paused 6 h), the monthly cap of the backup, retries with a wait on 429 / 5xx /
 * timeout / network, the concurrency limit, and one ledger entry per provider call.
 * Built by `client.ts` for each call; nothing here is specific to a task.
 */
import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4GenerateResult,
  LanguageModelV4StreamPart,
  LanguageModelV4StreamResult,
  LanguageModelV4Usage,
} from '@ai-sdk/provider';
import type { LlmMode } from '@popilot/core/api.ts';
import type { AiProvider, LedgerEntry, TokenUsage } from '@popilot/core/ledger.ts';
import { simulateReadableStream } from 'ai';
import {
  AiError,
  type ClassifiedError,
  classifyError,
  describeFailure,
  isAbort,
  RETRYABLE_KINDS,
} from './errors.ts';
import type { Ledger } from './ledger.ts';
import type { Limiter } from './limiter.ts';
import { costOf } from './prices.ts';
import type { ProviderState } from './provider-state.ts';
import {
  type Cassettes,
  fingerprint,
  requestKey,
  reviveGenerateResult,
  reviveStreamPart,
  type ServedBy,
  serializeGenerateResult,
  serializeStreamPart,
} from './replay.ts';

/** The real models, by provider (null when its key is missing). */
export interface ProviderModels {
  /** Which keys are set. */
  readonly configured: { anthropic: boolean; openai: boolean };
  /** An Anthropic model, or null without a key. */
  anthropic(modelId: string): LanguageModelV4 | null;
  /** An OpenAI model (Responses API), or null without a key. */
  openai(modelId: string): LanguageModelV4 | null;
}

/**
 * A guard on real spending, asked before each paid call (POpilot's Worker: its `CostGuard`,
 * 20 $ a day and 50 $ a week for the whole demo); the V1 has none.
 */
export interface SpendGuard {
  /** Reserves the estimated price of a call; refused past a cap (the message says why). */
  reserve(request: {
    task: string;
    provider: AiProvider;
    model: string;
    estimateUsd: number;
  }): Promise<{ ok: true; id: string } | { ok: false; message: string }>;
  /** The real price of a reserved call, once it answered. */
  settle(id: string, usd: number, meta: { provider: AiProvider; model: string }): Promise<void>;
  /** A reservation whose call was not billed (refused by the provider before any work). */
  cancel(id: string): Promise<void>;
}

/**
 * The estimated price of a call, reserved before it is made: its prompt, schema and tools at about
 * three characters a token (French text runs nearer four: the estimate errs high), plus the most
 * output tokens the task may write, at the model's prices.
 */
export function estimateCallUsd(
  modelId: string,
  provider: AiProvider,
  params: LanguageModelV4CallOptions,
): number {
  const chars = JSON.stringify([
    params.prompt,
    params.tools ?? null,
    params.responseFormat ?? null,
  ]).length;
  const tokens: TokenUsage = {
    input: Math.ceil(chars / 3),
    output: params.maxOutputTokens ?? 4_000,
    cacheRead: 0,
    cacheWrite: 0,
    reasoning: 0,
  };
  return costOf(modelId, provider, tokens).usd;
}

/** Everything a task model needs, shared by all calls of the process. */
export interface ModelDeps {
  /** Mode of the calls. */
  mode: LlmMode;
  /** Recordings. */
  cassettes: Cassettes;
  /** Ledger. */
  ledger: Ledger;
  /** Pause of Anthropic after a 402. */
  state: ProviderState;
  /** Real models. */
  providers: ProviderModels;
  /** Concurrency limit. */
  limiter: Limiter;
  /** Monthly cap of the OpenAI backup, in dollars. */
  openaiMonthlyCapUsd: number;
  /** Retries. */
  retry: { maxAttempts: number; baseDelayMs: number; maxDelayMs: number };
  /** Clock (fake in the tests). */
  clock: () => Date;
  /** Wait (instant in the tests). */
  sleep: (ms: number) => Promise<void>;
  /** Random number in [0, 1), for the jitter of the waits. */
  random: () => number;
  /** New unique id. */
  newId: () => string;
  /** Process-wide switches learnt at run time. */
  flags: { refusalFallbacksRejected: boolean };
  /** Guard asked before each paid call (none for the V1). */
  spend?: SpendGuard;
  /** The server's log, for what the developers need and the PO does not (none in the tests). */
  log?: (line: string) => void;
  /**
   * What the PO is told to do after a replay miss (V1: « passez en Hybride (Réglages) » ; POpilot's
   * Worker: the access code, its only way to real calls).
   */
  replayMissHint?: string;
}

/** What a task's answer is, in the PO's words, for the replay-miss message. */
const REPLAY_SUBJECT: Record<string, string> = {
  copilot: 'cette question',
  analyze_feedback: 'l’analyse de ce message',
  consolidate_needs: 'ce regroupement des demandes',
  score_item: 'ce score',
  write_story: 'cette rédaction de story',
  critique_story: 'cette relecture de story',
  daily_brief: 'ce brief',
  eval_formaliser: 'cette évaluation',
  healthcheck: 'ce test de connexion',
  read_arrival: 'la lecture de cet élément',
  link_requests: 'le rattachement de ces demandes',
  write_ticket: 'la rédaction de ce ticket',
  update_ticket: 'cette mise à jour de ticket',
  reprioritize: 'cette repriorisation',
  write_draft: 'ce brouillon de réponse',
  write_ticket_story: 'cette user story',
  generate_arrivals: 'cette génération d’arrivées',
};

/** The V1's hint after a replay miss. */
export const V1_REPLAY_HINT = 'passez en Hybride (Réglages) pour interroger le modèle';

/**
 * The message of a replay miss, for the PO: what has no recorded answer, and what to do. The
 * fingerprint and the variable to set go to `AiError.detail` and the server's log.
 */
export function replayMissMessage(task: string, hint: string = V1_REPLAY_HINT): string {
  const subject = REPLAY_SUBJECT[task] ?? 'cette demande';
  return `Pas de réponse enregistrée pour ${subject} : ${hint}.`;
}

/** One task call. */
export interface TaskModelOptions {
  /** Task. */
  task: string;
  /** Id grouping the ledger entries of the call. */
  callId: string;
  /** Anthropic model asked. */
  model: string;
  /** OpenAI model of the backup. */
  backupModel: string;
  /** Time limit of one attempt (non-streamed calls), in milliseconds. */
  timeoutMs: number;
  /** Ledger entries of this call, for its summary (`AiCallMeta`). */
  trace: LedgerEntry[];
}

interface AttemptContext {
  provider: AiProvider;
  modelId: string;
  attempt: number;
  fallback: boolean;
  startedAt: Date;
  fp: string;
  /** Reservation of the spending guard for this attempt, until it is settled or released. */
  reservation: string | null;
}

/** Provider tokens in the ledger's four billed kinds. */
export function usageToTokens(usage: LanguageModelV4Usage | undefined): TokenUsage {
  const cacheRead = usage?.inputTokens.cacheRead ?? 0;
  const cacheWrite = usage?.inputTokens.cacheWrite ?? 0;
  const total = usage?.inputTokens.total ?? 0;
  return {
    input: usage?.inputTokens.noCache ?? Math.max(0, total - cacheRead - cacheWrite),
    output: usage?.outputTokens.total ?? 0,
    cacheRead,
    cacheWrite,
    reasoning: usage?.outputTokens.reasoning ?? 0,
  };
}

const NO_TOKENS: TokenUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 };

/** True when the request asks for Anthropic's server-side refusal fallback (a beta). */
function hasRefusalFallbacks(params: LanguageModelV4CallOptions): boolean {
  const anthropic = params.providerOptions?.anthropic;
  return anthropic !== undefined && 'fallbacks' in anthropic;
}

/** Removes the refusal fallback (a beta the account may not have). */
function withoutRefusalFallbacks(params: LanguageModelV4CallOptions): LanguageModelV4CallOptions {
  const anthropic = params.providerOptions?.anthropic;
  if (!anthropic || !hasRefusalFallbacks(params)) return params;
  const { fallbacks: _dropped, ...rest } = anthropic;
  return { ...params, providerOptions: { ...params.providerOptions, anthropic: rest } };
}

/** The model the AI SDK calls for one task: replay, providers, backup, retries and ledger. */
export class TaskModel implements LanguageModelV4 {
  readonly specificationVersion = 'v4';
  readonly provider = 'boussole';
  readonly modelId: string;
  readonly supportedUrls: Record<string, RegExp[]> = {};
  private readonly deps: ModelDeps;
  private readonly opts: TaskModelOptions;

  constructor(deps: ModelDeps, opts: TaskModelOptions) {
    this.deps = deps;
    this.opts = opts;
    this.modelId = opts.model;
  }

  async doGenerate(params: LanguageModelV4CallOptions): Promise<LanguageModelV4GenerateResult> {
    const fp = fingerprint(this.opts.task, this.opts.model, params);
    const replayed = await this.replay(fp, 'generate');
    if (replayed?.kind === 'generate') return replayed.result;
    return this.serve(
      params,
      fp,
      (model, p) => model.doGenerate(this.withTimeout(p)),
      async (ctx, result) => {
        const model = result.response?.modelId ?? ctx.modelId;
        const tokens = usageToTokens(result.usage);
        const { usd } = costOf(model, ctx.provider, tokens);
        await this.log(ctx, { model, tokens, costUsd: usd, error: null });
        if (this.deps.mode === 'record') {
          await this.deps.cassettes.save({
            version: 1,
            fingerprint: fp,
            task: this.opts.task,
            model: this.opts.model,
            recordedAt: ctx.startedAt.toISOString(),
            servedBy: { provider: ctx.provider, model, fallback: ctx.fallback },
            costUsd: usd,
            durationMs: this.deps.clock().getTime() - ctx.startedAt.getTime(),
            request: requestKey(params),
            kind: 'generate',
            result: serializeGenerateResult(result),
          });
        }
        return result;
      },
    );
  }

  async doStream(params: LanguageModelV4CallOptions): Promise<LanguageModelV4StreamResult> {
    const fp = fingerprint(this.opts.task, this.opts.model, params);
    const replayed = await this.replay(fp, 'stream');
    if (replayed?.kind === 'stream') {
      return {
        stream: simulateReadableStream({
          chunks: replayed.parts,
          initialDelayInMs: 0,
          chunkDelayInMs: 0,
        }),
      };
    }
    return this.serve(
      params,
      fp,
      (model, p) => model.doStream(p),
      async (ctx, result) => {
        const parts: Record<string, unknown>[] = [];
        let finish: Extract<LanguageModelV4StreamPart, { type: 'finish' }> | undefined;
        let streamError: unknown;
        let reported: string | undefined;
        let logged = false;
        const end = async () => {
          if (logged) return;
          logged = true;
          const model = reported ?? ctx.modelId;
          if (finish && streamError === undefined) {
            const tokens = usageToTokens(finish.usage);
            const { usd } = costOf(model, ctx.provider, tokens);
            await this.log(ctx, { model, tokens, costUsd: usd, error: null });
            if (this.deps.mode === 'record') {
              await this.deps.cassettes.save({
                version: 1,
                fingerprint: fp,
                task: this.opts.task,
                model: this.opts.model,
                recordedAt: ctx.startedAt.toISOString(),
                servedBy: { provider: ctx.provider, model, fallback: ctx.fallback },
                costUsd: usd,
                durationMs: this.deps.clock().getTime() - ctx.startedAt.getTime(),
                request: requestKey(params),
                kind: 'stream',
                parts,
              });
            }
          } else {
            const c = classifyError(streamError ?? new Error('flux interrompu avant la fin'));
            await this.log(ctx, { model, tokens: NO_TOKENS, costUsd: 0, error: c });
          }
        };
        const stream = result.stream.pipeThrough(
          new TransformStream<LanguageModelV4StreamPart, LanguageModelV4StreamPart>({
            transform(part, controller) {
              const json = serializeStreamPart(part);
              if (json) parts.push(json);
              if (part.type === 'finish') finish = part;
              if (part.type === 'error') streamError = part.error;
              if (part.type === 'response-metadata' && part.modelId) reported = part.modelId;
              controller.enqueue(part);
            },
            flush: end,
            cancel: end,
          }),
        );
        return { ...result, stream };
      },
    );
  }

  /**
   * In record, hybrid or replay mode, the recorded answer if there is one. A miss is an error in
   * replay; in record and hybrid, the model is called (and its answer recorded in record only).
   */
  private async replay(
    fp: string,
    kind: 'generate' | 'stream',
  ): Promise<
    | { kind: 'generate'; result: LanguageModelV4GenerateResult }
    | { kind: 'stream'; parts: LanguageModelV4StreamPart[] }
    | undefined
  > {
    if (this.deps.mode === 'live') return undefined;
    const cassette = await this.deps.cassettes.load(this.opts.task, fp);
    if (cassette && cassette.kind === kind) {
      const result =
        cassette.kind === 'generate' ? reviveGenerateResult(cassette.result) : undefined;
      const usage =
        cassette.kind === 'generate'
          ? result?.usage
          : (cassette.parts.find((p) => p.type === 'finish')?.usage as
              | LanguageModelV4Usage
              | undefined);
      await this.logReplay(fp, cassette.servedBy, usageToTokens(usage), {
        costUsd: cassette.costUsd,
        durationMs: Math.max(0, Math.round(cassette.durationMs)),
      });
      if (cassette.kind === 'generate' && result) return { kind: 'generate', result };
      if (cassette.kind === 'stream')
        return { kind: 'stream', parts: cassette.parts.map(reviveStreamPart) };
    }
    if (this.deps.mode === 'replay') {
      const known = await this.deps.cassettes.count(this.opts.task);
      const detail = `tâche ${this.opts.task}, empreinte ${fp}, ${known} réponse(s) enregistrée(s) pour cette tâche ; pour l’enregistrer : LLM_MODE=record`;
      this.deps.log?.(`[rejeu] Pas de réponse enregistrée : ${detail}.`);
      throw new AiError(
        'replay_miss',
        replayMissMessage(this.opts.task, this.deps.replayMissHint),
        {
          task: this.opts.task,
          detail,
        },
      );
    }
    return undefined;
  }

  /** Anthropic first; the backup only after a 402 or while Anthropic is paused. */
  private async serve<R>(
    params: LanguageModelV4CallOptions,
    fp: string,
    call: (model: LanguageModelV4, params: LanguageModelV4CallOptions) => PromiseLike<R>,
    onSuccess: (ctx: AttemptContext, result: R) => Promise<R>,
  ): Promise<R> {
    const { task } = this.opts;
    const pausedUntil = await this.deps.state.anthropicPausedUntil(this.deps.clock());
    if (pausedUntil === null) {
      const anthropic = this.deps.providers.anthropic(this.opts.model);
      if (!anthropic) {
        throw new AiError(
          'config',
          'Clé Anthropic absente : ajoutez ANTHROPIC_API_KEY dans le fichier .env, ou lancez l’appli en mode rejeu (LLM_MODE=replay).',
          { task },
        );
      }
      try {
        return await this.attempts(
          'anthropic',
          anthropic,
          this.opts.model,
          false,
          params,
          fp,
          call,
          onSuccess,
        );
      } catch (error) {
        if (!(error instanceof AiError && error.kind === 'billing')) throw error;
        await this.deps.state.pauseAnthropic(this.deps.clock(), error.message);
      }
    }
    const openai = this.deps.providers.openai(this.opts.backupModel);
    if (!openai) {
      throw new AiError(
        'billing',
        'Crédits Anthropic épuisés et pas de clé OpenAI de secours (OPENAI_API_KEY) : Anthropic sera réessayé dans 6 h.',
        { task },
      );
    }
    const cap = this.deps.openaiMonthlyCapUsd;
    const spent = await this.deps.ledger.monthUsd('openai', this.deps.clock());
    if (spent >= cap) {
      throw new AiError(
        'budget',
        `Plafond mensuel du secours OpenAI atteint : ${spent.toFixed(2)} $ dépensés sur ${cap} $ ce mois-ci. Rechargez les crédits Anthropic, ou attendez le mois prochain.`,
        { task },
      );
    }
    return this.attempts(
      'openai',
      openai,
      this.opts.backupModel,
      true,
      params,
      fp,
      call,
      onSuccess,
    );
  }

  /** Attempts on one provider, with waits between retryable failures. */
  private async attempts<R>(
    provider: AiProvider,
    model: LanguageModelV4,
    modelId: string,
    fallback: boolean,
    params: LanguageModelV4CallOptions,
    fp: string,
    call: (model: LanguageModelV4, params: LanguageModelV4CallOptions) => PromiseLike<R>,
    onSuccess: (ctx: AttemptContext, result: R) => Promise<R>,
  ): Promise<R> {
    const { task } = this.opts;
    for (let attempt = 1; ; attempt += 1) {
      const ctx: AttemptContext = {
        provider,
        modelId,
        attempt,
        fallback,
        startedAt: this.deps.clock(),
        fp,
        reservation: null,
      };
      const sent = this.deps.flags.refusalFallbacksRejected
        ? withoutRefusalFallbacks(params)
        : params;
      ctx.reservation = await this.reserve(provider, modelId, sent);
      let result: R;
      try {
        result = await this.deps.limiter.run(async () => call(model, sent));
      } catch (error) {
        if (isAbort(error) && params.abortSignal?.aborted) throw error;
        const c = classifyError(error);
        await this.log(ctx, { model: modelId, tokens: NO_TOKENS, costUsd: 0, error: c });
        if (
          c.kind === 'bad_request' &&
          hasRefusalFallbacks(sent) &&
          /anthropic-beta|fallback/i.test(c.message)
        ) {
          // The account does not have the refusal-fallback beta: drop it for the rest of the process.
          this.deps.flags.refusalFallbacksRejected = true;
          continue;
        }
        if (c.kind === 'billing') {
          throw new AiError('billing', describeFailure('billing', provider, c.message), {
            task,
            status: c.status,
            cause: error,
          });
        }
        const wait =
          RETRYABLE_KINDS.has(c.kind) && attempt < this.deps.retry.maxAttempts
            ? this.delay(attempt, c)
            : null;
        if (wait === null) {
          throw new AiError(c.kind, describeFailure(c.kind, provider, c.message), {
            task,
            status: c.status,
            cause: error,
          });
        }
        await this.deps.sleep(wait);
        continue;
      }
      return onSuccess(ctx, result);
    }
  }

  /** Wait before the next attempt: exponential with jitter, at least the `retry-after`; null to give up. */
  private delay(attempt: number, c: ClassifiedError): number | null {
    const { baseDelayMs, maxDelayMs } = this.deps.retry;
    const exp = baseDelayMs * 2 ** (attempt - 1);
    const jittered = exp / 2 + (this.deps.random() * exp) / 2;
    if (c.retryAfterMs !== null && c.retryAfterMs > maxDelayMs) return null;
    return Math.min(maxDelayMs, Math.max(jittered, c.retryAfterMs ?? 0));
  }

  /** The caller's abort signal, plus the time limit of one attempt. */
  private withTimeout(params: LanguageModelV4CallOptions): LanguageModelV4CallOptions {
    const timeout = AbortSignal.timeout(this.opts.timeoutMs);
    const abortSignal = params.abortSignal
      ? AbortSignal.any([params.abortSignal, timeout])
      : timeout;
    return { ...params, abortSignal };
  }

  /** Asks the spending guard for this attempt (its id), or throws a `budget` error past a cap. */
  private async reserve(
    provider: AiProvider,
    modelId: string,
    params: LanguageModelV4CallOptions,
  ): Promise<string | null> {
    const spend = this.deps.spend;
    if (!spend) return null;
    const estimateUsd = estimateCallUsd(modelId, provider, params);
    const answer = await spend.reserve({
      task: this.opts.task,
      provider,
      model: modelId,
      estimateUsd,
    });
    if (!answer.ok) throw new AiError('budget', answer.message, { task: this.opts.task });
    return answer.id;
  }

  /**
   * Settles the attempt's reservation at its real price; releases it when the provider refused the
   * request. After a timeout or a network failure, the provider may have billed: the reservation
   * is left to expire, and then counts at its estimate.
   */
  private async release(
    ctx: AttemptContext,
    outcome: { model: string; costUsd: number; error: ClassifiedError | null },
  ): Promise<void> {
    const id = ctx.reservation;
    const spend = this.deps.spend;
    if (id === null || !spend) return;
    ctx.reservation = null;
    try {
      if (outcome.error === null)
        await spend.settle(id, outcome.costUsd, { provider: ctx.provider, model: outcome.model });
      else if (outcome.error.kind !== 'timeout' && outcome.error.kind !== 'network')
        await spend.cancel(id);
    } catch (error) {
      // The guard unreachable must not lose the answer: its reservation expires on its own.
      this.deps.log?.(`[garde] réservation ${id} non réglée : ${(error as Error).message}`);
    }
  }

  private async log(
    ctx: AttemptContext,
    outcome: { model: string; tokens: TokenUsage; costUsd: number; error: ClassifiedError | null },
  ): Promise<void> {
    await this.release(ctx, outcome);
    const now = this.deps.clock();
    const entry: LedgerEntry = {
      id: this.deps.newId(),
      at: now.toISOString(),
      callId: this.opts.callId,
      task: this.opts.task,
      provider: ctx.provider,
      model: outcome.model,
      requestedModel: this.opts.model,
      attempt: ctx.attempt,
      fallback: ctx.fallback,
      replayed: false,
      tokens: outcome.tokens,
      costUsd: outcome.costUsd,
      durationMs: Math.max(0, now.getTime() - ctx.startedAt.getTime()),
      outcome: outcome.error ? 'error' : 'ok',
      error: outcome.error
        ? { kind: outcome.error.kind, status: outcome.error.status, message: outcome.error.message }
        : null,
      fingerprint: ctx.fp,
    };
    this.opts.trace.push(entry);
    await this.deps.ledger.append(entry);
  }

  private async logReplay(
    fp: string,
    servedBy: ServedBy,
    tokens: TokenUsage,
    original: { costUsd: number; durationMs: number },
  ): Promise<void> {
    const entry: LedgerEntry = {
      id: this.deps.newId(),
      at: this.deps.clock().toISOString(),
      callId: this.opts.callId,
      task: this.opts.task,
      provider: servedBy.provider,
      model: servedBy.model,
      requestedModel: this.opts.model,
      attempt: 1,
      fallback: servedBy.fallback,
      replayed: true,
      tokens,
      costUsd: 0,
      durationMs: 0,
      outcome: 'ok',
      error: null,
      fingerprint: fp,
      original,
    };
    this.opts.trace.push(entry);
    await this.deps.ledger.append(entry);
  }
}
