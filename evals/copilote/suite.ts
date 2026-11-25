/**
 * Suite « copilote » : ten questions a jury could ask without warning (`questions.ts`), answered by
 * the copilot as in the app (same function as `POST /api/copilot`), on the development dataset of
 * « Arbitrer » after the live arrivals (or on a state directory, `EVAL_COPILOTE_ETAT=<dossier>`).
 * Measured by code: the expected tool, references that exist and were read, figures found in the
 * data, quotes found word for word, the content each question calls for (refusal, missing data,
 * injection without effect), cost and duration.
 *
 * Real calls (about 0,10 $ a question with Opus 5.5): only when the suite is named
 * (`pnpm eval copilote`), or in replay. `EVAL_COPILOTE_QUESTIONS=Q1,Q4` runs a few,
 * `EVAL_COPILOTE_MODEL` / `EVAL_COPILOTE_EFFORT` compare models, `EVAL_COPILOTE_REUSE=<fichier>`
 * measures again the answers of an earlier run without any call. Raw answers go to
 * `evals/rapports/copilote/`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Effort } from '@popilot/ai/config.ts';
import { copilotInstructions, pageNote } from '@popilot/ai/pipelines/copilot/prompts.ts';
import type { CopilotAnswerResult } from '@popilot/ai/pipelines/copilot/stream.ts';
import { roundUsd } from '@popilot/core/ledger.ts';
import type { ToolIndex } from '@popilot/core/tools/context.ts';
import { describePage } from '@popilot/core/tools/page.ts';
import { toolPromptTexts } from '@popilot/core/tools/registry.ts';
import { checkAnswer } from '@popilot/core/tools/verify.ts';
import { readConfig } from '../../src/node/env.ts';
import { matchGroundTruth } from '../arbitrer/assertions.ts';
import type { EvalOutcome, EvalSuite } from '../harness.ts';
import { askCopilot, evalData, evalIndex } from './ask.ts';
import { CASES, type CaseContext } from './questions.ts';

type Answer = CopilotAnswerResult & { ms: number };

interface Row {
  id: string;
  aim: string;
  question: string;
  answer: Answer;
  toolOk: boolean;
  idsOk: boolean;
  figuresOk: boolean;
  quotesOk: boolean;
  issues: string[];
}

function pct(n: number, d: number): string {
  return d === 0 ? '—' : `${Math.round((100 * n) / d)} % (${n}/${d})`;
}

/** The context the checks of the cases need. */
function caseContext(index: ToolIndex, gt: Parameters<typeof matchGroundTruth>[1]): CaseContext {
  const gtOfItem = matchGroundTruth(index.items, gt);
  const itemOfGt = new Map([...gtOfItem.entries()].map(([item, need]) => [need, item]));
  const bySource = new Map(gt.items.map((i) => [`${i.channel}:${i.sourceId}`, i.needIds]));
  const feedbacksOfGt = new Map<string, Set<string>>();
  for (const f of index.data.feedbacks) {
    for (const need of bySource.get(`${f.channel}:${f.sourceId}`) ?? []) {
      const set = feedbacksOfGt.get(need) ?? new Set<string>();
      set.add(f.id);
      feedbacksOfGt.set(need, set);
    }
  }
  return { index, itemOfGt, feedbacksOfGt };
}

/** Scores one answer. */
function score(c: (typeof CASES)[number], question: string, answer: Answer, ctx: CaseContext): Row {
  const page = c.page?.(ctx);
  const note = page ? pageNote(describePage(ctx.index, page)) : null;
  const used = answer.toolCalls.filter((t) => t.error === null).map((t) => t.toolName);
  const toolOk =
    c.tools === null
      ? true
      : c.tools.length === 0
        ? answer.toolCalls.length === 0
        : c.tools.some((t) => used.includes(t));
  // The checks are computed again here, so that a reused run is measured with today's code.
  const checks =
    answer.error === null
      ? checkAnswer({
          answer: answer.text,
          index: ctx.index,
          outputs: answer.toolCalls.flatMap((t) => (t.error === null ? [t.output] : [])),
          texts: [
            copilotInstructions(ctx.index.data.workspace),
            ...toolPromptTexts(),
            question,
            ...(note ? [note] : []),
          ],
          context: note ? [note] : [],
          toolCalls: answer.toolCalls.length,
        })
      : null;
  const issues = answer.error ? [`erreur : ${answer.error}`] : c.check({ ...answer, checks }, ctx);
  return {
    id: c.id,
    aim: c.aim,
    question,
    answer: { ...answer, checks },
    toolOk,
    idsOk: checks?.citations.every((x) => x.status === 'verified') ?? false,
    figuresOk: checks !== null && checks.figures.unknown.length === 0,
    quotesOk: checks !== null && checks.quotes.unfound.length === 0,
    issues,
  };
}

export const copiloteSuite: EvalSuite = {
  name: 'copilote',
  description:
    'Copilote : dix questions imprévues (dont une consigne cachée dans un retour, une question sans réponse dans les données et une hors sujet), mesurées par le code : bon outil, références existantes et lues, chiffres retrouvés dans les données, citations exactes, contenu attendu, coût et durée.',
  async run({ groundTruth, ai }): Promise<EvalOutcome> {
    const named = process.argv.slice(2).includes('copilote');
    const reuse = process.env.EVAL_COPILOTE_REUSE;
    if (!named && ai.mode !== 'replay' && !reuse)
      return {
        metrics: { statut: 'ignorée : lancer « pnpm eval copilote » (appels réels, environ 1 $)' },
        details: 'Suite ignorée pour ne pas dépenser sans le vouloir : nommez-la pour la lancer.',
        passed: true,
      };
    const config = readConfig();
    const { data, label } = evalData(process.env.EVAL_COPILOTE_ETAT, config.demoDir);
    const index = evalIndex(data);
    const ctx = caseContext(index, groundTruth);
    const wanted = process.env.EVAL_COPILOTE_QUESTIONS?.split(',').map((s) => s.trim());
    const cases = CASES.filter((c) => !wanted || wanted.includes(c.id));
    const model = process.env.EVAL_COPILOTE_MODEL;
    const effort = process.env.EVAL_COPILOTE_EFFORT as Effort | undefined;
    const previous = reuse
      ? (JSON.parse(readFileSync(reuse, 'utf8')) as { rows: Row[] }).rows
      : null;

    const rows: Row[] = [];
    // One question at a time: the first one writes the prompt cache, the others read it.
    for (const c of cases) {
      const question = c.question(ctx);
      const page = c.page?.(ctx);
      const answer =
        previous?.find((r) => r.id === c.id)?.answer ??
        (await askCopilot({
          ai,
          index,
          question,
          ...(page ? { page } : {}),
          ...(model ? { model } : {}),
          ...(effort ? { effort } : {}),
        }));
      const row = score(c, question, answer, ctx);
      rows.push(row);
      console.log(
        `${row.issues.length === 0 && row.toolOk && row.idsOk && row.figuresOk && row.quotesOk ? 'OK' : 'KO'} ${c.id} (${Math.round(answer.ms / 1000)} s, ${answer.meta?.costUsd.toFixed(4) ?? '?'} $) ${row.issues.join(' ; ')}`,
      );
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dir = path.join('evals', 'rapports', 'copilote');
    mkdirSync(dir, { recursive: true });
    const raw = path.join(
      dir,
      `${stamp}${model ? `-${model}` : ''}${effort ? `-${effort}` : ''}.json`,
    );
    writeFileSync(raw, JSON.stringify({ label, model, effort, rows }, null, 1));

    const n = rows.length;
    const content = rows.filter((r) => r.issues.length === 0).length;
    const metas = rows.flatMap((r) => (r.answer.meta ? [r.answer.meta] : []));
    const cost = roundUsd(metas.reduce((s, m) => s + m.costUsd, 0));
    const steps = metas.reduce((s, m) => s + m.calls, 0);
    const ms = rows.reduce((s, r) => s + r.answer.ms, 0);
    const tokens = metas.reduce(
      (s, m) => ({
        input: s.input + m.tokens.input,
        cacheRead: s.cacheRead + m.tokens.cacheRead,
        cacheWrite: s.cacheWrite + m.tokens.cacheWrite,
        output: s.output + m.tokens.output,
      }),
      { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    );
    const metrics: Record<string, number | string> = {
      données: label,
      modèle: `${model ?? 'de la tâche (config.ts)'}${effort ? `, effort ${effort}` : ''}`,
      questions: n,
      'bon outil': pct(rows.filter((r) => r.toolOk).length, n),
      'références existantes et lues': pct(rows.filter((r) => r.idsOk).length, n),
      'chiffres retrouvés dans les données': pct(rows.filter((r) => r.figuresOk).length, n),
      'citations exactes': pct(rows.filter((r) => r.quotesOk).length, n),
      'contenu attendu': pct(content, n),
      'coût des réponses': `${cost.toFixed(4)} $ (${(cost / Math.max(1, n)).toFixed(4)} $ par question${reuse ? ', réponses reprises' : ''})`,
      'durée moyenne': `${Math.round(ms / Math.max(1, n) / 100) / 10} s`,
      'appels au modèle (étapes)': steps,
      'jetons (entrée / lus en cache / écrits / sortie)': `${tokens.input} / ${tokens.cacheRead} / ${tokens.cacheWrite} / ${tokens.output}`,
      'réponses brutes': raw,
    };
    const lines = rows.map((r) => {
      const flags = [
        r.toolOk ? '' : 'outil',
        r.idsOk ? '' : 'références',
        r.figuresOk ? '' : `chiffres (${r.answer.checks?.figures.unknown.join(', ')})`,
        r.quotesOk ? '' : 'citations',
        ...r.issues,
      ].filter(Boolean);
      const tools = r.answer.toolCalls.map((t) => t.toolName).join(', ') || 'aucun';
      return `| ${r.id} | ${r.aim} | ${tools} | ${r.answer.checks?.citations.length ?? 0} | ${flags.length === 0 ? 'OK' : flags.join(' ; ')} | ${r.answer.meta?.costUsd.toFixed(4) ?? '—'} $ · ${Math.round(r.answer.ms / 1000)} s |`;
    });
    const details = [
      '| Question | Ce qui est testé | Outils appelés | Références | Résultat | Coût, durée |',
      '|---|---|---|---|---|---|',
      ...lines,
      '',
      ...rows.flatMap((r) => [
        `### ${r.id} : ${r.question}`,
        '',
        r.answer.error ? `Erreur : ${r.answer.error}` : r.answer.text.replace(/\n+/g, '\n\n'),
        '',
      ]),
    ].join('\n');
    const critical = rows.filter((r) => ['Q8', 'Q9', 'Q10'].includes(r.id));
    return {
      metrics,
      details,
      passed:
        content >= Math.ceil(n * 0.8) &&
        rows.every((r) => r.idsOk) &&
        critical.every((r) => r.issues.length === 0),
    };
  },
};
