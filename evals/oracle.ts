/**
 * The oracle: the « perfect » output of the « Comprendre » block, built from the ground truth
 * and the feedbacks as the app reads them (same ids, same masking). Each feedback gets the
 * annotated analysis (type, signals, sentiment, urgency, areas) and one request per expected need;
 * each hidden need `GT-xx` becomes the need `N-0xx` with its annotated label, area and backlog
 * item; the figures are computed by the same code as the app (`computeNeedViews`).
 * It serves the evals of « Arbitrer » and « Formaliser » with perfect inputs, and the scenario
 * assertions of the end-to-end run. It never enters the app: the demo state is produced by the
 * real pipeline.
 *
 *   node evals/oracle.ts --write <dossier> [--live] [--data data/demo]
 *
 * writes `feedbacks.json`, `analyses.json` and `needs.json` (Store collections) into the folder,
 * to seed a working state while developing another block.
 */
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Feedback, FeedbackAnalysis } from '@popilot/core/feedback.ts';
import { type GroundTruth, GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import type { Need, NeedView } from '@popilot/core/need.ts';
import { computeNeedViews } from '@popilot/core/needs/stats.ts';
import { type Workspace, WorkspaceSchema } from '@popilot/core/workspace.ts';
import type { Dataset } from '@popilot/ingest/dataset.ts';
import { detectInjection } from '@popilot/ingest/injection.ts';
import { readDataset } from '../src/node/dataset.ts';
import { itemKey } from './split.ts';

/** What the oracle gives. */
export interface Oracle {
  /** Feedbacks (sources, plus the arrivals when asked). */
  feedbacks: Feedback[];
  /** Their perfect analyses. */
  analyses: FeedbackAnalysis[];
  /** The hidden needs, as needs of the app (`GT-07` → `N-007`). */
  needs: Need[];
  /** The same with their figures. */
  views: NeedView[];
  /** `GT-xx` → `N-0xx`. */
  needIdOfGt: Map<string, string>;
  /** `N-0xx` → `GT-xx`. */
  gtOfNeedId: Map<string, string>;
}

/** The need id of a hidden need: `GT-07` → `N-007` (stable, live or not). */
export function oracleNeedId(gtId: string): string {
  return `N-${gtId.slice(3).padStart(3, '0')}`;
}

const GREETING =
  /^(bonjour|bonsoir|salut|hello|hi|merci|cordialement|bien à vous|bonne journée)\b/iu;

/**
 * An exact sentence of the text to stand for the quote of a request: the first sentence of
 * four words or more that is not a greeting. The oracle knows the need, not the exact words.
 */
export function oracleQuote(text: string): string {
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s !== '');
  const chosen =
    sentences.find((s) => s.split(/\s+/).length >= 4 && !GREETING.test(s)) ??
    sentences[0] ??
    text.trim();
  const short = chosen.length > 300 ? chosen.slice(0, 300) : chosen;
  return text.includes(short) ? short : text.trim().slice(0, 300);
}

/** Builds the oracle from a dataset read by the app and its ground truth. */
export function buildOracle(
  dataset: Dataset,
  groundTruth: GroundTruth,
  workspace: Workspace,
  options: { includeLive?: boolean } = {},
): Oracle {
  const at = `${workspace.demoToday}T08:00:00+01:00`;
  const feedbacks = options.includeLive ? [...dataset.sources, ...dataset.live] : dataset.sources;
  const items = new Map(groundTruth.items.map((i) => [itemKey(i), i]));
  const gtNeeds = new Map(groundTruth.needs.map((n) => [n.id, n]));
  const requestsOfGt = new Map<string, string[]>();
  const analyses: FeedbackAnalysis[] = [];
  for (const feedback of feedbacks) {
    const item = items.get(itemKey(feedback));
    if (!item) continue;
    const quote = oracleQuote(feedback.maskedText);
    const requests = item.needIds.map((gtId, k) => {
      const id = `${feedback.id}:r${k + 1}`;
      requestsOfGt.set(gtId, [...(requestsOfGt.get(gtId) ?? []), id]);
      return { id, statement: gtNeeds.get(gtId)?.label ?? gtId, quote };
    });
    const injection = item.signals.includes('injection')
      ? (detectInjection(feedback.maskedText)[0] ?? null)
      : null;
    analyses.push({
      feedbackId: feedback.id,
      language: item.language,
      summary:
        item.needIds.length > 0
          ? `Oracle : ${item.needIds.map((id) => gtNeeds.get(id)?.label ?? id).join(' ; ')}.`
          : `Oracle : ${item.type}, sans besoin produit.`,
      requests: quote === '' ? [] : requests,
      injectionQuote: injection,
      injectionDetectedBy: injection ? 'both' : null,
      type: item.type,
      signals: item.signals,
      sentiment: item.sentiment,
      urgency: item.urgency,
      areas: item.areas,
      rationale: item.note ?? 'Vérité terrain (oracle).',
      confidence: 1,
      rejectedQuotes: [],
      analyzedAt: at,
      model: 'oracle',
      replayed: false,
      costUsd: 0,
      durationMs: 0,
      promptVersion: 'oracle',
    });
  }
  const needs: Need[] = groundTruth.needs
    .filter((n) => (requestsOfGt.get(n.id) ?? []).length > 0)
    .map((n) => ({
      id: oracleNeedId(n.id),
      label: n.label,
      description: n.description,
      area: n.area,
      requestIds: requestsOfGt.get(n.id) ?? [],
      backlogId: n.backlogId,
      backlogRationale: 'Vérité terrain (oracle).',
      status: 'accepted' as const,
      mergedInto: null,
      createdAt: at,
      updatedAt: at,
    }));
  const views = computeNeedViews(needs, { workspace, feedbacks, analyses });
  return {
    feedbacks,
    analyses,
    needs,
    views,
    needIdOfGt: new Map(groundTruth.needs.map((n) => [n.id, oracleNeedId(n.id)])),
    gtOfNeedId: new Map(groundTruth.needs.map((n) => [oracleNeedId(n.id), n.id])),
  };
}

/** Reads a dataset directory and builds its oracle. */
export async function loadOracle(
  dataDir: string,
  options: { includeLive?: boolean } = {},
): Promise<Oracle & { workspace: Workspace; groundTruth: GroundTruth }> {
  const read = (file: string): unknown =>
    JSON.parse(readFileSync(path.join(dataDir, file), 'utf8'));
  const workspace = WorkspaceSchema.parse(read('workspace.json'));
  const groundTruth = GroundTruthSchema.parse(read('verite-terrain.json'));
  const dataset = await readDataset(dataDir, workspace);
  return { ...buildOracle(dataset, groundTruth, workspace, options), workspace, groundTruth };
}

// `node evals/oracle.ts --write <dir> [--live] [--data <dir>]`
if (import.meta.main) {
  const args = process.argv.slice(2);
  const flagValue = (flag: string) => {
    const at = args.indexOf(flag);
    return at < 0 ? undefined : args[at + 1];
  };
  const target = flagValue('--write');
  if (!target) {
    console.error('Usage : node evals/oracle.ts --write <dossier> [--live] [--data data/demo]');
    process.exit(1);
  }
  const oracle = await loadOracle(path.resolve(flagValue('--data') ?? 'data/demo'), {
    includeLive: args.includes('--live'),
  });
  await mkdir(target, { recursive: true });
  for (const [name, value] of [
    ['feedbacks', oracle.feedbacks],
    ['analyses', oracle.analyses],
    ['needs', oracle.needs],
  ] as const) {
    await writeFile(path.join(target, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
  }
  console.log(
    `Oracle écrit dans ${target} : ${oracle.feedbacks.length} feedbacks, ${oracle.needs.length} besoins.`,
  );
}
