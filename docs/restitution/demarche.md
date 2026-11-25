# Démarche : du sujet à Boussole

*20/11/2026 · à jour après la passe qualité (le modèle de l'analyse, les stories), le réenregistrement de la démo et la dernière ligne droite (chiffres revérifiés sur la branche `feat/derniere-ligne`, partie de `main` 92dc2e5). La part de Blaise est écrite avec ce qui est établi, sans rien de plus ; la ligne de sa relecture reste à compléter après elle.*

## En bref

- **Le chemin.** Une hypothèse sur le métier, une recherche sur le jury, un cahier des charges, un jeu de démo qui cache une histoire, un squelette, les trois blocs construits en parallèle, leur assemblage (brief du jour, courrier du jour, copilote), une revue par un agent qui joue le jury, les chantiers de corrections qu'elle a déclenchés, puis une passe qualité mesurée (le modèle de l'analyse, les stories), le réenregistrement de la démo et une dernière ligne droite. Du premier commit (18/11, 20 h 38) au début de la dernière ligne droite (20/11, 16 h 32) : 182 commits sur `main`, vingt chantiers d'agents.
- **La construction est assistée par IA de bout en bout.** Une session Claude Code (l'« orchestrateur ») a découpé le travail en chantiers et briefé des sous-agents, presque tous dans leur propre dossier de travail (un worktree git), chacun avec ses fichiers, ses contrats, sa définition du « fini » et son budget d'appels au modèle ; l'orchestrateur a lu leurs rapports, vérifié et fusionné. Le code, les données de démo et la documentation ont été écrits par ces agents.
- **Le contrôle repose sur le code plus que sur la relecture** : types stricts, 425 tests unitaires, des évals sur une vérité terrain avec un découpage dev / test, le parcours de démo testé de bout en bout (parmi 25 tests e2e), une CI à chaque push, une revue indépendante, deux comparaisons mesurées (le modèle de l'analyse ; les stories contre un prompt générique) et le script de la démo rejoué en entier par un agent.
- **La part de Blaise** : il a posé le sujet, le but et ses règles (la qualité d'abord, OpenAI seulement en secours, rien vers l'extérieur, des brouillons d'abord) ; il a remis en cause le choix de Haiku pour l'analyse, ce qui a déclenché la comparaison mesurée ; il a validé un budget de 30 $ ; il relit la présentation, la démo et la liste à vérifier. Les vérifications humaines prévues (annotation à l'aveugle, temps de décision chronométré, calibrage du juge) ne sont pas faites ; ce qui les remplace est dit au § 4, avec ses limites.

## 1. Comprendre le problème

### Les hypothèses de départ

Écrites le 18/11 au soir, avant toute recherche ([`journal-de-bord.md`](../journal-de-bord.md), « cadrage ») :

1. Le PO ne manque pas d'informations : il en a trop, dispersées sur plusieurs canaux.
2. Sa vraie difficulté est de décider vite et de pouvoir défendre ses arbitrages devant les parties prenantes (« pourquoi ça avant ça ? »).
3. Le backlog bouge tous les jours : la priorisation doit être continue, pas un exercice trimestriel.
4. La rédaction des stories prend du temps mais elle est normée (INVEST, Gherkin) : un bon terrain pour un modèle, à condition de l'ancrer dans les verbatims et dans les estimations passées de l'équipe.

D'où le parti pris : un copilote qui propose et justifie, jamais qui décide ; du calcul déterministe partout où c'est possible ; une démo racontée sur des données fictives mais réalistes, avec une histoire cachée que l'outil doit trouver seul.

### Ce que la recherche a changé

Un sous-agent a lu en quinze minutes une soixantaine de sources : le site et le média de Thiga, l'annonce du poste, les outils du marché, les sources primaires des méthodes, la documentation d'Anthropic, l'OWASP, l'AI Act ([`recherche/`](../recherche/), [`journal/2026-11-18-recherche.md`](../journal/2026-11-18-recherche.md)). Quatre constats ont changé la lecture du sujet ([`recherche/thiga.md`](../recherche/thiga.md)) :

- le jury construit lui-même des agents pour PM (Thiga a livré chez Club Med des agents qui rédigent des user stories) : il saura où un agent déçoit ;
- son premier critère est le goût produit : il faut montrer ce qu'on a refusé de faire, pas seulement ce qu'on a fait ;
- ses convictions publiées sur l'IA recoupent nos principes (l'humain qui valide, l'explication, le déterministe pour ce qui se calcule, les évals, le coût suivi, l'injection filtrée, pas de chatbot par réflexe) ;
- le vrai risque est de paraître générique. À « pourquoi pas un GPT personnalisé ? », la réponse tient en trois mots : preuve, calcul, diff.

Le cahier des charges a été corrigé en conséquence, après relecture des sources primaires par l'orchestrateur ([`journal-de-bord.md`](../journal-de-bord.md), « recherche ») : l'effort de RICE se compte en personnes-mois chez Intercom (Boussole convertit les points en semaines d'équipe) ; la règle de DSDM est « Must ≤ 60 % de l'effort » avec une marge d'environ 20 % en Could, pas « Must + Should ≤ 80 % » ; les mots-clés Gherkin sont ceux, officiels, de Cucumber en français ; l'API directe d'Anthropic n'a pas de zone d'inférence européenne (d'où une section « Traitement des données ») ; la matrice impact / effort monte en Should parce qu'elle est dans la boîte à outils de Thiga ; la limite des évals est assumée et réduite par un découpage dev / test et une ré-annotation à l'aveugle.

### Un monde de démo qui cache une histoire

Aucun jeu de données n'étant fourni, un sous-agent a construit Jalon ([`data/demo/README.md`](../../data/demo/README.md), qui contient la solution) : 53 comptes, 5 prospects, 29 items de backlog dont 7 stories de référence déjà estimées, 159 retours sur dix semaines et 6 arrivées en direct. Huit histoires y sont cachées, que Boussole doit faire ressortir sans qu'on les lui souffle : la régression du Gantt v2, le SSO et le journal d'audit qui bloquent des signatures, un même besoin de partage dit de quinze façons, le client qui crie le plus fort (six messages, un compte de 840 €), un compte à risque, une demande diffuse de mode hors-ligne, du bruit avec deux tentatives d'injection, et des éloges à ne pas transformer en demandes. Les exemples donnés au modèle dans les consignes d'analyse et de regroupement viennent exprès d'un autre domaine (une appli d'agenda), pour ne pas souffler ces histoires ([`journal/2026-11-18-comprendre.md`](../journal/2026-11-18-comprendre.md)).

## 2. Les décisions produit, et ce qui a été refusé

### Ce qui a été décidé, et pourquoi

| Décision | Pourquoi | Où ça se voit |
|---|---|---|
| Un brief du jour comme page d'accueil | Le PO n'a plus à tout lire : trois à cinq points avec preuves et ce qu'il y a à décider. Un gabarit sans IA prend le relais si le modèle échoue. | Accueil ; [`journal/2026-11-19-brief.md`](../journal/2026-11-19-brief.md) |
| Regrouper en besoins, pas en fonctionnalités | Les clients demandent des solutions (« un export PDF ») ; le besoin derrière (« partager l'avancement avec ses clients ») réunit quinze formulations. Une story peut alors dépasser l'item étroit du backlog. | Besoins ; la story du partage client ([`journal/2026-11-18-formaliser.md`](../journal/2026-11-18-formaliser.md)) |
| Compter des comptes, pas des messages | Le client qui crie ne doit pas emporter la priorisation : l'urgence se compte par organisation, et un retour qui contient une consigne cachée ne compte jamais dans l'urgence. | [`src/core/scoring/facts.ts`](../../src/core/scoring/facts.ts) ; assertion A3 |
| Trois méthodes côte à côte | RICE, MoSCoW et le score pondéré éclairent des angles différents ; leur divergence est une information, écrite par des règles. | Priorisation, onglet « Comparaison » et fiche d'un item |
| La capacité du cycle et le test de DSDM | Un Must sans lequel le cycle n'a pas de sens, sans contournement : le code refuse un Must qui a un contournement et alerte quand les Must dépassent 60 % de l'effort. | Onglet « MoSCoW et capacité » ; [`score-item.ts`](../../src/ai/pipelines/arbitrer/score-item.ts) |
| La provenance de chaque entrée | Chaque valeur dit si elle est calculée, proposée par l'IA ou corrigée par le PO (avec une note obligatoire) : l'humain valide, et cela se voit. | Fiche d'un item |
| Une fiche en deux niveaux | La revue jugeait la fiche d'un item trop longue pour un PO pressé (une dizaine de sections) : le verdict tient en trois lignes, le reste est replié, à un clic. | Fiche d'un item ; [`journal/2026-11-19-interface.md`](../journal/2026-11-19-interface.md) |
| Le courrier dit d'abord ce qui change une décision | La revue a vu « même rang » cinq fois dans la carte du courrier : un jury aurait conclu que rien n'avait bougé. Le code garde des changements ce qui change une décision (un plafond, un départ, une vente bloquée, un besoin nouveau), avec sa cause et sa preuve ; le reste est replié. | Carte du courrier, « Ce qui a bougé » ; [captures 08 et 11](captures/) |
| Un arbitrage, pas un candidat | Proposer « repasser le SSO en Should » dépendait des poids du moment, sans le dire. Quand les Must dépassent leur plafond, le brief pose la question et le code montre ce que chaque Must coûte. Dans la démo réenregistrée, le plafond n'est plus franchi : le brief demande s'il faut passer le journal d'audit en Must, avec ce qu'il débloque et ce qu'il coûte au cycle. | Brief d'après le courrier ([capture 10](captures/10-brief-apres-courrier.png)) ; onglet « MoSCoW et capacité » |
| Le plus petit modèle qui suffit, choisi par la mesure | Blaise a demandé si Haiku suffisait pour lire un retour. Haiku, Sonnet et Opus ont été comparés, avec une règle de décision écrite avant la mesure : Opus ne lit pas mieux au-delà du bruit, pour 23 fois le prix ; Haiku est gardé, et le seul cas qu'Opus corrige (A7) est une décision de coût laissée visible. | [`journal/2026-11-20-qualite-comprendre.md`](../journal/2026-11-20-qualite-comprendre.md) § 5 et § 6 |
| Un défaut trouvé devient un contrôle du code | Le scénario d'erreur de la story du Gantt v2 cachait l'échec dans un « Mais si » : 22e contrôle (`scenario-meaning`). Une réponse du copilote citait un ticket d'Ardanel pour Solvane : contrôle d'attribution. Les tranches d'une story faisaient 15 points pour 13 : la somme s'affiche à côté de l'estimation, avec une phrase. | [`journal/2026-11-20-qualite-stories.md`](../journal/2026-11-20-qualite-stories.md) ; [`journal/2026-11-20-derniere-ligne.md`](../journal/2026-11-20-derniere-ligne.md) |
| Le copilote en second | La décision se prend sur un classement qu'on peut inspecter ; la conversation sert à interroger (le cas TheFork cité par la recherche). Aucun outil n'écrit : les actions sont des cartes à valider. | Panneau du copilote ; [`copilote.md`](../copilote.md) |
| Rejeu et hybride | Une démo identique, rapide et sans réseau sur le chemin prévu ; les questions imprévues partent quand même au modèle. | En-tête, Réglages ; [`architecture.md`](../architecture.md) § 14 |
| Masquer avant d'envoyer, ne rien envoyer dehors | Sans canal sortant, le trio dangereux « données privées, contenu non fiable, communication externe » est cassé par construction. | [`cahier-des-charges.md`](../cahier-des-charges.md) § 6 bis |

### Ce qui a été refusé ou reporté

| Refusé ou reporté | Pourquoi |
|---|---|
| Connexions réelles (Gmail, Zendesk, Jira), comptes et droits, base de données serveur | Hors de ce que demande un prototype ; classés Won't dès le cahier des charges (§ 4). L'interface `Store` permet de passer à SQLite. |
| Fusionner des besoins sans le PO | La relecture de l'IA propose des fusions ; elle ne les applique jamais. |
| Laisser le modèle calculer un chiffre | Tout chiffre écrit par l'IA doit figurer dans ce qu'elle a reçu ; une somme qu'elle aurait calculée elle-même est refusée (testé). |
| Un chatbot comme interface principale | Choix du cahier (copilote en Should) ; le classement et son diff restent au centre. |
| Réécrire le brief à chaque geste du PO | Un appel au modèle par clic. Le brief se réécrit avec le courrier du jour ; en attendant, un bandeau calme le dit. |
| Relancer le modèle jusqu'à retrouver l'histoire prévue | Après le réenregistrement, le journal d'audit ne devenait plus un Must ; un nouveau tirage du score aurait pu le remettre. Refusé : ce serait choisir le résultat du modèle pour coller au script. La démo a été réécrite sur le résultat obtenu. |
| Kano, un lien public déployé, la vision sur des captures | Classés Could, non faits. Un déploiement demande en plus un plafond de dépense et le feu vert de Blaise. |
| Une photo du classement après le courrier | Elle deviendrait la référence et viderait « Ce qui a bougé » : le diff se lit contre la photo d'avant ([`journal/2026-11-19-integration.md`](../journal/2026-11-19-integration.md)). |

### Essayé puis abandonné, avec la mesure

| Essai | Mesure | Décision |
|---|---|---|
| Claude Sonnet 5.5 pour regrouper les retours en besoins | Sur la moitié « test », il éclate le partage client en trois besoins et le Gantt v2 en deux, pour un coût divisé par deux | Opus 5.5 gardé pour le regroupement |
| Claude Opus 5.5 pour lire les retours | Sur 79 retours jamais vus : type 87 % contre 82 % pour Haiku (p = 0,22), urgence 73 % pour les deux, 23 fois le prix par analyse | Haiku 5.5 gardé (règle écrite avant la mesure) |
| Claude Sonnet 5.5 pour lire les retours | Sur 40 retours difficiles : meilleur que Haiku sur rien, moins précis sur les ventes bloquées et les zones, 12 fois le prix | Écarté |
| Haiku en effort de raisonnement moyen | Rien de gagné au-delà du bruit (un signal perdu), un tiers de coût et 40 % de durée en plus | Effort bas |
| Rendre bloquant le contrôle du sens des scénarios | Un faux positif de sa liste de mots ferait échouer toute la chaîne après 0,40 $ dépensés | Il va à la relecture et à la révision, et s'affiche en rouge |
| Les six arrivées du direct une par une | Six regroupements d'environ 20 s : plus de deux minutes | Un seul passage : 79 s en appels réels, quelques secondes rejoué |
| Une citation fausse fait échouer toute l'analyse | — | Une relance, puis seule la citation est écartée : 0 citation écartée sur 144 demandes dans l'enregistrement du 20/11 |
| Une recherche de citation strictement exacte | Un modèle qui écrit des guillemets droits ne retrouve pas les guillemets français | Comparaison qui pardonne la typographie ; la citation gardée reste la sous-chaîne exacte |
| La première règle « en baisse » | Elle classait en baisse le SSO et la vue Charge, deux sujets qui bloquent des ventes ou un renouvellement | « Plus rien depuis 21 jours après au moins 4 retours en 6 semaines » : seul le mini-pic Android est en baisse |
| Le brief en effort de raisonnement moyen | L'effort bas réussit les mêmes attendus pour 22 % de moins, en 12 s au lieu de 20 | Effort bas |
| Trois premiers appels de score en parallèle | Chacun écrit le cache des consignes : environ 0,08 $ de trop | Le premier appel part seul, les suivants lisent le cache |
| Un brouillon de story écrit par l'IA qui remplace l'estimation de l'équipe | La confiance du SSO tombait de 100 % à 80 % alors que la story reprenait les 13 points de l'équipe | Ordre : le PO, une story relue, l'équipe, un brouillon, le modèle |
| Une horloge de démo « 8 h plus le temps écoulé depuis le démarrage » | Un serveur redémarré après le courrier repartirait de 8 h et pourrait dater une photo avant des analyses déjà enregistrées (raisonné en écrivant le test, pas observé) | Départ une minute après la dernière date de l'état ce jour-là |
| Compter dans la tuile « Ce qui a bougé » tous les mouvements sauf l'effet d'échelle | 19 mouvements ramenés à 9, dont trois items seulement décalés par le nouveau besoin | Compter les items dont les entrées ont changé |

Sources : les journaux des chantiers ([`journal/`](../journal/)), section « Essayé puis abandonné » de chacun.

## 3. La méthode de construction assistée par IA

### Une orchestration par phases

| Phase | Quand (commits) | Chantiers |
|---|---|---|
| 0 Cadrage | 18/11, 20 h 38 | L'orchestrateur écrit le cahier des charges et les règles des agents (`AGENTS.md`). |
| 1 Fondations | 18/11, 20 h 40 → 22 h 30 | En parallèle : recherche, données de démo, squelette technique. |
| 2 Les trois blocs | 18/11, 22 h 31 → 19/11, 1 h 47 | En parallèle : Comprendre, Arbitrer, Formaliser ([consignes](../chantiers/phase-2-blocs.md)). |
| 3 Assemblage | 19/11, 1 h 57 → 4 h 43 | En parallèle : intégration et démo rejouable, brief du jour, copilote et serveur MCP ([consignes](../chantiers/phase-3-assemblage.md)). |
| Revue et 3b | 19/11, 4 h 45 → 6 h 06 | En parallèle : un agent joue le jury, sans toucher au code ([consignes](../chantiers/revue-jury.md), [rapport](../revues/2026-11-19-jury.md)) ; les branchements finaux ([consignes](../chantiers/phase-3b-branchements.md)). |
| 4a et 5a | 19/11, 5 h 26 → 6 h 19 | En parallèle : le copilote borné ([consignes](../chantiers/phase-4a-copilote-borne.md)) ; le premier jet de ce dossier ([consignes](../chantiers/phase-5a-dossier-jury.md)). |
| 4b et 5b | 19/11, 6 h 16 → 8 h 43 | La passe d'interface ([consignes](../chantiers/phase-4b-interface.md)), puis le script de la démo joué et les captures ([consignes](../chantiers/phase-5b-docs-a-jour.md)). |
| 4c | 19/11, 8 h 43 → 20/11, 14 h 22 | Les six défauts trouvés en jouant la démo, corrigés chacun avec un test ([consignes](../chantiers/phase-4c-finitions.md)) ; interrompu par un redémarrage, repris et fusionné le 20/11. |
| 4d-1 et 4d-2 | 20/11, 14 h 22 → 15 h 36 | En parallèle, avec l'accord de Blaise pour 30 $ d'appels en tout : le modèle et la consigne de l'analyse ([consignes](../chantiers/phase-4d-qualite-comprendre.md)) ; la qualité des stories et la comparaison avec un prompt générique ([consignes](../chantiers/phase-4d-qualite-stories.md)). |
| 4e | 20/11, 15 h 37 → 16 h 31 | Toute la démo réenregistrée une seule fois avec ces choix ([consignes](../chantiers/phase-4e-reenregistrement.md)). |
| 5c | 20/11, depuis 16 h 32 | Le contrôle d'attribution du copilote, le découpage expliqué, le script rejoué, les captures, ce dossier et le texte du deck ([consignes](../chantiers/phase-5c-derniere-ligne.md)). |

L'orchestrateur garde la vue d'ensemble : il découpe, écrit les consignes, lance les sous-agents, lit leurs rapports et leurs journaux, fusionne dans `main`, relance la vérification complète et tient le journal de bord. Trois chantiers au plus tournent en même temps, chacun fini avant d'en ouvrir un autre ([`cahier-des-charges.md`](../cahier-des-charges.md) § 10).

### Des consignes écrites, une propriété des fichiers

Chaque chantier reçoit un fichier de consignes ([`chantiers/`](../chantiers/)) : pourquoi, quoi lire d'abord, les fichiers qui sont à lui, les contrats avec les autres blocs, ce qu'il ne doit pas faire, son budget d'appels, la définition du « fini » et la forme de son rapport. Les fichiers partagés (`src/server/app.ts`, `evals/run.ts`…) ne se touchent que par des ajouts d'une ou deux lignes ; aux fusions, presque tous les conflits ont été des ajouts au même endroit, et les deux côtés ont été gardés ; ceux sur des rapports écrits par le script de la démo ont été réglés en relançant le script. Deux fusions ont ensuite cassé la vérification, réparée avant de continuer : le code du bloc B ne connaissait pas les champs ajoutés par A (erreurs de types), et un test du courrier supposait qu'il n'y avait pas de brief ([`journal-de-bord.md`](../journal-de-bord.md)). Pour que les blocs B et C n'attendent pas A, ils ont travaillé sur des jeux factices tirés des vrais fichiers, jamais présentés comme l'état de démo.

### Les garde-fous de la méthode

- **Les mêmes règles pour tous les agents** ([`AGENTS.md`](../../AGENTS.md)) : une branche et un dossier par chantier, la documentation officielle relue avant d'utiliser une bibliothèque, des versions publiées depuis au moins 14 jours (imposé par pnpm), les secrets jamais affichés, rien vers l'extérieur sans le feu vert de Blaise.
- **Un Mac de deux cœurs partagé** : toute commande lourde passe par un verrou (`scripts/lourd.sh`), une seule à la fois entre agents, et entre projets depuis le 20/11.
- **Un journal par chantier**, qui dit aussi ce qui a été essayé puis abandonné, avec la mesure.
- **Le ledger fait foi pour les coûts** : chaque chantier a un budget d'appels, lu dans son propre journal des coûts.
- **Des mesures décidées avant d'être lues** : la comparaison des modèles d'analyse a sa règle de décision écrite avant le résultat, et la comparaison des stories son protocole commité avant le premier appel.
- **Un regard extérieur** : la revue « jury » a trouvé un vrai bug que ni les tests ni les évals n'avaient vu (deux horloges : le brief d'après le courrier comptait 60 retours au lieu de 6), corrigé le jour même avec un test. La relecture d'un enregistrement a trouvé une citation attribuée au mauvais client, devenue un contrôle.
- **La démo jouée avant d'être montrée** : un agent a suivi le script de la démo geste par geste, en rejeu, et l'a corrigé partout où l'appli différait, puis a pris les captures du parcours ([`captures/`](captures/)) ; refait le 20/11 après le réenregistrement.

### Coûts réels et durées

| Chantier | Agent | Durée | Appels au modèle (ledger) | Budget |
|---|---|---|---|---|
| Cadrage | orchestrateur, Claude Opus 5.5 | — | 0 $ | — |
| Recherche | Claude Sonnet 5.5 | 15 min | 0 $ | — |
| Données de démo | Claude Opus 5.5 (et Sonnet pour la seconde annotation) | 75 min | 0 $ | — |
| Squelette technique | Claude Opus 5.5 | 100 min | moins d'un centime (un appel Haiku) | — |
| A Comprendre | Claude Opus 5.5 | 3 h | 2,34 $ | 3 $ |
| B Arbitrer | Claude Opus 5.5 | 3 h 15 | 1,06 $ | 3 $ |
| C Formaliser | Claude Opus 5.5 | 4 h | 2,95 $ | 3 $ |
| 1 Intégration et démo | Claude Opus 5.5 | 2 h 20 | 3,73 $ | 6 $ |
| 2 Brief du jour | Claude Opus 5.5 | 2 h 20 | 1,12 $ | 2 $ |
| 3 Copilote et MCP | Claude Opus 5.5 | 2 h 40 | 1,94 $ | 2,50 $ |
| Revue « jury » | Claude Opus 5.5 | 36 min | 0,26 $ | 0,30 $ |
| 3b Branchements finaux | Claude Opus 5.5 | 1 h 20 | 0,31 $ | 1 $ |
| 5a Dossier du jury, premier jet | Claude Opus 5.5 | 45 min | 0 $ | 0 $ |
| 4a Copilote borné | Claude Opus 5.5 | 50 min | 0,90 $ | 0,80 $ |
| Réenregistrement des questions du copilote | orchestrateur | — | 0,23 $ | — |
| 4b Passe d'interface | Claude Opus 5.5 | 1 h 10 | 0,10 $ | 0,30 $ |
| 5b Documents à jour | Claude Opus 5.5 | 1 h 05 | 0 $ | 0 $ |
| 4c Finitions | Claude Opus 5.5 | environ 2 h | 0 $ | 0 $ |
| 4d-1 Le modèle de l'analyse | Claude Opus 5.5 | environ 1 h 40 | 2,58 $ | 4 $ |
| 4d-2 La qualité des stories | Claude Opus 5.5 | l'après-midi du 20/11 (durée non notée) | 2,42 $ | 3 $ |
| 4e Réenregistrement de la démo | Claude Opus 5.5 | environ 1 h 10 | 4,12 $ | 6 $ |
| 5c Dernière ligne droite | Claude Opus 5.5 | environ 1 h 30 | 0,23 $ | 1 $ |
| **Total au 20/11** | | | **24,28 $** | |

Sources : [`journal-de-bord.md`](../journal-de-bord.md) (14,93 $ au 19/11, 24,05 $ après le réenregistrement), les journaux des chantiers du 20/11 et [celui de la dernière ligne droite](../journal/2026-11-20-derniere-ligne.md) (0,23 $). Un seul budget a été dépassé, celui du copilote borné, de 0,10 $ (mesurer « avant » les questions libres a coûté 0,36 $). Les 30 $ validés par Blaise pour la passe qualité et le réenregistrement n'ont pas été atteints. Ce tableau compte les appels au modèle faits par Boussole (mises au point, évals, enregistrements de la démo), pas les jetons des agents qui ont écrit le code : trois chantiers les ont notés (recherche environ 360 000, données environ 440 000, squelette environ 710 000), les autres non.

## 4. Qui a fait quoi : l'IA, Blaise, le contrôle par le code

Le sujet demande « ce que vous avez délégué aux assistants IA et ce que vous avez vérifié vous-même ». Les 182 commits de `main` au 20/11 (92dc2e5) portent le nom de Blaise, qui est l'identité git du poste, et 180 portent aussi la mention « Co-Authored-By: Claude » : ils ont été faits par les agents, et l'auteur git ne prouve rien. Ce tableau dit ce que le dépôt établit, rien de plus.

| Étape | Ce que l'IA a fait | Ce que Blaise a fait, décidé ou vérifié | Contrôle par le code, ou par un autre agent |
|---|---|---|---|
| Sujet et lancement | — | A reçu le sujet (mail de Thiga du 18/11, 17 h 09) et lancé le projet le soir même ; en a fixé le but. | — |
| Cadrage | L'orchestrateur a écrit le cahier des charges, les règles des agents et le découpage en phases. | A posé les règles : la qualité d'abord (Opus 5.5 par défaut pour la synthèse), OpenAI seulement en secours sur une erreur 402, rien vers l'extérieur sans son feu vert, des brouillons d'abord. | — |
| Recherche | Un sous-agent : cinq notes sourcées, une soixantaine de sources. | — | Affirmations étiquetées fait, déduction ou opinion ; sources primaires relues par l'orchestrateur ; écarts corrigés dans le cahier (§ 1). |
| Données de démo et vérité terrain | Un sous-agent a écrit les 165 retours et leurs annotations ; un second les a annotés à l'aveugle (48 éléments). | L'annotation à l'aveugle d'une vingtaine de retours par Blaise, prévue, n'est pas faite. | Un vérificateur (`data/demo/verifier.mjs`) qui a trouvé les 9 erreurs glissées exprès ; l'accord entre les deux agents publié (83 % sur le type après correction). Limite : deux annotateurs qui sont des modèles, et un jeu écrit par nous. |
| Code (environ 40 600 lignes de TypeScript, 227 fichiers) | Des sous-agents Opus 5.5, un par chantier ; l'orchestrateur fusionne. | — | TypeScript strict, Biome (frontières entre modules), 425 tests unitaires, 25 tests e2e, CI à chaque push ; chaque défaut trouvé devient un test ou un contrôle. |
| Choix des modèles | Comparés par les évals : le regroupement, le brief, le copilote, puis l'analyse (Haiku, Sonnet, Opus). | A remis en cause le choix de Haiku pour l'analyse, ce qui a déclenché la comparaison mesurée ; Haiku a été gardé sur la mesure. | Règle de décision écrite avant de lire le résultat ; une seule mesure sur la moitié « test ». |
| Évals | Écrites et lancées par les agents, rapports datés ; la comparaison des stories avec un prompt générique. | Le calibrage du juge des stories sur une vingtaine de ses avis, prévu, n'est pas fait. | Découpage dev / test ; deux juges (Sonnet 5.5, Opus 5.5) à l'aveugle, dans les deux ordres. Limite : des modèles de la même famille que le rédacteur, non calibrés sur des avis humains. |
| Budget | Chaque chantier lit son budget dans son journal des coûts. | A validé un budget de 30 $ d'appels pour la passe qualité et le réenregistrement (24,28 $ dépensés en tout au 20/11). | Le ledger. |
| Valeur pour un PO | — | Le temps de décision chronométré (retours bruts contre Boussole), prévu, n'est pas mesuré ; aucun PO n'a essayé Boussole. | — |
| Démo | Le chemin enregistré, le script d'enregistrement, les e2e du parcours ; le script de la démo rejoué en entier par un agent, en rejeu, et les captures. | Relit la présentation, la démo et la liste à vérifier. [À compléter après sa relecture : ce qu'il a relu et changé.] | `pnpm demo:enregistrer --verifier` : 268 appels rejoués, 0 $, état identique ; l'e2e du parcours complet. |
| Choix produit discutables | Proposés par les agents : poids de l'urgence, seuils de la confiance, ARR compté dans chaque besoin. | Gardés par défaut (le 20/11, Blaise a demandé que les agents fassent tout ce qui peut l'être sans lui, avec des choix par défaut). | Écrits, testés et réglables. |

**Ce qui remplace les vérifications humaines, et ce que cela vaut.** Au lieu de l'annotation de Blaise, une seconde annotation à l'aveugle par un autre agent ; au lieu du calibrage du juge sur ses avis, deux juges de modèles différents, à l'aveugle, chaque paire jugée dans les deux ordres ; au lieu du chronométrage, rien : le temps gagné n'est pas mesuré. Ces substituts réduisent le biais d'un seul annotateur ou d'un seul juge, pas celui d'un jeu et d'annotateurs qui sont tous des modèles de la même famille que celui qui rédige.

## 5. Les évals, et ce qu'elles ne prouvent pas

| Éval | Résultat | Ce qu'il faut savoir |
|---|---|---|
| Comprendre, sur les 159 retours puis les 6 du direct | Type juste à 83 % (tolérant), urgence à un cran 99,4 %, pureté des besoins 96,7 %, couverture 93,3 %, 7 assertions sur 8 ([rapport](../../evals/rapports/2026-11-20-comprendre-reenregistrement-rejeu.md)) | La mesure la plus honnête est celle de la moitié « test », jamais vue pendant la mise au point : type 82,3 %, urgence exacte 73,4 % pour l'analyse (mesurée une fois, le 20/11) ; pureté 89,1 % et couverture 93,2 % pour le regroupement (une passe, le 18/11). |
| Le modèle de l'analyse | Opus contre Haiku sur 79 retours jamais vus : type 87 % contre 82 % (p = 0,22), urgence 73 % pour les deux, 23 fois le prix ; Sonnet meilleur sur rien ([journal](../journal/2026-11-20-qualite-comprendre.md)) | Aucune mesure ne passe le seuil écrit d'avance (p < 0,10) : Haiku gardé. Seul Opus évite A7. |
| Arbitrer | 15 propositions sur 15 valides du premier coup sur le jeu factice ; 9 assertions sur 9 sur l'état réel de la démo ([rapport](../../evals/rapports/2026-11-20-demo.md)) | Une seule passe : le score d'un item varie d'un tirage à l'autre (le journal d'audit est resté en Should le 20/11, il était devenu Must le 19/11). |
| Brief du jour | 12 briefs, 48 points attendus sur 48, aucun chiffre hors des faits ([journal](../journal/2026-11-19-brief.md)) | Le contrôle garantit qu'un chiffre existe, pas qu'il est cité pour la bonne chose (« à découper avant lundi » est passé). |
| Copilote | 10 questions sur 10 sur cinq mesures ; de 0,005 à 0,121 $ (0,036 $ en médiane) et de 2,5 à 11,6 s par question ([rapport](../../evals/rapports/2026-11-19-copilote-borne.md)) ; le contrôle d'attribution rejoué sur 60 réponses d'évals (80 retours contrôlés, aucun signalé) et sur les 6 réponses de démo d'avant (une signalée, la vraie erreur) | Une passe par configuration, sur des questions écrites par nous. Les contrôles ne jugent pas le sens : une référence du bon client peut appuyer une phrase qu'elle ne dit pas (§ « Limites » du README). |
| Formaliser | Contrôles du code à 100 % (22 contrôles) ; contre un prompt générique, sur 4 besoins jamais vus : Boussole gagne 4 fois sur 4 pour le juge Sonnet (p = 0,125), 3 sur 4 pour le juge Opus ([rapport](../../evals/rapports/2026-11-20-formaliser-comparaison.md)) | Voir ci-dessous. |

**Les limites communes.** Les données et la vérité terrain sont les nôtres : les évals prouvent que Boussole retrouve ce que nous avons caché et ne régresse pas, pas qu'il marche sur de vrais retours. Chaque configuration n'a été mesurée qu'une fois, et d'une passe à l'autre du même modèle avec la même consigne, l'urgence exacte bouge de 4 à 8 points ([journal Comprendre](../journal/2026-11-20-qualite-comprendre.md) § 1). Les annotations du masquage ont été écrites par le chantier qui a écrit les règles.

**La comparaison des stories avec un prompt générique.** Protocole commité avant le premier appel ; même modèle (Opus 5.5) des deux côtés, même matière brute ; 4 besoins de la moitié « test » choisis par une règle vérifiée par un test ; deux juges à l'aveugle (ils ne voient ni « Boussole » ni « généré par IA »), chaque paire dans les deux ordres, une story ne gagnant que si les deux ordres la désignent. Boussole gagne l'estimation partout, parce qu'il compare aux stories de l'équipe ; le générique gagne la vue Charge pour le juge Opus (douze scénarios datés et chiffrés contre quatre). L'avantage de Boussole n'est pas dans la prose, que le même modèle écrit aussi bien des deux côtés, mais dans ce que la chaîne ajoute : l'équipe, la taille, le découpage, des faits vérifiés. Limites : 4 items (fixé par le budget de 3 $), des juges de la même famille que le rédacteur, non calibrés sur des avis humains, une grille qui reprend des règles de Boussole (testabilité, estimation), une réponse générique plus longue, et ce n'est pas un GPT chargé du backlog ; Boussole coûte quatre fois plus par story (0,36 $ contre 0,09 $) et prend deux fois plus de temps ([`journal/2026-11-20-qualite-stories.md`](../journal/2026-11-20-qualite-stories.md)). Elle remplace l'éval du 18/11 (deux items, 44 % contre 50 %, juge reconnu défaillant).

**Les défauts connus, laissés visibles** ([`journal/2026-11-20-reenregistrement.md`](../journal/2026-11-20-reenregistrement.md), « Défauts trouvés ») :

- **A7** : un éloge du Kanban qui ajoute « reste à fiabiliser le mobile » est rattaché au mode hors-ligne. Seul Opus le corrige, pour environ 1,4 $ de plus par passe d'analyse : une décision de coût.
- **L'urgence des notes commerciales** : trois notes que la vérité terrain dit « haute » sont lues « moyenne » ; avec elles, le journal d'audit reste en Should après le courrier, et la démo le montre tel quel.
- **A6 est corrigé** depuis le 20/11 : une demande posée comme une question d'usage n'en donnait pas ; la consigne `analyse-v3` la fait sortir, et le partage passe bien de 13 à 14 comptes avec le courrier.

## 6. La suite

**Avant la restitution :**

- la relecture de Blaise : la présentation, la démo et la liste à vérifier, puis ce document complété de ce qu'il a relu ;
- le deck, fabriqué à partir de son texte (hors de ce dépôt) et des captures du parcours ([`captures/`](captures/)).

**Avec trois mois et un client réel**, dans l'ordre : un pilote avec un PO pendant deux semaines, sur un échantillon réel sous contrat de traitement des données, avec des mesures fixées d'avance (le temps de décision d'abord, puis la part des propositions acceptées ou corrigées, la confiance déclarée) ; deux connecteurs (le support et la messagerie) ; des évals continues sur ces données réelles, avec plusieurs passes par configuration ; un pré-filtre par similarité pour passer à des milliers de retours ; la décision sur A7 et la mesure de l'urgence des notes commerciales sur plusieurs passes avant d'y toucher.
