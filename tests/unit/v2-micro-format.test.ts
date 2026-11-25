/**
 * Les montants à l'écran (micro-corrections du 25/11) : l'espace des milliers est une espace
 * insécable de largeur normale (U+00A0), pas l'espace fine (U+202F) qu'Instrument Sans dessine
 * large d'environ 1 px (« 1 920 € » se lisait « 1920 € » dans « Ce qui arrive »). Le montant ne se
 * coupe toujours pas en fin de ligne.
 */

import { describe, expect, it } from 'vitest';
import { unbreakable } from '../../apps/popilot/src/components/amounts.ts';
import { formatEur, formatInt } from '../../packages/ui/src/lib/format.ts';

describe('les espaces des milliers à l’écran', () => {
  it('« Ce qui arrive » : 1 920 € et 1 560 €, insécables et visibles', () => {
    const text =
      'Commentaire in-app, Ateliers Berthelot (Pro, 1 920 €) ; Mistral Com (Pro, 1 560 €).';
    const out = unbreakable(text);
    expect(out).toContain('1\u00a0920\u00a0€');
    expect(out).toContain('1\u00a0560\u00a0€');
    expect(out).not.toContain('\u202f');
    // A narrow space already there becomes a normal one too; a date or a year is left alone.
    expect(unbreakable('153\u202f600 € le 30/06/2027')).toBe('153\u00a0600\u00a0€ le 30/06/2027');
  });

  it('formatEur et formatInt : la même espace', () => {
    expect(formatEur(1920)).toBe('1\u00a0920\u00a0€');
    expect(formatEur(153_600)).toBe('153\u00a0600\u00a0€');
    expect(formatEur(980)).toBe('980\u00a0€');
    expect(formatInt(1060)).toBe('1\u00a0060');
    expect(formatEur(1920)).not.toContain('\u202f');
  });
});
