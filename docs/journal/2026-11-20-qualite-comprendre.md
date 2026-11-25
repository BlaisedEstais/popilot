# 20/11/2026 : qualité de « Comprendre » (phase 4d-1)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/qualite-comprendre`, branche `feat/qualite-comprendre` partie de `main` (fda7009), le 20/11 de 14 h 20 à 16 h environ, Mac chargé (charge moyenne de 45 à 285). Consignes : [`chantiers/phase-4d-qualite-comprendre.md`](../chantiers/phase-4d-qualite-comprendre.md). Référence technique : [`architecture.md`](../architecture.md) § 4 (modèles par tâche) et § 12 (évals de Comprendre).

## Mission

Deux questions. Haiku 5.5 suffit-il pour lire un retour, ou faut-il Sonnet 5.5 ou Opus 5.5 (règle de Blaise : la qualité d'abord ; à qualité égale, dans le bruit de mesure, le moins cher) ? Et corriger à la racine A6 (un message à deux besoins n'en donnerait qu'un) et A7 (un éloge rattaché à un besoin), mis au point sur la moitié « dev », mesurés une seule fois sur la moitié « test ». Budget : 4 $ d'appels réels.

## La réponse courte

**Haiku 5.5 suffit pour lire un retour.** À consigne égale, ni Sonnet 5.5 ni Opus 5.5 ne font mieux au-delà du bruit de mesure, sur 40 retours difficiles du dev puis une fois sur les 79 du test : Opus lit un peu mieux le type (87 % contre 82 % sur le test, p = 0,22), pas mieux l'urgence (73 % pour les deux), découpe davantage les demandes, et coûte 23 fois plus par analyse (0,0086 $ contre 0,00038 $, soit environ 1,4 $ contre 0,06 $ pour les 165 retours de la démo), pour une durée comparable (3,3 s contre 2,3 s). Sonnet n'est meilleur que Haiku sur rien. Le seul écart net avec l'ancienne consigne (les signaux `churn_risk` et `sales_blocker`) venait de la consigne, pas du modèle : la consigne `analyse-v3` le corrige.

**A6** ne venait pas de note-06 (qui donne bien ses deux demandes) mais de c-1038, une demande de fonctionnalité posée comme une question d'usage : corrigé par une règle générale (c-1038 faux dans 2 passes v2 de Haiku sur 3, juste dans les 5 passes v3 ; la règle se retrouve sur le test avec 48200). En passe complète, A6 passe désormais sur les chiffres de la vérité terrain (le partage avec les clients passe de 13 à 14 comptes, fusions acceptées ; 12 → 13 avant). **A7** n'est pas corrigé avec Haiku : nps-0214 reste une demande ; Opus, lui, le laisse sans demande. Assertions de la passe complète : 7 sur 8 (6 sur 8 avant), aucune régression au-delà du bruit. Coût : 2,58 $ sur les 4 $.

## 1. Le bruit de mesure d'abord

Avant de comparer des modèles, il faut savoir de combien une mesure bouge quand on relance la même chose. Trois passes de Haiku 5.5 avec la même consigne (`analyse-v2`) existaient ou ont été faites : celle du 18/11 (`dev-v3`), celle de l'état de démo enregistré le 19/11, et une passe du 20/11. Mesuré, sans appel, avec `evals/comprendre/compare.ts` :

| Haiku 5.5, consigne v2, mêmes éléments | Type (tolérant) | Urgence exacte | Urgence à un cran | Nombre de demandes juste |
|---|---|---|---|---|
| Dev complet (80), 18/11 contre démo | 78,8 % contre 78,8 % | 76,3 % contre 71,3 % | 98,8 % contre 98,8 % | 76,3 % contre 77,5 % |
| Test complet (79), 18/11 contre démo | 79,7 % contre 79,7 % | 65,8 % contre 69,6 % | 100 % contre 98,7 % | 78,5 % contre 83,5 % |
| Échantillon (40), trois passes | 77,5 à 80 % | 72,5 à 80 % | 100 % | 60 à 67,5 % |

Lecture : d'une passe à l'autre du même modèle et de la même consigne, le type bouge d'un ou deux éléments, l'urgence exacte de 4 à 8 points, le nombre de demandes juste de 1 à 8 points. Un écart plus petit que cela entre deux modèles n'est pas une différence. Avec 40 éléments, un écart de 4 éléments dans un seul sens donne encore p = 0,13 au test des signes : seuls les écarts nets et répétés comptent.

## 2. Trois modèles, consigne actuelle (v2), échantillon « difficile » du dev

Échantillon : 40 retours de la moitié dev, choisis par des règles fixes lues sur les annotations seulement (`evals/comprendre/sample.ts`) : les 5 messages à plusieurs besoins, les 6 éloges, l'injection, les 2 urgences critiques, 8 types que l'annotateur dit ambigus, 10 pièges sans besoin (incident isolé, question d'usage, remarque sur le prix), puis 4 signaux business et 4 urgences hautes ; les cinq canaux y sont. Effort bas pour les trois (celui de la tâche), appels un par un (durées comparables, une seule écriture du cache). Rapports : `evals/rapports/2026-11-20-comprendre-echantillon-{haiku,sonnet,opus}-v2.md`.

| Mesure (40 retours) | Haiku 5.5 (3 passes) | Sonnet 5.5 | Opus 5.5 |
|---|---|---|---|
| Type (strict / tolérant) | 75 à 77,5 % / 77,5 à 80 % | 75 % / 77,5 % | 80 % / 82,5 % |
| Urgence exacte / à un cran | 72,5 à 80 % / 100 % | 72,5 % / 100 % | 80 % / 100 % |
| Besoins couverts par une demande (au nombre) | 90 % (27/30) | 93,3 % | 93,3 % |
| … dans les messages à plusieurs besoins | 90,9 à 100 % | 100 % | 100 % |
| Nombre de demandes juste / demandes en trop | 60 à 67,5 % / 27 à 33 % | 67,5 % / 30 % | 57,5 % / 37,8 % |
| Éloges sans demande, citations écartées, injection | 6/6, 0, vue | 6/6, 0, vue | 6/6, 0, vue |
| `churn_risk` précision / rappel | 67 à 80 % / 80 % | 80 % / 80 % | 100 % / 100 % |
| `sales_blocker` précision / rappel | 57 à 67 % / 100 % | 50 % / 100 % | 100 % / 100 % |
| Zones (F1) | 0,82 à 0,85 | 0,73 | 0,74 |
| Coût moyen d'une analyse | 0,00037 $ | 0,0045 $ (×12) | 0,0089 $ (×24) |
| Durée d'une analyse : médiane / 90e centile | 2,2 s / 5,8 s | 3,1 s / 3,7 s | 3,4 s / 4,7 s |

Élément par élément contre la passe Haiku du jour : Opus +2 / −1 sur le type (p = 1), +2 / −2 sur l'urgence exacte, +4 / −0 sur les signaux business (p = 0,13), +2 / −6 sur le nombre de demandes (il découpe davantage : « suivre la résolution », « documenter l'expiration du jeton »…). Sonnet n'est meilleur que Haiku sur rien de mesurable ici, moins bon sur la précision de `sales_blocker` et les zones, pour 12 fois le prix : écarté.

Le seul écart net et répété est celui des signaux business : Haiku fait les mêmes erreurs dans ses trois passes (note-03, une affaire perdue chez un prospect, comptée en `churn_risk` ; note-11, un renouvellement soumis à un correctif, compté en `sales_blocker` ; mail-024, Jalon retiré du catalogue du client sans SSO, sans `churn_risk`). Opus n'en fait aucune. Ce sont des erreurs de définition plus que de compréhension : elles se corrigent par la consigne (ci-dessous).

Une remarque sur le coût : Opus coûte 40 fois Haiku au jeton, mais 24 fois par analyse, parce qu'il écrit moins (318 jetons de sortie en moyenne contre 555 pour Haiku, à effort bas).

## 3. A6 et A7 : ce qui se passe vraiment (diagnostic corrigé)

**A6 : le diagnostic du 19/11 ne tient pas, vérifié par le code.** Le journal d'intégration disait que note-06 (compte rendu de QBR d'Ardanel, moitié test) « n'extrait que le hors-ligne » et qu'Ardanel manquait au partage. Dans l'état de démo enregistré (`data/demo/etat/`, Haiku, consigne v2), note-06 (FB-0087) donne bien deux demandes : `FB-0087:r1` va au besoin « Utiliser l'appli mobile sans réseau » (N-004), `FB-0087:r2` au besoin « Imprimer ou exporter un planning Gantt lisible » (N-009), celui que la relecture propose de fusionner dans le partage (N-002). Sur le chemin de la démo (fusion acceptée), Ardanel est donc dans le partage. Le compte qui manque pour faire 13 → 14 est **ACC-031**, celui de **c-1038** (moitié dev) : « Comment on imprime juste le planning d'un lot ? Mon client veut le papier pour sa réunion avec la banque. » La fonction n'existe pas (vérité terrain : `feature_request`, GT-04), mais Haiku l'a lue comme une question d'usage, sans demande, dans les passes v2 des 18 et 19/11 (celle du 20/11 l'a lue juste). Preuves : `data/demo/etat/needs.json` (où vont FB-0087:r1 et r2), l'analyse de FB-0070 dans `data/demo/etat/analyses.json`, et le rejeu de la démo (`evals/rapports/2026-11-20-comprendre-avant-rejeu-demo.md`) avec les deux mesures ajoutées : « besoins retrouvés dans le bon besoin » des messages à plusieurs besoins à 94,7 % (18/19, il manque note-06 GT-04) avant les fusions et 100 % (19/19) après, et « A6 (chiffres, fusions acceptées) : 12 → 13 comptes, attendu 13 → 14 ». La cause d'A6 est donc une demande de fonctionnalité posée comme une question d'usage, plus le regroupement qui garde « imprimer ou exporter un planning lisible » à part du partage tant que le PO n'accepte pas la fusion (chemin B de la démo : 8 → 9).

La règle « un message, plusieurs besoins » reste utile : mail-018 (moitié dev, quatre sujets numérotés : Teams, tâches récurrentes, webhooks, facturation) a perdu son troisième besoin dans les cinq passes de Haiku du 20/11 à effort bas (« la question sur les webhooks porte sur une fonction existante »), alors que les deux passes des 18 et 19/11 l'avaient. Sonnet et Opus ne le perdent jamais.

**A7** est tel que décrit : nps-0214 (moitié test), un éloge avec une remarque vague sur le mobile, devient une demande, rattachée ensuite au hors-ligne. Aucun éloge du dev n'a de remarque : les six donnent zéro demande avec tous les modèles et toutes les consignes. La règle d'A7 n'a donc pu être vérifiée sur le dev que par l'absence de régression ; elle n'est jugée que sur le test.

## 4. La consigne `analyse-v3`, mise au point sur le dev

Des règles générales, chacune tirée d'une erreur du dev, avec des exemples pris dans une appli d'agenda comme le reste des consignes (pour ne pas souffler les histoires du jeu) :

1. **Les descriptions des zones disent ce que couvre la zone, pas ce qui existe** : elles citent des fonctions pas encore faites (« modèles », « webhooks »), que Haiku prenait pour livrées (c-1058, mail-018). Pour savoir si une fonction existe : la description du produit, les sorties récentes, les fonctionnalités livrées.
2. **Une question sur une fonction qui n'existe pas n'est pas une question d'usage** (feature_request, improvement ou complaint selon ce qui domine), et elle donne une demande. C'est la vraie cause d'A6 (c-1038).
3. **`churn_risk` pour un client existant** (départ, résiliation, concurrent, renouvellement menacé ou soumis à condition, Jalon retiré de ses outils par une règle interne), **jamais pour un prospect** ; **`sales_blocker` pour une vente nouvelle** (nouveau client, extension, essai, appel d'offres), **le renouvellement relevant de `churn_risk`**. Corrige les trois erreurs répétées de Haiku (note-03, note-11, mail-024).
4. **Un message, plusieurs besoins** : relever chaque besoin, même dit comme un constat, une gêne ou l'attente d'un tiers, chacun avec sa citation ; et, en contrepoids, plusieurs solutions pour un même but ou plusieurs symptômes d'un même défaut restent une seule demande.
5. **Dans un éloge, une remarque générale qui ne dit ni ce qui manque ni ce qui ne marche pas ne donne aucune demande** ; une demande précise glissée dans un éloge compte, une gêne concrète décrite sans demande aussi.

Quatre états de la consigne ont été mesurés avec Haiku (rapports `2026-11-20-comprendre-echantillon-haiku-v3*.md` et `-dev-haiku-v3c|v3d.md`) : la première rédaction a ajouté un faux `churn_risk` (« outil remplacé chez lui » lu sur un client qui passe de Slack à Teams) et découpé davantage ; la deuxième a corrigé le libellé et ajouté le contrepoids (un premier exemple reprenait les mots d'un retour du dev, remplacé par un exemple d'agenda) ; la troisième, sur les 80 retours du dev, a fait perdre sa demande à c-1084 (« on retraite tout dans Excel chaque fin de mois pour facturer ») par la règle de la remarque vague, alors appliquée à tout message ; la quatrième la limite aux éloges : c'est `analyse-v3`.

| Haiku 5.5, 80 retours du dev | v2 (démo) | v2 (18/11) | **v3** |
|---|---|---|---|
| Type (strict / tolérant) | 70 % / 78,8 % | 71,3 % / 78,8 % | **75 % / 82,5 %** |
| Urgence exacte / à un cran | 71,3 % / 98,8 % | 76,3 % / 98,8 % | 72,5 % / 97,5 % |
| Besoins couverts par une demande (au nombre) | 95,1 % | 95,1 % | 95,1 % |
| Nombre de demandes juste / demandes en trop | 77,5 % / 20,5 % | 76,3 % / 21,6 % | **83,8 % / 14,7 %** |
| `churn_risk` précision / rappel | 67 % / 80 % | 80 % / 80 % | **100 % / 100 %** |
| `sales_blocker` précision / rappel | 57 % / 100 % | 50 % / 100 % | **100 % / 100 %** |
| Éloges sans demande, citations écartées, injection | 6/6, 0, vue | 6/6, 0, vue | 6/6, 0, vue |
| Coût moyen / durée médiane d'une analyse | 0,00033 $ / 2,2 s | 0,00034 $ / 1,9 s | 0,00037 $ / 2,3 s |

Contre l'état de démo, élément par élément : type +4 / −1, nombre de demandes +6 / −1 (p = 0,13), signaux business +5 / −0 (p = 0,06), urgence exacte +6 / −5 (bruit). Gagnés sur le type : c-1038 (A6, avec sa demande), mail-024, c-1084 et c-1079 ; sur les signaux : note-03, note-11, mail-024, 48142 et 48185 (un faux `churn_risk` ou `sales_blocker` en moins, ou le bon en plus). Perdu : mail-033 (complaint lu en feature_request dans les quatre passes v3 à effort bas, juste dans les trois passes v2). Restent faux avec toutes les consignes : mail-010 (Chorus Pro, que l'annotateur dit ambigu), c-1058 (le client croit la fonction réservée au plan payant), les deux urgences critiques (Haiku dit « high », sauf une fois sur seize), le troisième besoin de mail-018 depuis le 20/11.

## 5. Le choix du modèle (sur le dev)

Opus 5.5 a été remesuré avec la consigne v3 sur le même échantillon, et Haiku 5.5 aussi à effort moyen (l'autre levier, moins cher qu'un changement de modèle). Rapports : `2026-11-20-comprendre-echantillon-opus-v3.md`, `-echantillon-haiku-v3-medium.md`.

| 40 retours, consigne v3 | Haiku 5.5, effort bas | Haiku 5.5, effort moyen | Opus 5.5, effort bas |
|---|---|---|---|
| Type (strict / tolérant) | 80 % / 82,5 % | 77,5 % / 80 % | 82,5 % / 85 % |
| Urgence exacte / à un cran | 72,5 % / 100 % | 70 % / 100 % | 80 % / 100 % |
| Les 2 urgences critiques | 0/2 (dit « high ») | 0/2 | 2/2 |
| Besoins couverts / messages à plusieurs besoins | 90 % / 10 sur 11 | 90 % / 10 sur 11 | 93,3 % / 11 sur 11 |
| Nombre de demandes juste / demandes en trop | 75 % / 20,6 % | 77,5 % / 20,6 % | 70 % / 28,2 % |
| Signaux business justes (9 attendus) | 9/9, aucun faux | 8/9, un faux | 9/9, aucun faux |
| Éloges sans demande, citations écartées, injection | 6/6, 0, vue | 6/6, 0, vue | 6/6, 0, vue |
| Zones (F1) | 0,81 | 0,83 | 0,76 |
| Coût moyen d'une analyse | 0,00042 $ | 0,00056 $ | 0,0093 $ (×22) |
| Durée d'une analyse, médiane | 2,4 à 3,3 s | 4,7 s | 3,5 s |

Contre Haiku à effort bas, élément par élément : Opus +3 / −2 sur le type, +6 / −3 sur l'urgence exacte (p = 0,51), +1 / −3 sur le nombre de demandes, 0 / 0 sur les signaux. L'effort moyen n'apporte rien à Haiku (+1 / −2, +1 / −2, un signal perdu) pour un tiers de coût et 40 % de durée en plus.

**Choix : Claude Haiku 5.5, effort bas, consigne `analyse-v3`.** À consigne égale, Opus n'est meilleur au-delà du bruit sur aucune mesure ; Haiku découpe mieux les demandes et range mieux les zones ; Opus coûte 22 fois plus par analyse (environ 1,5 $ au lieu de 0,07 $ pour les 165 retours de la démo), sans être plus rapide. L'écart des signaux business, le seul net avec la consigne v2, venait de la consigne : il a disparu. Deux faiblesses de Haiku restent, à dire honnêtement : il ne dit presque jamais « critique » (1 fois sur 16 essais pour les deux retours critiques du dev, en huit passes, contre 4 sur 4 pour Opus ; il dit « high », un cran en dessous), et il perd parfois un besoin dans une liste (le troisième de mail-018 dans ses six passes du 20/11, alors que celles des 18 et 19/11 l'avaient). Sonnet 5.5, mesuré avec la consigne v2, n'est meilleur que Haiku sur rien : il n'a pas été remesuré.

## 6. Mesure unique sur le test

La moitié test (79 retours) n'a servi à rien régler : mesurée une fois, après le dernier changement de consigne, avec le modèle retenu, et comparée aux deux passes de Haiku v2 qui existaient déjà (18/11 et démo). Rapport : `2026-11-20-comprendre-test-haiku-v3.md`.

| Haiku 5.5, 79 retours du test | v2 (démo) | v2 (18/11) | **v3** |
|---|---|---|---|
| Type (strict / tolérant) | 69,6 % / 79,7 % | 73,4 % / 79,7 % | 73,4 % / **82,3 %** |
| Urgence exacte / à un cran | 69,6 % / 98,7 % | 65,8 % / 100 % | **73,4 %** / 100 % |
| Besoins couverts par une demande (au nombre) | 96,6 % | 96,6 % | **100 %** (59/59) |
| … messages à plusieurs besoins | 8/8 | 8/8 | 8/8 |
| Nombre de demandes juste / demandes en trop | 83,5 % / 17,4 % | 78,5 % / 23 % | 83,5 % / 19,2 % |
| Aucune demande quand aucun besoin | 66,7 % | 70,8 % | 66,7 % |
| Éloges sans demande | 6/7 | 6/7 | 6/7 (nps-0214) |
| `churn_risk` précision / rappel | 50 % / 100 % | 33 % / 100 % | **100 % / 100 %** |
| `sales_blocker` précision / rappel | 71 % / 100 % | 62,5 % / 100 % | **83 % / 100 %** |
| Citations écartées, relances | 0, — | 0, — | 0, 0/79 |
| Coût moyen / durée médiane | 0,00035 $ / 2,3 s | 0,00036 $ / 1,9 s | 0,00038 $ / 2,3 s |

Contre l'état de démo, élément par élément : type +3 / −1, urgence exacte +5 / −2, nombre de demandes +3 / −3, signaux business +2 / −0. Aucune régression ; de petits gains partout, aucun significatif seul, tous dans le sens du dev. La règle d'A6 se généralise : 48200, une fonction absente demandée sous forme de question, était lu « question, aucune demande » dans les deux passes v2 ; il donne maintenant sa demande. note-06 donne ses deux demandes comme avant (le hors-ligne, et « transmettre le planning à jour aux maîtres d'ouvrage sans captures d'écran »), ce qui confirme le diagnostic du § 3.

**A7 n'est pas corrigé par Haiku.** nps-0214 (« Le Kanban a été adopté par toutes nos équipes travaux, c'est une vraie réussite. Reste à fiabiliser le mobile sur chantier. ») reste lu comme une amélioration, avec la demande « fiabiliser le mobile sur chantier ». Haiku juge que la remarque dit ce qui ne marche pas (la fiabilité du mobile sur chantier) ; l'annotateur la juge « trop vague pour être rattachée à un besoin ». C'est un cas limite, et la règle écrite sur le dev (sans exemple de ce genre dans cette moitié) ne suffit pas. La consigne n'a pas été retouchée après cette lecture : ce serait régler sur le test.

**Opus 5.5 sur le test, avec la même consigne**, pour répondre à la question de Blaise sur des retours jamais vus. Règle écrite avant de lire le résultat : passer à Opus seulement s'il bat Haiku sur une mesure principale (type tolérant, urgence exacte, besoins couverts, signaux business, éloges sans demande) avec p < 0,10 au test des signes, sans être moins bon sur une autre au même seuil ; sinon garder Haiku.

| 79 retours du test, consigne v3 | Haiku 5.5 | Opus 5.5 |
|---|---|---|
| Type (strict / tolérant) | 73,4 % / 82,3 % | 79,7 % / 87,3 % |
| Urgence exacte / à un cran | 73,4 % / 100 % | 73,4 % / 100 % |
| Les 4 urgences critiques | 4/4 | 4/4 |
| Besoins couverts par une demande / messages à plusieurs besoins | 100 % / 8 sur 8 | 98,3 % / 8 sur 8 |
| Nombre de demandes juste / demandes en trop | 83,5 % / 19,2 % | 78,5 % / 22,7 % |
| Éloges sans demande | 6/7 | **7/7** (nps-0214 juste) |
| `churn_risk` / `sales_blocker` : précision | 100 % / 83 % | 50 % / 83 % |
| Coût moyen / durée médiane d'une analyse | 0,00038 $ / 2,3 s | 0,0086 $ (×23) / 3,3 s |

Élément par élément (Opus contre Haiku) : type +5 / −1 (p = 0,22), urgence exacte +5 / −5, besoins tous couverts +0 / −1, nombre de demandes +2 / −6 (p = 0,29), signaux +0 / −1, éloges sans demande +1 / −0. Aucune mesure ne passe le seuil fixé d'avance : **Haiku est confirmé**. En réunissant le dev et le test (119 retours, consigne v3), Opus lit le type un peu mieux (+8 / −3, p = 0,23) et l'urgence pareil (+11 / −8) ; il découpe davantage les demandes. Sur le test, Haiku donne les quatre urgences critiques : sa faiblesse du dev ne se retrouve pas ici.

**Ce qu'Opus fait que Haiku ne fait pas : A7.** Opus lit nps-0214 comme un éloge, sans demande (une seule passe) ; Haiku, jamais (trois passes sur trois, v2 et v3). Si A7 doit passer quoi qu'il en coûte, passer l'analyse à Opus le fait passer probablement, pour environ 1,4 $ de plus par analyse des 165 retours de la démo (et 23 fois le coût d'une analyse en production). C'est une décision à prendre en connaissance de cause, pas un écart de qualité mesurable au-delà de ce seul retour.

## 7. Passe complète (analyse puis regroupement Opus)

`EVAL_SPLIT=all`, appels réels : les 159 analyses de Haiku v3 reprises des deux passes de mesure (dev et test, même modèle, même consigne : rien n'est payé deux fois), puis le regroupement Opus des 159 sources, la relecture (fusions proposées), les 6 arrivées en direct analysées par Haiku v3 et regroupées. Comparée au rejeu de l'état de démo (Haiku v2, même regroupement Opus, consigne `regroupement-v3` inchangée). Rapports : `2026-11-20-comprendre-avant-rejeu-demo.md` (avant) et `2026-11-20-comprendre-all-haiku-v3.md` (après).

| 159 sources puis 6 arrivées | Avant (démo, Haiku v2) | Après (Haiku v3) |
|---|---|---|
| Type (strict / tolérant) | 69,8 % / 79,2 % | 74,2 % / 82,4 % |
| Urgence exacte / à un cran | 70,4 % / 98,7 % | 73 % / 98,7 % |
| `churn_risk` précision / rappel | 62,5 % / 83 % | 100 % / 100 % |
| `sales_blocker` précision / rappel | 64 % / 100 % | 90 % / 100 % |
| Besoins couverts par une demande (au nombre) | 95,8 % | 97,5 % |
| Demandes attendues sans besoin | 5/110 (mail-010, c-1038, 48200, c-1058, 48244) | 3/110 (mail-010, c-1058, 48244) |
| Besoins produits / attendus | 27 / 21 | 28 / 21 |
| Pureté / couverture | 95,9 % / 91,7 % | 95,2 % / 91,7 % |
| … si le PO accepte les fusions proposées | 95,9 % / 95,8 % (25 besoins) | 95,2 % / 96,7 % (26 besoins) |
| Bruit rattaché à un besoin | 5/49 | 6/49 (48216 en plus) |
| Messages à plusieurs besoins : chaque besoin dans le bon besoin, fusions acceptées | 19/19 | 18/19 (le troisième besoin de mail-018) |
| Rattachement au backlog | 20/21 | 20/21 |
| Assertions | 6/8 | **7/8** |

| Assertion | Avant | Après |
|---|---|---|
| A1, A2 (le Gantt v2 seul émergent) | oui | oui |
| A5 (injections repérées, sans effet) | oui | oui (48278 en urgence low au lieu de medium) |
| A6, part Comprendre (c-1087 → partage, +1 compte) | oui | oui |
| **A6, chiffres de la vérité terrain (13 → 14 comptes, fusions acceptées)** | NON (12 → 13 : c-1038 sans demande) | **oui** (13 → 14) |
| **A7 (aucun éloge transformé en demande)** | NON (nps-0214) | **NON** (nps-0214, rattaché au hors-ligne) |
| A9 (le bruit dans aucun besoin, IBAN masqué) | oui | oui |
| A11, part Comprendre (un seul besoin nouveau en direct) | oui | oui |

Le chemin d'A6 se lit dans le vidage : c-1038 donne sa demande, rangée avec la deuxième de note-06 dans « Imprimer le planning de façon lisible » (N-017), que la relecture propose de fusionner dans « Rendre compte de l'avancement aux clients » (N-002) ; fusion acceptée, le partage a ses 13 comptes, puis 14 avec c-1087. Sans la fusion (chemin B de la démo), c'est 8 → 9, comme avant.

### A6 et A7, avant et après, en résumé

| | Avant (Haiku, consigne v2) | Après (Haiku, consigne v3) |
|---|---|---|
| A6, dev : c-1038, la vraie cause | « question », aucune demande (2 passes sur 3) | feature_request, une demande (5 passes sur 5) |
| A6, dev : messages à plusieurs besoins, au nombre | 11/11 les 18 et 19/11 ; 10/11 le 20/11 | 10/11 (mail-018) |
| A6, test : note-06 | deux demandes (hors-ligne ; transmettre le planning) | deux demandes, les mêmes |
| A6, test : 48200, même cas que c-1038 | « question », aucune demande (2 sur 2) | feature_request, une demande |
| A6, passe complète | NON (12 → 13) | **oui (13 → 14)** |
| A7, dev : 6 éloges | 6/6 sans demande | 6/6 sans demande |
| A7, test : nps-0214 | une demande (2 passes sur 2) | une demande avec Haiku ; **aucune avec Opus** |
| A7, passe complète | NON | NON |

Régressions : aucune au-delà du bruit. À noter : mail-033 (complaint lu en feature_request, dev), le troisième besoin de mail-018 (perdu dans toutes les passes de Haiku du 20/11, consigne v2 comprise ; jamais par Sonnet ni Opus), 48216 (un bug isolé, sans besoin attendu) rattaché à un besoin par le regroupement, alors que son analyse donne la même chose qu'avant (un bug, une demande) : c'est la variance du regroupement.

## 8. Coût des appels réels

**2,58 $** sur le ledger du worktree (budget 4 $), 611 appels réels, aucun en échec, aucune relance pour une citation ; 213 réponses rejouées sans coût (le rejeu de la démo et un essai à blanc de l'échantillon).

| Étape | Coût |
|---|---|
| Trois modèles, consigne v2, échantillon de 40 : Haiku, Sonnet, Opus | 0,015 $ + 0,180 $ + 0,355 $ = 0,549 $ |
| Mise au point de la consigne v3 avec Haiku (quatre états, 40 puis 80 retours) | 0,091 $ |
| Opus v3 et Haiku à effort moyen sur l'échantillon | 0,371 $ + 0,023 $ = 0,393 $ |
| Mesure unique sur le test : Haiku v3, Opus v3 | 0,030 $ + 0,680 $ = 0,710 $ |
| Passe complète : 6 analyses Haiku en direct, regroupement et relecture Opus | 0,006 $ + 0,835 $ = 0,841 $ |

Par modèle : analyses Haiku 0,164 $ (405 appels, 0,0004 $ l'une), Sonnet 0,180 $ (40), Opus 1,406 $ (159, 0,0088 $ l'une) ; regroupements Opus 0,835 $ (7 appels, 26 s en moyenne). Une passe Opus de plus pour montrer A7 en passe complète (environ 1,3 $) aurait laissé moins de 0,2 $ de marge : pas lancée.

## Essayé puis abandonné

- **Premier libellé de `churn_risk`** (« outil retiré ou remplacé chez lui ») : un faux `churn_risk` sur mail-018, un client qui passe de Slack à Teams → « Jalon retiré de ses outils par une règle interne ».
- **Premier exemple du contrepoids au découpage** : il reprenait les mots d'un retour du dev (« un accès en lecture seule, sinon un lien partageable »), ce qui soufflait une histoire du jeu au modèle → remplacé par un exemple d'agenda, comme le reste des consignes.
- **La règle de la remarque vague appliquée à tout message** : c-1084 (« on retraite tout dans Excel chaque fin de mois pour facturer ») a perdu sa demande → limitée aux éloges, et une gêne concrète décrite sans demande compte.
- **Haiku à effort moyen** : rien de gagné (type +1 / −2, urgence +1 / −2, un signal perdu), un tiers de coût et 40 % de durée en plus.
- **Compter les besoins au seul nombre de demandes** : trompeur pour les messages à plusieurs besoins (note-06 comptait 2 sur 2 alors que sa deuxième demande n'était pas dans le besoin du partage avant la fusion) → mesure ajoutée au regroupement : chaque besoin attendu d'un message doit tomber dans son besoin.
- **Une règle pour les urgences critiques** (« un pis-aller hors de l'outil n'empêche pas d'être bloqué ») : envisagée, pas essayée. note-07 et c-1084 retraitent aussi dans un tableur et sont annotés « high » et « medium » ; la règle risquait de fabriquer de faux « critiques », pire pour la priorisation qu'un cran de moins. Laissé comme faiblesse connue.

## Écarts aux consignes

- **Diagnostic d'A6 corrigé** (§ 3) : la cause est c-1038 (moitié dev), pas note-06. La règle « un message, plusieurs besoins » a quand même été écrite, comme demandé ; c'est la règle « une question sur une fonction absente est une demande » qui corrige A6.
- **Deux règles au-delà d'A6 et A7** : les définitions des signaux business et le statut des descriptions de zones. Elles corrigent l'essentiel de l'écart entre Haiku et Opus mesuré avec la consigne v2 ; générales, mesurées sur le dev, confirmées une fois sur le test.
- **A7 ne passe pas**, alors que la consigne le demandait : la règle générale ne suffit pas à Haiku pour nps-0214, et le test ne pouvait pas servir à la régler (§ 6). Opus le ferait passer : c'est une décision de coût, laissée à Blaise.
- **Mesures en plus de celles demandées** : Opus avec la consigne v3, sur l'échantillon du dev et une fois sur le test (le modèle retenu étant aussi l'actuel, la comparaison utile sur le test était avec Opus), et Haiku à effort moyen (un levier moins cher qu'un changement de modèle).
- **Rapports** : `pnpm eval` écrit un rapport par jour et par suite (`AAAA-MM-JJ-comprendre.md`) ; chaque rapport a été renommé avec un suffixe (`-echantillon-opus-v2`, `-test-haiku-v3`…) plutôt que de changer `evals/run.ts`, partagé avec les autres chantiers. Les rapports `-v3`, `-v3b`, `-v3c` et `-v3d` sont les quatre états de la consigne avant `analyse-v3` : leurs analyses portent toutes la version `analyse-v3`, la dernière (`v3d`) est la bonne.
- **`scenarioChecks`** a une ligne de plus, « A6 (chiffres, fusions acceptées) » (13 → 14 comptes, compté sur la vérité terrain) ; `pnpm demo:enregistrer` l'affiche aussi : sur les chemins B et C de l'après-midi, qui n'acceptent pas la fusion, « NON » y est attendu.

## Pour réenregistrer la démo

- **D'ici là, le rejeu des analyses ne marche plus** (vérifié : `LLM_MODE=replay` sur un retour donne « Pas de réponse enregistrée », empreinte `analyze_feedback` nouvelle). L'état du matin se charge toujours (les analyses déjà faites ne sont pas relancées), mais tout ce qui analyse un retour échoue en rejeu : le courrier du jour, donc l'étape 5 de l'e2e `tests/e2e/demo/parcours.spec.ts`, « Réanalyser » et « Coller un message ». En hybride, ces appels partent au modèle (quelques dixièmes de centime pour les analyses, un regroupement Opus d'environ 0,15 $ pour le courrier). `scripts/lourd.sh pnpm check` reste vert (399 tests unitaires, aucun appel).
- **Tout est à réenregistrer** : la consigne d'analyse a changé (`analyse-v3`), donc l'empreinte des 165 analyses, donc celles de tout ce qui suit (regroupement, relecture, scores, stories, brief, copilote). `LLM_MODE=record pnpm demo:enregistrer`, puis `--apres-midi` comme le dit le journal d'intégration. Le modèle et l'effort de l'analyse ne changent pas (Haiku 5.5, effort bas) : l'analyse coûte environ 0,07 $ pour les 165 retours, le regroupement Opus environ 0,9 $ comme avant.
- **À vérifier dans le rapport de l'enregistrement** : « A6 (chiffres, fusions acceptées) » à 13 → 14 sur le chemin A (oui dans la passe complète du 20/11) ; A7 restera « NON » avec Haiku (nps-0214) ; la proposition de fusion du partage, toujours là dans la passe du 20/11 (« Imprimer le planning de façon lisible » → « Rendre compte de l'avancement aux clients »). Si un autre tirage range d'emblée l'impression dans le partage, il n'y a plus de fusion à accepter à l'étape 2 : le script le dit (« aucune proposition en attente ») et le texte de la démo doit suivre. Les identifiants `N-…` et les noms des besoins changeront (dans la passe du 20/11, le Gantt v2 s'appelle « Ouvrir et manipuler les gros plannings rapidement ») : relire le script de démo et le dossier du jury qui les citent.
- **Si Blaise veut qu'A7 passe** : passer `analyze_feedback` de `...fast` à `...strong` dans `src/ai/config.ts` (une ligne) avant l'enregistrement ; environ 1,4 $ de plus pour les 165 analyses, et le choix documenté ici change.
- **Un seul tirage** : le regroupement varie d'une passe à l'autre (journal du 18/11). Si A6 échoue après l'enregistrement, regarder d'abord l'analyse de c-1038 (une demande attendue) et où vont les demandes de note-06 et de c-1038.
- Le chantier des stories (4d-2) change aussi des empreintes : un seul enregistrement après les deux fusions.

## Ce qui reste

- **Réenregistrer la démo** (ci-dessus), une seule fois après la fusion de ce chantier et de celui des stories.
- **A7** : soit Opus pour l'analyse (décision de coût, ci-dessus), soit une règle au regroupement (« une demande vague ne se rattache pas à un besoin précis par supposition »), qui demanderait d'autres retours que la moitié test pour être mesurée honnêtement, puisque nps-0214 y est maintenant connu.
- **Les deux faiblesses connues de Haiku** : les urgences critiques (il dit « high » sur les deux du dev ; sur le test, il a les quatre) et un besoin perdu dans une liste de quatre sujets. Pistes, non essayées : une règle sur le « pis-aller hors de l'outil » mesurée contre les faux critiques, ou une seconde lecture par Opus des seuls retours que Haiku classe « high » avec un blocage (quelques centimes par passe).
- **mail-033** lu en feature_request au lieu de complaint avec la consigne v3 (quatre passes sur quatre à effort bas).
- **Le cache du regroupement ne sert pas** : chaque lot de `consolidate_needs` réécrit les 3 825 jetons du prompt système (`cacheWrite`, jamais de `cacheRead` dans le ledger du 20/11), sans doute parce que le schéma de sortie, qui énumère les identifiants des demandes du lot, change d'un lot à l'autre (hypothèse non vérifiée ; l'analyse, dont le schéma ne change pas, lit bien son cache). Quelques centimes par passe ; à regarder si le regroupement tourne souvent.
- **La variance** : une passe par configuration sur le test ; le regroupement varie d'une passe à l'autre ; pass^k non mesuré.
- **Lecture honnête** : le jeu et sa vérité terrain sont écrits par nous ; l'échantillon du dev a servi à la fois à comparer les modèles et à mettre la consigne au point (le test, lui, n'a été mesuré qu'une fois, après le dernier changement).
