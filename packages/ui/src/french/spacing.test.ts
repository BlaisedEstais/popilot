/**
 * La passe française de la V2 (micro-corrections du 25/11) : entre les chiffres d'un nombre, une
 * espace insécable de largeur normale (U+00A0), pas l'espace fine (U+202F) qu'Instrument Sans
 * dessine large d'environ 1 px (« 1 920 € » se lisait « 1920 € »). L'espace fine reste avant
 * « ? ! ; ».
 */
import { describe, expect, it } from 'vitest';
import { frenchSpacing } from './spacing.ts';

const NARROW = ' ';
const NBSP = ' ';

describe('les espaces des nombres à l’écran', () => {
  it('une espace insécable normale entre les milliers, d’où qu’ils viennent', () => {
    // Plain (the Worker, the model), no-break (formatEur) and narrow (Intl) alike.
    for (const space of [' ', NBSP, NARROW])
      expect(frenchSpacing(`Ateliers Berthelot · 1${space}920 € d’ARR`)).toBe(
        `Ateliers Berthelot · 1${NBSP}920${NBSP}€ d’ARR`,
      );
    expect(frenchSpacing('Must : 39 points ; 61 % du cycle, 577 536 €')).toBe(
      `Must${NBSP}: 39 points${NARROW}; 61${NBSP}% du cycle, 577${NBSP}536${NBSP}€`,
    );
    expect(frenchSpacing(`1${NARROW}234${NARROW}567`)).toBe(`1${NBSP}234${NBSP}567`);
  });

  it('laisse une année suivie d’un nombre, et un texte sans rien à changer', () => {
    expect(frenchSpacing('en 2026 250 demandes')).toBe('en 2026 250 demandes');
    expect(frenchSpacing('rien à changer')).toBe('rien à changer');
  });
});
