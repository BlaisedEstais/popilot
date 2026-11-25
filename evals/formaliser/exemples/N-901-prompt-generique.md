# N-901 : Gantt v2, performances sur les gros plannings (600 à 3 000 tâches)

## Contexte et synthèse des retours

| Symptôme | Volumétrie | Comptes | Retours |
|---|---|---|---|
| Ouverture lente (15 s à plus d'1 min), page blanche puis « Cette page ne répond pas » | 600 → 2 870 tâches | Ardanel, Solvane, Inoxa, Archipel, Berthelot, Vasseur | FB-9001, 9002, 9003, 9004, 9008, 9010, 9012, 9015 |
| Gel du navigateur au glisser-déposer d'une barre | ≥ 800 tâches | Ardanel, Inoxa | FB-9003, FB-9004 |
| **Déplacement de barre non enregistré** : la barre revient à sa place | 1 100 tâches | Thermaé | FB-9006 |
| Plantage « Out of Memory » au dézoom (vue « Trimestres ») | 2 400 tâches | Solvane UK | FB-9005, FB-9008 |
| Plantage complet de Firefox à l'ouverture | 650 tâches | Vasseur | FB-9015 |
| Défilement saccadé | 900 tâches | Archipel | FB-9010 |
| Le correctif 2.0.1 ne change rien | — | Solvane, Inoxa, Archipel | FB-9008, FB-9013, FB-9010 |

**Enjeux business**
- **Groupe Ardanel** : 38 conducteurs de travaux sont revenus à Excel. La directrice des opérations demande un diagnostic, un délai et un éventuel retour arrière (FB-9004).
- **Solvane Industries** : renouvellement le 31/01, conditionné à un correctif daté. Le sujet est escaladé au CTO. Ticket UK 48262 (FB-9011).
- Détracteurs NPS chez Bati-Sud et Rénov'Habitat. Des demandes « remettez l'ancien » circulent.
- Régression par rapport à la v1, qualifiée d'« instantanée ».

---

## User story

> **En tant que** chef de projet, conducteur de travaux ou PMO qui pilote un planning de plusieurs centaines à plusieurs milliers de tâches,
> **je veux** que le Gantt v2 s'ouvre, défile, zoome et permette de déplacer des barres de manière fluide, sans figer ni faire planter mon navigateur,
> **afin de** préparer et animer mes revues de planning (réunions de chantier, comités programme) directement dans l'outil, sans repasser par des exports Excel.

---

## Critères d'acceptation

> ⚠️ Les seuils chiffrés sont des **propositions** à valider avec la Tech et l'équipe Perf (voir questions ouvertes).
> **Poste de référence** : PC portable Windows 10/11, 16 Go de RAM, dernières versions stables de Chrome, Edge et Firefox.
> **Jeux de test de référence** : 600, 1 200, 2 400 et 3 000 tâches, avec dépendances, sur plusieurs années.

```gherkin
# language: fr
Fonctionnalité: Performances du Gantt v2 sur les gros plannings

  Contexte:
    Étant donné un utilisateur connecté sur le poste de référence
    Et un projet de référence contenant 3 000 tâches avec dépendances

  Scénario: Ouverture rapide d'un gros planning
    Quand j'ouvre l'onglet Gantt du projet
    Alors les premières tâches visibles s'affichent en moins de 3 secondes
    Et le Gantt est entièrement interactif en moins de 5 secondes
    Et le navigateur n'affiche aucun message "Cette page ne répond pas"

  Plan du scénario: Ouverture sur chaque navigateur supporté
    Étant donné un projet de <nb> tâches
    Quand j'ouvre l'onglet Gantt sur <navigateur>
    Alors le Gantt s'affiche en moins de <seuil> secondes
    Et l'onglet du navigateur ne plante pas

    Exemples:
      | nb    | navigateur | seuil |
      | 600   | Firefox    | 2     |
      | 1 200 | Edge       | 3     |
      | 2 400 | Chrome     | 3     |
      | 3 000 | Firefox    | 3     |

  Scénario: Défilement fluide
    Étant donné le Gantt ouvert
    Quand je fais défiler verticalement et horizontalement l'ensemble du planning
    Alors le défilement reste fluide, sans saccade perceptible (cible : 60 i/s, minimum 30 i/s)

  Scénario: Glisser-déposer réactif d'une barre
    Étant donné le Gantt ouvert
    Quand je fais glisser la barre d'une tâche
    Alors la barre suit le curseur sans latence perceptible (moins de 100 ms)
    Et le navigateur ne se fige pas

  Scénario: Le déplacement d'une barre est bien enregistré
    Étant donné le Gantt ouvert
    Quand je déplace la barre d'une tâche de 5 jours et que je la relâche
    Alors les nouvelles dates sont enregistrées en moins de 2 secondes
    Et la barre reste à sa nouvelle position
    Et après rechargement de la page, la tâche conserve ses nouvelles dates

  Scénario: Échec d'enregistrement explicite
    Étant donné le Gantt ouvert
    Et une erreur serveur lors de l'enregistrement
    Quand je déplace la barre d'une tâche
    Alors un message m'informe que la modification n'a pas été enregistrée
    Et la barre revient à sa position d'origine

  Scénario: Recalcul des tâches dépendantes
    Étant donné une tâche qui a 200 successeurs en cascade
    Quand je déplace cette tâche
    Alors les successeurs sont recalculés et affichés en moins de 2 secondes
    Et l'interface reste utilisable pendant le recalcul

  Plan du scénario: Changement de zoom sans plantage
    Étant donné le Gantt ouvert
    Quand je passe au zoom "<zoom>"
    Alors la frise s'affiche en moins de 2 secondes
    Et l'onglet ne plante pas avec une erreur "Out of Memory"

    Exemples:
      | zoom       |
      | Jours      |
      | Semaines   |
      | Mois       |
      | Trimestres |
      | Années     |

  Scénario: Mémoire maîtrisée en usage prolongé
    Étant donné le Gantt ouvert
    Quand j'enchaîne 20 changements de zoom, 50 déplacements de barres et un défilement complet
    Alors la mémoire consommée par l'onglet reste sous 1 Go
    Et elle ne croît pas continuellement

  Scénario: Non-régression sur les petits plannings
    Étant donné un projet de 50 tâches
    Quand j'ouvre le Gantt
    Alors il s'affiche en moins de 1 seconde, comme avant la v2
```

---

## Règles de gestion

1. **Rendu virtualisé (piste technique à confirmer)** : seules les lignes et la période visibles sont rendues, avec une marge tampon. L'affichage doit rester exact (dépendances, jalons, chemin critique) pendant le défilement.
2. **Pas de perte silencieuse** : toute modification de date est soit enregistrée et confirmée, soit refusée avec un message explicite. La barre ne doit jamais revenir seule à sa place sans explication (cas FB-9006).
3. **Interface non bloquante** : les calculs lourds (dépendances, chemin critique, agrégats) ne doivent pas geler l'interface au-delà de 100 ms.
4. **Parité fonctionnelle** : aucune fonctionnalité du Gantt v2 n'est retirée pour atteindre les seuils.
5. **Mesure** : les seuils sont vérifiés par des tests de performance automatisés en CI sur les jeux de référence. Une télémétrie en production (temps d'ouverture, longues tâches, plantages) est mise en place pour suivre la correction.

---

## Cas limites

- Planning de plus de 5 000 tâches : le Gantt doit rester dégradé mais utilisable, sans plantage (seuil à définir).
- Zoom « Années » sur un programme pluriannuel avec des milliers de barres visibles en même temps.
- Toutes les tâches dépliées par opposition à une arborescence repliée.
- Dépendances denses ou longues chaînes, y compris les tâches liées entre plusieurs projets si cette fonction existe.
- Glisser-déposer pendant le chargement initial ou pendant un recalcul.
- Deux utilisateurs qui modifient le même planning simultanément.
- Connexion lente ou instable (conducteur de travaux sur chantier) : timeouts et messages d'échec.
- Postes moins puissants (8 Go de RAM) et ordinateur sans accélération matérielle.
- Consultation depuis un mobile (FB-9012) : l'objectif est de ne pas planter, sans viser l'optimisation complète.
- Firefox, qui plante dès 650 tâches : vérifier une cause spécifique à ce navigateur.

---

## Hors périmètre

- **Retour arrière vers le Gantt v1** : c'est une décision produit et technique distincte, à trancher en urgence (voir questions ouvertes).
- Optimisation complète de l'usage du Gantt sur mobile et tablette.
- Performances des exports (PDF, Excel) et des autres vues (liste, Kanban).
- Nouvelles fonctionnalités du Gantt.
- Communication client et plan de gestion de crise, portés par le Support et le CSM en parallèle.

---

## Dépendances

- **Diagnostic technique** du profilage sur les jeux de référence : il doit expliquer pourquoi la 2.0.1 n'a eu aucun effet.
- **Jeux de données anonymisés** proches des plannings réels d'Ardanel, Solvane et Inoxa, si possible avec leur accord.
- **Outillage** : tests de performance en CI et télémétrie front (temps de chargement, plantages, mémoire).
- **API backend** d'enregistrement et de recalcul des dates, en lien avec le bug de non-enregistrement de FB-9006.
- **Support et CSM** : réponse à Ardanel (FB-9004), ticket UK 48262 de Solvane, échéance de renouvellement du 31/01.
- **Accès bêta** proposé à Ardanel et Solvane pour valider le correctif avant sa diffusion générale.

---

## Questions ouvertes

1. **Feature flag ou retour v1** : peut-on réactiver temporairement le Gantt v1 pour les comptes impactés ? C'est la demande explicite d'Ardanel et de Bati-Sud.
2. **Seuils** : les seuils proposés (3 s / 100 ms / 2 s / 1 Go) sont-ils validés par la Tech ? Quel volume maximal supporté s'engage-t-on à tenir (3 000 ? 5 000 ?) ?
3. **Cause du rejet de déplacement** (FB-9006) : s'agit-il d'un timeout serveur, d'un conflit de recalcul ou d'un bug distinct ? Faut-il en faire un ticket séparé à prioriser immédiatement ?
4. **Date engageable** à communiquer à Solvane avant le 31/01, et à Ardanel.
5. **Firefox** : le plantage dès 650 tâches relève-t-il d'une cause commune ou spécifique ?
6. **Contournements d'ici le correctif** : filtres, ouverture repliée par défaut, zoom par défaut limité ?
7. Pourquoi la 2.0.1 n'a-t-elle pas couvert ce cas ? Quel retour d'expérience en tirer pour la recette des volumes ?

---

## Estimation

**13 points**, avec une forte incertitude tant que le diagnostic n'est pas fait.

**Recommandation : découper** cette story dès le résultat du diagnostic, idéalement en 1 à 2 jours, timeboxé :

| Sous-story | Estimation | Priorité |
|---|---|---|
| A. Enregistrement fiable du glisser-déposer, avec message d'erreur (FB-9006) | 3 | P0 : risque de perte de données |
| B. Ouverture et défilement : rendu virtualisé | 8 | P0 |
| C. Zoom dézoomé sans « Out of Memory » | 5 | P0 (Solvane) |
| D. Glisser-déposer et recalcul non bloquants | 5 | P1 |
| E. Tests de performance en CI et télémétrie | 3 | P1, à démarrer en parallèle |

En parallèle, il faut une **décision rapide sur le feature flag ou le retour v1**, pour répondre à Ardanel aujourd'hui et sécuriser le renouvellement Solvane.
