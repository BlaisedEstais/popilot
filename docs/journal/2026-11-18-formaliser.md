# 18-19/11/2026 : chantier « Bloc C : Formaliser »

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/formaliser`, branche `feat/formaliser`, le soir du 18/11 et la nuit du 19/11 (environ 4 h, Mac très chargé : charge moyenne entre 400 et 950). Référence technique : [`../formaliser.md`](../formaliser.md).

## Mission

Le bloc qui transforme un item priorisé en user story prête pour l'affinage : « En tant que… je veux… afin de… », critères en Gherkin français, règles et cas limites, estimation par comparaison aux stories de l'équipe, découpage si trop grosse, INVEST lettre par lettre, Definition of Ready, exports (Markdown, `.feature`, CSV Jira, JSON), écran de relecture et d'édition. Le jury (Thiga) a déjà livré chez Club Med des agents qui rédigent des stories : celle de Boussole devait être nettement meilleure qu'un prompt générique, et facile à relire et modifier pour un PO.

## Ce qui est fait

- **Domaine pur** (`src/core/story.ts`, `src/core/stories/`) : schéma `UserStory` (avec sa trace : appels et coûts, remarques de la relecture et ce que la révision en a fait, nombres connus des sources) ; Gherkin français dans les deux sens (`GHERKIN_KEYWORDS` = la liste officielle de Cucumber, lue dans `gherkin-languages.json` le 18/11 ; rendu avec l'élision « qu' », étiquettes `@cas-limite`, commentaire `# Preuves :`, relecture du texte du PO avec la ligne et la raison de chaque erreur) ; 21 contrôles déterministes ; INVEST (S et T par le code) ; Definition of Ready ; sélection des verbatims clés (un par compte d'abord, affaires en jeu d'abord) ; chiffres du besoin calculés ; exports ; effort pour B (`storyEffortForItem`) ; modifications du PO section par section.
- **Chaîne** (`src/ai/pipelines/formaliser/`) : `write_story` → contrôles → `critique_story` → révision (au plus une, dans la conversation du brouillon, effort bas) → contrôles ; réécriture d'une section avec consigne du PO. Schémas propres à chaque item (énumérations des personas, verbatims, stories de référence) : le modèle nomme des identifiants, le code recopie citations exactes, points des ancres et mots-clés Gherkin.
- **API** (`/api/stories…`) : liste et items à formaliser, rédaction en tâche de fond suivie étape par étape, modification avec la version de départ (409 sinon), réécriture d'une section, découpage en esquisses.
- **Écran « Stories »** : liste ; choix de l'item (besoins sans item de backlog, puis items du backlog, les mieux étayés d'abord, recherche) ; progression de la rédaction (étapes, ce que chacune a trouvé, coût, durée) ; story section par section (« Modifier », « Réécrire » avec consigne), contexte avec références `[FB-…]` cliquables et verbatims, Gherkin avec les valeurs proposées par le modèle surlignées « à valider », éditeur Gherkin vérifié à la frappe ; estimation et ses ancres, votre estimation (provenance PO) ; découpage SPIDR et « Créer les stories découpées » ; INVEST avec la source de chaque lettre ; Definition of Ready ; contrôles ; relecture IA (remarques et suites, coût de chaque appel) ; exports en un clic. Mention « contenu généré par IA » partout (AI Act, article 50), y compris dans chaque export.
- **Jeu factice** (`tests/fixtures/formaliser/`) : 39 retours réels de `data/demo/` (Gantt v2, SSO, partage client), textes copiés tels quels (un test le vérifie paragraphe par paragraphe), citations choisies à la main, annotations de la vérité terrain ; un script le charge dans un état à part pour travailler l'écran.
- **Éval** (`evals/formaliser/`) : contrôles du brouillon et de la version finale, juge d'un autre modèle (Sonnet 5.5, à l'aveugle, grille binaire de 9 critères), et la même grille sur la story d'un prompt générique (même modèle, mêmes verbatims collés).
- **Tests** : 62 tests unitaires du bloc (dont la chaîne avec de faux modèles et l'API), 2 e2e.

## Vérifié, et comment

| Quoi | Comment | Mesure |
|---|---|---|
| Limites des sorties structurées | doc officielle lue le 18/11 (16 paramètres en union, 24 facultatifs, `minItems` 0 ou 1, casse des enums non garantie) ; code installé de `@ai-sdk/anthropic` (contraintes retirées et reportées dans la description) | un seul champ en union (`split`) ; aucun facultatif ; étapes Gherkin en familles (`given`…) plutôt qu'en mots-clés français, pour éviter « Étant Donné Que » |
| Premier appel réel (Gantt v2) | `LLM_MODE=record node evals/formaliser/essai.ts N-901` | 137 s, **0,53 $** ; 5 scénarios, 13 points découpés ; relecture : 7 remarques dont 4 importantes, toutes corrigées ; contrôles du brouillon 19/20, version finale 20/20 |
| Après réglage (trois items) | même script | Gantt v2 : 98 s, 0,45 $ ; SSO : 93 s, 0,38 $ ; partage client : 79 s, 0,35 $ ; version finale 20/20, 20/20, 19/20 |
| Écran | appli construite, état factice, `playwright-cli` muet, captures 1440 px | lisible ; corrigés : liste des items trop étroite dans le panneau, verbatims trop longs (repliés après 4), remarques repliées après 3, noms de modèles en clair |
| Contrats | tests : citations revérifiées, ids inconnus refusés, effort pour B | voir `tests/unit/formaliser/` |
| Vérification complète (19/11, 1 h 27) | `scripts/lourd.sh sh -c 'pnpm check && pnpm exec playwright test'` | vert : types, Biome (141 fichiers), Vitest à un worker 129 tests dont 62 du bloc, build, e2e 7 sur 7 dont 2 du bloc |

## Essayé puis abandonné (avec la mesure)

- **Marquer le contexte de l'item pour le cache** (pour que la révision le relise) : 15 000 jetons écrits deux fois au tarif d'écriture (1,25×), jamais relus, car un autre schéma de sortie invalide le cache d'Anthropic (doc : « changing `output_config.format` invalidates the prompt cache ») → marque retirée.
- **Révision en effort moyen** : 7 476 jetons de sortie, 0,25 $ sur le premier essai → effort bas (la relecture dit quoi changer) : 4 968 jetons, 0,19 $.
- **10 verbatims au plus** : le ticket anglais de la filiale de Solvane, le plantage sous Firefox et le « remettez l'ancien ! » restaient dehors → 15 (environ 600 jetons de plus).
- **Le verbatim le plus récent d'un compte** : pour Ardanel, il retenait « page figée » plutôt que les 2 870 tâches et la page blanche → d'abord une affaire en jeu, puis un chiffre, puis la citation la plus longue.
- **Mots-clés Gherkin écrits par le modèle** : la casse des valeurs d'énumération n'est pas garantie et l'élision (« qu'un ») est fragile → le modèle donne la famille de l'étape, le code écrit le mot-clé officiel.
- **Schéma identique pour tous les items** (identifiants en texte libre, pour réutiliser le cache entre items) : quelques centimes par story, mais le modèle pourrait citer un verbatim qui n'existe pas → énumérations gardées.
- **Dates comptées comme seuils** : « du 01/11 au 30/11 » passait pour deux seuils proposés sans question → dates et identifiants ignorés par le contrôle des chiffres.

## Ce que la relecture a appris sur les prompts

Lu dans les remarques de la relecture des premiers brouillons : un persona composite (« responsable de programme, chef de projet ou conducteur de travaux… ») → « un seul persona, 12 mots au plus » ; des seuils inventés présentés comme des faits → seuil proposé dans le scénario et soumis à l'équipe dans une question (le code le vérifie et l'écran le surligne) ; la somme des tranches qui ne correspond pas aux points ; et surtout, sur le partage client, une story fidèle à l'item du backlog JAL-118 (« Export PDF des tableaux de bord ») alors que la plupart des verbatims demandent de partager l'avancement (lien en lecture seule, planning en PDF) : la règle 1 dit maintenant qu'un item du backlog peut n'être qu'une solution étroite, et en fait alors une tranche du découpage.

## Écarts au cahier des charges

- **Statuts** : `sketch` (esquisse issue d'un découpage) ajouté ; `draft` (brouillon de Boussole), `reviewed` (modifiée par le PO, pas encore validée : posé par la première modification, et lu par le bloc Arbitrer comme une estimation relue), `accepted` (validée par le PO). Une section réécrite par le modèle repasse en `draft`.
- **INVEST** : I, N, V, E sont des jugements du modèle (de la révision quand elle a lieu, sinon de la relecture), affichés comme tels ; seuls S et T sont des règles du code.
- **Le découpage crée des esquisses**, rédigées ensuite une par une (« Rédiger cette story ») : rédiger toutes les tranches d'un coup coûterait environ 0,40 $ chacune.
- **Rédactions en tâche de fond** dans un registre propre au bloc : l'exécuteur générique du bloc Comprendre (`jobs.ts`) n'existait pas encore ; le pipeline n'a qu'un `onStep`, facile à rebrancher.
- **Tâche `eval_formaliser`** ajoutée à `src/ai/config.ts` (juge Sonnet et prompt générique), pour que ces appels se lisent à part dans le ledger.
- **Mise au point sur tout le jeu, pas sur la seule moitié « dev »** (point 5 de la définition du fini) : `evals/split.ts` du bloc Comprendre n'était pas dans ma branche et je ne l'ai pas recopié ; le jeu factice prend les verbatims des deux moitiés (le découpage de A est fait par retour, pas par besoin). Les chiffres de l'éval ci-dessous sont donc ceux de la mise au point, pas une mesure sur des données jamais vues ; la mesure « test » se fera sur d'autres besoins (voir « Ce qui reste »).

## L'éval (19/11, 0 h 26 UTC, `LLM_MODE=record`, items N-901 et JAL-118)

Rapport : [`evals/rapports/2026-11-18-formaliser.md`](../../evals/rapports/2026-11-18-formaliser.md) ; stories et réponses du prompt générique : [`evals/formaliser/exemples/`](../../evals/formaliser/exemples/).

| Mesure | Boussole | Prompt générique (même modèle, mêmes 15 verbatims collés) |
|---|---|---|
| Contrôles automatiques, brouillon | 40/40 (100 %) | (non applicable : texte libre) |
| Contrôles automatiques, version finale | 40/40, 0 erreur | — |
| Relecture | 15 remarques (9 importantes) ; 14 corrigées, 1 maintenue | aucune |
| Juge Sonnet 5.5, critères réussis | **44 %** (8/18) | **50 %** (9/18) |
| Coût | 0,45 $ par story, 98 et 110 s | 0,10 $ par story ; juge 0,03 $ par avis |

**Lecture honnête.** Le chiffre du juge ne dit pas ce que je voulais montrer, et pour deux raisons qui ne se valent pas :

1. **Un défaut de l'éval elle-même** : le juge recevait l'item et les verbatims, mais pas ce que reçoit le rédacteur (chiffres calculés du besoin, backlog, notes de version). Les 2 échecs de fidélité (C2) de Boussole en découlent entièrement, et en partie ses 2 « prête » (C9) : « 299 472 € d'ARR », « 13 comptes clients et 1 prospect », « JAL-124, JAL-147, JAL-150 », « bascule du 17/11/2026 », « moins de 300 tâches » jugés inventés alors qu'ils viennent des faits calculés, du backlog ou des notes de version. Corrigé dans la suite (le juge lit maintenant le contexte complet), **non remesuré** : le budget de 3 $ était atteint (2,95 $). Remesurer coûte environ 1,25 $ pour les deux items (les prompts ont changé depuis : la chaîne est à relancer).
2. **Un juge mal calibré sur deux critères** : il compte « Mais » comme « non standard » (c'est un mot-clé officiel de Cucumber), préfère des scénarios sans valeurs concrètes (le contraire de la spécification par l'exemple) et reproche de comparer la taille d'un chantier de performance à celle de l'intégration Slack (c'est le principe de l'estimation relative). Les critères C5 et C6 sont réécrits en conséquence ; un juge doit être calibré sur des avis humains avant qu'on croie son chiffre (non fait : une vingtaine d'avis de Blaise suffiraient).
3. **De vrais défauts, que le code ne voyait pas** : les tranches du découpage ne totalisent pas l'estimation (5 + 8 + 5 pour 13 sur le partage client, alors que la révision affirme l'avoir corrigé : le code vérifie ce que le modèle affirme), deux termes vagues restés (« le Gantt à jour »), un cas client non couvert (le planning d'un lot). Le premier est désormais un contrôle du code (`split-sum`) et une consigne de la règle 7 : la révision le recevra, et l'écran le montre (ajouts postérieurs à l'éval, non remesurés).
4. **Le prompt générique est bon** : avec Opus 5.5 et les verbatims collés, il produit une story riche et argumentée. Ses défauts sont ceux que la chaîne corrige : un persona composite, des mots vagues (« fluide », « sans latence perceptible »), aucune ancre sur les stories de l'équipe, un découpage de 24 points pour une story de 13, des plans de scénario et des tableaux d'exemples que l'éditeur de Boussole ne lit pas, une réponse en Markdown libre qui ne s'importe pas telle quelle dans Jira et ne se relit pas section par section. L'écart de qualité n'est donc pas dans la prose, il est dans ce qui se vérifie : ancrage sur l'équipe, chiffres tracés, Gherkin lisible par Cucumber, format structuré, trace de la relecture.

**Le partage client (JAL-118)** confirme la règle ajoutée au prompt : la story n'est plus « Exporter un tableau de bord en PDF » mais « Partager l'avancement d'un projet avec des personnes sans compte Jalon », découpée par interfaces (PDF du planning, lien en lecture seule, puis PDF des tableaux de bord, c'est-à-dire JAL-118), avec la recommandation de commencer par le PDF du planning (fin de l'essai Ingéplan le 04/12).

**Changé après l'éval, sans nouvel appel** : le juge lit le contexte complet du rédacteur, C5 et C6 reformulés ; contrôle `split-sum` et consigne de la règle 7 ; l'éditeur Gherkin lit aussi `Contexte:` (ses étapes ouvrent chaque scénario) et passe `Règle:`, comme Cucumber (la réponse générique en contenait : comptés à tort comme des lignes illisibles) ; une rédaction en cours reste visible après un rechargement de la page ; une rédaction n'est dite finie qu'une fois les stories rechargées (sinon la page affichait un instant « Story introuvable » avant la story) ; « Rédiger à nouveau » demande confirmation quand le PO a modifié ou validé la story.

## Coût des appels réels

**2,95 $** en tout pour le bloc (24 appels, ledger du worktree) : mise au point 1,72 $ (4 stories : 0,53 $, puis 0,45, 0,38 et 0,35 $ après réglage) ; éval 1,23 $ (2 stories à 0,45 $, 2 prompts génériques à 0,10 $, 4 avis du juge à 0,03 $). Une story coûte 0,35 à 0,45 $ et 80 à 110 s ; la relecture représente un quart du coût, la révision 40 %.

## Ce qui reste

- **Remesurer l'éval** avec le juge corrigé (environ 1,25 $ pour deux items, 1,85 $ pour les trois), puis calibrer le juge sur une vingtaine d'avis humains.
- La partie « test » de l'éval, sur l'oracle du bloc Comprendre (`evals/oracle.ts`, `evals/split.ts` sur sa branche, non disponibles ici pendant le chantier) : les prompts ont été mis au point sur les trois histoires (Gantt v2, SSO, partage client) avec tous leurs verbatims, les deux moitiés du découpage de A comprises ; une mesure « test » honnête prendra donc d'autres besoins (hors-ligne, vue Charge, notifications…), rédigés à partir de la moitié « test ».
- Les réponses enregistrées pour la démo et les e2e, en phase 3, sur les vrais besoins du bloc Comprendre (les identifiants des feedbacks changent l'empreinte). Les enregistrements de la mise au point ne sont pas commités : leurs prompts ont changé depuis.
- Liens vers les pages du bloc Comprendre alignés sur ses paramètres (`/feedbacks?fb=FB-…`, `/besoins?besoin=N-…`), à vérifier après la fusion ; bouton « Rédiger la story » de la page Priorisation vers `/stories?item=…` (bloc Arbitrer).
- La règle « item du backlog trop étroit » n'a été vérifiée que sur JAL-118.
