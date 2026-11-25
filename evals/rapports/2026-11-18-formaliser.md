# Évals du 2026-11-18 : formaliser

> 🤖 **Mémoire des agents.** Rapport écrit par `pnpm eval`.

- Jeu : jeu de démo (data/demo), 165 items annotés.
- Mode des appels : record ; 12 appel(s) au modèle, 1.2285 $.
- Lancé le 2026-11-18T23:26:01.298Z.

## formaliser : échouée

Stories rédigées par la chaîne (rédaction, relecture, révision, contrôles) sur les items « dev » du bloc : contrôles automatiques du brouillon et de la version finale, grille binaire d’un juge d’un autre modèle (Claude Sonnet 5.5, à l’aveugle), et la même grille sur la story d’un prompt générique (même modèle, mêmes verbatims collés, un seul appel).

| Mesure | Valeur |
|---|---|
| items | 2 |
| contrôles réussis (brouillon) | 100 % |
| contrôles réussis (version finale) | 100 % |
| erreurs restantes (version finale) | 0 |
| juge : critères réussis, Boussole | 44 % |
| juge : critères réussis, prompt générique | 50 % |
| coût moyen d’une story | 0.4481 $ |
| coût du juge et du prompt générique | 0.3323 $ |
| durée | 336318 ms |

| Item | Contrôles du brouillon | Contrôles finaux | Remarques de la relecture | Révision | Points | Juge : Boussole | Juge : prompt générique | Coût, durée de la chaîne |
|---|---|---|---|---|---|---|---|---|
| N-901 | 20/20 | 20/20 | 7 (4 importantes) | 7 corrigées, 0 maintenues | 13 (découpée en 3) | 56 % | 33 % (8 scénarios lus, 18 erreurs Gherkin, 0 étapes vagues) | 0.4516 $, 98 s |
| JAL-118 | 20/20 | 20/20 | 8 (5 importantes) | 7 corrigées, 1 maintenues | 13 (découpée en 3) | 33 % | 67 % (10 scénarios lus, 9 erreurs Gherkin, 0 étapes vagues) | 0.4446 $, 110 s |

| Critère | Boussole | Prompt générique |
|---|---|---|
| C1 besoin | 2/2 | 2/2 |
| C2 fidélité | 0/2 | 1/2 |
| C3 couverture | 1/2 | 2/2 |
| C4 testabilité | 1/2 | 0/2 |
| C5 gherkin | 0/2 | 0/2 |
| C6 estimation | 0/2 | 0/2 |
| C7 taille | 2/2 | 1/2 |
| C8 questions | 2/2 | 2/2 |
| C9 prête | 0/2 | 1/2 |

**Ce qui n’a pas passé, selon le juge :**

- N-901, Boussole, C2 (fail) : Le contexte cite « 299 472 € d’ARR », « bascule du 17/11/2026 » et « JAL-124 », qui ne figurent dans aucune source fournie (JAL-124 n'est pas dans les stories livrées).
- N-901, Boussole, C5 (fail) : Plusieurs scénarios cumulent des actions ou ne sont pas déclaratifs (« déplace la barre d’une tâche de 3 jours » puis rechargement ; l’étant donné « quelle qu’en soit la cause » est vague), et « Étant donné que… Et » mêle contexte et conditions.
- N-901, Boussole, C6 (fail) : Les comparaisons sont incohérentes : JAL-127 (Slack, 13 pts) est jugée « similar » sans lien de contenu, JAL-121 (import MS Project) est comparée à un chantier de performance, et 13 points reposent sur une « somme des tranches » plutôt que sur des analogies pertinentes.
- N-901, Boussole, C9 (fail) : Des chiffres inventés (ARR, date de bascule, JAL-124) et des scénarios Gherkin à reprendre ainsi qu'une estimation mal justifiée nécessitent une réécriture avant l'affinage.
- N-901, prompt générique, C2 (fail) : Plusieurs faits sont absents ou déformés par rapport aux sources : « 3 000 tâches » comme volume de référence (max client 2 870, présenté comme jeu de test, acceptable), mais « Bati-Sud et Rénov'Habitat » comme demandeurs de retour v1 : seul Bati-Sud le demande (FB-9007), Rénov'Habitat non ; « Inoxa, Archipel » cités pour 2.0.1 mais aussi « Firefox plante dès 650 tâches » généralisé, et Ardanel cité pour « retour arrière » alors que FB-9004 le demande bien ; « Déplacement non enregistré 1 100 tâches » correct ; erreur notable : FB-9011 cite Ardanel, mais le gel au glisser-déposer « ≥ 800 tâches » est ok ; le tableau classe FB-9012 (Ardanel mobile) sans le dire, et le « 60 i/s » ou les « 14 entreprises » ne sont pas utilisés, mais l'affirmation Rénov'Habitat détracteur NPS est non étayée (aucune note chiffrée fournie).
- N-901, prompt générique, C4 (fail) : Certains critères restent subjectifs ou vagues, par exemple « sans saccade perceptible », « sans latence perceptible » et « l'interface reste utilisable pendant le recalcul », ou « ne croît pas continuellement » sans mesure.
- N-901, prompt générique, C5 (fail) : Les scénarios ont des Alors/Et multiples et des Quand multiples (« j'enchaîne 20 changements de zoom, 50 déplacements de barres et un défilement complet », « je déplace... et que je la relâche »), et les exemples utilisent des valeurs concrètes plutôt que déclaratives ; plusieurs scénarios n'ont pas une seule action.
- N-901, prompt générique, C6 (fail) : L'estimation « 13 points, avec une forte incertitude » n'est comparée à aucune story livrée (JAL-127, JAL-131 ne sont pas citées) et la somme des sous-stories (24) contredit les 13 points.
- N-901, prompt générique, C7 (fail) : Le découpage proposé totalise 24 points (3+8+5+5+3) pour 26 de vélocité, soit presque un sprint entier, et la story de 13 points seule est déjà la moitié du sprint ; le découpage est proposé mais incohérent avec l'estimation.
- N-901, prompt générique, C9 (fail) : Une équipe devrait réécrire les scénarios Gherkin multi-actions, les critères subjectifs et réconcilier l'estimation 13 points avec le découpage à 24 points avant de la discuter.
- JAL-118, Boussole, C2 (fail) : Plusieurs éléments sont absents des sources : « 13 comptes clients et 1 prospect », « 184 848 € d'ARR », « Gantt v2.0.1 », JAL-124, JAL-147, JAL-150 et le seuil de 300 tâches ne figurent pas dans les retours ni dans les stories livrées, et le seuil de 300 n'est pas présenté comme une proposition à valider.
- JAL-118, Boussole, C3 (fail) : Les critères couvrent les 180 tâches en A3, le téléphone, la fin d'essai et la révocation, mais pas le planning d'un lot [FB-9032] ni le dépassement de 300 tâches, renvoyés aux cas limites sans scénario ; la fiabilité des hors-réseau est exclue.
- JAL-118, Boussole, C4 (fail) : Certains critères sont mesurables (« moins de 30 secondes », « aucune barre coupée »), mais « le Gantt à jour » et « un message indique que le lien n'est plus valide » restent vagues, et « 30 secondes » est un seuil inventé, non validé.
- JAL-118, Boussole, C5 (fail) : Le Gantt est en français avec Étant donné que/Quand/Alors, mais les scénarios cumulent plusieurs actions ou résultats, le scénario 3 contient un « Mais » non standard, le scénario 2 est très impératif (A3, 180 tâches, échelle des semaines) et le « Et le projet a un tableau de bord » après « Étant donné que » est acceptable mais le scénario 1 mélange logo, période et pagination.
- JAL-118, Boussole, C6 (fail) : L'estimation de 13 points se réfère à JAL-127, JAL-131 et JAL-115, mais dit « JAL-118, non estimé » et que les tranches totalisent 18 points, donc l'estimation de 13 est incohérente avec le besoin et la comparaison est approximative.
- JAL-118, Boussole, C9 (fail) : La story fusionne trois livrables dans une seule story estimée à 13 points alors que son propre découpage dit qu'elle doit être scindée, avec des chiffres non sourcés : elle demande une réécriture avant affinage.
- JAL-118, prompt générique, C4 (fail) : Plusieurs critères restent subjectifs : « aucun libellé n'est tronqué au point d'être illisible », « un message d'erreur explicite » et « lisible et prêt à imprimer » n'ont ni seuil ni mesure, et « Chaque page affiche… » ne précise pas le contrôle.
- JAL-118, prompt générique, C5 (fail) : Le Gherkin enchaîne plusieurs actions (« Quand je choisis la période… Et que je lance l'export »), place « Étant donné » après « Quand », utilise « Sauf si » qui n'existe pas en Gherkin, et un « Alors » dans le scénario d'échec sans « Quand ».
- JAL-118, prompt générique, C6 (fail) : L'estimation de 8 points se justifie par la complexité de la pagination et du moteur PDF mais ne cite aucune story livrée comme JAL-121 ou JAL-131 (8 points) en comparaison.

**Limites.** Items « dev » : les prompts ont été mis au point sur eux (la partie « test » se mesurera à l’intégration, sur l’oracle du bloc Comprendre). Le juge est un autre modèle que le rédacteur, mais de la même famille (risque d’auto-complaisance), sensible à la longueur et à la structure, et n’a pas été calibré sur des étiquettes humaines. Le prompt générique ne connaît ni les stories de référence de l’équipe ni sa vélocité : son échec sur C6 et C7 est attendu, c’est ce que la chaîne apporte.
