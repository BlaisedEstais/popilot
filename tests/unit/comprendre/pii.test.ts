import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { unmaskText } from '@popilot/core/feedback.ts';
import { PeopleDirectory } from '@popilot/ingest/people.ts';
import { compilePeople, isValidIban, maskTexts } from '@popilot/ingest/pii.ts';
import { describe, expect, it } from 'vitest';
import { DEMO_DIR, datasetOf } from './helpers.ts';

function people(...names: string[]) {
  const directory = new PeopleDirectory();
  for (const name of names) directory.add(name);
  return compilePeople(directory.list());
}

function mask(text: string, ...names: string[]) {
  return maskTexts([text], people(...names));
}

describe('masquage des données personnelles', () => {
  it('remplace mails, téléphones (formats français et +33), IBAN, TVA et adresses', () => {
    const text =
      'Écrivez à paul.durand@atelier.example ou au 06 39 98 12 77, +33 4 65 71 23 18, 0033 1 99 00 41 27.\nIBAN : FR76 1234 5678 9012 3456 7890 104 ; TVA FR41512345678.\nChantier : 12 rue des Lilas, Nantes.';
    const { masked, entities } = mask(text);
    expect(masked[0]).toBe(
      'Écrivez à [EMAIL_1] ou au [TEL_1], [TEL_2], [TEL_3].\nIBAN : [IBAN_1] ; TVA [TVA_1].\nChantier : [ADRESSE_1], Nantes.',
    );
    expect(entities.map((e) => e.kind)).toEqual([
      'email',
      'phone',
      'phone',
      'phone',
      'iban',
      'vat',
      'address',
    ]);
  });

  it('ne masque un IBAN que si sa clé est valide', () => {
    expect(isValidIban('FR76 1234 5678 9012 3456 7890 104')).toBe(true);
    expect(isValidIban('FR77 1234 5678 9012 3456 7890 104')).toBe(false);
    expect(mask('Réf FR77 1234 5678 9012 3456 7890 104').masked[0]).toContain('FR77');
  });

  it('masque les personnes connues : nom complet, initiale, civilité, salutation, signature', () => {
    const text =
      'Bonjour Sarah,\n\nComme L. Ferrand l’a dit à Madame Vidal, Laurent Ferrand attend une date.\n\nMaxime';
    const { masked, entities } = mask(
      text,
      'Sarah Benali',
      'Laurent Ferrand',
      'Hélène Vidal',
      'Maxime Girard',
    );
    expect(masked[0]).toBe(
      'Bonjour [PERSONNE_1],\n\nComme [PERSONNE_2] l’a dit à Madame [PERSONNE_3], [PERSONNE_4] attend une date.\n\n[PERSONNE_5]',
    );
    expect(entities.map((e) => e.value)).toEqual([
      'Sarah',
      'L. Ferrand',
      'Vidal',
      'Laurent Ferrand',
      'Maxime',
    ]);
  });

  it('masque un nom inconnu après une civilité, garde les entreprises et les produits', () => {
    const { masked } = mask(
      'Le chantier de Mme Leroy avance. Fontanel Ingénierie veut un export MS Project, comme Ateliers Berthelot.',
      'Régis Fontanel',
      'Sandrine Berthelot',
    );
    expect(masked[0]).toBe(
      'Le chantier de Mme [PERSONNE_1] avance. Fontanel Ingénierie veut un export MS Project, comme Ateliers Berthelot.',
    );
  });

  it('ne coupe pas un mot plus long (« Vidal » dans « Vidalenc »)', () => {
    const { masked } = mask('Chloé Vidalenc a répondu à Madame Vidal.', 'Hélène Vidal');
    expect(masked[0]).toBe('Chloé Vidalenc a répondu à Madame [PERSONNE_1].');
  });

  it('un même mot garde son repère dans l’objet et le corps, et se démasque à l’identique', () => {
    const { masked, entities } = maskTexts(
      ['Rappel de Régis Fontanel', 'Bonjour,\nRégis Fontanel\n06 39 98 07 45'],
      people('Régis Fontanel'),
    );
    expect(masked).toEqual(['Rappel de [PERSONNE_1]', 'Bonjour,\n[PERSONNE_1]\n[TEL_1]']);
    expect(unmaskText(masked[1] as string, entities)).toBe(
      'Bonjour,\nRégis Fontanel\n06 39 98 07 45',
    );
  });
});

interface Annotation {
  channel: string;
  sourceId: string;
  pii: Array<[string, string]>;
  keep: string[];
}

describe.skipIf(!existsSync(path.join(DEMO_DIR, 'workspace.json')))(
  'rappel du masquage sur les éléments annotés à la main (tests/fixtures/comprendre)',
  () => {
    it('toutes les données annotées disparaissent, rien de ce qui doit rester n’est masqué', async () => {
      const annotations = JSON.parse(
        readFileSync(path.resolve('tests/fixtures/comprendre/pii-annotations.json'), 'utf8'),
      ) as { items: Annotation[] };
      const { dataset } = await datasetOf(DEMO_DIR);
      const all = [...dataset.sources, ...dataset.live];
      const leaks: string[] = [];
      const overMasked: string[] = [];
      let pii = 0;
      for (const item of annotations.items) {
        const f = all.find((x) => x.channel === item.channel && x.sourceId === item.sourceId);
        expect(f, item.sourceId).toBeDefined();
        if (!f) continue;
        const sent = `${'maskedSubject' in f.meta ? f.meta.maskedSubject : ''}\n${f.maskedText}`;
        for (const [, value] of item.pii) {
          pii += 1;
          if (sent.includes(value)) leaks.push(`${item.sourceId} : ${value}`);
        }
        for (const value of item.keep)
          if (!sent.includes(value)) overMasked.push(`${item.sourceId} : ${value}`);
      }
      expect(annotations.items.length).toBeGreaterThanOrEqual(20);
      expect(pii).toBeGreaterThanOrEqual(50);
      expect(leaks).toEqual([]);
      expect(overMasked).toEqual([]);
    });

    it('aucune adresse mail, aucun téléphone, aucun nom d’auteur ne part vers le modèle', async () => {
      const { dataset } = await datasetOf(DEMO_DIR);
      for (const f of [...dataset.sources, ...dataset.live]) {
        const sent = `${'maskedSubject' in f.meta ? f.meta.maskedSubject : ''}\n${f.maskedText}`;
        expect(sent, f.sourceId).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/);
        expect(sent, f.sourceId).not.toMatch(/(?:\+33|\b0)[1-9](?:[ .-]?\d{2}){4}/);
        if (f.author.name) expect(sent, f.sourceId).not.toContain(f.author.name);
        expect(unmaskText(f.maskedText, f.masking.entities)).toBe(f.text);
      }
    });
  },
);
