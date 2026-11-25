import {
  canonicalForms,
  extractNumbers,
  numberSet,
  numberSpans,
  unknownNumbers,
} from '@popilot/core/stories/numbers.ts';
import { describe, expect, it } from 'vitest';

describe('chiffres d’un texte', () => {
  it('ramènent les séparateurs de milliers et les zéros de tête à une forme', () => {
    expect(canonicalForms('2 870')).toEqual(['2870']);
    expect(canonicalForms('2 870')).toEqual(['2870']);
    expect(canonicalForms('08')).toEqual(['8']);
    expect(canonicalForms('2,5')).toEqual(['2,5']);
    expect(canonicalForms('2.50')).toEqual(['2,5']);
    // Trois chiffres après la virgule : séparateur anglais des milliers, ou décimale française.
    expect(canonicalForms('2,400')).toEqual(['2400', '2,4']);
  });

  it('ignorent les dates, données d’exemple et non seuils', () => {
    expect(extractNumbers('du 01/11 au 30/11/2026, créé le 2026-10-01, 10 secondes')).toEqual([
      '10',
    ]);
  });

  it('ignorent les chiffres des identifiants', () => {
    expect(extractNumbers('[FB-0042] JAL-134 ACC-001 O2 v2.0.1 [TEL_1] A3 : 15 retours')).toEqual([
      '15',
    ]);
  });

  it('trouvent les chiffres absents des sources', () => {
    const known = numberSet([
      'le planning (2 870 tâches) met 15 sec',
      'plans (around 2,400 tasks)',
    ]);
    expect(unknownNumbers('2870 tâches en moins de 5 secondes', known)).toEqual(['5']);
    expect(unknownNumbers('2 400 tâches, 15 secondes', known)).toEqual([]);
    expect(unknownNumbers('12 comptes', known)).toEqual(['12']);
  });
});

describe('découpage d’une étape pour l’écran', () => {
  it('isole les chiffres proposés par le modèle', () => {
    expect(numberSpans('2 870 tâches en moins de 5 secondes (JAL-131)', new Set(['2870']))).toEqual(
      [
        { text: '2 870 tâches en moins de ', proposed: false },
        { text: '5', proposed: true },
        { text: ' secondes (JAL-131)', proposed: false },
      ],
    );
  });
});
