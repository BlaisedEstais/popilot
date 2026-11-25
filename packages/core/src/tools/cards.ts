/**
 * The tools that propose an action: they change nothing. Each returns a card that the PO reads
 * and applies, or not, with one click: « Rédiger la story » (the « Formaliser » block writes it,
 * about 0,40 $) or « Appliquer » a correction (the « Arbitrer » API, with the PO's note). The card
 * says what applying it would do, computed by code with the page's weights.
 */
import {
  INPUT_KEYS,
  type InputKey,
  type InputOrigin,
  MOSCOW,
  type Moscow,
  type OverrideRequest,
  type PoOverride,
  RICE_CONFIDENCES,
  RICE_IMPACTS,
} from '../prioritization.ts';
import { IMPACT_LABEL, MOSCOW_LABEL, ordinal, percent, plural } from '../scoring/format.ts';
import { buildPriorityItems } from '../scoring/items.ts';
import { capacityCheck } from '../scoring/moscow.ts';
import { rankAll } from '../scoring/ranking.ts';
import { listStoryCandidates } from '../stories/input.ts';
import { hasAllWords, searchWords, type ToolIndex, wordsOf } from './context.ts';
import { ToolInputError } from './errors.ts';
import { resolveItem } from './rank.ts';
import type {
  PrepareStoryInput,
  PrepareStoryOutput,
  ProposeChangeInput,
  ProposeChangeOutput,
} from './schemas.ts';

/**
 * Cost and time of one story (three calls: write, critique, revise), measured by the
 * « Formaliser » block on 19/11/2026: 0,35 to 0,45 $, 80 to 110 s (journal of the block).
 */
export const STORY_ESTIMATE = { costUsd: 0.4, minutes: '1 à 2' } as const;

/** French names of the origins of an input. */
export const ORIGIN_LABEL: Record<InputOrigin, string> = {
  computed: 'calculé',
  model: 'proposé par l’IA',
  po: 'corrigé par le PO',
  backlog: 'estimé par l’équipe',
  story: 'estimation de la story',
  pending: 'pas encore proposé',
};

/** `prepare_story`: a card to write the story of an item (nothing is written before the click). */
export function prepareStory(index: ToolIndex, input: PrepareStoryInput): PrepareStoryOutput {
  const { data } = index;
  const candidates = listStoryCandidates(
    {
      workspace: data.workspace,
      feedbacks: data.feedbacks,
      analyses: data.analyses,
      needs: data.needs,
    },
    data.stories,
  );
  const raw = input.item.trim();
  const id = raw.toUpperCase();
  // A need attached to a backlog item is written through its item.
  const viaNeed = index.itemOfNeed.get(id);
  let candidate =
    candidates.find((c) => c.itemId === id) ??
    (viaNeed ? candidates.find((c) => c.itemId === viaNeed) : undefined);
  if (!candidate) {
    const words = searchWords(raw);
    const matches = candidates.filter((c) => {
      return words.length > 0 && hasAllWords(wordsOf(c.title), words);
    });
    if (matches.length === 1) candidate = matches[0];
    else {
      try {
        const item = resolveItem(index, raw);
        candidate = candidates.find((c) => c.itemId === item.id);
      } catch {
        candidate = undefined;
      }
    }
  }
  if (!candidate) {
    throw new ToolInputError(
      `Aucun item à formaliser ne correspond à « ${raw} » (un item livré n’en a plus besoin). Donnez l’identifiant d’un item de list_backlog.`,
    );
  }
  const story = candidate.storyId
    ? data.stories.find((s) => s.id === candidate.storyId)
    : undefined;
  return {
    card: 'story',
    itemId: candidate.itemId,
    title: candidate.title,
    kind: candidate.kind,
    needIds: candidate.needIds.filter((n) => /^N-\d{3,}$/.test(n)),
    verbatims: candidate.feedbackCount,
    accounts: candidate.accountCount,
    rankWeighted: index.rankings.weighted.rank.get(candidate.itemId) ?? null,
    existingStory: story
      ? {
          id: story.id,
          title: story.title,
          status: story.status,
          points: story.estimation.points,
        }
      : null,
    estimate: { ...STORY_ESTIMATE },
    link: `/stories?item=${candidate.itemId}`,
  };
}

/** A value in words: « Should », « fort (2) », « 80 % », « 13 points », « 3/3 sur O2 ». */
export function valueLabel(input: InputKey, value: number | string | null): string {
  if (value === null) return 'aucune valeur';
  switch (input) {
    case 'moscow':
      return MOSCOW_LABEL[value as Moscow] ?? String(value);
    case 'impact':
      return `${IMPACT_LABEL[value as 0.25] ?? value} (${String(value).replace('.', ',')})`;
    case 'confidence':
      return percent(Number(value));
    case 'effort':
      return plural(Number(value), 'point');
    case 'reach':
      return plural(Number(value), 'compte');
    case 'alignment':
      return `${value}/3`;
  }
}

/** Checks a value against the scale of its input (and turns « 80 » into 0,8 for a confidence). */
function checkedValue(
  input: InputKey,
  value: number | string,
  objectiveId: string | null,
  objectives: readonly string[],
): number | Moscow {
  if (input === 'moscow') {
    const v = String(value).toLowerCase().replace(/[’']/g, '');
    if ((MOSCOW as readonly string[]).includes(v)) return v as Moscow;
    throw new ToolInputError('MoSCoW vaut must, should, could ou wont.');
  }
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n)) throw new ToolInputError(`La valeur de ${input} est un nombre.`);
  switch (input) {
    case 'reach':
      if (n < 0 || !Number.isInteger(n))
        throw new ToolInputError('La portée est un nombre entier de comptes, 0 ou plus.');
      return n;
    case 'impact':
      if (!(RICE_IMPACTS as readonly number[]).includes(n))
        throw new ToolInputError('L’impact se choisit sur l’échelle 3, 2, 1, 0.5 ou 0.25.');
      return n;
    case 'confidence': {
      const c = n > 1 ? n / 100 : n;
      if (!(RICE_CONFIDENCES as readonly number[]).includes(c))
        throw new ToolInputError('La confiance vaut 1, 0.8 ou 0.5 (100 %, 80 % ou 50 %).');
      return c;
    }
    case 'effort':
      if (n <= 0 || n > 200)
        throw new ToolInputError('L’effort est un nombre de points, de 1 à 200.');
      return n;
    case 'alignment':
      if (objectiveId === null || !objectives.includes(objectiveId))
        throw new ToolInputError(
          `Précisez l’objectif (objectiveId : ${objectives.join(', ')}) de l’alignement.`,
        );
      if (!Number.isInteger(n) || n < 0 || n > 3)
        throw new ToolInputError('L’alignement est une note entière de 0 à 3.');
      return n;
  }
}

/** `propose_change`: a card to correct one input of an item, with its effect; nothing is written. */
export function proposeChange(index: ToolIndex, input: ProposeChangeInput): ProposeChangeOutput {
  if (!(INPUT_KEYS as readonly string[]).includes(input.input))
    throw new ToolInputError(`Entrée inconnue : ${input.input}.`);
  const item = resolveItem(index, input.item);
  const { workspace, prioritization } = index.data;
  const objectives = workspace.objectives.map((o) => o.id);
  const objectiveId = input.input === 'alignment' ? (input.objectiveId ?? null) : null;
  const value = checkedValue(input.input, input.value, objectiveId, objectives);
  const note = input.note.trim();
  if (note === '') throw new ToolInputError('La note (pourquoi) est obligatoire.');

  const current = currentValue(item, input.input, objectiveId);
  // The same change as `PUT /api/prioritization/items/:id/inputs`, on a copy of the records.
  const override: PoOverride = {
    input: input.input,
    objectiveId,
    value,
    note,
    at: `${workspace.demoToday}T12:00:00+01:00`,
  };
  const records = prioritization.items.filter((r) => r.itemId !== item.id);
  const record = prioritization.items.find((r) => r.itemId === item.id) ?? {
    itemId: item.id,
    proposal: null,
    overrides: [],
  };
  records.push({
    ...record,
    overrides: [
      ...record.overrides.filter(
        (o) => !(o.input === override.input && o.objectiveId === override.objectiveId),
      ),
      override,
    ],
  });
  const after = buildPriorityItems({
    workspace,
    needs: index.needViews,
    feedbacks: index.data.feedbacks,
    analyses: index.data.analyses,
    stories: index.data.stories,
    records,
  }).items;
  const settings = {
    weights: index.current.weights,
    objectiveFocus: index.current.objectiveFocus,
    team: workspace.team,
  };
  const before = index.rankings;
  const afterRankings = rankAll(
    after.map((i) => i.row),
    settings,
  );
  const capBefore = capacityCheck(
    index.items.map((i) => i.row),
    before.moscow,
    workspace.team,
  );
  const capAfter = capacityCheck(
    after.map((i) => i.row),
    afterRankings.moscow,
    workspace.team,
  );
  const rank = (r: typeof before, f: 'weighted' | 'rice' | 'moscow') => r[f].rank.get(item.id) ?? 0;
  const ranks = {
    weighted: { from: rank(before, 'weighted'), to: rank(afterRankings, 'weighted') },
    rice: { from: rank(before, 'rice'), to: rank(afterRankings, 'rice') },
    moscow: { from: rank(before, 'moscow'), to: rank(afterRankings, 'moscow') },
  };
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const capacity = {
    mustPointsBefore: capBefore.points.must,
    mustPointsAfter: capAfter.points.must,
    mustShouldBefore: capBefore.points.must + capBefore.points.should,
    mustShouldAfter: capAfter.points.must + capAfter.points.should,
    mustCeiling: round1(capAfter.ceilings.must),
    mustShouldCeiling: round1(capAfter.ceilings.mustShould),
    okAfter: capAfter.ok,
  };
  const request: OverrideRequest = { input: input.input, objectiveId, value, note };
  return {
    card: 'change',
    itemId: item.id,
    title: item.title,
    input: input.input,
    objectiveId,
    current,
    proposed: { value, label: valueLabel(input.input, value) },
    note,
    effect: { ranks, capacity, summary: effectSummary(ranks, capacity) },
    request,
  };
}

/** The value an input has now, where it comes from, in words. */
function currentValue(
  item: ReturnType<typeof resolveItem>,
  input: InputKey,
  objectiveId: string | null,
): ProposeChangeOutput['current'] {
  const of = (value: number | string | null, origin: InputOrigin) => ({
    value,
    origin,
    label: `${valueLabel(input, value)} (${ORIGIN_LABEL[origin]})`,
  });
  switch (input) {
    case 'moscow':
      return of(item.moscow.category, item.moscow.origin);
    case 'impact':
      return of(item.rice.impact.value, item.rice.impact.origin);
    case 'confidence':
      return of(item.rice.confidence.value, item.rice.confidence.origin);
    case 'effort':
      return of(item.rice.effort.value, item.rice.effort.origin);
    case 'reach':
      return of(item.rice.reach.value, item.rice.reach.origin);
    case 'alignment': {
      const a = item.alignment.find((x) => x.objectiveId === objectiveId);
      return of(a?.score ?? null, a?.origin ?? 'pending');
    }
  }
}

/** « Rang pondéré 6e → 4e ; MoSCoW 9e → 3e ; Must 34 → 47 points (plafond 38,4) : dépassé. » */
function effectSummary(
  ranks: ProposeChangeOutput['effect']['ranks'],
  capacity: ProposeChangeOutput['effect']['capacity'],
): string {
  const move = (name: string, r: { from: number; to: number }) =>
    r.from === r.to
      ? `${name} inchangé (${ordinal(r.to)})`
      : `${name} ${ordinal(r.from)} → ${ordinal(r.to)}`;
  const parts = [
    move('rang au score pondéré', ranks.weighted),
    move('rang RICE', ranks.rice),
    move('rang MoSCoW', ranks.moscow),
  ];
  const fmt = (n: number) => String(n).replace('.', ',');
  const must =
    capacity.mustPointsBefore === capacity.mustPointsAfter
      ? `Must : ${plural(capacity.mustPointsAfter, 'point')}`
      : `Must : ${fmt(capacity.mustPointsBefore)} → ${plural(capacity.mustPointsAfter, 'point')}`;
  const ceiling =
    capacity.mustPointsAfter > capacity.mustCeiling
      ? `, au-dessus du plafond DSDM de ${fmt(capacity.mustCeiling)} points (60 % du cycle)`
      : `, sous le plafond DSDM de ${fmt(capacity.mustCeiling)} points`;
  return `${parts.join(' ; ')}. ${must}${ceiling}.`;
}
