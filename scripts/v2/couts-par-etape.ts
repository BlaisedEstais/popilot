/**
 * The original cost of S1, S2 and S3, step by step, as the dashboard computes it
 * (`GET /popilot/api/dashboard`, `charts.originalCostByStep`): each scenario played under Node in
 * replay (0 $, the recorded answers of `data/replay`), its steps grouped by kind (reading, linking,
 * ticket created, ticket updated, user story, reprioritization, draft), with their model.
 *
 *   node scripts/v2/couts-par-etape.ts [S1 S2 S3]
 */
import { INITIAL_AI_STATE } from '@popilot/ai/provider-state.ts';
import { createProviderModels } from '@popilot/ai/providers.ts';
import { AssetCassettes, createWorkerAi } from '../../apps/popilot/worker/src/ai/worker-ai.ts';
import { dashboardView } from '../../apps/popilot/worker/src/orchestration/views.ts';
import { repoFiles } from '../../apps/popilot/worker/test/helpers.ts';
import { testWorld } from '../../apps/popilot/worker/test/orchestration-harness.ts';

/** What a run's steps carry (`Run` of `@popilot/popilot-api`). */
interface Run {
  steps: Array<{
    kind: string;
    label: string;
    model: string | null;
    costUsd: number | null;
    original?: { model: string; usd: number } | null;
  }>;
}

const ids = process.argv.slice(2).filter((a) => /^S\d$/.test(a));
const scenarios = ids.length > 0 ? ids : ['S1', 'S2', 'S3'];

function replayAi() {
  return createWorkerAi({
    mode: 'replay',
    cassettes: new AssetCassettes(repoFiles()),
    ledger: { append: async () => undefined, readAll: async () => [], monthUsd: async () => 0 },
    state: {
      get: async () => INITIAL_AI_STATE,
      anthropicPausedUntil: async () => null,
      pauseAnthropic: async () => undefined,
      resumeAnthropic: async () => undefined,
    },
    providers: createProviderModels({}),
    spend: {
      reserve: async () => ({ ok: false, message: 'Aucun appel réel.' }),
      settle: async () => undefined,
      cancel: async () => undefined,
    },
    openaiMonthlyCapUsd: 0,
    log: () => undefined,
  });
}

/** The kind of a step, from its kind and label (« Ticket JAL-157 mis à jour » → updated). */
function category(kind: string, label: string): string {
  if (kind === 'ticket')
    return label.startsWith('User story')
      ? 'User story'
      : label.startsWith('Ticket créé')
        ? 'Ticket créé'
        : 'Ticket mis à jour';
  return (
    {
      read: 'Lecture',
      link: 'Rattachement et typologie',
      reprioritize: 'Repriorisation',
      draft: 'Brouillon',
    }[kind] ?? kind
  );
}

type Row = { calls: number; usd: number; min: number; max: number; models: Set<string> };
const total = new Map<string, Row>();
let arrivalsAll = 0;
let usdAll = 0;
for (const id of scenarios) {
  const w = testWorld(replayAi());
  await w.play(id as 'S1');
  const runs = w.o.store.list<Run>('v2.runs');
  const arrivals = w.o.store.list<{ id: string }>('v2.arrivals').length;
  const rows = new Map<string, Row>();
  for (const r of runs)
    for (const s of r.steps) {
      if (!s.model || s.model === 'code') continue;
      const usd = s.original?.usd ?? s.costUsd ?? 0;
      for (const m of [rows, total]) {
        const key = category(s.kind, s.label);
        const row = m.get(key) ?? {
          calls: 0,
          usd: 0,
          min: Number.POSITIVE_INFINITY,
          max: 0,
          models: new Set<string>(),
        };
        row.calls += 1;
        row.usd += usd;
        row.min = Math.min(row.min, usd);
        row.max = Math.max(row.max, usd);
        row.models.add(s.original?.model ?? s.model);
        m.set(key, row);
      }
    }
  // The route's own figure, to check the grouping against.
  const d = dashboardView(w.o, {
    seq: 1,
    costs: { dayUsd: 0, dayCapUsd: 20, weekUsd: 0, weekCapUsd: 50 },
    ledger: [],
    mode: 'replay',
    current: null,
  });
  const routeUsd = d.charts.originalCostByStep.values.reduce((a, b) => a + b, 0);
  const sum = [...rows.values()].reduce((a, r) => a + r.usd, 0);
  arrivalsAll += arrivals;
  usdAll += sum;
  console.log(
    `\n### ${id} : ${arrivals} arrivées, ${sum.toFixed(4)} $ d'origine (route : ${routeUsd.toFixed(4)} $), ${(sum / arrivals).toFixed(4)} $ par arrivée, coût facturé ${d.kpis.costTodayUsd.value} $`,
  );
  for (const [k, r] of rows)
    console.log(
      `| ${k} | ${[...r.models].join(', ')} | ${r.calls} | ${r.usd.toFixed(4)} $ | ${r.min.toFixed(4)} à ${r.max.toFixed(4)} $ |`,
    );
  w.sql.close();
}
console.log(
  `\n### Ensemble : ${arrivalsAll} arrivées, ${usdAll.toFixed(4)} $, ${(usdAll / arrivalsAll).toFixed(4)} $ par arrivée`,
);
for (const [k, r] of total)
  console.log(
    `| ${k} | ${[...r.models].join(', ')} | ${r.calls} | ${r.usd.toFixed(4)} $ | moyenne ${(r.usd / r.calls).toFixed(4)} $ | ${r.min.toFixed(4)} à ${r.max.toFixed(4)} $ |`,
  );
