import { refreshStory } from '@popilot/core/stories/assemble.ts';
import {
  branchWordIn,
  posesFailure,
  saysFailureOutcome,
  scenarioMeaningProblems,
} from '@popilot/core/stories/meaning.ts';
import { validateStory } from '@popilot/core/stories/validators.ts';
import type { GherkinScenario, UserStory } from '@popilot/core/story.ts';
import { describe, expect, it } from 'vitest';
import { feedbackTexts, sampleStory, storyData } from './factory.ts';

const data = storyData();
const ctx = {
  personas: data.workspace.personas,
  backlog: data.workspace.backlog,
  feedbackTexts: feedbackTexts(data),
};

/** US-003 of the demo (Gantt v2, 19/11), as the jury review read it (§ 3.5): word for word. */
const US003_ERROR: GherkinScenario = {
  title: 'Déplacement non enregistré sur un gros planning',
  kind: 'error',
  steps: [
    {
      keyword: 'Étant donné que',
      text: 'le planning du chantier contient 1 100 tâches et s’affiche sous Firefox',
    },
    { keyword: 'Quand', text: 'le conducteur fait glisser une barre vers une nouvelle date' },
    {
      keyword: 'Alors',
      text: 'la barre reste à la nouvelle date, qui est toujours présente après rechargement',
    },
    {
      keyword: 'Mais',
      text: 'si le changement n’est pas enregistré, un message l’indique au lieu d’un retour silencieux de la barre',
    },
  ],
  sourceFeedbackIds: ['FB-9004'],
};

/** The same scenario, written to test what it says: the failure provoked, then what one sees. */
const US003_FIXED: GherkinScenario = {
  title: 'Échec de l’enregistrement d’un déplacement',
  kind: 'error',
  steps: [
    { keyword: 'Étant donné que', text: 'le planning du chantier contient 1 100 tâches' },
    { keyword: 'Et', text: 'l’enregistrement des modifications échoue' },
    { keyword: 'Quand', text: 'le conducteur fait glisser une barre vers une nouvelle date' },
    { keyword: 'Alors', text: 'un message indique que le déplacement n’est pas enregistré' },
    { keyword: 'Et', text: 'la barre revient à sa date enregistrée' },
  ],
  sourceFeedbackIds: ['FB-9004'],
};

function withScenario(scenario: GherkinScenario): UserStory {
  const story = sampleStory();
  return { ...story, acceptanceCriteria: [...story.acceptanceCriteria, scenario] };
}

function meaningDetails(story: UserStory): string[] {
  return validateStory(story, ctx).find((c) => c.id === 'scenario-meaning')?.details ?? [];
}

describe('des scénarios qui testent ce qu’ils disent', () => {
  it('refuse le scénario d’erreur de US-003, pour ses trois défauts', () => {
    const story = withScenario(US003_ERROR);
    const details = meaningDetails(story);
    expect(details).toEqual([
      'scénario 3 (« Déplacement non enregistré sur un gros planning »), étape 4 : « si » cache un autre chemin dans le scénario ; écrivez-le comme un scénario à part',
      'scénario 3 (« Déplacement non enregistré sur un gros planning ») : scénario d’erreur dont ni l’Étant donné ni le Quand ne provoquent l’échec (panne, refus, donnée invalide…)',
      'scénario 3 (« Déplacement non enregistré sur un gros planning ») : scénario d’erreur dont l’Alors décrit le chemin heureux ; dites ce que l’utilisateur constate quand ça échoue (message, refus, données conservées…)',
    ]);
    // Une erreur : la story n’est plus « Testable » et la Definition of Ready le dit.
    const check = validateStory(story, ctx).find((c) => c.id === 'scenario-meaning');
    expect(check).toMatchObject({ ok: false, severity: 'error' });
    const refreshed = refreshStory(story, {
      workspace: data.workspace,
      feedbackTexts: feedbackTexts(data),
    }).story;
    expect(refreshed.invest.find((c) => c.criterion === 'testable')).toMatchObject({
      ok: false,
      source: 'code',
    });
    expect(
      refreshed.definitionOfReady.find((r) => r.item === 'Contrôles automatiques réussis')?.ok,
    ).toBe(false);
  });

  it('accepte le même scénario quand l’échec est provoqué puis constaté', () => {
    expect(meaningDetails(withScenario(US003_FIXED))).toEqual([]);
    // L’échec peut aussi être l’action (« Quand l’enregistrement échoue »).
    const inWhen: GherkinScenario = {
      ...US003_FIXED,
      steps: [
        { keyword: "Étant donné qu'", text: 'un conducteur a déplacé une barre' },
        { keyword: 'Quand', text: 'l’enregistrement du déplacement échoue' },
        { keyword: 'Alors', text: 'la barre revient à sa date enregistrée' },
      ],
    };
    expect(meaningDetails(withScenario(inWhen))).toEqual([]);
  });

  it('repère une branche cachée dans n’importe quelle étape, hors citations et concessions', () => {
    expect(branchWordIn('si le changement n’est pas enregistré, un message l’indique')).toBe('si');
    expect(branchWordIn('un message s’affiche si l’enregistrement échoue')).toBe('si');
    expect(branchWordIn('sinon un message s’affiche')).toBe('sinon');
    expect(branchWordIn('en cas d’échec, la barre revient à sa place')).toBe('en cas d’');
    expect(branchWordIn('s’il n’y a pas de réseau, la tâche attend')).toBe('s’il');
    expect(branchWordIn('au cas où le lien a expiré, un message s’affiche')).toBe('au cas où');
    // Pas des branches : une concession, une question indirecte, un message cité, le « SI ».
    expect(branchWordIn('le planning s’ouvre, même si le réseau est lent')).toBeNull();
    expect(branchWordIn('le tableau indique si chaque tâche est en retard')).toBeNull();
    expect(
      branchWordIn('le message « Si le problème persiste, contactez-nous » s’affiche'),
    ).toBeNull();
    expect(branchWordIn('le SI du client bloque les liens externes')).toBeNull();
    expect(branchWordIn('la synchronisation reprend dès le retour du réseau')).toBeNull();
    // Une branche dans un scénario nominal est aussi un défaut.
    const nominal: GherkinScenario = {
      title: 'Partager le planning',
      kind: 'nominal',
      steps: [
        { keyword: 'Étant donné que', text: 'le chef de projet a un planning de 180 tâches' },
        { keyword: 'Quand', text: 'il partage le planning avec son client' },
        { keyword: 'Alors', text: 'le client reçoit un lien en lecture seule' },
        { keyword: 'Et', text: 'sinon un message explique pourquoi' },
      ],
      sourceFeedbackIds: [],
    };
    expect(scenarioMeaningProblems([nominal])).toEqual([
      { scenario: 0, step: 3, kind: 'branch', detail: 'sinon' },
    ]);
  });

  it('lit l’échec et ce qu’on en voit avec leurs mots, négations comprises', () => {
    expect(posesFailure(['le lien de partage a été révoqué'])).toBe(true);
    expect(posesFailure(['l’annuaire de l’entreprise est indisponible'])).toBe(true);
    expect(posesFailure(['une modification ne peut pas être enregistrée'])).toBe(true);
    expect(posesFailure(['le conducteur travaille hors ligne depuis 3 jours'])).toBe(true);
    expect(posesFailure(['le planning contient 650 tâches', 'il ouvre la vue Gantt'])).toBe(false);
    expect(saysFailureOutcome(['aucune donnée du projet n’est affichée'])).toBe(true);
    expect(saysFailureOutcome(['« Ce lien a expiré » s’affiche'])).toBe(true);
    expect(saysFailureOutcome(['la tâche est mise en file d’attente'])).toBe(true);
    expect(saysFailureOutcome(['la barre reste à la nouvelle date'])).toBe(false);
  });

  it('repère un cas limite qui recopie la situation et l’action d’un nominal', () => {
    const story = sampleStory();
    const [nominal] = story.acceptanceCriteria;
    if (!nominal) throw new Error('scénario attendu');
    const copy: GherkinScenario = {
      title: 'Gros planning',
      kind: 'edge',
      steps: [
        ...nominal.steps.slice(0, 2),
        { keyword: 'Alors', text: 'le planning s’affiche en moins de 10 secondes' },
      ],
      sourceFeedbackIds: [],
    };
    expect(
      meaningDetails({ ...story, acceptanceCriteria: [...story.acceptanceCriteria, copy] }),
    ).toEqual([
      'scénario 3 (« Gros planning ») : cas limite qui part de la même situation et de la même action que le scénario 1 ; posez la limite dans l’Étant donné ou le Quand',
    ]);
    // Avec sa limite posée (un autre volume), le cas limite passe.
    const limit: GherkinScenario = {
      ...copy,
      steps: [
        { keyword: 'Étant donné que', text: 'le planning contient 3 000 tâches' },
        ...copy.steps.slice(1),
      ],
    };
    expect(
      meaningDetails({ ...story, acceptanceCriteria: [...story.acceptanceCriteria, limit] }),
    ).toEqual([]);
  });
});
