import { splitTotal } from '@popilot/core/stories/estimation.ts';
import {
  aiNotice,
  escapeJira,
  exportFileName,
  storiesToJiraCsv,
  storyToFeature,
  storyToJson,
  storyToMarkdown,
} from '@popilot/core/stories/export.ts';
import { parseScenarios } from '@popilot/core/stories/gherkin.ts';
import { type UserStory, UserStorySchema } from '@popilot/core/story.ts';
import { describe, expect, it } from 'vitest';
import { demoWorkspace, sampleStory } from './factory.ts';

const workspace = demoWorkspace();
const ctx = { personas: workspace.personas, backlog: workspace.backlog, team: workspace.team };

/** A small RFC 4180 reader, to read the CSV back as Jira would. */
function readCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r' && text[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else field += c;
  }
  return rows;
}

describe('exports d’une story', () => {
  const story = sampleStory({
    context:
      'Les gros plannings ne s’ouvrent plus [FB-9002], « remettez l’ancien » {sic} *vraiment*.',
  });

  it('le .feature commence par # language: fr, dit qu’il est généré, et se relit', () => {
    const feature = storyToFeature(story);
    expect(feature.startsWith('# language: fr\n# Contenu généré par IA')).toBe(true);
    expect(feature).toContain('@US-001');
    expect(feature).toContain('Fonctionnalité: Ouvrir les gros plannings du Gantt v2 sans blocage');
    expect(parseScenarios(feature)).toEqual({ scenarios: story.acceptanceCriteria, errors: [] });
  });

  it('le Markdown suit la story section par section, avec ses verbatims et ses ancres', () => {
    const md = storyToMarkdown(story, ctx);
    expect(md).toMatch(/^# US-001 · Ouvrir les gros plannings/);
    expect(md).toContain('> Contenu généré par IA (Boussole) : à relire et valider par le PO.');
    expect(md).toContain('**En tant que** conducteur de travaux, **je veux**');
    expect(md).toContain('« le planning du chantier "Lyon Part-Dieu - Tour B" (2 870 tâches)');
    expect(md).toContain('Groupe Ardanel (Enterprise), ticket du 18/11/2026 (FB-9002)');
    expect(md).toContain('```gherkin\n# language: fr');
    expect(md).toContain(
      '| JAL-131 Gantt v2 : glisser-déposer des barres avec recalcul des dépendances | 8 | comparable |',
    );
    expect(md).toContain('## INVEST');
    expect(md).toContain(
      '- [ ] Questions ouvertes tranchées : 2 questions à trancher avec l’équipe.',
    );
  });

  it('le CSV Jira : Summary, Issue Type, Description en wiki, Story Points, Labels répétés, CRLF', () => {
    const csv = storiesToJiraCsv([story, sampleStory({ id: 'US-002', area: null })], ctx);
    const rows = readCsv(csv);
    expect(rows[0]).toEqual([
      'Summary',
      'Issue Type',
      'Description',
      'Story Points',
      'Labels',
      'Labels',
      'Labels',
    ]);
    expect(rows).toHaveLength(3);
    const [summary, type, description, points, ...labels] = rows[1] ?? [];
    expect([summary, type, points]).toEqual([
      'Ouvrir les gros plannings du Gantt v2 sans blocage',
      'Story',
      '8',
    ]);
    expect(labels).toEqual(['boussole', 'genere-par-ia', 'gantt']);
    expect(rows[2]?.slice(4)).toEqual(['boussole', 'genere-par-ia', '']);
    expect(description).toContain('*En tant que* conducteur de travaux, *je veux*');
    expect(description).toContain('h3. Critères d’acceptation\n{noformat}\n# language: fr');
    // Wiki markup characters of the texts are escaped (a quote does not become a link or bold).
    expect(description).toContain('\\{sic\\} \\*vraiment\\*');
    expect(description).toContain('\\[FB-9002\\]');
    expect(description).toMatch(/_Contenu généré par IA .* Boussole US-001, version 1\._$/);
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('échappe le wiki Jira sans toucher au texte ordinaire', () => {
    expect(escapeJira('a [lien] {macro} *gras* _ital_ | ?? -tiret')).toBe(
      'a \\[lien\\] \\{macro\\} \\*gras\\* \\_ital\\_ \\| ?\\? -tiret',
    );
    expect(escapeJira('- liste\n# titre')).toBe('\\- liste\n\\# titre');
  });

  it('le JSON garde toute la story et la mention IA', () => {
    const json = JSON.parse(storyToJson(story)) as {
      aiGenerated: boolean;
      notice: string;
      story: unknown;
    };
    expect(json.aiGenerated).toBe(true);
    expect(json.notice).toBe(aiNotice(story));
    expect(UserStorySchema.parse(json.story)).toEqual(story);
  });

  it('nomme les fichiers sans accents ni espaces', () => {
    expect(exportFileName(story, 'feature')).toBe(
      'US-001-ouvrir-les-gros-plannings-du-gantt-v2-sans-blocage.feature',
    );
  });

  it('nomme les modèles en clair dans la mention IA', () => {
    const step = {
      step: 'write' as const,
      section: null,
      at: '2026-11-27T09:00:00.000Z',
      model: 'claude-opus-5-5',
      callId: 'c1',
      costUsd: 0.16,
      durationMs: 44_000,
      replayed: false,
      fallback: false,
    };
    const written = sampleStory({ generation: { ...story.generation, steps: [step] } });
    expect(aiNotice(written)).toBe(
      'Contenu généré par IA (Boussole avec Claude Opus 5.5) : à relire et valider par le PO.',
    );
  });
});

describe('le découpage à côté de l’estimation', () => {
  /** A story of 13 points split as the one of the Gantt v2 (US-003, 20/11/2026): 2 + 5 + 3 + 5. */
  function splitStory(points: number[]): UserStory {
    const base = sampleStory();
    const slice = (title: string, p: number) => ({
      title,
      asA: 'conducteur de travaux',
      iWant: `${title.toLowerCase()} sur un gros planning`,
      soThat: 'tenir la réunion de chantier',
      scope: `${title}.`,
      points: p as UserStory['estimation']['points'],
    });
    return sampleStory({
      estimation: { ...base.estimation, points: 13 },
      split: {
        reason: 'À 13 points, la story dépasse ce que l’équipe livre en un sprint.',
        pattern: 'spike',
        stories: points.map((p, i) =>
          slice(
            ['Profiler le rendu', 'Ouvrir', 'Zoomer', 'Déplacer une barre'][i] ?? `Tranche ${i}`,
            p,
          ),
        ),
        createdStoryIds: [],
      },
    });
  }

  it('dit que les tranches font 15 points pour une story de 13, et qu’il faut réestimer', () => {
    const story = splitStory([2, 5, 3, 5]);
    const gap =
      'Le découpage révèle 15 points pour une story estimée à 13 : à réestimer en affinage.';
    expect(splitTotal(story)).toEqual({
      slices: [2, 5, 3, 5],
      total: 15,
      estimate: 13,
      sum: '2 + 5 + 3 + 5 = 15 points',
      gap,
    });
    const md = storyToMarkdown(story, ctx);
    expect(md).toContain(`Tranches du découpage : 2 + 5 + 3 + 5 = 15 points. ${gap}`);
    expect(md).toContain(
      'Total des tranches : 2 + 5 + 3 + 5 = 15 points, pour une estimation de 13 points.',
    );
    // Jira : le « + » s'échappe (souligné en wiki), la phrase reste.
    const description = readCsv(storiesToJiraCsv([story], ctx))[1]?.[2] ?? '';
    expect(description).toContain(
      `Tranches du découpage : 2 \\+ 5 \\+ 3 \\+ 5 = 15 points. ${gap}`,
    );
    const json = JSON.parse(storyToJson(story)) as { splitTotal: { gap: string | null } };
    expect(json.splitTotal.gap).toBe(gap);
  });

  it('ne dit rien de plus quand les tranches font l’estimation, ni sans découpage', () => {
    const story = splitStory([8, 5]);
    expect(splitTotal(story)?.gap).toBeNull();
    const md = storyToMarkdown(story, ctx);
    expect(md).toContain('Tranches du découpage : 8 + 5 = 13 points.\n');
    expect(md).not.toContain('réestimer');
    expect(splitTotal(sampleStory())).toBeNull();
    expect(storyToMarkdown(sampleStory(), ctx)).not.toContain('Tranches du découpage');
  });
});
