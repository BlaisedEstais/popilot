/**
 * The copilot's tools, one list for every client: the copilot of the app (AI SDK, adapter in
 * `src/server/tools/`), the MCP server (`src/mcp/`), the interface (labels, summaries of the
 * parameters and of the results) and the evals. Seven tools read the data; two return a card
 * that the PO applies, or not, with a click: no tool writes anything.
 */
import { z } from 'zod';
import { prepareStory, proposeChange, valueLabel } from './cards.ts';
import { CHANNEL_LABEL, type ToolIndex } from './context.ts';
import { explainRank, listBacklog, simulateWeights } from './rank.ts';
import { listNeeds, readFeedback, readNeed, searchFeedbacks } from './read.ts';
import {
  ExplainRankInputSchema,
  ExplainRankOutputSchema,
  ListBacklogInputSchema,
  ListBacklogOutputSchema,
  ListNeedsInputSchema,
  ListNeedsOutputSchema,
  PrepareStoryInputSchema,
  PrepareStoryOutputSchema,
  ProposeChangeInputSchema,
  ProposeChangeOutputSchema,
  ReadFeedbackInputSchema,
  ReadFeedbackOutputSchema,
  ReadNeedInputSchema,
  ReadNeedOutputSchema,
  SearchFeedbacksInputSchema,
  SearchFeedbacksOutputSchema,
  SimulateWeightsInputSchema,
  SimulateWeightsOutputSchema,
} from './schemas.ts';

/** A tool of the copilot. */
export interface ToolDefinition<I, O> {
  /** Name the model calls (an identifier, in English). */
  name: string;
  /** Name shown to the PO. */
  label: string;
  /** What it does and when to use it, for the model (French). */
  description: string;
  /** Reads the data, or proposes an action (a card the PO applies). */
  kind: 'read' | 'proposal';
  input: z.ZodType<I>;
  output: z.ZodType<O>;
  /** Runs it on a snapshot of the data (pure; throws a `ToolInputError` on a bad input). */
  run: (index: ToolIndex, input: I) => O;
  /** The parameters, in a few French words (« compte Ardanel · 30 derniers jours »). */
  describeInput: (input: Partial<I>) => string;
  /** The result, in a few French words (« 6 retours sur 2 comptes »). */
  describeOutput: (output: O) => string;
}

function defineTool<I, O>(definition: ToolDefinition<I, O>): ToolDefinition<I, O> {
  return definition;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n < 2 ? one : many}`;
const list = (parts: readonly unknown[]) =>
  parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' · ');

const PRESET_NAMES: Record<string, string> = {
  balanced: 'Équilibré',
  retention: 'Rétention',
  enterprise: 'Croissance Enterprise',
  quick_wins: 'Quick wins',
};
const FRAMEWORK_NAMES: Record<string, string> = {
  weighted: 'score pondéré',
  rice: 'RICE',
  moscow: 'MoSCoW',
};

/** Every tool, by name. */
export const TOOLS = {
  search_feedbacks: defineTool({
    name: 'search_feedbacks',
    label: 'Recherche dans les retours',
    description:
      'Cherche dans les retours clients (mails, tickets, commentaires in-app, NPS, notes commerciales) avec des filtres : mots, compte ou prospect, besoin, canal, type, plan, signal, urgence, période. Renvoie, sur tous les retours trouvés : leur nombre, les comptes et prospects distincts, les décomptes par canal et par type, le NPS des réponses NPS, et les organisations qui en ont écrit le plus (avec leur nombre de retours et leurs derniers retours). Puis les retours les plus récents (6 par défaut, 12 au plus), chacun avec son analyse, ses besoins et un court extrait. Utilise-le pour toute question sur ce que disent les clients, combien, qui et quand.',
    kind: 'read',
    input: SearchFeedbacksInputSchema,
    output: SearchFeedbacksOutputSchema,
    run: searchFeedbacks,
    describeInput: (i) =>
      list([
        i.text && `« ${i.text} »`,
        i.account && `compte ${i.account}`,
        i.needId && `besoin ${i.needId}`,
        i.channels?.length && i.channels.map((c) => CHANNEL_LABEL[c]).join(', '),
        i.types?.length && i.types.join(', '),
        i.plans?.length && `plan ${i.plans.join(', ')}`,
        i.signals?.length && `signal ${i.signals.join(', ')}`,
        i.minUrgency && `urgence ≥ ${i.minUrgency}`,
        i.lastDays && `${i.lastDays} derniers jours`,
        i.from && `depuis le ${i.from}`,
        i.to && `jusqu’au ${i.to}`,
      ]) || 'tous les retours',
    describeOutput: (o) =>
      `${plural(o.total, 'retour')}${o.distinctAccounts > 0 ? ` de ${plural(o.distinctAccounts, 'compte')}` : ''}`,
  }),
  read_feedback: defineTool({
    name: 'read_feedback',
    label: 'Lecture d’un retour',
    description:
      'Lit un retour en entier : texte (données personnelles masquées), compte, analyse (type, urgence, sentiment, signaux, demandes extraites avec leur citation exacte, tentative d’injection repérée), besoins et items qu’il étaye. À utiliser avant de citer ou de résumer un retour précis.',
    kind: 'read',
    input: ReadFeedbackInputSchema,
    output: ReadFeedbackOutputSchema,
    run: readFeedback,
    describeInput: (i) => i.id ?? '',
    describeOutput: (o) =>
      list([o.org?.name ?? 'sans compte', CHANNEL_LABEL[o.channel], o.analysis?.type]),
  }),
  list_needs: defineTool({
    name: 'list_needs',
    label: 'Liste des besoins',
    description:
      'Liste les besoins (demandes regroupées, même dites avec des mots différents) avec leurs chiffres calculés : occurrences, comptes et prospects distincts, ARR et ARR potentiel, tendance (emerging = émergent selon une règle écrite), signaux de départ et de vente bloquée, item du backlog rattaché. Filtres : mots, tendance, plan, zone ; tri par comptes, occurrences, ARR ou récence.',
    kind: 'read',
    input: ListNeedsInputSchema,
    output: ListNeedsOutputSchema,
    run: listNeeds,
    describeInput: (i) =>
      list([
        i.text && `« ${i.text} »`,
        i.trend && `tendance ${i.trend}`,
        i.plan && `plan ${i.plan}`,
        i.area && `zone ${i.area}`,
        i.sort && `tri ${i.sort}`,
      ]) || 'tous les besoins',
    describeOutput: (o) => plural(o.total, 'besoin'),
  }),
  read_need: defineTool({
    name: 'read_need',
    label: 'Lecture d’un besoin',
    description:
      'Lit un besoin : description, chiffres calculés par le code (occurrences, comptes et prospects avec leur plan et leur ARR, ARR potentiel, série hebdomadaire, tendance et sa règle, canaux, signaux, urgence), item du backlog et rang, et ses preuves (demandes avec leur citation exacte, les plus importantes d’abord).',
    kind: 'read',
    input: ReadNeedInputSchema,
    output: ReadNeedOutputSchema,
    run: readNeed,
    describeInput: (i) => i.id ?? '',
    describeOutput: (o) =>
      `${plural(o.occurrences, 'retour')}, ${plural(o.accounts.length, 'compte')}${o.prospects.length ? `, ${plural(o.prospects.length, 'prospect')}` : ''}`,
  }),
  list_backlog: defineTool({
    name: 'list_backlog',
    label: 'Backlog priorisé',
    description:
      'Le backlog priorisé, tel que la page Priorisation le calcule : rang selon le score pondéré (défaut, avec les poids de la page ou ceux d’un preset), RICE ou MoSCoW ; pour chaque item, scores, rangs dans les trois cadres, catégorie MoSCoW, portée en comptes, ARR, effort et sa provenance, tendance. Donne aussi le contrôle de capacité du cycle (règle DSDM : Must ≤ 60 %, Must + Should ≤ 80 %) et les items exclus (en cours).',
    kind: 'read',
    input: ListBacklogInputSchema,
    output: ListBacklogOutputSchema,
    run: listBacklog,
    describeInput: (i) =>
      list([
        FRAMEWORK_NAMES[i.framework ?? 'weighted'],
        i.preset && `preset ${PRESET_NAMES[i.preset] ?? i.preset}`,
        i.moscow && `catégorie ${i.moscow}`,
      ]),
    describeOutput: (o) => `${plural(o.total, 'item')}, ${o.weights.label}`,
  }),
  explain_rank: defineTool({
    name: 'explain_rank',
    label: 'Explication d’un rang',
    description:
      'Explique le rang d’un item : formule du score avec ses chiffres, faits calculés par le code, raisons proposées par l’IA lors du scoring (avec leurs retours), ce qui ferait changer le rang (seuils calculés, rang selon chaque preset), divergences entre RICE, MoSCoW et score pondéré, provenance de chaque entrée (calculée, proposée par l’IA, corrigée par le PO, estimée par l’équipe) et les preuves.',
    kind: 'read',
    input: ExplainRankInputSchema,
    output: ExplainRankOutputSchema,
    run: explainRank,
    describeInput: (i) =>
      list([
        i.item,
        i.framework && FRAMEWORK_NAMES[i.framework],
        i.preset && `preset ${PRESET_NAMES[i.preset] ?? i.preset}`,
      ]),
    describeOutput: (o) =>
      o.rank === null
        ? `${o.item.id} non classé`
        : `${o.item.id} ${o.rank === 1 ? '1er' : `${o.rank}e`} sur ${o.total}`,
  }),
  simulate_weights: defineTool({
    name: 'simulate_weights',
    label: 'Simulation de poids',
    description:
      'Simule le classement au score pondéré avec d’autres poids (un preset, ou des poids de 0 à 5 par critère : demande, valeur, alignement, urgence, facilité) et le compare au classement actuel de la page : nouveau haut du classement, items qui bougent. Ne change rien : une carte s’affiche sous ta réponse, et le PO applique ces poids d’un clic s’il le veut.',
    kind: 'proposal',
    input: SimulateWeightsInputSchema,
    output: SimulateWeightsOutputSchema,
    run: simulateWeights,
    describeInput: (i) =>
      list([
        i.preset && `preset ${PRESET_NAMES[i.preset] ?? i.preset}`,
        i.weights && 'poids personnalisés',
        i.objectiveFocus && `objectif ${i.objectiveFocus}`,
      ]),
    describeOutput: (o) => `${plural(o.moves.length, 'item bouge', 'items bougent')}`,
  }),
  prepare_story: defineTool({
    name: 'prepare_story',
    label: 'Préparation d’une story',
    description:
      'Prépare une carte « Rédiger la story » pour un item : verbatims et comptes sur lesquels elle s’appuiera, story existante éventuelle, coût et durée de la rédaction. Ne rédige rien : une carte s’affiche sous ta réponse, et la rédaction (bloc Formaliser, trois appels) ne part qu’au clic du PO sur cette carte.',
    kind: 'proposal',
    input: PrepareStoryInputSchema,
    output: PrepareStoryOutputSchema,
    run: prepareStory,
    describeInput: (i) => i.item ?? '',
    describeOutput: (o) => `carte pour ${o.itemId}`,
  }),
  propose_change: defineTool({
    name: 'propose_change',
    label: 'Proposition de repriorisation',
    description:
      'Prépare une carte de correction d’une entrée d’un item (catégorie MoSCoW, impact, confiance, effort, portée ou alignement) avec une note qui dit pourquoi, et calcule son effet (rangs, capacité du cycle). Ne change rien : une carte s’affiche sous ta réponse, et la correction n’est appliquée qu’au clic du PO, qui peut modifier la note.',
    kind: 'proposal',
    input: ProposeChangeInputSchema,
    output: ProposeChangeOutputSchema,
    run: proposeChange,
    describeInput: (i) =>
      list([
        i.item,
        i.input && i.value !== undefined && `${i.input} → ${valueLabel(i.input, i.value)}`,
      ]),
    describeOutput: (o) => `carte pour ${o.itemId}`,
  }),
} as const;

/** Name of a tool. */
export type ToolName = keyof typeof TOOLS;

/** Names of the tools, in the order of the list. */
export const TOOL_NAMES = Object.keys(TOOLS) as ToolName[];

/** Input and output types of each tool (for the interface's typed message parts). */
export type ToolTypes = {
  [K in ToolName]: {
    input: z.infer<(typeof TOOLS)[K]['input']>;
    output: z.infer<(typeof TOOLS)[K]['output']>;
  };
};

/**
 * Everything the model reads about the tools (descriptions and input schemas): the checks of an
 * answer count their figures and phrases as given to the model.
 */
export function toolPromptTexts(): string[] {
  return TOOL_NAMES.flatMap((name) => {
    const def = TOOLS[name];
    return [def.description, JSON.stringify(z.toJSONSchema(def.input))];
  });
}

/** A tool by name, or undefined. */
export function toolByName(name: string): (typeof TOOLS)[ToolName] | undefined {
  return (TOOLS as Record<string, (typeof TOOLS)[ToolName]>)[name];
}
