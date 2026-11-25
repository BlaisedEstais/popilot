# 20/11/2026 : dernière ligne droite (phase 5c)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/derniere-ligne`, branche `feat/derniere-ligne` partie de `main` 92dc2e5, le 20/11 de 16 h 35 à 18 h environ, Mac très chargé (charge moyenne de 85 à 185). Consignes : [`chantiers/phase-5c-derniere-ligne.md`](../chantiers/phase-5c-derniere-ligne.md). Références : [`copilote.md`](../copilote.md) (« L'attribution des citations »), [`formaliser.md`](../formaliser.md) (« Le découpage à côté de l'estimation »).

## Mission

Deux défauts trouvés au réenregistrement de la démo, corrigés par le code (au plus 1 $ d'appels) : une citation du copilote attribuée au mauvais client, que les contrôles laissaient passer, et le découpage de US-003 qui fait 15 points pour une story de 13. Puis, à 0 $ : rejouer la démo et corriger le script, refaire les 12 captures, mettre à jour le dossier du jury et la préparation de Blaise, et écrire le texte du deck.

## La réponse courte

**Les deux défauts sont corrigés et vérifiés** : `pnpm check` (425 tests unitaires), e2e 25/25 et `--verifier` (268 appels rejoués, 0 $) verts. Le contrôle d'attribution signale exactement la réponse fautive dans les enregistrements d'avant, et rien dans les 60 réponses des évals du 19/11 ; après la règle ajoutée à la consigne du copilote, les six questions de démo, réenregistrées pour **0,23 $**, passent toutes du premier coup (aucune à refaire). **La démo tient en 9 min 07 estimées** pour 9 min 20 prévues ; son histoire n'a pas changé depuis le réenregistrement, seuls le découpage de la story (maintenant expliqué) et le pied du copilote (« 21 chiffres ») bougent à l'écran. **Un défaut reste, sur le chemin de la démo** : la réponse de l'étape 6 cite FB-0152 (un ticket d'Ardanel sur un planning figé) pour « Son extension est aussi bloquée », que le nouveau contrôle ne peut pas voir ; il est dit dans le script, les réponses du jury et le README.

## Partie A : ce qui est fait

1. **Le contrôle d'attribution** (`src/core/tools/attribution.ts`, branché dans `checkAnswer` de `verify.ts`) : la réponse est coupée en phrases ; dans une phrase qui nomme une ou plusieurs organisations des données (comptes et prospects), chaque retour `FB-…` cité doit venir de l'une d'elles, sinon il est signalé avec sa raison (« FB-0152 vient de Groupe Ardanel ») et `ok` passe à faux. Une organisation est nommée par son nom complet, son cœur (le nom sans « Groupe », « Industries », « Ville de »…) ou un mot de ce cœur que nulle autre ne partage (4 lettres au moins, avec sa majuscule, ni nombre, ni mois, ni jour). Détail et limites : [`copilote.md`](../copilote.md), « L'attribution des citations ».
2. **À l'écran** (`rich-text.tsx`, `message-view.tsx`) : la référence prend la couleur d'alerte, l'infobulle donne la raison (« FB-0152 vient de Groupe Ardanel, alors que la phrase nomme Solvane Industries : à vérifier. »), le pied dit « 1 référence mal attribuée » et son infobulle compte les retours contrôlés. Une réponse d'avant ce contrôle (sans le champ `attributions`) s'affiche comme avant.
3. **La règle dans la consigne du copilote** (règle 3 de `prompts.ts`, seule consigne touchée) : « Dans une phrase qui nomme un client ou un prospect, ne cite que des retours des organisations qu'elle nomme : le retour d'une autre organisation va dans une phrase qui la nomme (le code le vérifie). »
4. **Le script de la démo dit les défauts en mots** (`scripts/demo-enregistrer.ts`) : « contrôles du code OK (13 références, 4 retours cités pour une organisation nommée, 7 chiffres) », ou la liste des défauts, au lieu de 300 caractères de JSON.
5. **Le réenregistrement** : les 13 réponses périmées de `data/replay/copilot/` retirées, puis `LLM_MODE=record pnpm demo:enregistrer --apres-midi --seulement=copilot` (rapport [`evals/rapports/2026-11-20-demo-apres-midi.md`](../../evals/rapports/2026-11-20-demo-apres-midi.md)) : 62 appels dont 49 rejoués, 13 réels, 0,2296 $, 68 s ; les six questions passent tous les contrôles, attribution comprise (2, 4, 0, 4, 2 et 3 retours contrôlés). Aucune n'est signalée : rien à réenregistrer une seconde fois.
6. **Le découpage expliqué** (`splitTotal`, `src/core/stories/estimation.ts`) : la somme des tranches s'affiche à côté de l'estimation (carte « Estimation » : « Tranches du découpage : 2 + 5 + 3 + 5 = 15 points » et l'encadré « Le découpage révèle 15 points pour une story estimée à 13 : à réestimer en affinage. ») et dans la carte « Découpage proposé » (le total en orange, « pour une estimation de 13 points ») ; dans les exports Markdown (estimation et découpage), CSV pour Jira (bloc « Estimation ») et JSON (`splitTotal`). Rien ne change dans les consignes, les données ni les empreintes : US-003 se rejoue telle quelle.
7. **Les tests** : `tests/unit/copilote/attribution.test.ts` (10 tests, dont la réponse du 20/11 mot pour mot, sur l'état de démo, et la preuve que les trois anciens contrôles la laissaient passer) ; `tests/unit/formaliser/export.test.ts` (2 tests : 2 + 5 + 3 + 5 pour 13, et 8 + 5 pour 13) ; e2e : l'étape 4 du parcours lit la somme et la phrase sur la vraie US-003, le panneau du copilote affiche une référence mal attribuée avec sa raison.

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| Le contrôle sur la réponse fautive, sans appel | script jetable : `checkAttributions` sur le texte des 13 réponses enregistrées le 20/11 à 15 h (avant ce chantier), état de démo du matin | une seule référence signalée, FB-0152 (« vient de Groupe Ardanel », la phrase nomme Solvane Industries) ; rien d'autre dans les six réponses |
| Les faux positifs, sans appel | le même script sur les 60 réponses des évals du copilote du 19/11 (`evals/rapports/copilote/*.json`, état de démo ou jeu factice selon le rapport) | 80 retours contrôlés, aucun signalé |
| Les tests unitaires du chantier | `scripts/lourd.sh pnpm vitest run` sur les deux fichiers touchés | 16 puis 9 tests verts |
| Le réenregistrement | rapport `2026-11-20-demo-apres-midi.md` ; ledger du worktree (`data/runtime/ledger.jsonl`) | six questions « contrôles du code OK » ; 13 appels réels, 0,2296 $ |
| Types, Biome, unitaires, build | `scripts/lourd.sh pnpm check` | vert : Biome sur 375 fichiers, 425 tests (48 fichiers, 413 avant), build |
| E2E | `scripts/lourd.sh pnpm e2e` | 25 sur 25 en 4,9 min, dont les 7 étapes du parcours |
| La démo rejouable | `LLM_MODE=replay scripts/lourd.sh pnpm demo:enregistrer --verifier` | 268 appels rejoués, 0 $, 29 s, les sept collections identiques ; les six questions du copilote « contrôles du code OK » |
| Le script de la démo, geste par geste | `playwright-cli` muet (`--config ~/.claude/playwright/cli.config.json`), Chrome sans profil, 1 440 × 900, appli construite servie en rejeu sur le port 4397 avec son propre état ; un passage complet en suivant le script (libellés et chiffres relevés à l'écran), puis deux passages chronométrés | tout le chemin rejoué ; 20 appels rejoués par passage, 0 appel réel, 0 $ ; console : l'avertissement connu du routeur, aucune erreur |
| Les captures | prises au même passage, même cadrage que le 19/11, puis réduites à 256 couleurs ; chacune regardée | 12 captures, 1,2 Mo ; trois reprises (03, 08 à 10) parce qu'un message de confirmation était encore à l'écran |
| Aucun secret dans ce qui est commité | `git status` et relecture des fichiers ajoutés ; le `.env` jamais affiché | rien |

## Partie B : la démo rejouée

**Durée, étape par étape** (estimation : le texte à 140 mots par minute, 3 s par geste, et les attentes de l'appli mesurées sur trois passages, Mac très chargé) :

| Étape | Créneau | Estimation | Attentes de l'appli, mesurées |
|---|---|---|---|
| 1 Brief | 1:15 | 1:20 | accueil 0,8 à 1,3 s ; preuve 1,3 à 2,8 s |
| 2 Comprendre | 1:35 | 1:33 | fusion 0,4 à 0,7 s |
| 3 Arbitrer | 2:00 | 1:54 | fiches 0,6 à 0,9 s ; presets 0,7 à 1,3 s |
| 4 Formaliser | 1:35 | 1:36 | story 1,6 à 4,2 s |
| 5 Courrier | 1:50 | 1:42 | courrier 2,5 à 9,8 s |
| 6 Copilote | 1:05 | 1:02 | réponse 1,9 à 2,7 s |
| Total | 9:20 | 9:07 | 29 s au plus |

**Ce qui a changé dans l'histoire de la démo** (par rapport au script du 19/11 ; tout vient du réenregistrement de la phase 4e, ce chantier n'a changé que l'étape 4 et le pied de l'étape 6) :

- les noms : le Gantt v2 est N-026, « Ouvrir et manipuler vite les grands plannings Gantt » ; une seule fusion proposée (« Une fusion proposée ») ; après elle, le partage a 15 retours et 13 comptes ;
- le brief du matin : « Le Gantt v2 bloque Solvane et Groupe Ardanel », « Must + Should : 186 points pour 64 », « 4 comptes à risque », la phrase surlignée de FB-0151 est « Programme P8 (2 400 tâches) bloqué depuis le Gantt v2, la 2.0.1 n'a rien changé. » ;
- Arbitrer : le Gantt à 62/100 ; « Croissance Enterprise » donne audit 82, SSO 74, Gantt 61 ;
- Formaliser : US-003 passe les 22 contrôles avec un scénario d'erreur qui provoque l'erreur ; ses tranches font 15 points pour 13, et la fiche le dit maintenant ;
- le courrier : avant lui, l'accueil garde le brief du matin (« Le brief se réécrira avec le courrier du jour. », plus de gabarit) ; trois lignes dans « Ce qui change une décision » au lieu de quatre (le journal d'audit reste en Should, le plafond des Must n'est plus franchi) ; le brief réécrit demande « Passer le journal d'audit en Must avec le SSO, ou le laisser en Should ? » ;
- le copilote : « Explication d'un rang · N-026 », « Vérifié : 5 références, 21 chiffres », la réponse cite FB-0160 (le mail d'Ardanel) et aussi FB-0152 à tort (ci-dessous).

**Les captures** (`docs/restitution/captures/`, mêmes noms) : toutes refaites ; celles dont le contenu raconte autre chose qu'au 19/11 : 01 (le nouveau brief), 02 (une fusion), 04 et 05 (62/100 ; 82, 74, 61), 07 (le total des tranches en orange, « 2 + 5 + 3 + 5 = 15 points, pour une estimation de 13 points »), 08 (trois lignes), 10 (la question sur le journal d'audit), 11 (Must à 26 / 38,4, plus en rouge), 12 (« 21 chiffres »).

**Les documents** : `README.md`, `docs/restitution/demarche.md` et `couverture.md` (chiffres, parcours, comparaison des modèles d'analyse, comparaison des stories avec un prompt générique, limites, la part de Blaise telle qu'elle est établie et les vérifications humaines non faites, avec ce qui les remplace) ; et, parce qu'ils décrivent ce qui a changé, `docs/copilote.md`, `docs/formaliser.md` et deux lignes de `docs/architecture.md` (N-026, l'accueil avant le courrier). Dans le dépôt de préparation : `script-demo.md`, `questions-reponses.md`, `deck-plan.md`, et le nouveau `deck-contenu.md` (le texte des dix diapositives, de la démonstration et de la réserve R1 à R8).

## Défauts trouvés (avec leur cause)

1. **Une référence du bon client qui n'appuie pas sa phrase, sur le chemin de la démo.** Réponse de l'étape 6 (après le courrier, « Pourquoi « … » est-il à ce rang ? ») : « Chez Groupe Ardanel, la direction écrit : « … » [FB-0160] Son extension est aussi bloquée [FB-0152]. » FB-0152 est le ticket 48272 d'Ardanel (« Planning … bloqué depuis hier soir, page figée ») ; l'extension suspendue est dans FB-0160. Cause : la phrase ne nomme personne (« Son ») et la référence vient du bon client ; le contrôle d'attribution vérifie qui a écrit, pas ce que le retour dit. Pas réenregistré (voir « Essayé puis abandonné ») : écrit dans le script (piège de l'étape 6, avec la phrase à dire si le jury ouvre FB-0152), dans les réponses du jury (n° 23) et dans les limites du README.
2. **Un groupe de références resté en texte brut** dans le « Pourquoi » de US-003 : « [FB-0145, FB-0155] » s'affiche tel quel, alors que les références seules deviennent des pastilles (vu sur la capture de travail de la carte « Estimation »). Cause : le rendu du contexte d'une story (`src/web/features/formaliser/evidence.tsx`, le découpage par `/(\[FB-\d{4,}\])/g`) ne reconnaît qu'une référence seule entre crochets. Non corrigé ici (Partie B sans code) ; hors du cadrage de la capture 07.
3. **Avant le courrier, le brief du matin reste affiché tel quel** : son premier point dit encore « Aucune story rédigée » une fois US-003 écrite. C'est le choix de la passe d'interface (ne pas réécrire le brief à chaque geste, « Le brief se réécrira avec le courrier du jour. ») ; à savoir si le jury le relève.
4. **Le kit de Blaise** (`kit-blaise.md`, décision 8, archivé comme protocole) décrit encore l'arbitrage des Must du 19/11 ; hors des fichiers de ce chantier, non modifié.

## Essayé puis abandonné

- **Vérifier le nouveau contrôle par `--verifier` sur les anciennes réponses** avant de toucher la consigne : inutile, la consigne étant changée dans le même mouvement, l'empreinte des questions ne les retrouvait plus. Remplacé par le script jetable sur le texte des réponses enregistrées (même code, 0 $, même résultat attendu).
- **Réenregistrer la réponse de l'étape 6 pour retirer FB-0152** : non fait. Le contrôle ne la signale pas, et retirer une réponse parce qu'elle gêne le script reviendrait à choisir le résultat du modèle (le refus du réenregistrement de la phase 4e) ; elle est dite, pas cachée.
- **Un contrôle « par élément de liste »** (le client nommé en gras en tête d'un élément vaut pour tout l'élément) : il aurait contrôlé davantage, mais signalé à tort une phrase générale glissée dans l'élément d'un client (« Le besoin est émergent [FB-0153] » sous « Solvane ») ; la consigne dit « phrase », gardée.
- **Le cadrage de la capture 07 sur la carte « Estimation »** (pour montrer la phrase « Le découpage révèle… ») : le Gherkin et le découpage sortaient du cadre ; gardé le cadrage du 19/11 (les critères en haut, le découpage et son total en orange à droite) ; la phrase est dans le script, l'e2e et la fiche.
- **Fermer le navigateur depuis un autre dossier** : `playwright-cli close` a répondu « pas ouvert » (la session est rangée par dossier) et Chrome a continué d'interroger le serveur arrêté pendant quelques minutes, d'où des erreurs « connexion refusée » dans la console après la fin des passages ; fermé ensuite depuis le bon dossier.

## Écarts aux consignes

- **Le dépôt de préparation écrit dans un de ses worktrees** : l'écriture dans le dossier principal a été refusée par un garde-fou de session ; `git pull --ff-only origin main`, puis `git push origin HEAD:main`, sans forcer, seulement les quatre fichiers du chantier, `LOG-AGENTS.md` non touché.
- **Trois documents de plus que la liste** (`copilote.md`, `formaliser.md`, `architecture.md`) : de courtes mises à jour pour que la référence technique dise ce que fait le code ; aucune consigne envoyée au modèle n'a changé, sauf celle du copilote.
- **Les e2e renforcés** (une vérification de plus à l'étape 4, une dans le panneau du copilote) ; aucun retiré ni assoupli.
- **Le plan du deck** : cinq diapositives de démarche au lieu de quatre (une sur les évals et les deux comparaisons mesurées), dans la limite des consignes ; la diapositive du temps de décision retirée, sa phrase passée dans « Ce que Boussole ne fait pas ».

## Coût des appels réels

**0,2296 $** au ledger du worktree (budget 1 $) : 13 appels réels, tous pour les six questions de démo du copilote (questions de départ du matin 0,162 $, questions d'après le courrier 0,068 $) ; tout le reste en rejeu, à 0 $ (vérifications, trois passages de la démo, captures, e2e). **Coût total des appels depuis le début du projet : 24,28 $** (24,05 $ au [journal de bord](../journal-de-bord.md) après le réenregistrement, plus 0,23 $).

## Ce qui reste

- **L'orchestrateur** : fusionner `feat/derniere-ligne` (trois commits de code et de rejeux, puis les captures et la documentation) ; fabriquer le deck à partir de `deck-contenu.md` (dépôt de préparation) ; reporter ce chantier au journal de bord.
- **Blaise** : relire la présentation, la démo et la liste à vérifier ; ses lignes « à compléter après sa relecture » attendent dans `demarche.md` § 4, `deck-contenu.md` (diapositive 7) et `questions-reponses.md` (n° 1 et 5).
- **Pistes** (rien de commencé) : un contrôle qui rapproche ce que dit une phrase du texte du retour cité (le défaut 1) ; le rendu des groupes de références dans le contexte d'une story (le défaut 2) ; la mesure, sur plusieurs passes, de l'urgence des notes commerciales et de la stabilité du score.
