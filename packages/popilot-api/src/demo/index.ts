/**
 * The demo implementation of the client: the whole contract, answered in the browser from
 * `@popilot/world-data` (and the V1 demo state for the prioritization), with a live test played
 * at the real rhythm. For building and testing the screens before the orchestration chantier
 * delivers; never in a production build (`VITE_POPILOT_API=demo`).
 *
 *   createDemoApi({ speed: 8 })   // eight times faster, for the end-to-end tests
 */
import { scenarios as allScenarios } from '@popilot/world-data/scenarios';
import { ApiError, type PopilotApi } from '../client.ts';
import { encodeEvent } from '../live.ts';
import { RankingSnapshotSchema } from '../v1.ts';
import type { McpTokenCreated, ScenarioInfo, Settings } from '../views.ts';
import { DEMO_SUGGESTIONS, demoCopilotInfo, demoCopilotTransport } from './copilot.ts';
import { DemoEngine } from './engine.ts';
import { DemoPrioritization } from './prioritization.ts';
import {
  demoPriorities,
  groupDetail,
  groupViews,
  PO,
  requestDetail,
  requestViews,
  ticketDetail,
  ticketsView,
} from './world.ts';

export { DemoEngine, exactQuote } from './engine.ts';

export interface DemoApiOptions {
  /** How much faster than real time the live test plays (1 in the screens). */
  speed?: number;
  /** The latency of an answer, in milliseconds (a few, so that the screens show their loading). */
  latencyMs?: number;
}

const MCP_URL = 'https://popilot.pages.dev/popilot/mcp';

const MCP_TOOLS = [
  {
    name: 'lire_a_valider',
    description: 'Les groupes de mises à jour à valider, avec leurs éléments',
    writes: false,
  },
  {
    name: 'chercher_demandes',
    description: 'Chercher dans les demandes, mot pour mot, par compte ou par groupe',
    writes: false,
  },
  {
    name: 'lire_groupe',
    description: 'Un groupe, ses demandes, ses comptes et ses tickets',
    writes: false,
  },
  {
    name: 'lire_ticket',
    description: 'Un ticket : user story, critères, V1/V2, coût Claude, justification',
    writes: false,
  },
  {
    name: 'classement',
    description: 'Le classement (RICE, MoSCoW, score pondéré) et ce qui a bougé',
    writes: false,
  },
  {
    name: 'regrouper',
    description: 'Fusionner, créer ou renommer des groupes (passe par « À valider »)',
    writes: true,
  },
  {
    name: 'ecrire_ticket',
    description: 'Créer ou mettre à jour un ticket (passe par « À valider »)',
    writes: true,
  },
  {
    name: 'reprioriser',
    description:
      'Proposer un nouveau classement avec la règle d’équilibre (passe par « À valider »)',
    writes: true,
  },
  {
    name: 'brouillon_reponse',
    description: 'Écrire un brouillon de réponse routé (passe par « À valider »)',
    writes: true,
  },
];

export function createDemoApi(options: DemoApiOptions = {}): PopilotApi {
  const speed = options.speed ?? 1;
  const latency = options.latencyMs ?? 120;
  const engine = new DemoEngine({ speed });
  const prioritization = new DemoPrioritization();

  /** Answers after a short latency, as copies (a screen never holds the engine's objects). */
  const answer = <T>(fn: () => T): Promise<T> =>
    new Promise((resolve, reject) =>
      setTimeout(() => {
        try {
          resolve(structuredClone(fn()));
        } catch (error) {
          reject(error);
        }
      }, latency),
    );

  const notFound = (what: string): never => {
    throw new ApiError(404, 'not_found', `${what} introuvable.`);
  };

  const settings = (): Settings => ({
    triggers: engine.triggers,
    mcp: { url: MCP_URL, tools: MCP_TOOLS },
    access: engine.access,
    caps: { dayUsd: 20, weekUsd: 50, warnRatio: 0.6 },
    po: { name: PO.name, email: 'camille.martin@jalon.example', role: PO.role },
  });

  return {
    kind: 'demo',
    dashboard: () => answer(() => engine.dashboard()),
    journal: (since) =>
      answer(() => ({
        entries: engine.eventsSince(since).map(encodeEvent),
        last: engine.lastSeq(),
      })),
    subscribe({ since, onEvent, onState }) {
      let last = since;
      onState?.('connecting');
      const deliver = (event: Parameters<typeof onEvent>[0]) => {
        if (event.seq <= last) return;
        last = event.seq;
        onEvent(structuredClone(event));
      };
      const timer = setTimeout(() => {
        onState?.('open');
        for (const e of engine.eventsSince(last)) deliver(e);
      }, latency);
      const stop = engine.listen((e) => setTimeout(() => deliver(e), 0));
      return () => {
        clearTimeout(timer);
        stop();
      };
    },
    scenarios: () =>
      answer((): ScenarioInfo[] => [
        ...allScenarios.map((s) => ({
          id: s.id,
          name: s.name,
          size: s.size,
          playDurationSec: s.playDurationSec,
          description: s.description,
          deterministic: true,
          requiresAccess: false,
          available: s.id === 'S1',
          recorded: s.id === 'S1',
        })),
        {
          id: 'libre',
          name: 'Génération libre',
          size: 6,
          playDurationSec: 90,
          description:
            'Le demandeur écrit lui-même les arrivées avec le modèle : chaque test est différent (non déterministe), derrière le code d’accès.',
          deterministic: false,
          requiresAccess: true,
          available: false,
          recorded: false,
        },
      ]),
    liveTest: () => answer(() => ({ test: engine.testView(), worldUsed: engine.isWorldUsed() })),
    startLiveTest: (id) => answer(() => engine.startLiveTest(id)),
    reset: () => answer(() => engine.reset()),
    arrivals: () =>
      answer(() => ({
        lastValidationAt: engine.model.lastValidationAt,
        items: engine.model.arrivals,
      })),
    requests: () => answer(() => ({ items: requestViews(engine.model) })),
    request: (id) => answer(() => requestDetail(engine.model, id) ?? notFound(`La demande ${id}`)),
    groups: () => answer(() => ({ items: groupViews(engine.model) })),
    group: (id) => answer(() => groupDetail(engine.model, id) ?? notFound(`Le groupe ${id}`)),
    priorities: () => answer(() => demoPriorities(engine.model)),
    prioritization: () => answer(() => prioritization.view()),
    saveWeights: (update) => answer(() => prioritization.saveWeights(update)),
    snapshot: (label) => answer(() => prioritization.snapshot(label, engine.clock.iso())),
    snapshotById: (id) =>
      answer(() =>
        RankingSnapshotSchema.parse(prioritization.snapshotById(id) ?? notFound(`La photo ${id}`)),
      ),
    tickets: () => answer(() => ticketsView(engine.model)),
    ticket: (id) => answer(() => ticketDetail(engine.model, id) ?? notFound(`Le ticket ${id}`)),
    review: () =>
      answer(() => ({
        lastValidationAt: engine.model.lastValidationAt,
        lastValidationBy: PO.name,
        groups: engine.review,
      })),
    validateGroup: (id, v) => answer(() => engine.validateGroup(id, v)),
    validateItem: (id, v) => answer(() => engine.validateItem(id, v)),
    rejectGroup: (id, request) =>
      answer(() => engine.rejectGroup(id, request.rejected, request.comment ?? null)),
    rejectItem: (id, request) =>
      answer(() => engine.rejectItem(id, request.rejected, request.comment ?? null)),
    comment: (id, request) => answer(() => engine.comment(id, request.body, request.itemId)),
    editDraft: (id, edit) => answer(() => engine.editDraft(id, edit.subject, edit.body)),
    settings: () => answer(settings),
    saveSettings: (update) =>
      answer(() => {
        engine.triggers = update.triggers;
        return settings();
      }),
    mcpToken: () => answer(() => engine.mcpToken),
    createMcpToken: () =>
      answer((): McpTokenCreated => {
        const secret = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) =>
          b.toString(36).padStart(2, '0'),
        ).join('');
        const token = `pp_demo_${secret}`;
        engine.mcpToken = { createdAt: engine.clock.iso(), lastUsedAt: null };
        return {
          token,
          createdAt: engine.mcpToken.createdAt,
          url: MCP_URL,
          command: `claude mcp add --transport http popilot ${MCP_URL} --header "Authorization: Bearer ${token}"`,
        };
      }),
    revokeMcpToken: () =>
      answer(() => {
        engine.mcpToken = null;
      }),
    accessStatus: () =>
      answer(() => ({ granted: false, expiresAt: null, available: false, mode: 'demo' })),
    access: (code) =>
      answer(() => {
        void code;
        throw new ApiError(
          403,
          'demo_no_access',
          'Le jeu de démonstration n’a pas de code d’accès : les appels réels passent par POpilot déployé.',
        );
      }),
    leaveAccess: () => answer(() => ({ granted: false, expiresAt: null })),
    costs: () =>
      answer(() => {
        const day = engine.dashboard().costs.dayUsd;
        return {
          day: { key: '2026-11-27', spentUsd: day, capUsd: 20, warnUsd: 12 },
          week: { key: '2026-W48', spentUsd: day, capUsd: 50, warnUsd: 30 },
          mode: 'live' as const,
          reason: null,
          unsentAlerts: 0,
        };
      }),
    ledger: () =>
      answer(() => {
        const runs = engine.dashboard().runs;
        const steps = runs.flatMap((r) =>
          r.steps
            .filter((s) => s.model && s.model !== 'code' && s.durationMs !== null)
            .map((s) => ({ run: r, step: s })),
        );
        const entries = steps.map(({ run, step }, i) => ({
          id: `demo-${i + 1}`,
          at: step.startedAt ?? run.at,
          callId: `${run.id}-${step.id}`,
          task: step.kind,
          provider: 'anthropic' as const,
          model: `claude-${(step.model ?? '').toLowerCase()}`,
          requestedModel: `claude-${(step.model ?? '').toLowerCase()}`,
          attempt: 1,
          fallback: false,
          replayed: false,
          tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
          costUsd: step.costUsd ?? 0,
          durationMs: step.durationMs ?? 0,
          outcome: 'ok' as const,
          error: null,
        }));
        const total = (list: typeof entries) => ({
          calls: list.length,
          errors: 0,
          replayed: 0,
          costUsd: list.reduce((s, e) => s + e.costUsd, 0),
          durationMs: list.reduce((s, e) => s + e.durationMs, 0),
          tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
        });
        const by = (key: 'task' | 'model') =>
          Object.fromEntries(
            [...new Set(entries.map((e) => e[key]))].map((k) => [
              k,
              total(entries.filter((e) => e[key] === k)),
            ]),
          );
        return {
          summary: {
            total: total(entries),
            byTask: by('task'),
            byModel: by('model'),
            byProvider: { anthropic: total(entries) },
            month: '2026-11',
            monthUsd: { anthropic: total(entries).costUsd },
            lastCallAt: entries.at(-1)?.at ?? null,
          },
          entries: entries.reverse(),
        } as unknown as Awaited<ReturnType<PopilotApi['ledger']>>;
      }),
    copilotInfo: () =>
      answer(() =>
        demoCopilotInfo({
          requests: engine.model.requests.length,
          groups: engine.model.groups.length,
          tickets: engine.model.tickets.filter((t) => t.status !== 'dropped').length,
          arrivals: engine.model.arrivals.length,
          accounts: 53,
          review: engine.review.flatMap((g) => g.items).filter((i) => !i.validated).length,
        }),
      ),
    copilotQuestions: () =>
      answer(() => ({
        questions: DEMO_SUGGESTIONS.map((question) => ({ question, page: null })),
        freeAsk: {
          open: false,
          message:
            'Le jeu de démonstration répond à ses questions suggérées ; les autres passent par POpilot déployé, avec le code d’accès.',
        },
      })),
    copilotTransport: () =>
      demoCopilotTransport(
        {
          prioritization: () => prioritization.view(),
          reviewSummary: () => {
            const groups = engine.review;
            if (groups.length === 0) return null;
            const pending = groups.flatMap((g) => g.items).filter((i) => !i.validated).length;
            return `Depuis la validation de 9 h, le test en direct a apporté ${groups.length} groupes de mises à jour (${pending} éléments encore à valider) :\n\n${groups.map((g) => `- **${g.title}** : ${g.summary}`).join('\n')}\n\nTout est dans **À valider**, groupe par groupe, avec l’avant / après expliqué.`;
          },
        },
        speed,
      ),
  };
}
