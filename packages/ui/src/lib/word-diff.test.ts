import { describe, expect, it } from 'vitest';
import { diffStats, wordDiff } from './word-diff.ts';

const render = (before: string, after: string) =>
  wordDiff(before, after)
    .map((p) => (p.op === 'equal' ? p.text : p.op === 'delete' ? `[-${p.text}-]` : `{+${p.text}+}`))
    .join('');

describe('wordDiff', () => {
  it('keeps an unchanged text as one kept part', () => {
    expect(wordDiff('Le Gantt fige.', 'Le Gantt fige.')).toEqual([
      { op: 'equal', text: 'Le Gantt fige.' },
    ]);
  });

  it('marks a replaced word', () => {
    expect(render('Priorité Should', 'Priorité Must')).toBe('Priorité [-Should-]{+Must+}');
  });

  it('folds short kept runs into a rewritten stretch, removals before additions', () => {
    const out = render(
      'Plusieurs clients signalent des lenteurs du Gantt v2.',
      'Quinze retours de neuf comptes signalent que le Gantt v2 fige.',
    );
    expect(out.startsWith('[-')).toBe(true);
    expect(out).toContain('Gantt');
    // No zigzag: never a removal right after an addition.
    expect(out).not.toMatch(/\+\}\[-/);
  });

  it('rebuilds both texts exactly', () => {
    const before = 'Plusieurs clients signalent des lenteurs du Gantt v2 sur les grands plannings.';
    const after =
      'Quinze retours de neuf comptes signalent que le Gantt v2 fige au-delà de 600 tâches ; le correctif ne suffit pas.';
    const parts = wordDiff(before, after);
    expect(
      parts
        .filter((p) => p.op !== 'insert')
        .map((p) => p.text)
        .join(''),
    ).toBe(before);
    expect(
      parts
        .filter((p) => p.op !== 'delete')
        .map((p) => p.text)
        .join(''),
    ).toBe(after);
  });

  it('counts the words added and removed', () => {
    expect(diffStats(wordDiff('un deux trois', 'un quatre trois cinq'))).toEqual({
      added: 2,
      removed: 1,
    });
  });
});
