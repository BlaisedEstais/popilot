/**
 * Suite « arbitrer » : the model's proposals (`score_item`) on the development dataset of the
 * block (built from the ground truth, `tests/fixtures/arbitrer`), the code checks, and the
 * scenario assertions of the prioritization, before and after the live arrivals.
 *
 * Split (to tune the prompt without tuning it to the assertions): « dev » = the ordinary needs
 * and the backlog items without demand; « test » = the hidden stories 1 to 6, which the
 * assertions check. `ARBITRER_SPLIT=dev|test|all` (all by default), `ARBITRER_ITEMS=JAL-140,…`
 * to score a few items only. The raw proposals go to `data/runtime/evals-arbitrer/`, and to the
 * dataset with `ARBITRER_SAVE_FIXTURE=1`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { scoreItem } from '@popilot/ai/pipelines/arbitrer/score-item.ts';
import type { AiCallMeta } from '@popilot/core/api.ts';
import { demoClock } from '@popilot/core/demo-clock.ts';
import type { ItemRecord, PriorityItem } from '@popilot/core/prioritization.ts';
import { buildPriorityItems } from '@popilot/core/scoring/items.ts';
import { rankAll } from '@popilot/core/scoring/ranking.ts';
import { presetById } from '@popilot/core/scoring/weighted.ts';
import { fixtureContext } from '../../tests/fixtures/arbitrer/jeu.ts';
import type { EvalOutcome, EvalSuite } from '../harness.ts';
import { type ArbitrerState, evaluateScenarioAssertions, matchGroundTruth } from './assertions.ts';

/** Plausible estimates of the README (assertion A12), to see how far the model's are. */
const PLAUSIBLE_EFFORT: Record<string, number> = {
  'GT-01': 8,
  'GT-03': 8,
  'GT-04': 8,
  'GT-06': 8,
  'GT-07': 13,
};
const SCALE = [1, 2, 3, 5, 8, 13, 20, 40];
/** Alignments the stories call for (soft checks: at least 2 on this objective). */
const EXPECTED_ALIGNMENT: Array<[string, string]> = [
  ['GT-02', 'O2'],
  ['GT-03', 'O2'],
  ['GT-06', 'O1'],
  ['GT-15', 'O1'],
  ['JAL-144', 'O3'],
];

/** Runs the first call alone (it writes the prompt cache), then the others `size` at a time. */
async function pool<T, R>(
  values: readonly T[],
  size: number,
  run: (v: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(values.length);
  if (values.length === 0) return out;
  out[0] = await run(values[0] as T);
  let next = 1;
  await Promise.all(
    Array.from({ length: Math.min(size, values.length) }, async () => {
      while (next < values.length) {
        const i = next;
        next += 1;
        out[i] = await run(values[i] as T);
      }
    }),
  );
  return out;
}

export const arbitrerSuite: EvalSuite = {
  name: 'arbitrer',
  description:
    'Priorisation : propositions de score_item sur le jeu factice du bloc (tiré de la vérité terrain), contrôles par le code, assertions de scénario A1 à A12 qui concernent la priorisation.',
  async run({ groundTruth, ai }): Promise<EvalOutcome> {
    // About 1 $ of real calls: only when the suite is named (`pnpm eval arbitrer`), or in replay.
    const named = process.argv.slice(2).includes('arbitrer');
    if (!named && ai.mode !== 'replay')
      return {
        metrics: { statut: 'ignorée : lancer « pnpm eval arbitrer » (appels réels, environ 1 $)' },
        details: 'Suite ignorée pour ne pas dépenser sans le vouloir : nommez-la pour la lancer.',
        passed: true,
      };
    const morning = fixtureContext({ live: false, records: [] });
    // The proposals are dated on the clock of the demo, as in the app.
    const clock = demoClock(morning.workspace.demoToday);
    const all = buildPriorityItems(morning).items;
    const match = matchGroundTruth(all, groundTruth);
    const storyline = (item: PriorityItem) =>
      groundTruth.needs.find((n) => n.id === match.get(item.id))?.storyline ?? null;
    const split = process.env.ARBITRER_SPLIT ?? 'all';
    const only = process.env.ARBITRER_ITEMS?.split(',').filter(Boolean);
    const selected = all.filter((item) => {
      if (only) return only.includes(item.id);
      const test = (storyline(item) ?? 0) >= 1 && (storyline(item) ?? 0) <= 6;
      return split === 'all' || (split === 'test' ? test : !test);
    });
    const results = await pool(selected, 3, async (item) => {
      const started = Date.now();
      try {
        const { proposal, meta } = await scoreItem(ai, item, morning.workspace, { now: clock });
        return { item, proposal, meta, error: null as string | null, ms: Date.now() - started };
      } catch (error) {
        return {
          item,
          proposal: null,
          meta: null as AiCallMeta | null,
          error: error instanceof Error ? error.message : String(error),
          ms: Date.now() - started,
        };
      }
    });
    const records: ItemRecord[] = results.flatMap((r) =>
      r.proposal ? [{ itemId: r.item.id, proposal: r.proposal, overrides: [] }] : [],
    );
    // Raw answers of the run, for reading (not committed: data/runtime is ignored by git).
    const stamp = new Date().toISOString().replaceAll(':', '-').slice(0, 19);
    const out = path.join('data', 'runtime', 'evals-arbitrer');
    mkdirSync(out, { recursive: true });
    writeFileSync(
      path.join(out, `propositions-${stamp}.json`),
      `${JSON.stringify(records, null, 2)}\n`,
    );
    if (process.env.ARBITRER_SAVE_FIXTURE === '1')
      writeFileSync(
        path.join('tests', 'fixtures', 'arbitrer', 'propositions.json'),
        `${JSON.stringify(records, null, 2)}\n`,
      );

    const morningItems = buildPriorityItems({ ...morning, records }).items;
    // After the live arrivals, the figures move at once; the items with new evidence (or new
    // items) are scored again, as the PO does with « Rescorer » (the demo flow).
    const live = fixtureContext({ live: true, records });
    const withoutRescore = buildPriorityItems(live).items;
    const toRescore =
      only || split !== 'all'
        ? []
        : withoutRescore.filter((i) => i.proposal === null || i.proposal.newEvidenceIds.length > 0);
    const rescored = await pool(toRescore, 3, async (item) => {
      try {
        return await scoreItem(ai, item, live.workspace, { now: clock });
      } catch {
        return null;
      }
    });
    const liveRecords: ItemRecord[] = [
      ...records.filter((r) => !toRescore.some((i) => i.id === r.itemId)),
      ...rescored.flatMap((r, k) =>
        r
          ? [{ itemId: (toRescore[k] as PriorityItem).id, proposal: r.proposal, overrides: [] }]
          : [],
      ),
    ];
    if (process.env.ARBITRER_SAVE_FIXTURE === '1' && toRescore.length > 0)
      writeFileSync(
        path.join('tests', 'fixtures', 'arbitrer', 'propositions-direct.json'),
        `${JSON.stringify(liveRecords, null, 2)}\n`,
      );
    const afterItems = buildPriorityItems({ ...live, records: liveRecords }).items;
    const objectiveIds = morning.workspace.objectives.map((o) => o.id);
    const state = (items: PriorityItem[]): ArbitrerState => ({
      items,
      team: morning.workspace.team,
      objectiveIds,
    });
    const assertions = evaluateScenarioAssertions(
      { morning: state(morningItems), afterLive: state(afterItems) },
      groundTruth,
    );
    const applicable = assertions.filter((a) => a.passed !== null);
    const balanced = presetById('balanced');
    const rankings = rankAll(
      morningItems.map((i) => i.row),
      { weights: balanced.weights, objectiveFocus: null, team: morning.workspace.team },
    );

    const scored = results.filter((r) => r.proposal);
    const cost =
      scored.reduce((s, r) => s + (r.meta?.costUsd ?? 0), 0) +
      rescored.reduce((s, r) => s + (r?.meta.costUsd ?? 0), 0);
    const noRescore = rankAll(
      withoutRescore.map((i) => i.row),
      { weights: balanced.weights, objectiveFocus: null, team: morning.workspace.team },
    );
    const afterRanks = rankAll(
      afterItems.map((i) => i.row),
      { weights: balanced.weights, objectiveFocus: null, team: morning.workspace.team },
    );
    const gantt = afterItems.find((i) => match.get(i.id) === 'GT-01');
    const repaired = scored.filter((r) => (r.meta?.calls ?? 1) > 1).length;
    const efforts = scored.flatMap((r) => {
      const gtId = match.get(r.item.id);
      const expected = gtId ? PLAUSIBLE_EFFORT[gtId] : undefined;
      const got = r.proposal?.effort?.points;
      return expected !== undefined && got !== undefined ? [{ gtId, expected, got }] : [];
    });
    const near = efforts.filter(
      (e) => Math.abs(SCALE.indexOf(e.got) - SCALE.indexOf(e.expected)) <= 1,
    ).length;
    const alignments = EXPECTED_ALIGNMENT.flatMap(([key, objective]) => {
      const r = scored.find((x) => x.item.id === key || match.get(x.item.id) === key);
      const score = r?.proposal?.alignment.find((a) => a.objectiveId === objective)?.score;
      return score === undefined ? [] : [{ key, objective, score }];
    });
    const moscow = (m: string) => scored.filter((r) => r.proposal?.moscow.category === m).length;

    const table = [
      '| Item | Besoin | RICE | Pondéré | MoSCoW | Impact | Effort | O1 / O2 / O3 | Appels | Coût |',
      '|---|---|---|---|---|---|---|---|---|---|',
      ...results.map((r) => {
        const item = morningItems.find((i) => i.id === r.item.id) ?? r.item;
        if (!r.proposal)
          return `| ${item.title} | ${match.get(item.id) ?? '–'} | échec : ${r.error} | | | | | | | |`;
        const align = r.proposal.alignment.map((a) => a.score).join(' / ');
        const rice = rankings.riceScores.get(item.id);
        return `| ${item.title} | ${match.get(item.id) ?? '–'} | ${rankings.rice.rank.get(item.id)}e (${rice === null || rice === undefined ? '–' : rice.toFixed(1)}) | ${rankings.weighted.rank.get(item.id)}e | ${r.proposal.moscow.category} | ${r.proposal.impact.value} | ${item.row.effortPoints ?? '–'} (${item.rice.effort.origin}) | ${align} | ${r.meta?.calls ?? '–'} | ${(r.meta?.costUsd ?? 0).toFixed(4)} $ |`;
      }),
    ].join('\n');
    const assertionList = assertions
      .map(
        (a) =>
          `- ${a.passed === null ? '·' : a.passed ? '✓' : '✗'} **${a.id}** ${a.description} — ${a.detail}`,
      )
      .join('\n');
    const justifications = scored
      .slice(0, 4)
      .map(
        (r) =>
          `- **${r.item.title}** : impact ${r.proposal?.impact.value} (${r.proposal?.impact.rationale}) ; ${r.proposal?.moscow.category} (${r.proposal?.moscow.rule}) ; changerait d’avis si : ${r.proposal?.wouldChangeIf.join(' / ')}`,
      )
      .join('\n');
    return {
      metrics: {
        découpage: only ? `items ${only.join(', ')}` : split,
        'items scorés': `${scored.length}/${selected.length}`,
        'rescorés après le direct': `${rescored.filter(Boolean).length}/${toRescore.length}`,
        échecs: results.length - scored.length,
        'réponses corrigées après relance': repaired,
        'assertions réussies': `${applicable.filter((a) => a.passed).length}/${applicable.length}`,
        'Must / Should / Could / Won’t': `${moscow('must')} / ${moscow('should')} / ${moscow('could')} / ${moscow('wont')}`,
        'efforts à un cran des estimations plausibles': `${near}/${efforts.length}`,
        'alignements attendus (≥ 2)': `${alignments.filter((a) => a.score >= 2).length}/${alignments.length}`,
        'coût des appels ($)': cost.toFixed(4),
        'durée moyenne par item (s)': scored.length
          ? (scored.reduce((s, r) => s + r.ms, 0) / scored.length / 1000).toFixed(1)
          : '–',
      },
      details: [
        '### Propositions',
        '',
        table,
        '',
        '### Assertions de scénario',
        '',
        assertionList,
        '',
        '### Après le direct, sans et avec « Rescorer »',
        '',
        gantt
          ? `Sans rescorer, le Gantt v2 est ${noRescore.weighted.rank.get(gantt.id)}e au score pondéré (Équilibré) ; après le rescore des ${toRescore.length} items qui ont de nouvelles preuves, il est ${afterRanks.weighted.rank.get(gantt.id)}e. Ses chiffres (portée, ARR, urgence) bougent sans le modèle ; son alignement O2 (extension suspendue) attend la nouvelle proposition.`
          : 'Gantt v2 introuvable.',
        '',
        '### Exemples de justifications',
        '',
        justifications,
      ].join('\n'),
      passed: results.every((r) => r.proposal) && applicable.every((a) => a.passed),
    };
  },
};
