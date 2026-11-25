import { describe, expect, it } from 'vitest';
import { frenchSpacing, withFrenchSpacing } from '../../../src/web/lib/french/spacing.ts';

const NARROW = ' ';
const NBSP = ' ';

describe('les espaces insécables de l’interface', () => {
  it('rend insécable l’espace avant « ? ! ; » (fine) et « : % € » (normale), et dans les guillemets', () => {
    expect(frenchSpacing('Que sortir du cycle pour qu’il tienne ?')).toBe(
      `Que sortir du cycle pour qu’il tienne${NARROW}?`,
    );
    expect(frenchSpacing('Must : 39 points ; 61 % du cycle, 577 536 €')).toBe(
      `Must${NBSP}: 39 points${NARROW}; 61${NBSP}% du cycle, 577${NARROW}536${NBSP}€`,
    );
    expect(frenchSpacing('Ouvrir « Ce qui a bougé »')).toBe(
      `Ouvrir «${NBSP}Ce qui a bougé${NBSP}»`,
    );
  });

  it('ne coupe jamais un nombre écrit par le modèle : espaces entre ses chiffres et avant son unité', () => {
    // The brief after the courrier, as the model wrote it (plain spaces): « 577 » ended a line and
    // « 536 € » started the next one.
    expect(frenchSpacing('Le SSO bloque 577 536 € d’ARR potentiel chez 4 prospects')).toBe(
      `Le SSO bloque 577${NARROW}536${NBSP}€ d’ARR potentiel chez 4 prospects`,
    );
    expect(frenchSpacing('1 100 tâches, 12 345 678 € et 2 870')).toBe(
      `1${NARROW}100 tâches, 12${NARROW}345${NARROW}678${NBSP}€ et 2${NARROW}870`,
    );
    expect(frenchSpacing('(750 sièges, ≈245 k€ ARR), 5,2 M€, 1 234,5 %')).toBe(
      `(750 sièges, ≈245${NBSP}k€ ARR), 5,2${NBSP}M€, 1${NARROW}234,5${NBSP}%`,
    );
    // Digits that are not one number keep their spaces: an id, a year then a count, a phone number.
    for (const text of ['FB-0151 125 retours', 'en 2026 250 sièges', '06 12 34 56 78']) {
      expect(frenchSpacing(text)).toBe(text);
    }
    const once = frenchSpacing('577 536 €');
    expect(frenchSpacing(once)).toBe(once);
  });

  it('ne touche ni aux heures, ni aux liens, ni à un texte déjà espacé', () => {
    expect(frenchSpacing('27 nov., 08:47')).toBe('27 nov., 08:47');
    expect(frenchSpacing('/feedbacks?fb=FB-0160')).toBe('/feedbacks?fb=FB-0160');
    const once = frenchSpacing('Pourquoi ?');
    expect(frenchSpacing(once)).toBe(once);
  });

  it('espace les enfants texte d’un élément, pas le code, et rend les mêmes props sans texte à changer', () => {
    const props = { className: 'x', children: ['Rang : ', 2, ' ?'] };
    expect(withFrenchSpacing('p', props)).toEqual({
      className: 'x',
      children: [`Rang${NBSP}: `, 2, `${NARROW}?`],
    });
    const code = { children: 'a : b' };
    expect(withFrenchSpacing('code', code)).toBe(code);
    const plain = { children: 'Rien à changer' };
    expect(withFrenchSpacing('p', plain)).toBe(plain);
  });
});
