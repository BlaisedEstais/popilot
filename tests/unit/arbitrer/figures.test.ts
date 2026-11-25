import { figuresIn, unknownFigures } from '@popilot/core/scoring/figures.ts';
import { describe, expect, it } from 'vitest';

describe('les chiffres d’une justification', () => {
  it('lit les milliers à la française, les décimales, les unités ; ignore les identifiants', () => {
    const text =
      'FB-0042 et JAL-134 (O2, Gantt v2.0.1) : 332 736 € chez 3 prospects, 0,6 semaine, 80 %, 86 k€.';
    expect(figuresIn(text).map((t) => [t.value, t.unit])).toEqual([
      [332_736, '€'],
      [3, null],
      [0.6, null],
      [80, '%'],
      [86_000, 'k€'],
    ]);
    // Espace insécable fine (Intl fr-FR) entre les milliers.
    expect(figuresIn('1 060 comptes')[0]?.value).toBe(1060);
  });

  it('accepte un chiffre donné, un montant arrondi en k€ ; refuse un chiffre inventé', () => {
    const source = 'ARR potentiel : 332 736 €. Portée : 2 comptes. Confiance 80 %.';
    expect(unknownFigures(['332 736 € d’ARR potentiel, 2 comptes, 80 %'], source)).toEqual([]);
    expect(unknownFigures(['environ 333 k€ en jeu'], source)).toEqual([]);
    expect(unknownFigures(['412 k€ en jeu chez 12 comptes'], source)).toEqual(['412 k€', '12']);
    // Une somme calculée par le modèle n'est pas un chiffre donné.
    expect(unknownFigures(['505 536 € au total'], source)).toEqual(['505 536 €']);
  });
});
