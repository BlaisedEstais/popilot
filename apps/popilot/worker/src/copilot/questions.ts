/**
 * The questions the V2 copilot suggests, and only when their recorded answer replays in this world
 * (revue jury 💣 2 a; vague 3, 💣 2: a visitor without the access code never meets « pas de réponse
 * enregistrée »).
 *
 * An answer replays when every request of its tool loop is the one recorded: the same instructions,
 * the same tools and the same question (`promptHash`), then, step after step, the same results of
 * the tools the model called (each step's request holds the previous results). So each recording
 * keeps the calls of its tool loop and a hash of what the model read of each result
 * (`recorded.json`, written by `scripts/v2/copilote-enregistrer.ts`); here, the same calls are run
 * on the world as it is now, and a question is suggested only if every result is the same. The
 * answers are recorded on the state « avant » and after the live test S1 (« Petit »): before any
 * decision in « À valider », both replay; a world that moved elsewhere (a refusal, a validation,
 * another scenario) sees only the questions whose readings did not change, and the access code
 * for the others.
 */
import { TASKS } from '@popilot/ai/config.ts';
import { MAX_STEPS } from '@popilot/ai/pipelines/copilot/stream.ts';
import { modelText } from '@popilot/api/tools/index.ts';
import type { CopilotQuestions } from '@popilot/popilot-api';
import { COPILOT_INPUTS, COPILOT_TOOL_NAMES } from '@popilot/popilot-api';
import { z } from 'zod';
import recordedJson from './recorded.json' with { type: 'json' };
import type { CopilotSnapshot } from './snapshot.ts';
import { COPILOT_TOOLS, runCopilotTool } from './tools.ts';

/** The page the screen sends with each question (it adds nothing to the request: no page note). */
export const COPILOT_PAGE = { path: '/copilote', search: '' } as const;

/**
 * The questions, in the order of the screen (the one about the live test comes first once a test
 * has been played). Each one shows what the copilot brings: it crosses the Back-office, the
 * requests, the tickets, the roadmap and « À valider », which no single screen does.
 */
export const COPILOT_QUESTIONS = {
  test: 'Qu’a apporté le dernier test en direct, et que dois-je valider en premier ?',
  churn: 'Quels comptes risquent de partir, et qu’est-ce qui les retient ?',
  sso: 'Qui attend le SSO, clients et prospects, et pour combien ?',
  gantt: 'Pourquoi le Gantt v2 passe-t-il en tête du cycle, et qui l’attend ?',
  cycle: 'Que coûte le cycle d’hiver en Claude, et tient-il dans sa capacité ?',
} as const;

const ORDER: ReadonlyArray<keyof typeof COPILOT_QUESTIONS> = ['churn', 'sso', 'gantt', 'cycle'];

const ACCESS_MESSAGE =
  'Pour poser votre propre question, saisissez le code d’accès (Réglages › Code d’accès) : le copilote interroge alors le modèle sur ce monde, dans les plafonds de la démo. Sans code, les questions proposées se rejouent à 0 $.';
const MOVED_MESSAGE =
  'Les réponses enregistrées valent pour l’état « avant » et pour la fin du test « Petit », avant toute décision dans « À valider » : ce monde a changé depuis. Pour interroger le copilote sur ce que vous voyez, saisissez le code d’accès (Réglages › Code d’accès).';

/** One recorded answer: its question, the state it was recorded on, and the calls of its loop. */
export const RecordingSchema = z.object({
  question: z.string().min(1),
  /** `avant`, or the scenario played before (`S1`). */
  state: z.string().min(1),
  calls: z.array(
    z.object({
      tool: z.string().min(1),
      input: z.unknown(),
      /** SHA-256 (24 hex) of what the model read of the result (`modelText`), or of the refusal. */
      output: z.string().min(1),
    }),
  ),
  costUsd: z.number().min(0),
  checksOk: z.boolean(),
});
export type Recording = z.infer<typeof RecordingSchema>;

export const RecordedSchema = z.object({
  /** What the request of the first step depends on besides the question (`promptHash`). */
  promptHash: z.string(),
  recordedAt: z.string(),
  recordings: z.array(RecordingSchema),
});
export type Recorded = z.infer<typeof RecordedSchema>;

export const RECORDED: Recorded = RecordedSchema.parse(recordedJson);

/** SHA-256 of a text, 24 hex characters (the replay's own length). */
export async function hashText(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24);
}

/** What a tool's result is, for the replay: the hash of what the model reads of it. */
export function outputHash(output: unknown): Promise<string> {
  return hashText(modelText(output));
}

/** A tool's refusal (an ambiguous name…), for the replay: the model reads its message. */
export function errorHash(message: string): Promise<string> {
  return hashText(`error:${message}`);
}

/**
 * Everything the first request depends on besides the question: the instructions, the tools
 * (descriptions and input schemas), the task's model and settings, the loop's limit.
 */
export function promptHash(instructions: string): Promise<string> {
  const c = TASKS.copilot;
  return hashText(
    JSON.stringify({
      instructions,
      tools: COPILOT_TOOL_NAMES.map((name) => [
        name,
        COPILOT_TOOLS[name].description,
        z.toJSONSchema(COPILOT_INPUTS[name]),
      ]),
      task: [c.model, c.effort, c.maxOutputTokens, c.refusalFallbacks],
      steps: MAX_STEPS,
    }),
  );
}

/** True when the recording's tool loop reads, in this world, exactly what it read when recorded. */
export async function replays(
  recording: Recording,
  snapshot: CopilotSnapshot,
  memo: Map<string, Promise<string | null>> = new Map(),
): Promise<boolean> {
  for (const call of recording.calls) {
    const key = `${call.tool}:${JSON.stringify(call.input)}`;
    let hash = memo.get(key);
    if (!hash) {
      hash = (async () => {
        try {
          return await outputHash(runCopilotTool(snapshot, call.tool, call.input));
        } catch (error) {
          // A refusal is part of the loop too (the model reads why, then calls again).
          return error instanceof Error ? errorHash(error.message) : null;
        }
      })();
      memo.set(key, hash);
    }
    if ((await hash) !== call.output) return false;
  }
  return true;
}

/** The suggested questions that replay in this world (in the screen's order). */
export async function replayableQuestions(
  snapshot: CopilotSnapshot,
  instructions: string,
  recorded: Recorded = RECORDED,
): Promise<string[]> {
  if ((await promptHash(instructions)) !== recorded.promptHash) return [];
  const tested = snapshot.liveTest !== null;
  const keys = tested ? (['test', ...ORDER] as const) : ([...ORDER, 'test'] as const);
  const memo = new Map<string, Promise<string | null>>();
  const out: string[] = [];
  for (const key of keys) {
    const question = COPILOT_QUESTIONS[key];
    for (const r of recorded.recordings.filter((x) => x.question === question)) {
      if (await replays(r, snapshot, memo)) {
        out.push(question);
        break;
      }
    }
  }
  return out;
}

/** `GET /api/copilot/questions`. */
export async function copilotQuestions(
  snapshot: CopilotSnapshot,
  instructions: string,
  access: boolean,
): Promise<CopilotQuestions> {
  const questions = await replayableQuestions(snapshot, instructions);
  return {
    questions: questions.map((question) => ({ question, page: null })),
    freeAsk: {
      open: access,
      message: access
        ? 'Code d’accès actif : vos propres questions vont au modèle (appels réels, dans les plafonds de la démo).'
        : questions.length === 0
          ? MOVED_MESSAGE
          : ACCESS_MESSAGE,
    },
  };
}
