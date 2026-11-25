/**
 * `pnpm eval [suite…] [--fixture]`: runs the eval suites (all by default) on the annotated
 * dataset (`data/demo`, or the small test dataset with `--fixture` or when `data/demo` is
 * missing), then writes a dated report in `evals/rapports/AAAA-MM-JJ-<suites>.md` with the
 * metrics and the cost of the run. The calls are real unless `LLM_MODE=replay`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import { roundUsd } from '@popilot/core/ledger.ts';
import { WorkspaceSchema } from '@popilot/core/workspace.ts';
import { createAiClientFromConfig } from '../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../src/node/env.ts';
import { arbitrerSuite } from './arbitrer/suite.ts';
import { briefSuite } from './brief/suite.ts';
import { comprendreSuite, masquageSuite } from './comprendre/suite.ts';
import { copiloteSuite } from './copilote/suite.ts';
import { formaliserSuite } from './formaliser/suite.ts';
import type { EvalOutcome, EvalSuite } from './harness.ts';
import { datasetSuite } from './suites/jeu.ts';

/** Every suite; a block adds its own here. */
const SUITES: EvalSuite[] = [
  datasetSuite,
  masquageSuite,
  comprendreSuite,
  arbitrerSuite,
  formaliserSuite,
  briefSuite,
  copiloteSuite,
];

loadDotEnv();
const config = readConfig();
const args = process.argv.slice(2);
const useFixture =
  args.includes('--fixture') || !existsSync(path.join(config.demoDir, 'verite-terrain.json'));
const dataDir = useFixture ? config.fallbackDemoDir : config.demoDir;
const wanted = args.filter((a) => !a.startsWith('--'));
const suites = wanted.length === 0 ? SUITES : SUITES.filter((s) => wanted.includes(s.name));
if (suites.length === 0) {
  console.error(`Suite inconnue. Suites disponibles : ${SUITES.map((s) => s.name).join(', ')}`);
  process.exit(1);
}

const read = (file: string): unknown => JSON.parse(readFileSync(path.join(dataDir, file), 'utf8'));
const workspace = WorkspaceSchema.parse(read('workspace.json'));
const groundTruth = GroundTruthSchema.parse(read('verite-terrain.json'));
const ai = createAiClientFromConfig(config);
const startedAt = new Date();
const before = (await ai.ledger.readAll()).length;

const results: Array<{ suite: EvalSuite; outcome: EvalOutcome; ms: number }> = [];
for (const suite of suites) {
  const t0 = Date.now();
  const outcome = await suite.run({
    workspace,
    groundTruth,
    dataDir,
    source: useFixture ? 'fixture' : 'demo',
    ai,
  });
  results.push({ suite, outcome, ms: Date.now() - t0 });
  console.log(
    `${outcome.passed ? 'OK ' : 'KO '} ${suite.name} (${Date.now() - t0} ms)`,
    outcome.metrics,
  );
}

const calls = (await ai.ledger.readAll()).slice(before);
const cost = roundUsd(calls.reduce((sum, e) => sum + e.costUsd, 0));
const day = startedAt.toISOString().slice(0, 10);
const file = path.join('evals', 'rapports', `${day}-${suites.map((s) => s.name).join('-')}.md`);
const report = [
  `# Évals du ${day} : ${suites.map((s) => s.name).join(', ')}`,
  '',
  '> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.',
  '',
  `- Jeu : ${useFixture ? 'jeu factice de test (tests/fixtures/demo)' : 'jeu de démo (data/demo)'}, ${groundTruth.items.length} items annotés.`,
  `- Mode des appels : ${config.llmMode} ; ${calls.length} appel(s) au modèle, ${cost.toFixed(4)} $.`,
  `- Lancé le ${startedAt.toISOString()}.`,
  '',
  ...results.flatMap(({ suite, outcome, ms }) => [
    `## ${suite.name} : ${outcome.passed ? 'réussie' : 'échouée'}`,
    '',
    suite.description,
    '',
    '| Mesure | Valeur |',
    '|---|---|',
    ...Object.entries(outcome.metrics).map(([k, v]) => `| ${k} | ${v} |`),
    `| durée | ${ms} ms |`,
    '',
    outcome.details,
    '',
  ]),
].join('\n');
await mkdir(path.dirname(file), { recursive: true });
await writeFile(file, report, 'utf8');
console.log(`Rapport : ${file} (${cost.toFixed(4)} $)`);
process.exitCode = results.every((r) => r.outcome.passed) ? 0 : 1;
