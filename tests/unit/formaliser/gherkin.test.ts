import {
  effectiveRoles,
  formatStep,
  keywordFor,
  parseScenarios,
  renderFeature,
  renderScenarios,
  stepFromRole,
} from '@popilot/core/stories/gherkin.ts';
import { GHERKIN_KEYWORDS, type GherkinScenario } from '@popilot/core/story.ts';
import { describe, expect, it } from 'vitest';

// Cucumber's `gherkin-languages.json`, « fr », read on 18/11/2026 (without « * » and trailing spaces).
const OFFICIAL_FR_STEPS = [
  'Soit',
  'Sachant que',
  "Sachant qu'",
  'Sachant',
  'Etant donné que',
  "Etant donné qu'",
  'Etant donné',
  'Etant donnée',
  'Etant donnés',
  'Etant données',
  'Étant donné que',
  "Étant donné qu'",
  'Étant donné',
  'Étant donnée',
  'Étant donnés',
  'Étant données',
  'Quand',
  'Lorsque',
  "Lorsqu'",
  'Alors',
  'Donc',
  'Et que',
  "Et qu'",
  'Et',
  'Mais que',
  "Mais qu'",
  'Mais',
];

const scenarios: GherkinScenario[] = [
  {
    title: 'Ouvrir un planning de 2 870 tâches',
    kind: 'nominal',
    steps: [
      { keyword: 'Étant donné que', text: 'le planning contient 2 870 tâches' },
      { keyword: 'Quand', text: 'le conducteur de travaux ouvre la vue Gantt' },
      { keyword: 'Alors', text: 'le planning s’affiche en moins de 5 secondes' },
      { keyword: 'Et', text: 'la page reste utilisable' },
    ],
    sourceFeedbackIds: ['FB-9002', 'FB-9004'],
  },
  {
    title: 'Planter sous Firefox',
    kind: 'error',
    steps: [
      { keyword: "Étant donné qu'", text: 'un planning de 650 tâches est ouvert dans Firefox' },
      { keyword: "Lorsqu'", text: 'il affiche la vue Gantt' },
      { keyword: 'Alors', text: 'l’onglet ne plante pas' },
    ],
    sourceFeedbackIds: [],
  },
];

describe('mots-clés Gherkin', () => {
  it('suivent la liste officielle française de Cucumber', () => {
    expect([...GHERKIN_KEYWORDS].sort()).toEqual([...OFFICIAL_FR_STEPS].sort());
  });

  it('écrivent « Étant donné que », avec l’élision devant une voyelle', () => {
    expect(keywordFor('given', 'le planning contient 2 870 tâches')).toBe('Étant donné que');
    expect(keywordFor('given', 'un planning est ouvert')).toBe("Étant donné qu'");
    expect(keywordFor('given', 'il existe un lien')).toBe("Étant donné qu'");
    expect(keywordFor('when', 'il ouvre')).toBe('Quand');
    expect(keywordFor('then', 'x')).toBe('Alors');
  });

  it('collent le mot-clé élidé à son texte', () => {
    expect(formatStep({ keyword: "Étant donné qu'", text: 'un planning est ouvert' })).toBe(
      "Étant donné qu'un planning est ouvert",
    );
    expect(formatStep({ keyword: 'Quand', text: 'il ouvre' })).toBe('Quand il ouvre');
  });

  it('retirent un mot-clé répété par le modèle et le « que » d’un Étant donné', () => {
    expect(stepFromRole('when', 'Quand le PO ouvre la story')).toEqual({
      keyword: 'Quand',
      text: 'le PO ouvre la story',
    });
    expect(stepFromRole('given', 'que le planning contient 900 tâches')).toEqual({
      keyword: 'Étant donné que',
      text: 'le planning contient 900 tâches',
    });
    expect(stepFromRole('given', "Étant donné qu'un lien existe")).toEqual({
      keyword: "Étant donné qu'",
      text: 'un lien existe',
    });
    expect(stepFromRole('and', 'Et quelques tâches sont terminées').text).toBe(
      'quelques tâches sont terminées',
    );
  });

  it('donnent à « Et » et « Mais » la famille de l’étape précédente', () => {
    expect(effectiveRoles(scenarios[0]?.steps ?? [])).toEqual(['given', 'when', 'then', 'then']);
    expect(effectiveRoles([{ keyword: 'Et', text: 'x' }])).toEqual([null]);
  });
});

describe('rendu et relecture du Gherkin', () => {
  it('se relit à l’identique (genre en étiquette, preuves en commentaire)', () => {
    const text = renderScenarios(scenarios);
    expect(text).toContain('# Preuves : FB-9002, FB-9004');
    expect(text).toContain('@erreur');
    expect(text).toContain("Lorsqu'il affiche la vue Gantt");
    const parsed = parseScenarios(text);
    expect(parsed.errors).toEqual([]);
    expect(parsed.scenarios).toEqual(scenarios);
  });

  it('écrit un fichier .feature qui commence par # language: fr', () => {
    const feature = renderFeature(
      {
        title: 'Gros plannings',
        asA: 'conducteur de travaux',
        iWant: 'ouvrir mon planning',
        soThat: 'tenir ma réunion',
        tags: ['@US-001'],
        comments: ['Contenu généré par IA'],
      },
      scenarios,
    );
    const lines = feature.split('\n');
    expect(lines[0]).toBe('# language: fr');
    expect(feature).toContain('Fonctionnalité: Gros plannings');
    expect(feature).toContain('  En tant que conducteur de travaux');
    expect(feature).toContain('    Étant donné que le planning contient 2 870 tâches');
    // Collé tel quel dans l’éditeur, le fichier se relit (l’en-tête est ignoré).
    expect(parseScenarios(feature).scenarios).toEqual(scenarios);
  });

  it('accepte les mots-clés officiels en minuscules et l’apostrophe typographique', () => {
    const parsed = parseScenarios(
      'Scénario: test\n  soit un planning vide\n  lorsqu’il ouvre le Gantt\n  alors rien ne plante\n  mais un message s’affiche',
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.scenarios[0]?.steps.map((s) => s.keyword)).toEqual([
      'Soit',
      "Lorsqu'",
      'Alors',
      'Mais',
    ]);
    expect(parsed.scenarios[0]?.steps[1]?.text).toBe('il ouvre le Gantt');
  });

  it('dit quelle ligne ne va pas, et pourquoi', () => {
    const parsed = parseScenarios(
      [
        'Quand il ouvre',
        'Scénario: ok',
        'Étant donné que le planning existe',
        'Ouvrir le planning',
        'Plan du scénario: avec exemples',
        '| a | b |',
        'Scénario:',
      ].join('\n'),
    );
    expect(parsed.errors.map((e) => e.line)).toEqual([1, 4, 5, 6, 7, 7]);
    expect(parsed.errors[0]?.message).toMatch(/hors d’un scénario/);
    expect(parsed.errors[1]?.message).toMatch(/Ligne non reconnue/);
    expect(parsed.errors[2]?.message).toMatch(/pas pris en charge/);
    expect(parsed.errors[4]?.message).toMatch(/sans titre/);
  });

  it('lit un Contexte (ses étapes ouvrent chaque scénario) et passe une Règle', () => {
    const parsed = parseScenarios(
      [
        'Fonctionnalité: Gros plannings',
        '  Contexte:',
        '    Étant donné que le planning contient 2 870 tâches',
        '  Règle: performance',
        '    Scénario: ouvrir',
        '      Quand il ouvre le Gantt',
        '      Alors le planning s’affiche en 5 secondes',
      ].join('\n'),
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.scenarios[0]?.steps.map((s) => s.keyword)).toEqual([
      'Étant donné que',
      'Quand',
      'Alors',
    ]);
  });
});
