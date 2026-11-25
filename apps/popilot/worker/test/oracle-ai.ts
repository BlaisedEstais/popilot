/**
 * A model layer that answers from the ground truth of the scenarios (`@popilot/world-data/truth`):
 * the right reading, the right group, the expected ticket, the reprioritization and the reference
 * drafts. For the tests of the plumbing (rules, routing, « À valider », delivery) at 0 $, and as the
 * yardstick the real model is compared with (`evals/orchestration`). Never used by the Worker.
 */
import type { AiClient, RunTaskOptions, TaskResult } from '@popilot/ai/client.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import { arrivalText, scenarios } from '@popilot/world-data/scenarios';
import { truth } from '@popilot/world-data/truth';

function meta(task: string): AiCallMeta {
  return {
    callId: crypto.randomUUID(),
    task,
    provider: 'anthropic',
    model: 'oracle',
    replayed: true,
    fallback: false,
    calls: 1,
    costUsd: 0,
    durationMs: 1,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
  };
}

const perArrival = truth.scenarios.scenarios.flatMap((s) => s.perArrival.map((p) => ({ s, p })));
const arrivals = scenarios.flatMap((s) => s.arrivals);

/** The truth of the arrival a prompt is about (by a distinctive piece of its text). */
function truthOf(prompt: string) {
  for (const { s, p } of perArrival) {
    const a = arrivals.find((x) => x.id === p.arrivalId);
    if (!a) continue;
    const probe = norm(arrivalText(a)).slice(0, 50);
    if (probe.length > 10 && norm(prompt).includes(probe)) return { s, p, a };
  }
  return null;
}

const norm = (t: string) => t.replaceAll('’', "'").replaceAll('<', '‹').replaceAll('>', '›');

/** The truth of a request whose quote is in a prompt. */
function requestOf(prompt: string) {
  const text = norm(prompt);
  for (const { s, p } of perArrival)
    for (const r of p.requests) if (text.includes(norm(r.quote))) return { s, p, r };
  return null;
}

function answer(task: string, prompt: string): unknown {
  switch (task) {
    case 'read_arrival': {
      const t = truthOf(prompt);
      if (!t)
        return {
          summary: 'inconnu',
          speaker: 'inconnu',
          noise: true,
          noiseReason: 'Inconnu',
          praise: false,
          churn: false,
          organization: null,
          injectionQuote: null,
          injectionAsks: [],
          facts: [],
          requests: [],
        };
      const { p } = t;
      return {
        summary: p.note ?? 'Lecture de référence',
        speaker: 'client',
        noise: p.requests.length === 0,
        noiseReason:
          p.requests.length === 0 ? (p.praise ? 'Éloge, sans demande' : 'Rien à demander') : null,
        praise: p.praise ?? false,
        churn: false,
        organization: null,
        injectionQuote: p.injection?.excerpt ?? null,
        injectionAsks: p.injection?.asks ?? [],
        facts: p.enrichment?.facts ?? [],
        requests: p.requests.map((r) => ({
          quote: r.quote,
          statement: r.core,
          type: r.type,
          area: 'gantt',
          urgency: r.urgency,
          sentiment: 0,
          signals: r.signals.filter((x) => x !== 'injection'),
          vague: r.needsClarification ?? false,
          hypotheses: r.needsClarification ? (p.draft?.hypotheses ?? ['a', 'b']).slice(0, 3) : [],
        })),
      };
    }
    case 'link_requests': {
      const links: unknown[] = [];
      const parts = prompt.split('<feedback demande="').slice(1);
      parts.forEach((part, i) => {
        const found = requestOf(part);
        const r = found?.r;
        if (r && 'existing' in r.group) {
          links.push({
            request: i + 1,
            groupId: r.group.existing,
            newGroup: null,
            needsClarification: r.needsClarification ?? false,
            rationale: 'Vérité terrain',
          });
          return;
        }
        const key = r && 'new' in r.group ? r.group.new : null;
        const ng = found?.s.newGroups.find((g) => g.key === key);
        const existing = ng
          ? new RegExp(
              `- (G-\\d{2}) \\[[^\\]]*\\] ${ng.indicativeTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} —`,
            ).exec(prompt)
          : null;
        if (existing?.[1]) {
          links.push({
            request: i + 1,
            groupId: existing[1],
            newGroup: null,
            needsClarification: r?.needsClarification ?? false,
            rationale: 'Vérité terrain (groupe créé plus tôt)',
          });
          return;
        }
        links.push({
          request: i + 1,
          groupId: null,
          newGroup: {
            title: ng?.indicativeTitle ?? 'Nouveau besoin',
            description: ng?.note ?? 'Nouveau besoin.',
            kind: ng?.kind ?? 'feature',
            area: ng?.area ?? 'plateforme',
          },
          needsClarification: r?.needsClarification ?? false,
          rationale: 'Vérité terrain',
        });
      });
      return { links };
    }
    case 'write_ticket': {
      const created = truth.scenarios.scenarios.flatMap((s) =>
        s.ticketsCreated.map((t) => ({ s, t })),
      );
      const found =
        created.find(({ s, t }) => {
          const g = s.newGroups.find((x) => x.key === t.groupKey);
          return g ? prompt.includes(g.indicativeTitle) : false;
        }) ?? created[0];
      const t = found?.t;
      const horizon = Array.isArray(t?.horizon) ? t.horizon[0] : (t?.horizon ?? 'short');
      const step = (keyword: string, text: string) => ({ keyword, text });
      const criterion = (title: string, kind: string) => ({
        title,
        kind,
        steps: [
          step('Étant donné que', 'un projet a des sous-tâches'),
          step('Quand', 'le chef de projet exporte'),
          step('Alors', 'tout apparaît'),
        ],
      });
      return {
        title: t?.indicativeTitle ?? 'Ticket',
        summary: t?.note ?? 'Résumé',
        type: t?.type ?? 'feature',
        priority: t?.priority[0] ?? 2,
        justification: t?.note ?? 'Justification',
        asA: 'chef de projet',
        iWant: 'que ça marche',
        soThat: 'je travaille',
        context: t?.note ?? 'Contexte',
        acceptanceCriteria: [
          criterion('Nominal', 'nominal'),
          criterion('Limite', 'edge'),
          criterion('Erreur', 'error'),
        ],
        rules: [],
        edgeCases: [],
        outOfScope: [],
        openQuestions: [],
        technical: ['Vérifier aussi l’export des temps'],
        versions: [
          {
            label: 'V1',
            title: t?.indicativeTitle ?? 'V1',
            scope: 'Correctif',
            points: t?.points[1] ?? t?.points[0] ?? 2,
            horizon,
            moscow: t?.moscow[0] ?? 'must',
          },
        ],
        impact: '2',
        confidence: '0.8',
        anchor: 'JAL-109',
        estimationRationale: 'Comparable à une petite correction.',
      };
    }
    case 'update_ticket': {
      const id = /## Le ticket (JAL-\d+)/.exec(prompt)?.[1];
      const u = truth.scenarios.scenarios
        .flatMap((s) => s.ticketsUpdated)
        .find((x) => x.ticketId === id && x.changes.some((c) => !c.startsWith('preuve')));
      const facts = u ? u.changes.filter((c) => !c.startsWith('preuve')) : [];
      return {
        newFacts: facts,
        justification: facts.length > 0 ? `Mise à jour : ${facts.join(' ; ')}.` : null,
        contextAddition: facts.length > 0 ? facts.join(' ; ') : null,
        openQuestions: [],
        summary: facts.length > 0 ? facts.join(' ; ') : 'Preuve ajoutée',
      };
    }
    case 'reprioritize': {
      const s = truth.scenarios.scenarios.find(
        (x) =>
          x.reprioritization.every((r) => prompt.includes(r.ticketId)) &&
          x.reprioritization.length > 0,
      );
      const moves = (s?.capacityAfter.moves ?? []).map((m) => {
        const u = s?.ticketsUpdated.find((x) => x.ticketId === m.ticketId);
        return {
          ticketId: m.ticketId,
          version: m.version,
          horizon:
            u?.after.versionV1Horizon ??
            u?.after.horizon ??
            (m.change === 'in' ? 'short' : 'medium'),
          moscow: 'should',
          priority: u?.after.priority ?? 2,
          reason: s?.reprioritization.find((r) => r.ticketId === m.ticketId)?.reason ?? 'Capacité',
        };
      });
      return {
        moves,
        unchanged: (s?.unchanged ?? []).map((u) => ({ ticketId: u.ticketId, reason: u.reason })),
        summary: 'Arbitrage de référence.',
      };
    }
    case 'write_draft': {
      const t = truthOf(prompt);
      const d = t?.p.draft;
      const amReply =
        d?.mode === 'via_am'
          ? (/«([^»]+)»/.exec(d.example)?.[1]?.trim() ?? 'Merci pour votre message.')
          : null;
      return {
        subject: 'Re: votre message',
        body: d?.example ?? 'Bonjour,\nC’est noté.\nCamille',
        customerReply: amReply,
        hypotheses: d?.hypotheses ?? [],
      };
    }
    case 'write_ticket_story': {
      // The truth has no story for a ticket entering the cycle: a plain one, the shape checked.
      const id = /## Le ticket (JAL-\d+)/.exec(prompt)?.[1] ?? 'JAL-000';
      const step = (keyword: string, text: string) => ({ keyword, text });
      const criterion = (title: string, kind: string) => ({
        title,
        kind,
        steps: [
          step('Étant donné que', `le ticket ${id} est livré`),
          step('Quand', 'un administrateur l’active'),
          step('Alors', 'la fonction répond au besoin'),
        ],
      });
      return {
        asA: 'administratrice de Jalon',
        iWant: 'activer la fonction pour mon organisation',
        soThat: 'répondre aux exigences de mon client',
        context: `Story de ${id}, entré dans le cycle.`,
        acceptanceCriteria: [
          criterion('Nominal', 'nominal'),
          criterion('Limite', 'edge'),
          criterion('Erreur', 'error'),
        ],
        rules: [],
        edgeCases: [],
        outOfScope: [],
        openQuestions: [],
        anchor: 'JAL-109',
        estimationRationale: 'Comparable à la référence.',
      };
    }
    case 'generate_arrivals':
      return { arrivals: [] };
  }
  throw new Error(`Tâche inconnue de l’oracle : ${task}`);
}

/** The oracle; counts the calls by task. */
export function oracleAi(calls: string[] = []): AiClient {
  return {
    mode: 'replay',
    ledger: { append: async () => undefined, readAll: async () => [], monthUsd: async () => 0 },
    setMode: () => undefined,
    runTask: async <T>(o: RunTaskOptions<T>): Promise<TaskResult<T>> => {
      calls.push(o.task);
      const prompt = 'prompt' in o && o.prompt ? o.prompt : '';
      const output = o.schema.parse(answer(o.task, prompt));
      return { output, meta: meta(o.task) };
    },
    runText: async () => {
      throw new Error('non');
    },
    streamTask: () => {
      throw new Error('non');
    },
    status: async () => {
      throw new Error('non');
    },
  } as AiClient;
}
