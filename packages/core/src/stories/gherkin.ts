/**
 * French Gherkin, in both directions: the scenarios of a story written out (for the screen, the
 * `.feature` export and the PO's editor), and the PO's text read back into scenarios, with the
 * line and the reason of each error. Keywords are Cucumber's official French ones
 * (`GHERKIN_FR`); a scenario's kind travels as a tag (`@cas-limite`) and its sources as a
 * comment (`# Preuves : FB-0042`), both ignored by Cucumber. Pure.
 */
import {
  GHERKIN_FR,
  GHERKIN_KEYWORDS,
  type GherkinKeyword,
  type GherkinScenario,
  type GherkinStep,
  type GherkinStepRole,
  type ScenarioKind,
} from '../story.ts';

/** Tag of each scenario kind, in the exported Gherkin. */
export const KIND_TAGS: Record<ScenarioKind, string> = {
  nominal: '@nominal',
  edge: '@cas-limite',
  error: '@erreur',
};

/** Label of each scenario kind, on screen. */
export const KIND_LABELS: Record<ScenarioKind, string> = {
  nominal: 'Nominal',
  edge: 'Cas limite',
  error: 'Erreur',
};

const ROLE_OF_KEYWORD = new Map<string, GherkinStepRole>([
  ...GHERKIN_FR.given.map((k) => [k, 'given'] as const),
  ...GHERKIN_FR.when.map((k) => [k, 'when'] as const),
  ...GHERKIN_FR.then.map((k) => [k, 'then'] as const),
  ...GHERKIN_FR.and.map((k) => [k, 'and'] as const),
  ...GHERKIN_FR.but.map((k) => [k, 'but'] as const),
]);

/** The family of a keyword (`given`, `when`, `then`, `and`, `but`). */
export function roleOfKeyword(keyword: GherkinKeyword): GherkinStepRole {
  return ROLE_OF_KEYWORD.get(keyword) ?? 'and';
}

/** True when the keyword is glued to its text (« Étant donné qu'un planning… »). */
function isElided(keyword: string): boolean {
  return keyword.endsWith("'");
}

/** A French word that starts with a vowel takes the elided « qu' » (« qu'un », « qu'il »). */
const STARTS_WITH_VOWEL = /^[aeiouyàâäéèêëîïôöùûüœæ]/i;

/**
 * The keyword Boussole writes for a step of a given family: « Étant donné que » (or « qu' »
 * before a vowel), « Quand », « Alors », « Et », « Mais ». The text of a `given` step is a clause
 * (« le planning contient 2 870 tâches »), so that it reads well after « Étant donné que ».
 */
export function keywordFor(role: GherkinStepRole, text: string): GherkinKeyword {
  switch (role) {
    case 'given':
      return STARTS_WITH_VOWEL.test(text.trim()) ? "Étant donné qu'" : 'Étant donné que';
    case 'when':
      return 'Quand';
    case 'then':
      return 'Alors';
    case 'and':
      return 'Et';
    case 'but':
      return 'Mais';
  }
}

/** Keywords that may open a step text by mistake (the model sometimes repeats them). */
const LEADING_KEYWORD = new RegExp(
  `^(?:${[...GHERKIN_KEYWORDS]
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace("'", "['’]"))
    .join('|')})(?:\\s+|(?<=['’]))`,
  'iu',
);

/**
 * A step built from its family and its text, as the model writes it: a keyword repeated at the
 * start of the text (« Quand l'utilisateur… ») and a leading « que » after a `given` are removed.
 */
export function stepFromRole(role: GherkinStepRole, rawText: string): GherkinStep {
  let text = rawText.trim().replace(LEADING_KEYWORD, '').trim();
  if (role === 'given') text = text.replace(/^qu(?:e\s+|['’])/iu, '').trim();
  return { keyword: keywordFor(role, text), text };
}

/** One step written out: « Étant donné que le planning contient 2 870 tâches ». */
export function formatStep(step: GherkinStep): string {
  return isElided(step.keyword) ? `${step.keyword}${step.text}` : `${step.keyword} ${step.text}`;
}

/** The family each step belongs to (« Et » and « Mais » take the one of the step before). */
export function effectiveRoles(steps: GherkinStep[]): Array<'given' | 'when' | 'then' | null> {
  let current: 'given' | 'when' | 'then' | null = null;
  return steps.map((step) => {
    const role = roleOfKeyword(step.keyword);
    if (role === 'given' || role === 'when' || role === 'then') current = role;
    return current;
  });
}

/** Options of the rendering. */
export interface RenderOptions {
  /** Indentation of the scenario lines (steps get two more spaces). */
  indent?: string;
  /** Write the `# Preuves :` comments (true by default). */
  withSources?: boolean;
}

/** The scenarios written out, as the PO edits them and as they go in the `.feature` file. */
export function renderScenarios(scenarios: GherkinScenario[], options: RenderOptions = {}): string {
  const indent = options.indent ?? '';
  const withSources = options.withSources ?? true;
  return scenarios
    .map((scenario) => {
      const lines: string[] = [];
      if (withSources && scenario.sourceFeedbackIds.length > 0)
        lines.push(`${indent}# Preuves : ${scenario.sourceFeedbackIds.join(', ')}`);
      lines.push(`${indent}${KIND_TAGS[scenario.kind]}`);
      lines.push(`${indent}Scénario: ${scenario.title}`);
      for (const step of scenario.steps) lines.push(`${indent}  ${formatStep(step)}`);
      return lines.join('\n');
    })
    .join('\n\n');
}

/** What the `.feature` file says about the story, above the scenarios. */
export interface FeatureHeader {
  /** Feature title (the story title). */
  title: string;
  /** « En tant que… » (without the words). */
  asA: string;
  /** « je veux… ». */
  iWant: string;
  /** « afin de… ». */
  soThat: string;
  /** Tags of the feature (`@US-001`, `@JAL-134`). */
  tags: string[];
  /** Comment lines written under `# language: fr` (provenance of the text). */
  comments: string[];
}

/** A whole `.feature` file, in French (`# language: fr` on the first line, as Cucumber asks). */
export function renderFeature(header: FeatureHeader, scenarios: GherkinScenario[]): string {
  const lines = ['# language: fr', ...header.comments.map((c) => `# ${c}`)];
  if (header.tags.length > 0) lines.push(header.tags.join(' '));
  lines.push(`Fonctionnalité: ${header.title}`);
  lines.push(`  En tant que ${header.asA}`);
  lines.push(`  je veux ${header.iWant}`);
  lines.push(`  afin de ${header.soThat}`);
  if (scenarios.length > 0) {
    lines.push('');
    lines.push(renderScenarios(scenarios, { indent: '  ' }));
  }
  return `${lines.join('\n')}\n`;
}

/** An error found in the PO's text. */
export interface GherkinParseError {
  /** Line number, from 1. */
  line: number;
  /** What is wrong, in French. */
  message: string;
}

/** The PO's text read back. */
export interface GherkinParseResult {
  /** Scenarios read (those with errors are still returned, as far as they could be read). */
  scenarios: GherkinScenario[];
  /** Errors, by line; the text is accepted only when there are none. */
  errors: GherkinParseError[];
}

const KEYWORDS_LONGEST_FIRST = [...GHERKIN_KEYWORDS].sort((a, b) => b.length - a.length);
const SCENARIO_LINE = new RegExp(`^(?:${GHERKIN_FR.scenario.join('|')})\\s*:(.*)$`, 'iu');
const UNSUPPORTED_LINE = new RegExp(
  `^(${[...GHERKIN_FR.scenarioOutline, ...GHERKIN_FR.examples].join('|')})\\s*:`,
  'iu',
);
const BACKGROUND_LINE = new RegExp(`^(?:${GHERKIN_FR.background.join('|')})\\s*:`, 'iu');
const RULE_LINE = new RegExp(`^(?:${GHERKIN_FR.rule.join('|')})\\s*:`, 'iu');
const FEATURE_LINE = new RegExp(`^${GHERKIN_FR.feature[0]}\\s*:`, 'iu');
const SOURCES_COMMENT = /^#\s*Preuves?\s*:(.*)$/iu;

/** The keyword a line starts with, and the rest of the line (case and apostrophe forgiven). */
function matchStep(line: string): { keyword: GherkinKeyword; text: string } | null {
  const normalized = line.replaceAll('’', "'");
  for (const keyword of KEYWORDS_LONGEST_FIRST) {
    const head = normalized.slice(0, keyword.length);
    if (head.localeCompare(keyword, 'fr', { sensitivity: 'accent' }) !== 0) continue;
    const rest = line.slice(keyword.length);
    if (isElided(keyword)) return { keyword, text: rest.trim() };
    if (rest === '' || /^\s/.test(rest)) return { keyword, text: rest.trim() };
  }
  return null;
}

const KIND_OF_TAG = new Map<string, ScenarioKind>([
  ['@nominal', 'nominal'],
  ['@cas-limite', 'edge'],
  ['@limite', 'edge'],
  ['@erreur', 'error'],
]);

/**
 * Reads the scenarios the PO wrote (or pasted from a `.feature` file). Accepts every official
 * French step keyword, in any case; a `Fonctionnalité:` line and its description are skipped (the
 * header comes from the story itself), a `Règle:` line too (its scenarios are read), and the steps
 * of a `Contexte:` are put at the start of each scenario that follows (what Cucumber runs).
 * Scenario outlines, examples tables and doc strings are refused with a clear message: Boussole
 * keeps simple scenarios.
 */
export function parseScenarios(text: string): GherkinParseResult {
  const scenarios: GherkinScenario[] = [];
  const scenarioLines: number[] = [];
  const errors: GherkinParseError[] = [];
  let pendingKind: ScenarioKind | null = null;
  let pendingSources: string[] = [];
  let current: GherkinScenario | null = null;
  let inFeatureHeader = false;
  // Steps of a « Contexte: », copied at the start of each scenario that follows.
  let background: GherkinStep[] | null = null;
  let inBackground = false;

  text.split(/\r?\n/).forEach((raw, index) => {
    const lineNo = index + 1;
    const line = raw.trim();
    if (line === '') return;
    if (line.startsWith('#')) {
      const sources = SOURCES_COMMENT.exec(line);
      if (sources) pendingSources = [...(sources[1] ?? '').matchAll(/FB-\d{4,}/g)].map((m) => m[0]);
      return;
    }
    if (line.startsWith('@')) {
      inFeatureHeader = false;
      for (const tag of line.split(/\s+/)) {
        const kind = KIND_OF_TAG.get(tag.toLowerCase());
        if (kind) pendingKind = kind;
      }
      return;
    }
    if (FEATURE_LINE.test(line)) {
      inFeatureHeader = true;
      return;
    }
    if (RULE_LINE.test(line)) {
      inFeatureHeader = false;
      return;
    }
    if (BACKGROUND_LINE.test(line)) {
      inFeatureHeader = false;
      inBackground = true;
      current = null;
      background = [];
      return;
    }
    const unsupported = UNSUPPORTED_LINE.exec(line);
    if (unsupported) {
      errors.push({
        line: lineNo,
        message: `« ${unsupported[1]} » n’est pas pris en charge : écrivez des scénarios simples (Scénario, puis Étant donné que, Quand, Alors).`,
      });
      return;
    }
    const scenarioLine = SCENARIO_LINE.exec(line);
    if (scenarioLine) {
      inFeatureHeader = false;
      const title = (scenarioLine[1] ?? '').trim();
      if (title === '') errors.push({ line: lineNo, message: 'Scénario sans titre.' });
      inBackground = false;
      current = {
        title: title === '' ? 'Sans titre' : title,
        kind: pendingKind ?? 'nominal',
        steps: background ? background.map((s) => ({ ...s })) : [],
        sourceFeedbackIds: pendingSources,
      };
      scenarios.push(current);
      scenarioLines.push(lineNo);
      pendingKind = null;
      pendingSources = [];
      return;
    }
    if (line.startsWith('|') || line.startsWith('"""') || line.startsWith('```')) {
      errors.push({
        line: lineNo,
        message: 'Les tableaux et les blocs de texte ne sont pas pris en charge dans les étapes.',
      });
      return;
    }
    const step = matchStep(line);
    if (step && inBackground && background) {
      if (step.text !== '') background.push(step);
      return;
    }
    if (step) {
      if (!current) {
        errors.push({
          line: lineNo,
          message: 'Étape hors d’un scénario : ajoutez une ligne « Scénario: … » au-dessus.',
        });
        return;
      }
      if (step.text === '') {
        errors.push({ line: lineNo, message: `Étape « ${step.keyword} » sans texte.` });
        return;
      }
      current.steps.push(step);
      return;
    }
    // Free text right after « Fonctionnalité: » is its description (Gherkin allows it).
    if (inFeatureHeader) return;
    errors.push({
      line: lineNo,
      message:
        'Ligne non reconnue : une étape commence par un mot-clé (Étant donné que, Quand, Alors, Et, Mais).',
    });
  });

  scenarios.forEach((scenario, i) => {
    if (scenario.steps.length === 0)
      errors.push({
        line: scenarioLines[i] ?? 1,
        message: `Le scénario « ${scenario.title} » n’a aucune étape.`,
      });
  });
  errors.sort((a, b) => a.line - b.line);
  return { scenarios, errors };
}
