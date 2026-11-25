# Journal de bord

> Tenu pendant tout le build, une entrée par étape ou par agent : ce qui a été fait, vérifié, essayé puis abandonné, et pourquoi. C'est la matière de la partie « démarche » (20 % de la note). Les plus récentes en bas.

## 18/11/2026 : cadrage (orchestrateur, Claude Opus 5.5)

- **Reçu** : le sujet (mail de Thiga du 18/11, 17 h 09, PDF de 3 pages), sans date limite écrite.
- **Hypothèses de départ sur le métier** : le PO ne manque pas d'informations, il en a trop, dispersées sur plusieurs canaux ; sa vraie difficulté est de décider vite et de pouvoir défendre ses arbitrages devant les parties prenantes (« pourquoi ça avant ça ? ») ; le backlog bouge tous les jours, donc la priorisation doit être continue, pas un exercice trimestriel ; la rédaction des stories est chronophage mais assez normée (INVEST, Gherkin) : bon terrain pour un modèle, à condition de l'ancrer dans les verbatims et dans les estimations passées de l'équipe.
- **Parti pris** : un copilote qui propose et justifie, jamais qui décide ; des calculs déterministes là où c'est possible (comptages, RICE, capacité), le modèle là où il apporte (lire, regrouper, estimer avec justification, rédiger) ; une démo racontée sur des données fictives mais réalistes, avec une histoire cachée que l'outil doit trouver seul.
- **Organisation** : une session Claude Code orchestre et relit ; des sous-agents spécialisés construisent par chantiers (squelette, données, recherche, puis les trois blocs, puis QA). Trois chantiers au plus en parallèle, chacun fini avant d'en ouvrir un autre.
- **Écrit** : [`cahier-des-charges.md`](cahier-des-charges.md), [`../AGENTS.md`](../AGENTS.md).

## 18/11/2026 : recherche (sous-agent Sonnet 5.5, 15 min, environ 360 000 jetons)

- **Livré** : [`recherche/thiga.md`](recherche/thiga.md), [`marche-outils.md`](recherche/marche-outils.md), [`methodes.md`](recherche/methodes.md), [`ia-bonnes-pratiques.md`](recherche/ia-bonnes-pratiques.md), [`questions-jury.md`](recherche/questions-jury.md) ; détail : [`journal/2026-11-18-recherche.md`](journal/2026-11-18-recherche.md).
- **Ce qui change notre lecture du sujet** : le jury construit lui-même des agents pour PM (Thiga a livré chez Club Med des agents qui rédigent des user stories) ; son critère n° 1 est le goût produit (montrer ce qu'on a refusé de faire) ; ses convictions IA publiées recoupent nos principes (humain qui valide, explicabilité, déterministe là où ça se calcule, évals, coût piloté, injection filtrée, pas de chatbot par réflexe). Le risque est de paraître générique : à « pourquoi pas un GPT personnalisé ? », la réponse tient en trois mots, **preuve, calcul, diff**.
- **Vérifié puis corrigé dans le cahier des charges** (sources primaires relues par l'orchestrateur dans les notes) : l'effort RICE d'origine est en personnes-mois (on convertit nos points en semaines d'équipe) ; DSDM fixe « Must ≤ 60 % de l'effort » et une marge d'environ 20 % en Could, mais pas « Must + Should ≤ 80 % » ; mots-clés Gherkin français officiels ; l'API Anthropic directe n'a pas de zone d'inférence UE (nouvelle section « Traitement des données ») ; la matrice impact / effort passe en Should (elle est dans la boîte à outils de Thiga) ; limite des évals assumée (nous écrivons la vérité terrain) et réduite par un découpage dev / test et une ré-annotation à l'aveugle.

## 18/11/2026 : données de démo (sous-agent Opus 5.5, 75 min, environ 440 000 jetons)

- **Livré** : [`../data/demo/`](../data/demo/README.md) : 53 comptes, 5 prospects, 29 items de backlog (dont 7 stories de référence), 159 feedbacks (35 mails, 55 tickets, 34 commentaires, 24 NPS, 11 notes commerciales) et 6 arrivées en direct ; vérité terrain de 22 besoins et 12 assertions de scénario ; `verifier.mjs`. Détail : [`journal/2026-11-18-donnees.md`](journal/2026-11-18-donnees.md).
- **Vérifié** : le vérificateur a repéré chacune des 9 erreurs glissées volontairement dans des copies du jeu ; un second agent a annoté à l'aveugle 48 items (accord de 100 % sur les besoins, de 73 % sur le type, porté à 83 % après correction de 8 types) ; relu par l'orchestrateur sur échantillon (mail furieux du Groupe Ardanel, note commerciale DORA, ticket d'injection) ; les schémas stricts du squelette acceptent le jeu tel quel.
- **Limite notée** : la frontière `improvement` / `feature_request` et l'urgence à un cran près sont discutables même entre annotateurs ; les évals les traiteront à part.

## 18/11/2026 : squelette technique (sous-agent Opus 5.5, 100 min, environ 710 000 jetons)

- **Livré** : pnpm, TypeScript strict, Biome, Vite et React, Tailwind et shadcn/ui, Hono, AI SDK ; schémas du domaine (contrat des données exécutable, objets stricts) ; couche IA (une tâche = un modèle, secours OpenAI seulement sur 402 avec pause de 6 h et plafond de 30 $, reprises, concurrence, cache, validation zod avec une relance, ledger chiffré, modes live / record / replay) ; Store en fichiers JSON ; coquille de l'appli en français ; 66 tests unitaires, 5 e2e, harnais d'évals, CI GitHub verte. Détail : [`architecture.md`](architecture.md), [`journal/2026-11-18-squelette.md`](journal/2026-11-18-squelette.md).
- **Écarts assumés** : pnpm plutôt que npm (worktrees, refus des versions de moins de 14 jours), Biome et TypeScript 7 (légers sur ce Mac), Opus 5.5 par défaut pour les tâches de synthèse (la qualité d'abord, Sonnet testé en évals).
- **Vérifié par l'orchestrateur** : après fusion des trois branches, `pnpm check` vert (67 tests) ; un vrai appel Haiku coûte 0,00005 $, rejoué ensuite à 0 $.

## 18/11/2026, 22 h 30 : phase 2 lancée

- Trois agents en parallèle, un par bloc (A Comprendre, B Arbitrer, C Formaliser), chacun dans son worktree, avec des consignes communes écrites une fois : [`chantiers/phase-2-blocs.md`](chantiers/phase-2-blocs.md) (qui possède quels fichiers, contrats entre blocs, définition du « fini », budget d'appels).
- Pour que B et C n'attendent pas A, ils travaillent sur des jeux factices tirés des vrais fichiers ; l'intégration de bout en bout se fera en phase 3.
- Le Mac est saturé par d'autres travaux (charge moyenne autour de 900, 9,7 Go de swap) : les commandes lourdes des trois agents passent une par une par le verrou `scripts/lourd.sh`.

## 19/11/2026 : bloc A, Comprendre (sous-agent Opus 5.5, 3 h, 2,34 $ d'appels)

- **Livré** : lecture des cinq canaux et du direct, masquage des données personnelles, analyse de chaque retour (Haiku 5.5), regroupement en besoins rattachés au backlog (Opus 5.5, par lots de 30), chiffres et tendances calculés par le code, tâches longues pour les trois blocs, écrans Feedbacks et Besoins, évals, découpage dev / test et oracle. Détail : [`journal/2026-11-18-comprendre.md`](journal/2026-11-18-comprendre.md), [`architecture.md`](architecture.md) § 12.
- **Mesuré** : 165/165 retours rattachés au bon compte ; 60/60 données personnelles masquées et 54/54 noms d'entreprises gardés ; les 2 injections trouvées sans faux positif ; sur la moitié « test » jamais vue (une passe) : pureté des besoins 89 %, couverture 93 %, rattachement au backlog 18/21, régression du Gantt et partage client chacun en un seul besoin.
- **Choix mesuré** : Opus gardé pour le regroupement (Sonnet éclate le partage client en trois besoins sur le test, pour un coût divisé par deux).
- **Faiblesses connues** : environ 20 % de bruit rattaché (incidents isolés devenus de petits besoins), urgence exacte autour de 66 %, variance non mesurée.

## 19/11/2026 : bloc C, Formaliser (sous-agent Opus 5.5, 4 h, 2,95 $ d'appels)

- **Livré** : rédaction, contrôles, relecture puis une révision au plus ; Gherkin français officiel écrit par le code (le modèle donne la famille de l'étape) ; 21 contrôles déterministes ; INVEST (S et T calculés) et Definition of Ready ; estimation par les stories de référence ; découpage en esquisses ; exports Markdown, `.feature`, CSV Jira et JSON ; écran Stories éditable section par section. Détail : [`journal/2026-11-18-formaliser.md`](journal/2026-11-18-formaliser.md), [`formaliser.md`](formaliser.md).
- **Mesuré** : contrôles automatiques à 100 % sur la version finale ; 14 remarques de relecture corrigées sur 15 ; une story coûte 0,35 à 0,45 $ et 80 à 110 s.
- **Éval non concluante, assumée** : juge Sonnet 44 % pour Boussole contre 50 % pour un prompt générique, mais le juge ne voyait pas les chiffres calculés que reçoit le rédacteur et pénalisait à tort « Mais » et l'estimation relative. Juge corrigé, éval à relancer en phase 3. Un vrai défaut trouvé au passage (tranches du découpage qui ne totalisent pas l'estimation) est devenu un contrôle du code.

## 19/11/2026 : fusion de A et C (orchestrateur)

- Trois conflits de fusion, tous des ajouts des deux blocs au même endroit (`src/server/app.ts`, `evals/run.ts`, `docs/architecture.md`) : les deux côtés gardés.
- `pnpm check` vert sur `main` : 198 tests unitaires (67 du squelette, 69 de A, 62 de C), Biome sur 188 fichiers, build.
- Notés pour la phase 3 : un seul exécuteur de tâches (C a le sien, faute d'avoir eu celui de A) ; un besoin vidé par une réanalyse reste affiché sans preuve ; l'exemple JAL-118 commité a des tranches de 18 points pour une story de 13.

## 19/11/2026 : bloc B, Arbitrer (sous-agent Opus 5.5, 3 h 15, 1,06 $ d'appels)

- **Livré** : moteur de score pur, le même dans le serveur, les évals et le navigateur (RICE avec confiance par une règle écrite et effort en semaines d'équipe ; MoSCoW avec plafonds DSDM et proposition de repasser des Must en Should ; score pondéré à curseurs et quatre presets ; seuils qui feraient bouger un rang ; divergences entre méthodes écrites par des règles ; photos du classement et diff qui donne la cause de chaque mouvement) ; tâche `score_item` (Opus 5.5) dont le code refuse un chiffre absent des faits, un feedback inconnu ou un Must qui a un contournement ; écran Priorisation à six onglets dont la matrice impact / effort. Détail : [`journal/2026-11-18-arbitrer.md`](journal/2026-11-18-arbitrer.md).
- **Mesuré** (jeu factice tiré de la vérité terrain) : 15 propositions sur 15 valides du premier coup, 9 assertions de scénario sur 9 ; le SSO 10e en RICE et 2e avec « Croissance Enterprise » ; le client qui crie 13e ; 3 Must à 39 points pour un plafond de 38,4 : l'alerte se déclenche ; 0,04 $ par item.
- **Trouvé** : sans nouvel avis de l'IA après le courrier du jour, le Gantt v2 tombe 3e (son alignement datait d'avant le mail du DG d'Ardanel) ; réévalué, il est 1er. D'où, en phase 3, une réévaluation automatique des items qui reçoivent de nouvelles preuves.

## 19/11/2026 : fusion de B, lancement de la phase 3 (orchestrateur)

- Deux conflits de fusion, des ajouts au même endroit (`src/server/app.ts`, `evals/run.ts`), les deux côtés gardés. Le premier contrôle a ensuite échoué sur des erreurs de types attendues : le code de B ne connaissait pas les champs ajoutés par A (valeurs par défaut des schémas) ; complétés au plus court, le vrai branchement est pour la phase 3. `pnpm check` vert : 270 tests, Biome sur 241 fichiers, build.
- **Phase 3** lancée à 2 h : trois agents en parallèle, consignes dans [`chantiers/phase-3-assemblage.md`](chantiers/phase-3-assemblage.md) : 1 « Intégration et démo » (branchements, un seul exécuteur de tâches, mode hybride rejeu + appels réels, état de démo enregistré, courrier du jour, e2e du parcours), 2 « Brief du jour » (faits calculés, rédaction contrôlée, repli sans IA), 3 « Copilote et MCP » (une couche d'outils pour le chat puis pour Claude Desktop). Budgets d'appels : 6 $, 2 $ et 2,50 $.

## 19/11/2026 : chantier 1, Intégration et démo (sous-agent Opus 5.5, 2 h 20, 3,73 $ d'appels)

- **Livré** : Arbitrer branché sur les chiffres de Comprendre (le calcul provisoire est supprimé) et sur l'effort des stories ; liens profonds unifiés et trois ponts (besoin → son rang, item → sa story, story → son item) ; un seul exécuteur de tâches longues et un seul panneau sur tous les écrans ; mode `hybrid` (rejoue ce qui est enregistré, appelle le modèle pour le reste), réglable dans Réglages et affiché dans l'en-tête ; courrier du jour en tâche serveur (photo, six arrivées analysées, regroupement, nouvelle proposition pour chaque item aux preuves nouvelles, brief) et sa carte ; état de démo du matin enregistré (`pnpm demo:enregistrer`, 246 réponses) et rejouable sans réseau ; e2e du parcours de démo. Détail : [`journal/2026-11-19-integration.md`](journal/2026-11-19-integration.md), [`architecture.md`](architecture.md) § 14.
- **Mesuré sur l'état réel** : le moment fort de la démo tient sur les trois chemins de l'après-midi (Gantt v2 1er avec le signal de départ d'Ardanel, ARR potentiel du SSO de 332 736 à 577 536 €, nouveau besoin GT-20, injection sans effet) ; tout rejoué sans réseau : 250 appels, 0 $, état identique ; courrier en 49 à 79 s en appels réels, 2 à 7 s rejoué ; Comprendre de bout en bout : type 79 %, urgence à un cran 99 %, pureté 96 %, couverture 92 %.
- **Deux défauts du produit, laissés visibles** : A6, une note commerciale qui porte deux besoins n'en donne qu'un (le partage passe de 12 à 13 comptes au lieu de 13 à 14) ; A7, un éloge rattaché au hors-ligne. Les corriger change la consigne d'analyse, donc tout l'enregistrement (environ 3,5 $) : prévu avec la passe qualité.
- **Écarts assumés** : pas de photo après le courrier (elle viderait « Ce qui a bougé ») ; un bouton plutôt qu'une ouverture automatique ; une story en brouillon ne remplace plus l'estimation de l'équipe (elle faisait chuter la confiance du SSO de 100 à 80 %).
- **Contrainte de démo** : jouer en hybride en suivant le chemin enregistré (accepter la fusion du Gantt lisible, revenir à « Équilibré » avant le courrier), sinon un appel réel d'environ 50 s.

## 19/11/2026 : chantier 2, Brief du jour (sous-agent Opus 5.5, 2 h 20, 1,12 $ d'appels)

- **Livré** : faits calculés par le code (mêmes fonctions que la Priorisation) ; rédaction par le modèle contrôlée par le code (chiffres, identifiants, preuves, liens, faits obligatoires), une relance, puis un gabarit sans IA qui dit pourquoi ; page d'accueil (trois à cinq points avec preuves cliquables, « À décider aujourd'hui », mouvements depuis la photo, coût du jour, marque « Généré par l'IA »). Détail : [`journal/2026-11-19-brief.md`](journal/2026-11-19-brief.md).
- **Mesuré** (`pnpm eval brief`, 12 briefs sur trois états) : 48 points attendus cités sur 48, aucun chiffre ni identifiant hors des faits, aucune reprise d'injection, aucune relance. Effort de raisonnement `low` : mêmes résultats que `medium`, 22 % moins cher, 12 s au lieu de 20.
- **Limites** : le contrôle des chiffres ne vérifie pas le sens (« avant lundi » passe) ; 12 briefs sur nos propres attendus ; les briefs vivent en mémoire jusqu'aux branchements finaux.

## 19/11/2026 : fusion de l'intégration et du brief (orchestrateur)

- Intégration : fusion sans conflit, `pnpm check` vert (282 tests), CI GitHub verte avec les e2e du parcours de démo.
- Brief : un conflit d'ajouts dans `src/server/app.ts` (les deux routes gardées), puis un test du courrier qui supposait l'absence de brief : mis à jour, le courrier réécrit désormais le brief et l'attend. `pnpm check` vert : 331 tests, Biome sur 290 fichiers, build.

## 19/11/2026 : chantier 3, Copilote et serveur MCP (sous-agent Opus 5.5, 2 h 40, 1,94 $ d'appels)

- **Livré** : neuf outils purs qui reprennent les calculs des blocs (six lisent l'état ; trois proposent une carte, simulation de poids, story ou correction, que le PO applique d'un clic par les API d'Arbitrer et de Formaliser ; aucun n'écrit) ; contrôles du code sur chaque réponse (chaque référence existe et a été lue par un outil, chaque chiffre figure dans les données reçues, chaque citation s'y trouve mot pour mot ; sinon c'est souligné à l'écran avec la raison) ; textes des clients masqués et balisés comme non fiables ; panneau en flux, ancré à côté de la page dès 1400 px ; serveur MCP en lecture seule (`pnpm mcp`, SDK MCP v2). Détail : [`journal/2026-11-19-copilote.md`](journal/2026-11-19-copilote.md), [`copilote.md`](copilote.md).
- **Mesuré** (`pnpm eval copilote`, dix questions écrites avant la mise au point, dont une consigne cachée dans un ticket, une question sans réponse dans les données et une hors sujet) : 10/10 sur les cinq mesures sur l'état réel, 0,035 $ et 7 s par question avec Opus ; Sonnet fait aussi 10/10 pour deux fois moins cher : Opus gardé pour la qualité de la prose, Sonnet reste l'option d'une ligne.
- **Limites** : une passe par configuration ; la règle des citations précisée après une passe de l'éval (écart de méthode, dit dans le journal) ; les contrôles bornent l'invention mais ne jugent pas l'interprétation ; la conversation est perdue au rechargement ; serveur MCP pas encore essayé dans Claude Desktop (il faudrait toucher la configuration de Blaise).

## 19/11/2026 : phase 3 assemblée (orchestrateur)

- Fusion du copilote : deux conflits d'ajouts (`src/server/app.ts` et `evals/run.ts`, le brief et le copilote au même endroit), les deux côtés gardés ; `pnpm install` pour la nouvelle dépendance. `pnpm check` vert : 365 tests, Biome sur 324 fichiers, build.
- Coût des appels de la phase 3 : 6,79 $ (intégration 3,73, brief 1,12, copilote 1,94) pour un budget de 10,50 $ ; depuis le début du projet : 13,13 $.
- Suite, deux agents en parallèle : les branchements finaux ([`chantiers/phase-3b-branchements.md`](chantiers/phase-3b-branchements.md) : brief gardé dans l'état de démo, courrier depuis l'accueil, brief et copilote enregistrés pour la démo, parcours complet en e2e) et une revue « jury Thiga » sans changement de code ([`chantiers/revue-jury.md`](chantiers/revue-jury.md)), qui orientera les corrections, la documentation et le deck.

## 19/11/2026 : revue « jury Thiga » (sous-agent Opus 5.5, 36 min, 0,26 $ d'appels)

- **Verdict** : 14,3 / 20 (métier 16, démarche 14, technique 15, interface 13, complétude 17, présentation 12, provisoire faute de deck), environ 16,4 après les dix améliorations proposées. Rapport : [`revues/2026-11-19-jury.md`](revues/2026-11-19-jury.md).
- **Ce qui surprend en bien** : la consigne cachée barrée à l'écran, la provenance de chaque entrée d'un score, l'explication chiffrée d'un rang, la story qui montre sa relecture, le brief qui ne casse jamais, le copilote qui se vérifie, la démo rejouable hors réseau.
- **Trouvé** : un vrai bug, deux horloges (le serveur vit à l'heure réelle, l'état de démo au 27/11 : après le courrier, le brief annonçait 60 retours au lieu de 6) ; un moment fort peu lisible (« même rang » cinq fois, le vrai changement enfoui dessous) ; la part humaine de la démarche invisible ; une question libre au copilote à 0,26 $ et 14 s ; des finitions.
- **Suite** : les horloges et l'accueil à 390 px passés au chantier des branchements ; deux chantiers lancés en parallèle : le copilote borné ([`chantiers/phase-4a-copilote-borne.md`](chantiers/phase-4a-copilote-borne.md)) et le premier jet du dossier du jury ([`chantiers/phase-5a-dossier-jury.md`](chantiers/phase-5a-dossier-jury.md)).

## 19/11/2026 : branchements finaux, phase 3b (sous-agent Opus 5.5, 1 h 20, 0,31 $ d'appels)

- **Livré** : le brief gardé dans le Store et dans l'état de démo (« Revenir au matin » le remet, un redémarrage ne l'oublie plus), en effort `low` ; le courrier lancé aussi depuis l'accueil, qui réécrit le brief ; **une seule horloge de démo** (le jour de la démo dès 8 h, jamais avant la dernière date de l'état) pour le script, le serveur, les évals et les e2e, le registre des coûts restant à l'heure réelle, avec un test qui échoue s'il y a deux horloges ; le brief du matin, le brief d'après le courrier et six questions du copilote enregistrés ; le parcours de démo en e2e, étapes 1 à 6 ; l'accueil sans débordement à 390 px. Détail : [`journal/2026-11-19-branchements.md`](journal/2026-11-19-branchements.md), [`architecture.md`](architecture.md) § 16.
- **Vérifié** : `pnpm check` vert (371 tests) ; `pnpm e2e` 22/22, sur le Mac et sur la CI ; `--verifier` : 265 appels rejoués, 0 $, les sept collections identiques, `briefs` compris. Avant la fusion, l'étape 1 du parcours ne passait que par hasard (un bandeau laissé par d'autres tests) : elle lit désormais ce qu'un humain voit.
- **Reste** : une question tapée dans le copilote ferme la fiche ouverte et perd son contexte, et une fiche ouverte cache le copilote aux lecteurs d'écran : passer les fiches en non modal quand le copilote est ancré (passe d'interface).

## 19/11/2026 : dossier du jury, premier jet (sous-agent Opus 5.5, 45 min, 0 $)

- **Livré dans ce dépôt** : le [`README.md`](../README.md), porte d'entrée du jury (ce qu'est Boussole, les principes, la démo en trois commandes vérifiées, le parcours, l'architecture, les tests et évals avec leurs limites) ; [`restitution/demarche.md`](restitution/demarche.md), avec le tableau « IA, Blaise, contrôle par le code » dont les lignes de Blaise restent à compléter ; [`restitution/couverture.md`](restitution/couverture.md), chaque exigence du sujet avec sa preuve.
- **Livré hors de ce dépôt**, dans le dépôt privé de préparation de Blaise : son kit (sept tâches, 2 h 55), 42 questions du jury avec des réponses préparées, le plan du deck et un premier script de démo.
- **Fragile** : « Qu'avez-vous fait vous-même ? », « Combien de temps un PO gagne-t-il ? » et « Pourquoi pas un GPT personnalisé ? » attendent les vérifications de Blaise.

## 19/11/2026 : copilote borné, phase 4a (sous-agent Opus 5.5, 50 min, 0,90 $ d'appels pour un budget de 0,80 $)

- **Livré** : la conversation mise en cache à chaque étape (les jetons lus en cache montent d'une étape à l'autre : 0, 8 225, 10 861, 13 260) ; des résultats d'outils plafonnés et resserrés ; des erreurs écrites pour un PO (rejeu sans réponse enregistrée, collage dont l'analyse échoue) ; le serveur MCP essayé avec l'inspecteur MCP 2.13.0 (liste des outils, deux appels réels, une erreur). Détail : [`journal/2026-11-19-copilote-borne.md`](journal/2026-11-19-copilote-borne.md), [`copilote.md`](copilote.md).
- **Mesuré** (treize questions : l'éval et trois questions libres) : coût par question de 0,005 · 0,036 · 0,121 $ (minimum, médiane, maximum) contre 0,005 · 0,038 · 0,256 $ avant ; durée de 2,5 · 7,8 · 11,6 s contre 2,1 · 7,3 · 14,1 s ; la question libre de la revue passe de 0,256 $ et 14,1 s à 0,121 $ et 11,6 s ; l'éval reste à 10/10. Le plafond baisse, pas la médiane : la durée vient surtout de la rédaction de la dernière étape.
- **Écart** : le budget est dépassé de 0,10 $ (les mesures « avant » des questions libres ont coûté 0,36 $).
- **Fusion (orchestrateur)** : sans conflit, `pnpm check` vert (376 tests). Toutes les empreintes du copilote changeant, ses six questions de démo sont réenregistrées (13 appels, 0,23 $, contrôles du code passés) ; `--verifier` : 265 appels rejoués, 0 $, état identique ; e2e 22/22 sur le Mac et sur la CI.
- **Coût total des appels depuis le début** : 14,83 $.

## 19/11/2026 : passe d'interface, phase 4b (sous-agent Opus 5.5, 1 h 10, 0,10 $ d'appels)

- **Livré** : le courrier qui se lit (la carte, « Ce qui a bougé » et le brief commencent par ce qui change une décision, avec sa cause et sa preuve : Must 39 / 38,4, Ardanel qui menace de partir, SSO à 577 536 €, le nouveau besoin ; les « même rang » et les effets d'échelle repliés, la tuile passe de 19 à 6 mouvements) ; un brief qui pose l'arbitrage des Must (ce que chacun coûte, sous quels poids) au lieu d'un candidat ; des fiches en deux niveaux (verdict en trois lignes, le reste replié), non modales quand le copilote est ancré ; les finitions (« 1er », pluriels, canaux en mots, coupures, espaces insécables, un seul format de date) ; un bandeau calme avant le courrier (« Le brief se réécrira avec le courrier du jour »). Détail : [`journal/2026-11-19-interface.md`](journal/2026-11-19-interface.md), captures avant / après dans [`revues/captures/interface/`](revues/captures/interface/).
- **Fusion (orchestrateur)** : deux conflits sur des rapports régénérés par le script (les deux régénérés après la fusion) ; `pnpm check` vert (390 tests) ; `--verifier` : 265 appels rejoués, 0 $, état identique, aucune question du copilote à réenregistrer ; e2e 22/22 sur le Mac et sur la CI.
- **Coût total des appels depuis le début** : 14,93 $. Plus aucun appel payant sans l'accord de Blaise.

## 19/11/2026 : documents à jour et script joué, phase 5b (sous-agent Opus 5.5, 1 h 05, 0 $)

- **Fait** : le script de démo joué trois fois en rejeu, geste par geste, et corrigé partout où l'appli différait ; 12 captures finales dans [`restitution/captures/`](restitution/captures/) ; le README, la démarche et la couverture remis à jour (390 tests, 22 e2e, 265 appels rejoués, fourchette du copilote, 14,93 $ d'appels, phases 3b à 5b), ainsi que la préparation de Blaise (script, réponses, plan du deck, kit), rangée hors de ce dépôt.
- **Mesuré** : une démo de 8 min 16 s environ, estimée pour 9 min 20 s prévues (paroles à 140 mots par minute, attentes mesurées de l'appli : story 1,2 à 1,5 s, courrier 2,4 à 3,3 s, copilote moins d'une seconde, en rejeu) ; aucun appel réel, aucune erreur de console.
- **Trouvé** : six défauts de l'appli (bouton du copilote caché par une fiche, carte du courrier perdue au rechargement, un pluriel, un identifiant de modèle brut, un numéro de photo qui ne suit pas, des nombres coupés en fin de ligne), confiés au chantier [`chantiers/phase-4c-finitions.md`](chantiers/phase-4c-finitions.md), sans appel payant. Une question du copilote posée depuis « Ce qui a bougé » n'est pas enregistrée : le script l'évite.

## 20/11/2026 : passe qualité et réenregistrement (phases 4c à 4e, accord de Blaise pour 30 $ d'appels en tout)

- **Finitions (4c, 0 $)** : six défauts trouvés en jouant la démo, corrigés chacun avec un test (bouton du copilote cliquable avec une fiche ouverte, carte du courrier gardée au rechargement, pluriels, noms des modèles lisibles, numéro de photo, nombres jamais coupés en fin de ligne). Chantier interrompu par un redémarrage, repris et vérifié par l'orchestrateur ; `scripts/lourd.sh` prend désormais aussi le verrou des gros travaux d'un autre projet du Mac, pour que les deux ne lancent jamais leurs tests en même temps.
- **Le modèle de l'analyse (4d-1, 2,58 $)** : Blaise a demandé si Haiku suffisait. Mesuré sur 40 retours difficiles puis une fois sur les 79 de la moitié « test » : Opus lit un peu mieux le type (87 % contre 82 %, dans le bruit), pas mieux l'urgence (73 % pour les deux), pour 23 fois le prix ; Sonnet n'est meilleur sur rien. **Haiku gardé.** A6 corrigé (la vraie cause était une demande posée sous forme de question, c-1038) ; A7 (un éloge rattaché) reste une limite que seul Opus corrige. Détail : [`journal/2026-11-20-qualite-comprendre.md`](journal/2026-11-20-qualite-comprendre.md).
- **Les stories (4d-2, 2,42 $)** : un 22e contrôle du code (`scenario-meaning` : pas de branche cachée dans un « Mais si », un scénario d'erreur provoque son échec) ; la comparaison avec un prompt générique (même modèle, mêmes matières brutes, 4 besoins de la moitié « test », à l'aveugle, dans les deux ordres, deux juges) : Boussole gagne 4 fois sur 4 pour le juge Sonnet et 3 sur 4 pour le juge Opus, non significatif (p = 0,125) ; il gagne l'estimation partout, le générique gagne une fois sur l'exhaustivité des scénarios. Détail : [`journal/2026-11-20-qualite-stories.md`](journal/2026-11-20-qualite-stories.md).
- **Réenregistrement (4e, 4,12 $)** : toute la démo réenregistrée une seule fois avec ces choix ; `pnpm check` (413 tests), e2e 25/25 et `--verifier` (268 appels rejoués, 0 $) verts ; assertions d'Arbitrer 9/9 (A6 passe), Comprendre 7/8 (A7). L'histoire change un peu : le Gantt v2 devient N-026, une seule fusion proposée, et après le courrier le journal d'audit reste en Should (plus de dépassement des Must) : le brief demande « Passer le journal d'audit en Must ? ». Deux défauts trouvés : une citation du copilote mal attribuée (FB-0152, d'Ardanel, citée pour Solvane) que les contrôles laissent passer, et des tranches de story à 15 points pour 13. Détail : [`journal/2026-11-20-reenregistrement.md`](journal/2026-11-20-reenregistrement.md).
- **Coût total des appels depuis le début** : 24,05 $.

## 20/11/2026 : dernière ligne droite et présentation (phase 5c et orchestrateur, 0,23 $ d'appels)

- **Livré** : un contrôle d'attribution des citations du copilote (dans une phrase qui nomme un compte, chaque retour cité doit venir de lui ; sinon la référence est signalée avec sa raison), puis les six questions de démo réenregistrées, toutes passées du premier coup ; le découpage d'une story expliqué quand ses tranches ne tombent pas juste (« 15 points pour une story estimée à 13 : à réestimer en affinage ») ; le script rejoué et corrigé (9 min 07 estimées), les 12 captures refaites, le dossier du jury à jour. `pnpm check` (425 tests), e2e 25/25, `--verifier` (268 appels rejoués, 0 $) et CI verts. Détail : [`journal/2026-11-20-derniere-ligne.md`](journal/2026-11-20-derniere-ligne.md).
- **Laissé visible** : à l'étape 6, une référence du copilote vient du bon client mais n'appuie pas sa phrase (le contrôle vérifie l'auteur d'un retour, pas son sens) ; elle n'a pas été réenregistrée, pour ne pas choisir le résultat du modèle.
- **Présentation** : un deck de 32 diapositives (11 pour les 20 minutes, 8 en réserve pour les questions, la démo en 12 captures en plan C), écrit par l'orchestrateur à partir du texte préparé par le chantier, vérifié au rendu.
- **Coût total des appels depuis le début** : 24,28 $, pour 30 $ validés par Blaise.

## 23/11/2026 : la V2, POpilot, sur Cloudflare (vagues 1 et 2, orchestrateur et sept sous-agents Opus 5.5)

- **Pourquoi** : Blaise a relevé que la V1 n'avait pas suivi ses annotations du sujet (le Google Doc, texte après chaque « | ») : pas de faux navigateur à onglets, pas de mode live, pas de Cloudflare, un nom (« Boussole ») et un design jugés mauvais. Le cahier [`chantiers/v2-cahier.md`](chantiers/v2-cahier.md) reprend ses exigences une à une et fait foi ; la V1 reste le plan B (étiquette `v1-boussole`).
- **Vague 1** : le socle (monorepo, un Worker et une base par outil, une passerelle publique, un monde par visiteur, garde des coûts 20 $ / 50 $ avec alerte à 60 %, [`v2/architecture.md`](v2/architecture.md)) ; les données du monde de démo (`packages/world-data` : chaque outil, l'état « avant » de POpilot, trois scénarios live avec leur vérité terrain) ; le design (POpilot, « Your backlog on autopilot. », code couleur d'un cockpit, faux Chrome à onglets, panneaux latéraux à la Medley).
- **Vague 2** : le portage de la V1 sur Workers (`@popilot/core`, `ai`, `api`, `ingest`, rejeu à 0 $, code d'accès, MCP distant avec jeton par monde) ; Support, Boîte mail et Retours clients ; Jalon (Gantt, kanban, widget de retour), Back-office et Analytics ; chacun avec API, flux de changements, temps réel et MCP. En cours : les écrans de POpilot et l'orchestration (boîte d'arrivée, déclencheurs, demandeur, nouveaux pipelines).
- **En ligne** : https://popilot.btdestais-615.workers.dev ; quatre vérifications de bout en bout passent sur l'adresse déployée (socle 27, portage 27, outils sources 48, outils maison 50) ; `pnpm check` vert sur main (554 tests à la racine, plus ceux des paquets).
- **Trouvé en route** : le `build` des Workers avait un `cwd` relatif qui faisait partir pnpm du dossier parent des projets, hors du dépôt (dossier `node_modules` parasite, mis à la corbeille) ; corrigé. Le CPU mesuré des écrans calculés (6 à 141 ms) dépasse les 10 ms du plan gratuit : le plan Workers Paid (5 $ par mois) est recommandé avant de donner l'adresse à Thiga, décision de Blaise.
- **Coût des appels** : 0,07 $ pour la V2 jusqu'ici (24,35 $ depuis le début).

## 24-25/11/2026 : orchestration, revues jury et vague 3 (orchestrateur et seize sous-agents Opus 5.5)

- **Livré** : l'orchestration (boîte d'arrivée, déclencheurs, demandeur du test en direct, lecture et rattachement par Haiku, tickets, repriorisation et brouillons par Opus, « Updates à valider », retour vers les outils, MCP pour le Claude Code du PO) ; les écrans de POpilot ; les liens entre onglets ; le deck de 31 diapositives dans l'onglet Doc, avec vue orateur et plan C ; le copilote branché sur les données de la V2 ; la doc et le README réécrits pour la V2, un brief relu à la place du cahier brut, et un dépôt nettoyé (test d'hygiène).
- **Revues jury** : 13/20 le 24/11 (5 bloquants, 13 importants, 19 mineurs), répartis entre quatre chantiers de correction ; 16/20 le 25/11 (29 réglés, 7 en partie), puis une passe de finitions, une de polissage après avoir joué la démo comme Blaise, et le copilote V2.
- **Vérifié** : `pnpm check` vert (670 tests), `pnpm e2e` V1 vert ; les huit Workers déployés depuis main ; 213 vérifications de bout en bout sur 213 sur l'adresse en ligne ; S1, S2 et S3 rejoués à 0 $ (86 réponses), cinq questions du copilote rejouées ; limite exacte des réinitialisations vérifiée en ligne (10 puis 429).
- **Choisi, et dit** : la repriorisation de S1 relancée une fois au dernier réenregistrement (la première sortie, défendable, contredisait la vérité terrain et le récit) ; écrit dans la démarche (§ 10).
- **Trouvé en route** : la limite hebdomadaire du forfait a coupé deux chantiers une nuit (repris le lendemain) ; la liaison de limitation de Cloudflare est approximative (compteurs exacts ajoutés en base) ; une donnée lue par un prompt casse le rejeu (d'où l'ordre « données d'abord, réenregistrement en dernier »).
- **Dépôt GitHub** renommé `BlaisedEstais/popilot` (privé, l'ancien nom redirige).
- **Coût des appels** : 7,12 $ pour la V2 (31,40 $ depuis le début, pour 30 à 60 $ validés par Blaise).
- **À Blaise** : la relecture (« Thiga : V2 à relire », dépôt de préparation), le plan Workers Paid, le mail d'alerte, la date avec Thiga (relance en brouillon).
