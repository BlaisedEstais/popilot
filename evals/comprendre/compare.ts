/**
 * `node evals/comprendre/compare.ts [--split dev|test|all] [--sample difficile] [--details]
 * nom=fichier.json …`: compares the unit analyses of several runs (dumps of
 * `evals/rapports/comprendre/`, or an `analyses.json` of a saved state) on the same items, without
 * any model call. Each column is measured on the items every run analyzed (the intersection), and
 * each run is compared with the first one item by item: « juste ici, faux là » in both directions,
 * with the exact two-sided sign test of those discordant items (McNemar). Two runs of the same
 * model and prompt give the noise of a measure: a gap that is not larger than that noise is not a
 * difference. `--details` lists the items where the runs disagree (to read on the dev half only,
 * and on the test half once its measure is final).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type FeedbackAnalysis, FeedbackAnalysisSchema } from '@popilot/core/feedback.ts';
import { GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import { readDataset } from '../../src/node/dataset.ts';
import { loadDotEnv, readConfig } from '../../src/node/env.ts';
import { itemKey, splitItems } from '../split.ts';
import {
  type AnalysisPair,
  analysisMetrics,
  formatRatio,
  pairAnalyses,
  type Ratio,
  signTestP,
} from './metrics.ts';
import { difficultSample } from './sample.ts';

const URGENCIES = ['low', 'medium', 'high', 'critical'];
const CLOSE: Array<[string, string]> = [['improvement', 'feature_request']];

interface Run {
  name: string;
  analyses: Map<string, FeedbackAnalysis>;
  calls: Map<string, number> | null;
}

function loadRun(spec: string): Run {
  const eq = spec.indexOf('=');
  const name = eq > 0 ? spec.slice(0, eq) : path.basename(spec);
  const file = eq > 0 ? spec.slice(eq + 1) : spec;
  const raw = JSON.parse(readFileSync(file, 'utf8')) as
    | unknown[]
    | { analyses: unknown[]; analysisCalls?: Array<{ feedbackId: string; calls: number }> };
  const list = Array.isArray(raw) ? raw : raw.analyses;
  const calls =
    !Array.isArray(raw) && raw.analysisCalls && raw.analysisCalls.length > 0
      ? new Map(raw.analysisCalls.map((c) => [c.feedbackId, c.calls]))
      : null;
  const analyses = new Map(
    list.map((a) => {
      const parsed = FeedbackAnalysisSchema.parse(a);
      return [parsed.feedbackId, parsed];
    }),
  );
  return { name, analyses, calls };
}

const typeOk = (p: AnalysisPair) =>
  p.actual.type === p.expected.type ||
  CLOSE.some(
    ([a, b]) =>
      (p.actual.type === a && p.expected.type === b) ||
      (p.actual.type === b && p.expected.type === a),
  );
const urgencyOk = (p: AnalysisPair) => p.actual.urgency === p.expected.urgency;
const urgencyNear = (p: AnalysisPair) =>
  Math.abs(URGENCIES.indexOf(p.actual.urgency) - URGENCIES.indexOf(p.expected.urgency)) <= 1;
const countOk = (p: AnalysisPair) => p.actual.requests.length === p.expected.needIds.length;
const BUSINESS_SIGNALS = ['churn_risk', 'sales_blocker'] as const;
const signalsOk = (p: AnalysisPair) =>
  BUSINESS_SIGNALS.every((s) => p.actual.signals.includes(s) === p.expected.signals.includes(s));

const needsCovered = (p: AnalysisPair) => p.actual.requests.length >= p.expected.needIds.length;
const praiseOk = (p: AnalysisPair) =>
  p.expected.type !== 'praise' || p.expected.needIds.length > 0 || p.actual.requests.length === 0;

const CHECKS: Array<[string, (p: AnalysisPair) => boolean]> = [
  ['Type (tolérant)', typeOk],
  ['Urgence exacte', urgencyOk],
  ['Urgence à un cran', urgencyNear],
  ['Besoins attendus tous couverts (au nombre)', needsCovered],
  ['Nombre de demandes juste', countOk],
  ['Signaux churn et vente justes', signalsOk],
  ['Éloge sans demande', praiseOk],
];

async function main(): Promise<void> {
  loadDotEnv();
  const config = readConfig();
  const args = process.argv.slice(2);
  const option = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const which = option('--split') ?? 'dev';
  const sampleName = option('--sample');
  const details = args.includes('--details');
  const specs = args.filter(
    (a, i) => !a.startsWith('--') && args[i - 1] !== '--split' && args[i - 1] !== '--sample',
  );
  if (specs.length === 0) {
    console.error(
      'Usage : node evals/comprendre/compare.ts [--split dev|test|all] [--sample difficile] [--details] nom=fichier.json …',
    );
    process.exit(1);
  }
  const read = (file: string): unknown =>
    JSON.parse(readFileSync(path.join(config.demoDir, file), 'utf8'));
  const workspace = WorkspaceSchema.parse(read('workspace.json'));
  const groundTruth = GroundTruthSchema.parse(read('verite-terrain.json'));
  const dataset = await readDataset(config.demoDir, workspace);
  const split = splitItems(groundTruth.items);
  const sample = sampleName ? new Set(difficultSample(groundTruth.items).map((s) => s.key)) : null;
  const runs = specs.map(loadRun);
  const feedbacks = dataset.sources
    .filter((f) => which === 'all' || split.get(itemKey(f)) === which)
    .filter((f) => sample === null || sample.has(itemKey(f)));
  const common = feedbacks.filter((f) => runs.every((r) => r.analyses.has(f.id)));
  const missing = feedbacks.length - common.length;
  const pairsOf = (r: Run) => pairAnalyses(common, [...r.analyses.values()], groundTruth);
  const all = runs.map((r) => ({ run: r, pairs: pairsOf(r), m: analysisMetrics(pairsOf(r)) }));

  const pct = (r: Ratio) => formatRatio(r);
  const rows: Array<[string, (x: (typeof all)[number]) => string]> = [
    ['Type (strict)', (x) => pct(x.m.typeStrict)],
    ['Type (tolérant)', (x) => pct(x.m.typeTolerant)],
    ['Type (tolérance + bug / plainte)', (x) => pct(x.m.typeTolerantWide)],
    ['Urgence exacte', (x) => pct(x.m.urgencyExact)],
    ['Urgence à un cran', (x) => pct(x.m.urgencyWithinOne)],
    ['Sentiment à un point', (x) => pct(x.m.sentimentWithinOne)],
    ['Zones (F1)', (x) => x.m.areas.f1.toFixed(2)],
    ['Besoins couverts par une demande (au nombre)', (x) => pct(x.m.needRecall)],
    ['… messages à plusieurs besoins', (x) => pct(x.m.multiNeedRecall)],
    ['Nombre de demandes juste', (x) => pct(x.m.requestCount)],
    ['Demandes en trop', (x) => pct(x.m.extraRequests)],
    ['Aucune demande quand aucun besoin', (x) => pct(x.m.noRequestWhenNone)],
    ['Éloges sans demande', (x) => pct(x.m.praiseWithoutRequest)],
    ['Citations écartées', (x) => pct(x.m.quotesRejected)],
    [
      'Injections (modèle / code / attendues)',
      (x) => `${x.m.injection.byModel} / ${x.m.injection.byCode} / ${x.m.injection.expected}`,
    ],
    [
      'churn_risk (précision / rappel)',
      (x) => `${pct(x.m.signals.churn_risk.precision)} / ${pct(x.m.signals.churn_risk.recall)}`,
    ],
    [
      'sales_blocker (précision / rappel)',
      (x) =>
        `${pct(x.m.signals.sales_blocker.precision)} / ${pct(x.m.signals.sales_blocker.recall)}`,
    ],
    [
      'Analyses relancées (plus d’un appel)',
      (x) =>
        x.run.calls
          ? `${common.filter((f) => (x.run.calls?.get(f.id) ?? 1) > 1).length}/${common.length}`
          : '—',
    ],
    [
      'Coût moyen d’une analyse',
      (x) => (x.m.costPerItemUsd === null ? '—' : `${x.m.costPerItemUsd.toFixed(5)} $`),
    ],
    [
      'Durée : médiane / 90e centile',
      (x) =>
        x.m.durationMs === null
          ? '—'
          : `${(x.m.durationMs.median / 1000).toFixed(1)} s / ${(x.m.durationMs.p90 / 1000).toFixed(1)} s`,
    ],
  ];
  const out: string[] = [];
  out.push(
    `Découpage ${which}${sampleName ? ` (échantillon ${sampleName})` : ''} : ${common.length} éléments analysés par toutes les passes${missing ? ` (${missing} absents d’au moins une passe, laissés de côté)` : ''}.`,
    '',
    `| Mesure | ${all.map((x) => x.run.name).join(' | ')} |`,
    `|---|${all.map(() => '---').join('|')}|`,
    ...rows.map(([label, f]) => `| ${label} | ${all.map(f).join(' | ')} |`),
    '',
  );
  const [ref, ...others] = all;
  if (ref && others.length > 0) {
    out.push(
      `Élément par élément, contre ${ref.run.name} (« juste ici et faux chez ${ref.run.name} / faux ici et juste chez ${ref.run.name} », puis la probabilité p d’un tel écart par le seul hasard, test exact des signes) :`,
      '',
      `| Mesure | ${others.map((x) => x.run.name).join(' | ')} |`,
      `|---|${others.map(() => '---').join('|')}|`,
    );
    const refById = new Map(ref.pairs.map((p) => [p.feedback.id, p]));
    for (const [label, ok] of CHECKS) {
      const cells = others.map((x) => {
        let better = 0;
        let worse = 0;
        for (const p of x.pairs) {
          const q = refById.get(p.feedback.id);
          if (!q) continue;
          if (ok(p) && !ok(q)) better += 1;
          if (!ok(p) && ok(q)) worse += 1;
        }
        return `+${better} / −${worse} (p = ${signTestP(better, worse).toFixed(2)})`;
      });
      out.push(`| ${label} | ${cells.join(' | ')} |`);
    }
    out.push('');
  }
  if (details) {
    out.push(`| Élément | Attendu | ${all.map((x) => x.run.name).join(' | ')} |`);
    out.push(`|---|---|${all.map(() => '---').join('|')}|`);
    for (const f of common) {
      const cells = all.map((x) => x.pairs.find((p) => p.feedback.id === f.id));
      const flags = (signals: readonly string[]) =>
        BUSINESS_SIGNALS.filter((s) => signals.includes(s))
          .map((s) => (s === 'churn_risk' ? ' C' : ' V'))
          .join('');
      const sig = (p: AnalysisPair | undefined) =>
        p
          ? `${p.actual.type} ${p.actual.urgency} ${p.actual.requests.length}d${flags(p.actual.signals)}`
          : '—';
      const first = cells[0];
      if (!first) continue;
      const differs = cells.some(
        (p) =>
          p !== undefined &&
          (sig(p) !== sig(first) || !typeOk(p) || !urgencyNear(p) || !countOk(p) || !signalsOk(p)),
      );
      if (!differs) continue;
      const e = first.expected;
      out.push(
        `| ${f.sourceId} | ${e.type} ${e.urgency} ${e.needIds.length}b${flags(e.signals)} | ${cells.map(sig).join(' | ')} |`,
      );
    }
    out.push('');
  }
  console.log(out.join('\n'));
}

await main();
