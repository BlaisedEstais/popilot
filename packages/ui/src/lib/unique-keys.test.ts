import { describe, expect, it } from 'vitest';
import { uniqueKeys } from './unique-keys.ts';

describe('uniqueKeys', () => {
  it('keeps distinct labels as they are', () => {
    expect(uniqueKeys(['Priorité', 'Horizon', 'Rang'])).toEqual(['Priorité', 'Horizon', 'Rang']);
  });

  it('gives each repeated field its own key (N1: four « Question ouverte » on JAL-135)', () => {
    const fields = [
      'Question ouverte',
      'Question ouverte',
      'Contexte',
      'Question ouverte',
      'Question ouverte',
    ];
    const keys = uniqueKeys(fields);
    expect(new Set(keys).size).toBe(fields.length);
    expect(keys).toEqual([
      'Question ouverte',
      'Question ouverte·2',
      'Contexte',
      'Question ouverte·3',
      'Question ouverte·4',
    ]);
  });

  it('stays unique when a label already looks like a rank', () => {
    const keys = uniqueKeys(['a', 'a·2', 'a']);
    expect(new Set(keys).size).toBe(3);
  });

  it('is stable: the same list gives the same keys', () => {
    const fields = ['Version', 'Priorité', 'Version'];
    expect(uniqueKeys(fields)).toEqual(uniqueKeys([...fields]));
  });
});
