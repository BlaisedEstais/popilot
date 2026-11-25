import { readNeed, searchFeedbacks } from '@popilot/core/tools/index.ts';
import {
  checkAnswer,
  idsIn,
  quotedPassages,
  unknownFigures,
  withoutNonFigures,
} from '@popilot/core/tools/verify.ts';
import { describe, expect, it } from 'vitest';
import { fixtureIndex } from './helpers.ts';

const index = fixtureIndex({ live: false });

describe('chiffres', () => {
  it('trouve un chiffre donné, son arrondi, sa part en pourcentage, un montant en k€', () => {
    const known = [332_736, 0.8, 35.08, 13, 299_472];
    expect(
      unknownFigures(
        'ARR potentiel de 332 736 €, confiance 80 %, RICE 35,1, soit 35 ; 13 points ; 299 k€ ; 0,3 M€.',
        known,
      ),
    ).toEqual([]);
  });

  it('signale un chiffre inventé ou calculé par le modèle', () => {
    const known = [332_736, 244_800, 9];
    expect(unknownFigures('Il y a 412 k€ en jeu chez 12 comptes.', known)).toEqual([
      '412 k€',
      '12',
    ]);
    // Une somme faite par le modèle n'est pas dans les données.
    expect(unknownFigures('Au total 577 536 € potentiels.', known)).toEqual(['577 536 €']);
  });

  it('ignore les identifiants, les dates, les heures et les numéros de liste', () => {
    const text =
      '1. Le ticket [FB-0042] du 17/11/2026, puis JAL-134 et O2 le 27 novembre à 10 h 05 ; v2.0.1 ; [PERSONNE_1].';
    expect(unknownFigures(text, [])).toEqual([]);
    expect(withoutNonFigures('2026-11-27T10:05:00+01:00')).not.toMatch(/\d{4}/);
  });
});

describe('citations et passages cités', () => {
  it('lit les identifiants, groupés ou non', () => {
    expect(idsIn('Voir [FB-0042, FB-0043] et [N-003], puis JAL-118 et US-001.')).toEqual([
      'FB-0042',
      'FB-0043',
      'N-003',
      'JAL-118',
      'US-001',
    ]);
  });

  it('extrait les passages entre guillemets (12 caractères au moins)', () => {
    expect(
      quotedPassages(
        'Il écrit « remettez l’ancien Gantt ! » puis « Must », et "un lien public par SMS".',
      ),
    ).toEqual(['remettez l’ancien Gantt !', 'un lien public par SMS']);
  });

  it('vérifie une réponse contre les résultats des outils', () => {
    const search = searchFeedbacks(index, { account: 'Altimance' });
    const need = readNeed(index, { id: 'N-002' });
    const first = search.results[0];
    const quote = need.evidence[0]?.quote.text.slice(0, 40) ?? '';
    const answer = [
      `Altimance (22 800 € d’ARR) a écrit ${search.total} fois [${first?.id}].`,
      `Le SSO bloque 332 736 € potentiels [N-002] : « ${quote} ».`,
      'Le retour [FB-0001] existe mais n’a pas été lu ; [FB-9999] n’existe pas.',
      'Il y aurait 412 k€ en jeu et « une phrase que personne n’a écrite ».',
    ].join('\n');
    const checks = checkAnswer({
      answer,
      index,
      outputs: [search, need],
      texts: ['Question : que risque-t-on avec Altimance ?'],
      toolCalls: 2,
    });
    const status = Object.fromEntries(checks.citations.map((c) => [c.id, c.status]));
    expect(status).toEqual({
      [first?.id ?? '']: 'verified',
      'N-002': 'verified',
      'FB-0001': 'unread',
      'FB-9999': 'unknown',
    });
    expect(checks.citations.find((c) => c.id === 'N-002')).toMatchObject({
      href: '/besoins?besoin=N-002',
    });
    expect(checks.figures.unknown).toEqual(['412 k€']);
    expect(checks.quotes.unfound).toEqual(['une phrase que personne n’a écrite']);
    expect(checks.ok).toBe(false);
  });
});
