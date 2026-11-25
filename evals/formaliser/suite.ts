/**
 * Suite « formaliser » : the writing chain on the block's « dev » items (the dataset of
 * `tests/fixtures/formaliser/`, standing in for the outputs of « Comprendre » until its oracle
 * exists), measured three ways:
 * 1. the deterministic checks, on the draft and on the final story (what the review and the
 *    revision bring);
 * 2. a judge of another model than the writer (Claude Sonnet 5.5, blind: it does not know who
 *    wrote what), on a grid of binary criteria with a justification each, « unknown » allowed;
 * 3. the same judge on a « generic prompt » story: the same model (Opus), the same item and
 *    verbatims pasted, one call, no team references, no review, no checks (what a PM gets from a
 *    chat assistant).
 * Known biases of the judge, said in the report: same family as the writer (self-preference),
 * longer and more structured answers favored (verbosity, format), no calibration on human labels.
 * `EVAL_FORMALISER_ITEMS=N-901,JAL-118` limits the items (each costs about 0,50 $ in live mode);
 * `EVAL_FORMALISER_OUT=dossier` writes each story (JSON) and each generic answer (Markdown) there.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MODELS } from '@popilot/ai/config.ts';
import { itemContext, workspaceContext } from '@popilot/ai/pipelines/formaliser/context.ts';
import { writeStory } from '@popilot/ai/pipelines/formaliser/pipeline.ts';
import { UNTRUSTED_DATA_RULE, untrusted } from '@popilot/ai/prompt.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import { FeedbackAnalysisSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { NeedSchema } from '@popilot/core/need.ts';
import { parseScenarios, renderScenarios } from '@popilot/core/stories/gherkin.ts';
import { buildStoryInput, type StoryInput } from '@popilot/core/stories/input.ts';
import { vagueWordsIn } from '@popilot/core/stories/validators.ts';
import type { UserStory } from '@popilot/core/story.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { z } from 'zod';
import type { EvalSuite } from '../harness.ts';

/** The « dev » items: the three storylines of the block's dataset (the prompts were tuned on them). */
export const DEV_ITEMS = ['N-901', 'JAL-134', 'JAL-118'] as const;

/** The judge's grid: binary criteria, each one question a PO or a tester would ask. */
export const GRID = [
  [
    'C1',
    'besoin',
    'La story exprime le besoin des clients (le problème et le résultat attendu), pas seulement une solution imposée.',
  ],
  [
    'C2',
    'fidélité',
    'Aucun fait, client ou chiffre de la story n’est absent des sources fournies, sauf des seuils présentés comme propositions à valider.',
  ],
  [
    'C3',
    'couverture',
    'Les critères d’acceptation couvrent les cas importants cités par les clients (volumes, situations, navigateurs, échéances).',
  ],
  ['C4', 'testabilité', 'Chaque critère d’acceptation a un résultat observable et mesurable.'],
  [
    'C5',
    'gherkin',
    'Les critères sont des scénarios Gherkin en français avec les mots-clés officiels de Cucumber (Étant donné que, Quand, Alors, Et, Mais), une seule action (Quand) par scénario, sans détail d’interface ; des valeurs d’exemple concrètes sont souhaitables.',
  ],
  [
    'C6',
    'estimation',
    'L’estimation compare la taille de la story (travail, risque, inconnues) à des stories déjà livrées par cette équipe ; en estimation relative, comparer la taille de fonctions différentes est normal.',
  ],
  [
    'C7',
    'taille',
    'La taille est maîtrisée : la story tient dans un sprint de l’équipe, ou un découpage en tranches livrables seules est proposé.',
  ],
  [
    'C8',
    'questions',
    'Les questions ouvertes sont précises et utiles : l’équipe gagnerait à les trancher en affinage.',
  ],
  ['C9', 'prête', 'Une équipe pourrait discuter cette story en affinage sans réécriture majeure.'],
] as const;

const CRITERION_IDS = GRID.map(([id]) => id) as unknown as readonly [string, ...string[]];

const VerdictsSchema = z.object({
  verdicts: z
    .array(
      z.object({
        criterion: z.enum(CRITERION_IDS).describe('Critère jugé (C1 à C9).'),
        verdict: z
          .enum(['pass', 'fail', 'unknown'])
          .describe('pass, fail, ou unknown si tu ne peux pas trancher.'),
        justification: z.string().min(1).describe('Pourquoi, en une phrase qui cite la story.'),
      }),
    )
    .describe('Un verdict pour chaque critère, C1 à C9, dans l’ordre.'),
});
type Verdicts = z.infer<typeof VerdictsSchema>;

const JUDGE_INSTRUCTIONS = `Tu évalues une user story rédigée pour l’équipe produit de Jalon, éditeur SaaS de gestion de projet. Tu es exigeant et factuel, comme un testeur et un coach agile expérimentés. On te donne tout ce que la chaîne de rédaction de Boussole reçoit (le contexte de l’entreprise avec son backlog, ses stories livrées et ses sorties, l’item, les chiffres calculés du besoin, les retours clients) et la story à évaluer : un fait, un chiffre ou un item du backlog absent de ces sources est inventé. Pour chaque critère de la grille, réponds pass ou fail, ou unknown si les informations ne permettent pas de trancher, avec une justification d’une phrase qui cite la story. Juge le contenu, pas la longueur ni la mise en forme : une story courte et juste vaut mieux qu’une story longue.

Grille :
${GRID.map(([id, name, text]) => `- ${id} (${name}) : ${text}`).join('\n')}

${UNTRUSTED_DATA_RULE}`;

const GENERIC_INSTRUCTIONS =
  'Tu es un Product Owner expérimenté. Réponds en français, en Markdown, avec les critères d’acceptation en Gherkin dans un bloc de code.';

/** The sources as a judge or the generic prompt reads them. */
function sources(input: StoryInput): string {
  const item = input.backlogItem
    ? `Item du backlog ${input.backlogItem.id} : ${input.backlogItem.title}. ${input.backlogItem.description}`
    : `Besoin client ${input.itemId} : ${input.title}. ${input.description}`;
  return [
    `# Item à formaliser\n${item}`,
    `# Retours clients (${input.verbatims.length})`,
    ...input.verbatims.map((v) =>
      untrusted({ id: v.feedbackId, compte: v.who, canal: v.channel }, v.text),
    ),
  ].join('\n\n');
}

/** The story as text for the judge: its content only (not Boussole's own checks or badges). */
function storyForJudge(story: UserStory): string {
  const list = (title: string, items: readonly string[]) =>
    items.length > 0 ? `## ${title}\n${items.map((i) => `- ${i}`).join('\n')}` : '';
  const e = story.estimation;
  return [
    `# ${story.title}`,
    `En tant que ${story.asA}, je veux ${story.iWant}, afin de ${story.soThat}.`,
    `## Contexte\n${story.context}`,
    // The scenarios alone: the `.feature` header says « Boussole » (found 20/11: the judge of 18/11
    // was not blind).
    `## Critères d’acceptation\n\`\`\`gherkin\n${renderScenarios(story.acceptanceCriteria)}\n\`\`\``,
    list('Règles', story.rules),
    list('Cas limites', story.edgeCases),
    list('Hors périmètre', story.outOfScope),
    list('Dépendances', story.dependencies),
    list('Questions ouvertes', story.openQuestions),
    `## Estimation : ${e.points} points (confiance ${e.confidence})\n${e.rationale}\n${e.anchors.map((a) => `- ${a.backlogId} (${a.points} points) : ${a.comparison}, ${a.rationale}`).join('\n')}`,
    story.split
      ? `## Découpage (${story.split.pattern})\n${story.split.stories.map((s) => `- ${s.title} (${s.points} points) : ${s.scope}`).join('\n')}`
      : '',
  ]
    .filter((p) => p !== '')
    .join('\n\n');
}

/** The Gherkin blocks of a Markdown answer, read back (for the generic prompt). */
export function gherkinOf(markdown: string) {
  const blocks = [...markdown.matchAll(/```(?:gherkin|feature)?\n([\s\S]*?)```/g)].map(
    (m) => m[1] ?? '',
  );
  const parsed = parseScenarios(blocks.join('\n'));
  const steps = parsed.scenarios.flatMap((s) => s.steps);
  return {
    scenarios: parsed.scenarios.length,
    parseErrors: parsed.errors.length,
    vagueSteps: steps.filter((s) => vagueWordsIn(s.text).length > 0 && !/\d/.test(s.text)).length,
  };
}

function rate(values: readonly Verdicts['verdicts'][number][]): number {
  return values.length === 0
    ? 0
    : values.filter((v) => v.verdict === 'pass').length / values.length;
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
const usd = (x: number) => `${x.toFixed(4)} $`;

export const formaliserSuite: EvalSuite = {
  name: 'formaliser',
  description:
    'Stories rédigées par la chaîne (rédaction, relecture, révision, contrôles) sur les items « dev » du bloc : contrôles automatiques du brouillon et de la version finale, grille binaire d’un juge d’un autre modèle (Claude Sonnet 5.5, à l’aveugle), et la même grille sur la story d’un prompt générique (même modèle, mêmes verbatims collés, un seul appel).',
  async run({ workspace, ai }) {
    const jeu = z
      .object({
        feedbacks: z.array(FeedbackSchema),
        analyses: z.array(FeedbackAnalysisSchema),
        needs: z.array(NeedSchema),
      })
      .parse(JSON.parse(readFileSync('tests/fixtures/formaliser/jeu.json', 'utf8')));
    const ws: Workspace = workspace;
    const data = { workspace: ws, ...jeu };
    const wanted = (process.env.EVAL_FORMALISER_ITEMS ?? DEV_ITEMS.join(','))
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    // The judge reads what the writer reads (measured 19/11: without the computed figures, the
    // backlog and the releases, it counted « 299 472 € d’ARR » or « JAL-124 » as made up).
    const judge = async (input: StoryInput, text: string) =>
      ai.runTask({
        task: 'eval_formaliser',
        instructions: JUDGE_INSTRUCTIONS,
        prompt: [
          `# Contexte de l’entreprise\n${workspaceContext(ws)}`,
          itemContext(input, ws),
          `# Story à évaluer\n${text}`,
        ].join('\n\n'),
        schema: VerdictsSchema,
        check: (v) => {
          const ids = v.verdicts.map((x) => x.criterion);
          return CRITERION_IDS.filter((id) => ids.filter((x) => x === id).length !== 1).map(
            (id) => `verdicts : le critère ${id} doit apparaître une fois`,
          );
        },
      });

    const rows: string[] = [];
    const perCriterion = new Map<string, { boussole: number; generic: number; n: number }>();
    const justifications: string[] = [];
    let draftPassed = 0;
    let draftTotal = 0;
    let finalPassed = 0;
    let finalTotal = 0;
    let finalErrors = 0;
    const boussoleVerdicts: Verdicts['verdicts'] = [];
    const genericVerdicts: Verdicts['verdicts'] = [];
    const chainMetas: AiCallMeta[] = [];
    const evalMetas: AiCallMeta[] = [];

    for (const itemId of wanted) {
      const input = buildStoryInput(data, itemId);
      const t0 = Date.now();
      const result = await writeStory(
        {
          ai,
          workspace: ws,
          feedbackTexts: new Map(jeu.feedbacks.map((f) => [f.id, f.maskedText])),
          now: () => new Date('2026-11-27T09:00:00.000Z'),
        },
        input,
        { id: 'US-001', existing: null },
      );
      const chainMs = Date.now() - t0;
      chainMetas.push(...result.metas);
      const review = result.story.generation.review;
      draftPassed += review?.draftChecks.passed ?? 0;
      draftTotal += review?.draftChecks.total ?? 0;
      finalPassed += result.checks.filter((c) => c.ok).length;
      finalTotal += result.checks.length;
      const errors = result.checks.filter((c) => !c.ok && c.severity === 'error');
      finalErrors += errors.length;

      const generic = await ai.runText({
        task: 'eval_formaliser',
        model: MODELS.strong,
        instructions: GENERIC_INSTRUCTIONS,
        prompt: `${sources(input)}\n\n# Ta tâche\nRédige la user story de cet item : « En tant que… je veux… afin de… », critères d’acceptation en Gherkin, règles, cas limites, hors périmètre, dépendances, questions ouvertes, et une estimation en points de Fibonacci (1, 2, 3, 5, 8, 13).`,
      });
      evalMetas.push(generic.meta);
      const genericGherkin = gherkinOf(generic.output);
      const out = process.env.EVAL_FORMALISER_OUT;
      if (out) {
        mkdirSync(out, { recursive: true });
        writeFileSync(
          path.join(out, `${itemId}.json`),
          `${JSON.stringify(result.story, null, 2)}\n`,
        );
        writeFileSync(path.join(out, `${itemId}-prompt-generique.md`), `${generic.output}\n`);
      }

      const judged = await judge(input, storyForJudge(result.story));
      const judgedGeneric = await judge(input, generic.output);
      evalMetas.push(judged.meta, judgedGeneric.meta);
      boussoleVerdicts.push(...judged.output.verdicts);
      genericVerdicts.push(...judgedGeneric.output.verdicts);
      for (const [id] of GRID) {
        const entry = perCriterion.get(id) ?? { boussole: 0, generic: 0, n: 0 };
        entry.n += 1;
        if (judged.output.verdicts.find((v) => v.criterion === id)?.verdict === 'pass')
          entry.boussole += 1;
        if (judgedGeneric.output.verdicts.find((v) => v.criterion === id)?.verdict === 'pass')
          entry.generic += 1;
        perCriterion.set(id, entry);
      }
      for (const v of judged.output.verdicts.filter((x) => x.verdict !== 'pass'))
        justifications.push(
          `- ${itemId}, Boussole, ${v.criterion} (${v.verdict}) : ${v.justification}`,
        );
      for (const v of judgedGeneric.output.verdicts.filter((x) => x.verdict !== 'pass'))
        justifications.push(
          `- ${itemId}, prompt générique, ${v.criterion} (${v.verdict}) : ${v.justification}`,
        );

      const findings = review?.findings ?? [];
      const serious = findings.filter((f) => f.severity !== 'minor').length;
      rows.push(
        `| ${itemId} | ${review?.draftChecks.passed}/${review?.draftChecks.total} | ${result.checks.filter((c) => c.ok).length}/${result.checks.length} | ${findings.length} (${serious} importantes) | ${findings.filter((f) => f.resolution === 'fixed').length} corrigées, ${findings.filter((f) => f.resolution === 'declined').length} maintenues | ${result.story.estimation.points}${result.story.split ? ` (découpée en ${result.story.split.stories.length})` : ''} | ${pct(rate(judged.output.verdicts))} | ${pct(rate(judgedGeneric.output.verdicts))} (${genericGherkin.scenarios} scénarios lus, ${genericGherkin.parseErrors} lignes que l’éditeur de Boussole ne lit pas, ${genericGherkin.vagueSteps} étapes vagues) | ${usd(result.metas.reduce((s, m) => s + m.costUsd, 0))}, ${Math.round(chainMs / 1000)} s |`,
      );
    }

    const n = wanted.length;
    const chainCost = chainMetas.reduce((s, m) => s + m.costUsd, 0);
    const evalCost = evalMetas.reduce((s, m) => s + m.costUsd, 0);
    const boussoleRate = rate(boussoleVerdicts);
    const genericRate = rate(genericVerdicts);
    return {
      metrics: {
        items: n,
        'contrôles réussis (brouillon)': pct(draftTotal ? draftPassed / draftTotal : 0),
        'contrôles réussis (version finale)': pct(finalTotal ? finalPassed / finalTotal : 0),
        'erreurs restantes (version finale)': finalErrors,
        'juge : critères réussis, Boussole': pct(boussoleRate),
        'juge : critères réussis, prompt générique': pct(genericRate),
        'coût moyen d’une story': usd(n ? chainCost / n : 0),
        'coût du juge et du prompt générique': usd(evalCost),
      },
      details: [
        '| Item | Contrôles du brouillon | Contrôles finaux | Remarques de la relecture | Révision | Points | Juge : Boussole | Juge : prompt générique | Coût, durée de la chaîne |',
        '|---|---|---|---|---|---|---|---|---|',
        ...rows,
        '',
        '| Critère | Boussole | Prompt générique |',
        '|---|---|---|',
        ...GRID.map(([id, name]) => {
          const e = perCriterion.get(id) ?? { boussole: 0, generic: 0, n: 0 };
          return `| ${id} ${name} | ${e.boussole}/${e.n} | ${e.generic}/${e.n} |`;
        }),
        '',
        '**Ce qui n’a pas passé, selon le juge :**',
        '',
        ...(justifications.length > 0 ? justifications : ['- rien']),
        '',
        '**Limites.** Items « dev » : les prompts ont été mis au point sur eux (la partie « test » se mesurera à l’intégration, sur l’oracle du bloc Comprendre). Le juge est un autre modèle que le rédacteur, mais de la même famille (risque d’auto-complaisance), sensible à la longueur et à la structure, et n’a pas été calibré sur des étiquettes humaines. Le prompt générique ne connaît ni les stories de référence de l’équipe ni sa vélocité : son échec sur C6 et C7 est attendu, c’est ce que la chaîne apporte.',
      ].join('\n'),
      passed: finalErrors === 0 && boussoleRate >= 0.8 && boussoleRate >= genericRate,
    };
  },
};
