# 19/11/2026 : chantier « Branchements » (phase 3b)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/branchements`, branche `feat/branchements` partie de `main` (eb9112b), le matin du 19/11 (de 4 h 45 à 7 h environ), Mac très chargé (charge moyenne entre 100 et 240). Consignes : [`chantiers/phase-3b-branchements.md`](../chantiers/phase-3b-branchements.md), plus trois demandes de l'orchestrateur en cours de route (CI rouge, horloge unique, débordement à 390 px). Référence technique : [`architecture.md`](../architecture.md) § 16.

## Mission

Faire les branchements que les chantiers 1, 2 et 3 ne pouvaient pas faire eux-mêmes, enregistrer ce qui manquait à la démo (brief du matin, brief d'après le courrier, questions du copilote) et vérifier le parcours de démo complet, étapes 1 à 6, en rejeu. Budget des appels réels : 1 $.

## Ce qui est fait

- **CI rouge de `main`, d'abord.** L'étape 1 de l'e2e cherchait le nom complet du Gantt partout dans la page. Le brief affiché l'abrège (gabarit : 40 signes) ; le nom complet n'est que dans la liste des faits, repliée, et dans le bandeau « Les données ont changé » d'un brief périmé. L'étape ne passait que grâce à ce bandeau, laissé en mémoire par `tests/e2e/brief` après les tests d'Arbitrer ; sur la CI de eb9112b il n'y était pas. L'étape lit désormais les points affichés, les décisions, les mouvements et ouvre une preuve. Le test du copilote (`panel.spec.ts`) testait le détail du besoin sans l'attendre : il l'attend, et mesure sa position après l'animation d'ouverture.
- **Brief du jour.** Collection `briefs` du Store (20 au plus, par empreinte des faits), dans l'état de démo : « Revenir au matin » remet le brief du matin, un redémarrage ne l'oublie plus. `daily_brief` en effort `low` dans `config.ts`, `BRIEF_EFFORT` retiré. Le courrier envoie `{ "trigger": "courrier" }`. `CourrierButton` et `CourrierCard` sur l'accueil.
- **Une seule horloge de démo** (`src/core/demo-clock.ts`), demandée par l'orchestrateur après la revue du jury (§ 3.1) : le jour de la démo dès 8 h, jamais avant la dernière date que l'état garde ce jour-là. Script, serveur, évals et e2e la partagent ; le registre garde l'heure réelle. Détail : architecture § 16.
- **Enregistrement** (`--apres-midi`, sans refaire le matin) : brief du matin gardé dans `data/demo/etat/briefs.json` ; chemin A avec retour à « Équilibré », brief d'après le courrier, quatre questions de départ du copilote sur Priorisation et deux depuis la fiche du Gantt v2 après le courrier. B et C rejouent sans rien enregistrer.
- **E2E** du parcours complet, étapes 1 à 6 (`tests/e2e/demo/parcours.spec.ts`).
- **Petites dettes.** Variable `title` inutilisée retirée (`stories.tsx`). Réponses du jeu factice de B : 19 des 21 supprimées, plus rien ne les lit ; les 2 autres restent, la démo les lit (mêmes requêtes).
- **Accueil à 390 px** (revue § 3.6) : une colonne de grille bornée à l'écran.

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| Cause de la CI rouge | sortie de débogage dans l'étape 1, e2e complet en local | statut « stale » : 9 éléments contiennent le nom complet, le seul visible est le bandeau ; les 8 autres sont dans les faits repliés |
| Correctifs e2e | `pnpm e2e` complet, puis copilote et parcours répétés (`--repeat-each`) | 21/21, puis 12/12 dont l'étape 1 sans bandeau (serveur neuf, le cas de la CI) ; plus tard 21/21 sur trois répétitions |
| Brief dans le Store | 3 tests unitaires (`tests/unit/brief/routes.test.ts`) : redémarrage, « Revenir au matin », numérotation et 20 au plus ; déclencheur « courrier » vérifié dans le test du courrier | verts |
| Effort dans `config.ts` | brief du matin rejoué depuis l'enregistrement de l'éval F, avant et après le déplacement | même empreinte (`0ffcf647…`) |
| Horloge unique | `tests/unit/core/demo-clock.test.ts` (8 h, heure d'été, dernière date de l'état) ; test d'intégration du courrier : matin écrit par l'horloge du script, après-midi par le contexte du serveur, jour réel simulé au 19/11 | vert ; avec l'heure réelle remise au serveur, il échoue deux fois : photo datée du 19/11, puis (date ignorée) fenêtre du brief `FB-0003` (l'éloge du matin) au lieu de l'arrivée `FB-0007` |
| Empreintes du matin | `LLM_MODE=replay pnpm demo:enregistrer --verifier` | 265 appels rejoués, 0 $, 18 s ; les 7 collections identiques à `data/demo/etat`, `briefs` compris ; brief d'après le courrier et six questions rejoués |
| Parcours complet | `pnpm e2e` (appli construite, rejeu) | étapes 1 à 6 vertes : brief du matin « Généré par l'IA », courrier depuis l'accueil, brief réécrit avec « 6 retours depuis la photo » et Ardanel en tête, question du copilote rejouée avec la citation `FB-0160` vérifiée et ouverte à gauche du copilote |
| Écrans | `playwright-cli` muet, appli construite en rejeu sur un état à part (port 4180), 1440 × 900 et 390 × 844 | accueil avant le courrier, carte du courrier, brief réécrit, copilote ancré à 1440 et en feuille à 390 ; aucun défilement horizontal à 390 px avant et après le courrier, gabarit compris ; horloge du serveur à 8 h 48 le 27/11 |
| Débordement à 390 px | classe `grid-cols-1` retirée à la main dans le navigateur, sur l'état d'après le courrier | 504 px de page et 488 px de points sans elle (les mesures de la revue), 390 et 358 px avec |
| Règle du panneau ancré | navigateur, accueil et Priorisation | le détail s'ouvre à gauche du copilote (bord droit 1024 px = bord gauche du copilote), un clic dans le copilote le ferme ; une question de départ cliquée garde « Priorisation · N-027 » ; « Revenir au matin » remet le brief du matin et cache la carte |
| Réponses orphelines de B | ledgers de l'enregistrement, de `--verifier`, des e2e et de l'éval « arbitrer » rejouée (`LLM_MODE=replay`) | 19 des 21 jamais lues ; l'éval rejouée n'en lit aucune (2 de ses 15 items se rejouent, avec des réponses que la démo lit aussi) |

## Essayé puis abandonné (avec la mesure)

- **Une horloge « 8 h + temps écoulé depuis le démarrage »** (la proposition de la revue) : un serveur démarré après le script, ou redémarré après le courrier, repart de 8 h et peut dater une photo avant des analyses déjà enregistrées (défaut raisonné en écrivant le test d'intégration, où le matin et l'après-midi sont deux horloges créées à quelques millisecondes d'écart ; pas observé sur la démo elle-même). Gardé : départ une minute après la dernière date de l'état ce jour-là (8 h 48 sur l'état de démo, mesuré sur le serveur d'écrans).
- **Un paramètre `count` dans `src/server/tools/demo.ts`** pour ne poser que deux questions : retiré quand l'orchestrateur a réservé ces fichiers au chantier du copilote ; le script appelle `askOverApi` lui-même.
- **Mesurer la position du détail dès qu'il est visible** (mon premier correctif du test du copilote) : un échec (1025,11 px contre 1025) pendant l'animation d'ouverture ; mesure répétée jusqu'à la fin de l'animation.
- **Enregistrer le brief d'après le courrier sur les chemins B et C** : deux appels de plus (environ 0,16 $) pour des chemins que la démo ne suit pas. B et C rejouent seulement : leur brief d'après le courrier est le gabarit en rejeu, un appel réel en hybride.

## Écarts aux consignes

- **Brief du matin** : il rejoue la réponse enregistrée par l'éval F du chantier 2 (copiée de `evals/brief/enregistrements/` dans `data/replay/daily_brief/`, même empreinte : même état, mêmes faits, même effort), d'où 0 $ et la marque « rejoué » sur l'accueil du matin.
- **Questions d'après le courrier** : les deux premières questions de départ de la fiche du Gantt v2 (« Pourquoi « Retrouver un Gantt rapide sur les gros plannings » est-il à ce rang ? », « Quels comptes risquent de partir, et pourquoi ? ») plutôt que « Pourquoi est-il premier maintenant ? » tapée : un clic les rejoue à coup sûr, alors qu'une question tapée part de la page sans la fiche (voir les points faibles).
- **Questions de départ de Priorisation** : sur le chemin A seulement.
- **E2E, étape 5** : le courrier part de l'accueil, comme dans la démo ; l'étape 2 vérifie que « Feedbacks » garde son bouton.
- **Horloge** : dans le script, le coût du jour d'un brief enregistré reste calculé sur l'horloge de démo (toujours 0) pour que `--verifier` compare des faits stables ; l'écran, lui, montre le coût du jour réel.
- Rapports réécrits du jour : `evals/rapports/2026-11-19-demo-apres-midi.md` et `…-demo-verification.md` (ceux du chantier 1 restent dans l'historique git).
- Une réponse orpheline du chantier 1 reste (`score_item/4c327327…`, le SSO avant la règle d'effort) : hors du périmètre « jeu factice de B ».
- Incident : pour arrêter mon serveur d'écrans, j'ai lancé une fois `pkill -f "node src/server/main.ts"`, qui aurait aussi arrêté le serveur d'un autre agent lancé de la même façon ; le port 4300 était libre juste après. Les arrêts suivants visent seulement mon processus.

## Coût des appels réels

**0,31 $** (0,3147 $) sur le ledger du worktree, budget 1 $, 14 appels réels, aucun échec : questions de départ du copilote sur Priorisation 0,156 $ (4 questions, 9 appels), brief d'après le courrier 0,092 $, deux questions d'après le courrier 0,067 $ (4 appels). Le brief du matin, les vérifications, les e2e et les écrans : 0 $ (rejoués).

## Ce qu'il faut des autres chantiers

- **Orchestrateur** : fusionner `feat/branchements` ; le correctif du test du copilote déjà fusionné (68ddc5e) est complété par 3cae29f (mesure après l'animation). Décider de la règle du panneau ancré (points faibles).
- **Copilote** (chantier en parallèle) : en réenregistrant, `--apres-midi` repose les quatre questions de départ de Priorisation et les deux de la fiche du Gantt v2 ; aucun fichier du copilote n'est touché ici. L'étape 6 de l'e2e attend la citation `FB-0160` dans la réponse à « … est-il à ce rang ? ».
- **Passe qualité (A6, A7)** : elle réenregistrera le matin ; rien dans l'horloge ne l'empêche (le matin part toujours de 8 h sur un état vide).

## Points faibles

- **Panneau ancré** : une question tapée perd la fiche ouverte (le clic dans la zone de saisie la ferme) ; seule une question de départ cliquée garde la page. Pendant qu'un détail est ouvert, le copilote est masqué aux lecteurs d'écran (`aria-hidden` de la fenêtre modale) tout en restant cliquable. Des détails non modaux quand le copilote est ancré régleraient les deux : non fait, la règle actuelle est celle du chantier 3.
- **Horloge** : les dates de l'état sont fictives (le 27/11, à partir de 8 h 48) ; les tâches longues et le registre restent à l'heure réelle. Un outil qui écrirait dans l'état sans l'horloge de démo réintroduirait le défaut ; le test du courrier et l'étape 5 de l'e2e le verraient.
- **Chemins B et C** : pas de brief d'après le courrier enregistré.
- **Avant le courrier**, sur le chemin A, l'accueil montre le gabarit avec « Les données ont changé » (la fusion et la story ont changé les faits) : voulu par le chantier 2, mais visible pendant la démo.
- `--verifier` compare l'état sans les dates : il n'a pas vu le défaut d'horloge ; c'est le test unitaire et l'e2e qui le gardent désormais.

## Ce qui reste

Les points faibles ci-dessus ; le reste de la revue (lisibilité de la carte du courrier, finitions, erreurs en jargon, copilote borné) est confié à d'autres chantiers.
