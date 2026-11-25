/**
 * Suite « jeu » : checks the dataset itself (schemas, cross-references) and counts what it holds.
 * No model call. An example of a suite for the blocks.
 */
import { checkGroundTruthAgainstWorkspace } from '@popilot/core/ground-truth.ts';
import type { EvalSuite } from '../harness.ts';

export const datasetSuite: EvalSuite = {
  name: 'jeu',
  description: 'Cohérence du jeu annoté et répartition des items (sans appel au modèle).',
  async run({ workspace, groundTruth }) {
    const issues = checkGroundTruthAgainstWorkspace(groundTruth, workspace);
    const count = (key: (i: (typeof groundTruth.items)[number]) => string) => {
      const counts = new Map<string, number>();
      for (const item of groundTruth.items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1]);
    };
    const table = (title: string, rows: Array<[string, number]>) =>
      [`| ${title} | Items |`, '|---|---|', ...rows.map(([k, n]) => `| ${k} | ${n} |`)].join('\n');
    return {
      metrics: {
        items: groundTruth.items.length,
        'items en direct': groundTruth.items.filter((i) => i.live).length,
        besoins: groundTruth.needs.length,
        'assertions de scénario': groundTruth.scenarioAssertions.length,
        incohérences: issues.length,
      },
      details: [
        table(
          'Canal',
          count((i) => i.channel),
        ),
        table(
          'Type',
          count((i) => i.type),
        ),
        issues.length > 0
          ? `Incohérences :\n\n${issues.map((i) => `- ${i.path} : ${i.message}`).join('\n')}`
          : 'Aucune incohérence.',
      ].join('\n\n'),
      passed: issues.length === 0,
    };
  },
};
