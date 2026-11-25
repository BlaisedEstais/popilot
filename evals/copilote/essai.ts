/**
 * `node evals/copilote/essai.ts "question" [--page /priorisation?item=JAL-134] [--model …] [--effort …]`:
 * one question to the copilot on the eval's data (development dataset of « Arbitrer », or
 * `EVAL_COPILOTE_ETAT=<dossier>`), with the tools called, the answer, its checks and its cost.
 * For trials only (real calls unless `LLM_MODE=replay`).
 */
import type { Effort } from '@popilot/ai/config.ts';
import { createAiClientFromConfig } from '../../src/node/ai.ts';
import { loadDotEnv, readConfig } from '../../src/node/env.ts';
import { askCopilot, evalData, evalIndex } from './ask.ts';

loadDotEnv();
const config = readConfig();
const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const question = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!question) {
  console.error(
    'Usage : node evals/copilote/essai.ts "question" [--page /chemin?x=y] [--model id] [--effort low|medium|high]',
  );
  process.exit(1);
}
const pageArg = option('--page');
const page = pageArg
  ? {
      path: pageArg.split('?')[0] ?? '/',
      search: pageArg.includes('?') ? `?${pageArg.split('?')[1]}` : '',
    }
  : undefined;
const { data, label } = evalData(process.env.EVAL_COPILOTE_ETAT, config.demoDir);
const index = evalIndex(data);
const ai = createAiClientFromConfig(config);
const model = option('--model');
const effort = option('--effort') as Effort | undefined;
console.log(
  `Données : ${label} ; mode ${config.llmMode}${model ? ` ; modèle ${model}` : ''}${effort ? ` ; effort ${effort}` : ''}`,
);
const answer = await askCopilot({
  ai,
  index,
  question,
  ...(page ? { page } : {}),
  ...(model ? { model } : {}),
  ...(effort ? { effort } : {}),
});
for (const t of answer.toolCalls)
  console.log(`→ ${t.toolName} ${JSON.stringify(t.input)}${t.error ? ` ERREUR ${t.error}` : ''}`);
console.log(`\n${answer.error ? `ERREUR : ${answer.error}` : answer.text}\n`);
if (answer.checks)
  console.log(
    `Contrôles : ${answer.checks.ok ? 'OK' : 'à revoir'} ; références ${answer.checks.citations.map((c) => `${c.id}:${c.status}`).join(' ') || 'aucune'} ; chiffres inconnus : ${answer.checks.figures.unknown.join(', ') || 'aucun'} ; citations introuvables : ${answer.checks.quotes.unfound.join(' | ') || 'aucune'}`,
  );
const m = answer.meta;
if (m)
  console.log(
    `${m.model}, ${m.calls} appel(s), ${m.costUsd.toFixed(4)} $, ${Math.round(answer.ms / 100) / 10} s ; jetons : ${m.tokens.input} entrée + ${m.tokens.cacheRead} lus en cache + ${m.tokens.cacheWrite} écrits / ${m.tokens.output} sortie (dont ${m.tokens.reasoning} de réflexion)${m.replayed ? ' ; rejoué' : ''}`,
  );
