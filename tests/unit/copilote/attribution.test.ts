import { readFileSync } from 'node:fs';
import path from 'node:path';
import { COLLECTIONS } from '@popilot/core/store.ts';
import {
  checkAttributions,
  namedOrgs,
  orgsNamedIn,
  sentencesOf,
} from '@popilot/core/tools/attribution.ts';
import { buildToolIndex } from '@popilot/core/tools/context.ts';
import { checkAnswer } from '@popilot/core/tools/verify.ts';
import { describe, expect, it } from 'vitest';

/** The morning of the demo (`data/demo/etat`): FB-0151 is Solvane's note, FB-0152 Ardanel's ticket. */
function demoIndex() {
  const read = (file: string): unknown =>
    JSON.parse(readFileSync(path.resolve('data/demo', file), 'utf8'));
  return buildToolIndex({
    workspace: COLLECTIONS.workspace.schema.parse(read('workspace.json')),
    feedbacks: COLLECTIONS.feedbacks.schema.parse(read('etat/feedbacks.json')),
    analyses: COLLECTIONS.analyses.schema.parse(read('etat/analyses.json')),
    needs: COLLECTIONS.needs.schema.parse(read('etat/needs.json')),
    prioritization: COLLECTIONS.prioritization.schema.parse(read('etat/prioritization.json')),
    stories: COLLECTIONS.stories.schema.parse(read('etat/stories.json')),
  });
}

const index = demoIndex();

/** The answer recorded for the demo on 20/11/2026 (question to start with of « Priorisation »). */
const RECORDED = [
  "Cet item [N-026] est **1er sur 33 au score pondéré (68/100)** parce qu'il obtient le maximum en **demande** et en **urgence** : c'est une régression du Gantt v2 qui bloque des comptes en ce moment.",
  '',
  "- **Blocage et risque de départ** : deux comptes Enterprise ne peuvent plus travailler, Groupe Ardanel et Solvane Industries. Pour Solvane : « Programme P8 (2 400 tâches) bloqué depuis le Gantt v2, la 2.0.1 n'a rien changé. » [FB-0151]. Solvane menace aussi de partir, avec 117 504 € d'ARR et un renouvellement le 31/01/2027 [FB-0152].",
  "- **Demande en forte hausse** : 9 comptes en parlent sur 90 jours, ce qui représente 299 472 € d'ARR. Il y a eu 15 retours, dont 11 depuis le 21 novembre, contre 1 par semaine auparavant. Le besoin est donc classé émergent [FB-0153], [FB-0155].",
  "- **Point faible : la facilité (0,30)**, car l'effort est estimé à 13 points. Cette estimation vient du modèle et l'équipe ne l'a pas encore confirmée.",
  '',
  "L'item reste 1er avec les presets Rétention et Quick wins, et descend au 3e rang avec Croissance Enterprise. **Si l'estimation technique dépasse 20 points**, il faudra le découper.",
].join('\n');

describe('qui a écrit le retour cité', () => {
  it('signale FB-0152, un ticket de Groupe Ardanel cité pour Solvane (le cas du 20/11, mot pour mot)', () => {
    const checks = checkAttributions(RECORDED, index);
    expect(checks.misattributed).toEqual([
      {
        id: 'FB-0152',
        org: 'Groupe Ardanel',
        named: ['Solvane Industries'],
        sentence:
          "Solvane menace aussi de partir, avec 117 504 € d'ARR et un renouvellement le 31/01/2027 [FB-0152].",
        reason: 'FB-0152 vient de Groupe Ardanel',
      },
    ]);
    // FB-0151 (Solvane, nommée), FB-0152 ; la dernière phrase ne nomme personne.
    expect(checks.checked).toBe(2);
  });

  it('fait échouer les contrôles d’une réponse que les autres contrôles laissaient passer', () => {
    const answer =
      "Solvane menace aussi de partir, avec 117 504 € d'ARR et un renouvellement le 31/01/2027 [FB-0152].";
    const checks = checkAnswer({
      answer,
      index,
      outputs: [{ id: 'FB-0152', org: 'Solvane Industries', arrEUR: 117_504 }],
      texts: [],
      toolCalls: 1,
    });
    expect(checks.citations).toMatchObject([{ id: 'FB-0152', status: 'verified' }]);
    expect(checks.figures.unknown).toEqual([]);
    expect(checks.attributions.misattributed.map((m) => m.reason)).toEqual([
      'FB-0152 vient de Groupe Ardanel',
    ]);
    expect(checks.ok).toBe(false);
    // Le bon retour passe.
    expect(
      checkAnswer({
        answer: answer.replace('FB-0152', 'FB-0151'),
        index,
        outputs: [{ id: 'FB-0151', arrEUR: 117_504 }],
        texts: [],
        toolCalls: 1,
      }).ok,
    ).toBe(true);
  });

  it('accepte chaque retour d’une organisation nommée dans la phrase, sous son nom court aussi', () => {
    const checks = checkAttributions(
      'Le Gantt bloque Solvane et la direction d’Ardanel [FB-0151, FB-0152]. Groupe Ardanel aussi [FB-0152].',
      index,
    );
    expect(checks).toEqual({ checked: 3, misattributed: [] });
  });

  it('ne contrôle pas une phrase qui ne nomme aucune organisation', () => {
    expect(
      checkAttributions(
        'Le besoin est émergent [FB-0152]. Trois comptes en parlent [FB-0153].',
        index,
      ),
    ).toEqual({ checked: 0, misattributed: [] });
  });

  it('signale un retour sans compte ni prospect cité pour un client, et laisse un identifiant inconnu au contrôle des références', () => {
    const checks = checkAttributions('Altimance hésite [FB-0056] [FB-9999].', index);
    expect(checks.checked).toBe(1);
    expect(checks.misattributed.map((m) => m.reason)).toEqual([
      'FB-0056 ne vient d’aucun compte ni prospect',
    ]);
  });
});

describe('les phrases', () => {
  it('garde les références écrites après le point avec leur phrase', () => {
    expect(sentencesOf('Solvane menace de partir. [FB-0151] Le Gantt est 1er [FB-0153].')).toEqual([
      'Solvane menace de partir. [FB-0151]',
      'Le Gantt est 1er [FB-0153].',
    ]);
  });

  it('ne coupe ni dans une citation, ni dans un nombre, ni après une abréviation', () => {
    expect(
      sentencesOf(
        'Pour Solvane : « Bloqué. La 2.0.1 n’a rien changé. » [FB-0151] Le correctif v2.0.1 aide env. 3 comptes sur 1,5 jour.',
      ),
    ).toEqual([
      'Pour Solvane : « Bloqué. La 2.0.1 n’a rien changé. » [FB-0151]',
      'Le correctif v2.0.1 aide env. 3 comptes sur 1,5 jour.',
    ]);
  });

  it('coupe après une phrase en gras, une question, et à chaque ligne', () => {
    expect(
      sentencesOf(
        '**Solvane menace de partir.** Le Gantt est 1er [FB-0153].\n- Quel Must sortir ? Le journal d’audit.',
      ),
    ).toEqual([
      '**Solvane menace de partir.**',
      'Le Gantt est 1er [FB-0153].',
      '- Quel Must sortir ?',
      'Le journal d’audit.',
    ]);
  });
});

describe('les noms des organisations', () => {
  const orgs = namedOrgs(index);
  const named = (sentence: string) => orgsNamedIn(sentence, orgs).map((o) => o.name);

  it('reconnaît le nom complet, le nom sans « Groupe » ni « Industries », et l’élision', () => {
    expect(named('Solvane et Groupe Ardanel')).toEqual(['Groupe Ardanel', 'Solvane Industries']);
    expect(named('la direction d’Ardanel et la mutuelle Varenne')).toEqual([
      'Groupe Ardanel',
      'Mutuelle Varenne',
    ]);
    expect(named('Navéo et la Ville de Saint-Clarens')).toEqual([
      'Ville de Saint-Clarens',
      'Navéo Logistique',
    ]);
  });

  it('ne prend pour un nom ni un nombre, ni un mois, ni un mot partagé, ni un mot plus long', () => {
    expect(named('Trois comptes en Novembre')).toEqual([]);
    expect(named('Un Studio, un Atelier, un Groupe')).toEqual([]);
    expect(named('Ardanelle et Solvanes')).toEqual([]);
  });
});
