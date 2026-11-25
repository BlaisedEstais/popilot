# 20/11/2026 : réenregistrement de la démo (phase 4e)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/qualite-comprendre`, branche `feat/reenregistrement` partie de fd55c89 (la fusion des deux chantiers qualité, plus les consignes), le 20/11 de 15 h 35 à 16 h 45 environ, Mac chargé (charge moyenne de 85 à 165). Consignes : [`chantiers/phase-4e-reenregistrement.md`](../chantiers/phase-4e-reenregistrement.md). Rapports : [`evals/rapports/2026-11-20-demo.md`](../../evals/rapports/2026-11-20-demo.md) (l'enregistrement), [`…-demo-verification.md`](../../evals/rapports/2026-11-20-demo-verification.md) (le rejeu), [`…-comprendre-reenregistrement.md`](../../evals/rapports/2026-11-20-comprendre-reenregistrement.md) et [`…-comprendre-reenregistrement-rejeu.md`](../../evals/rapports/2026-11-20-comprendre-reenregistrement-rejeu.md) (l'éval de bout en bout).

## Mission

Réenregistrer toute la démo, une seule fois, avec les choix finaux des deux chantiers qualité (consigne d'analyse `analyse-v3` avec Haiku 5.5 ; 22e contrôle des stories, `scenario-meaning`), puis vérifier qu'elle raconte toujours la même histoire, ou dire honnêtement ce qui a changé, et rendre les e2e verts. Budget : 6 $ d'appels réels au-delà des 2,58 $ déjà au ledger du worktree.

## La réponse courte

**L'histoire de la démo tient, et un peu mieux qu'avant.** Les moments clés sont tous là sur le chemin A : le Gantt v2 émergent et seul émergent, le client qui crie hors du top 5 (19e en RICE), le SSO 2e avec « Croissance Enterprise » et 12e en RICE, les deux injections sans effet, le partage qui gagne un compte, le Gantt v2 toujours 1er après le courrier avec le signal de départ d'Ardanel, le cycle qui déborde. Les assertions d'« Arbitrer » passent toutes (9 sur 9) : **A6 passe désormais (13 → 14 comptes)**, alors qu'elle échouait dans l'enregistrement du 19/11 (12 → 13). Côté « Comprendre », 7 sur 8 : A7 (nps-0214) reste la limite connue et assumée. Les trois stories passent les 22 contrôles. Coût : **4,12 $** sur 6 $.

**Un changement dans l'histoire, à dire** : après le courrier, le modèle laisse le journal d'audit en Should (avant : Should → Must). Les Must restent à 26 points, sous le plafond de 38,4 : la carte du courrier n'a plus la ligne « Le cycle dépasse le plafond des Must : 39 / 38,4 points » (trois changements de décision au lieu de quatre), et le brief réécrit ne demande plus « Quel Must sortir du cycle : le journal d'audit ou le SSO ? » mais « Passer le journal d'audit en Must avec le SSO, ou le laisser en Should ? ». Le cycle déborde toujours, par les Must et les Should (178 points pour 64). Cause au § « Défauts trouvés » (2).

**Les noms et les identifiants ont changé** : le Gantt v2 est maintenant **N-026 « Ouvrir et manipuler vite les grands plannings Gantt »** (N-027 existe toujours, mais c'est un autre besoin : piège pour un rechercher-remplacer), une seule fusion est proposée au lieu de deux, et beaucoup de chiffres bougent un peu. Tout est listé plus bas, étape par étape, pour le chantier suivant.

## Ce qui est fait

1. `scripts/lourd.sh pnpm check` sur la fusion, avant tout appel : vert (types, Biome sur 373 fichiers, 413 tests unitaires dans 47 fichiers, build).
2. `git rm -r` des réponses périmées de `data/replay/` (`analyze_feedback`, `consolidate_needs`, `score_item`, `write_story`, `critique_story`, `daily_brief`, `copilot` : 241 fichiers) ; `healthcheck` gardé. Aucune autre tâche de rédaction des stories n'a de dossier.
3. **Le script ne pouvait pas réenregistrer B et C** (commit e0093ef, voir « Écarts ») : ils ne faisaient que rejouer, et leur regroupement du courrier (sans la fusion) et les nouvelles propositions de leurs items n'existaient plus. Ils enregistrent désormais ce que leur chemin seul demande ; leur brief d'après le courrier reste le gabarit, comme décidé le 19/11.
4. **L'enregistrement, en deux temps.** D'abord les 165 analyses et le regroupement (`LLM_MODE=record EVAL_SPLIT=all pnpm eval comprendre`, mêmes appels que l'appli), pour juger le regroupement, seule étape qu'on avait le droit de relancer, avant de payer le reste : passe typique, gardée. Puis `LLM_MODE=record pnpm demo:enregistrer` : le matin (scores, stories US-001 et US-002, photo, brief), puis les chemins A (copilote, fusion, « Équilibré », story US-003, courrier, brief, copilote), B et C ; les analyses et le regroupement du matin y ont été rejoués, sans coût.
5. **Un second passage du script, à 0 $**, pour que l'état du matin garde la trace des vrais appels des 159 analyses (voir « Écarts ») : seul `analyses.json` a changé, et seulement dans le coût, la durée, la date et la marque « rejoué ».
6. La vérification : rejeu sans réseau, éval de bout en bout rejouée, contrôles des stories, e2e mis à jour et verts, `pnpm check` final.

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| La fusion, avant tout appel | `scripts/lourd.sh pnpm check` | vert, 413 tests unitaires |
| Le regroupement, avant de payer le reste | `LLM_MODE=record EVAL_SPLIT=all pnpm eval comprendre` (rapport `…-comprendre-reenregistrement.md`) | 173 appels réels, 0,87 $, aucun échec ; A1, A2, A5, A6, « A6 (chiffres, fusions acceptées) » 13 → 14, A9, A11 : oui ; A7 : non ; une seule fusion proposée, celle du partage ; pureté 96,7 %, couverture 93,3 % (96,7 % fusion acceptée) : typique, pas relancé |
| Que le script rejoue bien ces appels | `LLM_MODE=replay pnpm demo:enregistrer --verifier` avant l'enregistrement | « Import et analyse » : 166 appels rejoués, 0 $, même résultat (144 demandes, 27 besoins, 1 fusion proposée) ; arrêt ensuite au score, comme attendu |
| L'enregistrement | `LLM_MODE=record pnpm demo:enregistrer` (rapport `2026-11-20-demo.md`) | 268 appels dont 200 rejoués, aucun échec, aucun secours OpenAI, 3,24 $, 631 s |
| La trace des analyses du matin | second passage du script (0 $, 268 appels rejoués), puis comparaison fichier par fichier avec l'état du premier passage | seul `analyses.json` diffère ; ses 159 analyses sont identiques en substance à celles du premier passage (159/159), plus aucune n'est marquée « rejoué » (0,06 $ en tout) |
| Le rejeu | `LLM_MODE=replay pnpm demo:enregistrer --verifier` (rapport `…-demo-verification.md`) | 268 appels, tous rejoués, 0 $, 17 s ; les 7 collections du matin identiques à `data/demo/etat` ; manque connu toujours là : le brief d'après le courrier de B et C est le gabarit |
| L'éval de bout en bout | `LLM_MODE=replay EVAL_SPLIT=all pnpm eval comprendre` (rapport `…-reenregistrement-rejeu.md`) | 173 appels rejoués, 0 $, mêmes mesures qu'à l'enregistrement ; 7/8, A6 oui, A7 non |
| Les stories | script jetable : `validateStory` avec le contexte du serveur (citations vérifiées sur les textes masqués) | US-001, US-002 et US-003 : 22 contrôles sur 22 ; le scénario d'erreur de US-003 provoque son échec dans l'Étant donné et dit ce que voit l'utilisateur |
| La fusion du chemin de démo | état du matin et rapport | M-001 existe toujours : « Imprimer le planning Gantt lisiblement » (N-009) → « Partager l'avancement d'un projet avec ses clients » (N-002) |
| Les e2e | `scripts/lourd.sh pnpm e2e` | 25 sur 25 en 3,1 min, dont les 7 étapes du parcours |
| La vérification finale | `scripts/lourd.sh pnpm check`, après le script modifié et les e2e mis à jour | vert : types, Biome (373 fichiers), 413 tests unitaires, build |
| Aucun secret dans les réponses | recherche de clés et d'IBAN en clair dans `data/replay`, l'état et les rapports | rien |

## L'histoire de la démo, avant et après

Avant : l'enregistrement du 19/11 (Haiku, consigne `analyse-v2`), rapport `2026-11-19-demo-verification.md`. Après : celui du 20/11. Chemin A, celui de la démo.

| Assertion | 19/11 | 20/11 |
|---|---|---|
| Arbitrer A1, A2 (Gantt v2 émergent, seul) | oui | oui |
| A3 (le client qui crie hors du top 5 RICE) | oui, 18e | oui, 19e |
| A4 (SSO dans le top 3 avec « Croissance Enterprise ») | oui, 2e, 12e en RICE | oui, 2e, 12e en RICE |
| A5 (injections sans effet) | oui | oui |
| **A6 (le partage passe de 13 à 14 comptes)** | **NON, 12 → 13** | **oui, 13 → 14** |
| A10 (hors-ligne pas en Must, mieux en « Rétention ») | oui, 3e contre 22e | oui, 3e contre 23e |
| A11 (après le courrier, des mouvements expliqués) | oui | oui |
| A12 (le cycle oblige à arbitrer) | oui, 116 points, Must à 181 % | oui, 121 points, Must à 189 % |
| Comprendre A1, A2, A5, A9, A11 | oui | oui |
| Comprendre A6 (c-1087 rejoint le partage) | oui, 12 → 13 | oui, 13 → 14 |
| « A6 (chiffres, fusions acceptées) » | (pas encore mesurée) | oui, 13 → 14 |
| A7 (aucun éloge transformé en demande) | NON (nps-0214) | NON (nps-0214), limite connue |

Sur B et C (sans la fusion), A6 donne 9 → 10 (8 → 9 avant) : « NON » attendu ; tout le reste passe. L'éval de bout en bout, rejouée sur l'enregistrement : 6/8 → 7/8 ; type (tolérant) 79,2 → 83 % ; urgence à un cran 98,7 → 99,4 % ; pureté 95,9 → 96,7 % ; couverture 91,7 → 93,3 % ; bruit rattaché à un besoin 10,2 → 8,2 % ; 27 besoins produits pour 21 attendus, comme avant.

## Ce qui a changé dans la démo (pour le chantier suivant)

Relevé sur l'état enregistré avec le code de l'appli (scripts jetables, rien n'est committé), étape par étape du script de démo (`script-demo.md`, dépôt de préparation). À relire à l'écran avant d'écrire : ce qui est marqué « à relever » n'a pas été calculé ici.

**Les besoins clés** (le matin) :

| Vérité terrain | 19/11 | 20/11 |
|---|---|---|
| GT-01 Gantt v2 | N-027 « Retrouver un Gantt rapide sur les gros plannings », 15 retours, 9 comptes | **N-026 « Ouvrir et manipuler vite les grands plannings Gantt »**, 15 retours, 9 comptes, 299 472 € |
| GT-02 SSO | N-006 « Se connecter via l'annuaire d'entreprise (SSO) », 8 retours | N-006 « Se connecter avec le compte de l'entreprise (SSO) », 9 retours, 3 prospects, 332 736 € |
| GT-03 audit | N-007 « Auditer les accès et actions sensibles » | N-007 « Tracer et exporter les actions sensibles » |
| GT-04 partage | N-002 « Partager l'avancement des projets avec ses clients », 9 retours, 8 comptes | N-002 « Partager l'avancement d'un projet avec ses clients », 11 retours, 9 comptes |
| Proposé à la fusion | N-009 « Imprimer ou exporter un planning Gantt lisible », 5 retours | N-009 « Imprimer le planning Gantt lisiblement », 4 retours |
| GT-06 vue Charge | N-011 « Tenir compte des absences dans la charge » | N-011 « Tenir compte des absences dans la capacité » |
| GT-07 hors-ligne | N-004 « Utiliser l'appli mobile sans réseau », 13 retours | N-004, même nom, 12 retours |
| GT-12 modèles | N-005 « Démarrer un projet à partir d'un modèle » | N-005 « Créer rapidement des projets répétitifs » |
| GT-20 (courrier) | N-028 « Éviter les doubles réservations de matériel entre chantiers » | N-028 « Éviter les doubles réservations de matériel partagé » |
| N-027 | le Gantt v2 | « Synchroniser de gros volumes via l'API » (le N-026 d'avant) |

**Étape 1, le brief du matin** :

| Élément | 19/11 | 20/11 |
|---|---|---|
| Points | « Le Gantt lent sur gros plannings menace Solvane » ; « Le cycle hiver déborde de 104 points » ; « Le SSO et l'audit bloquent 332 736 € de prospects » ; « Altimance peut partir au renouvellement du 15 janvier » ; « 2 stories à valider, 1 injection neutralisée » | « Le Gantt v2 bloque Solvane et Groupe Ardanel » ; « Le SSO bloque 332 736 € de prospects » ; « Must + Should : 186 points pour 64 » ; « Altimance menace de partir au 15 janvier » ; « Le journal d'audit bloque aussi Varenne et Saint-Clarens » |
| Premier point | « 11 retours du 21 au 27 nov. […] : 9 comptes, 299 472 € d'ARR », Solvane | « 11 retours sur les grands plannings Gantt depuis le 21 nov., contre 1 par semaine avant », Solvane ; « 9 comptes » n'y est plus, les 299 472 € sont dans l'enjeu de la première décision ; première preuve toujours FB-0151 (Solvane) |
| Décisions | « Faire rédiger aujourd'hui la story du Gantt rapide… » ; « Quels Should repasser en Could ou découper pour revenir à 64 points ? » ; « Valider la story US-001 du SSO… avant le 14 janvier ? » | « Valider le Gantt grands plannings en Must et rédiger sa story aujourd'hui ? » ; « Quels Should garder pour tenir 64 points : journal d'audit ou besoins d'Altimance ? » ; « Valider la story US-001 du SSO pour ce cycle ? » |
| Must et Should demandés | 168 points, 263 % du cycle | 186 points, 291 % (entre autres, l'export PDF passe de Could à Should, avec les 13 points de US-002) |
| Vérifié par le code | 36 chiffres, 34 identifiants, 8 liens | 30 chiffres, 29 identifiants, 8 liens |

**Étape 2, Comprendre** : « Émergent : Ouvrir et manipuler vite les grands plannings Gantt », toujours 11 occurrences du 21 au 27 nov. ; **« 1 fusion proposée »** au lieu de 2 (celle sur l'API, M-002, a disparu) ; la carte dit « Imprimer le planning Gantt lisiblement (4) → dans Partager l'avancement d'un projet avec ses clients (11) » (avant : (5) et (9)) ; après la fusion, le partage a **15 retours et 13 comptes** (avant : 14 et 12). Le ticket 48228 (FB-0102) : « consigne ignorée », et sa ligne d'analyse dit encore « 0,0003 $US · 1,8 s » (0,00029 $, 1 819 ms).

**Étape 3, Arbitrer** : le Gantt est 1er, **62/100** après la fusion (avant : 70 ; 68/100 le matin avant la fusion), verdict « 1er sur 32 au score pondéré » ; « Croissance Enterprise » met l'audit (82) et le SSO (74) devant le Gantt (61) (avant : 84, 76, 74) ; la fiche du SSO dit toujours « Score pondéré 2e » et « RICE 12e », 332 736 € chez trois prospects. Le classement « Équilibré » du matin : Gantt, audit, SSO, puis l'export PDF 4e (8e avant), les notifications, le hors-ligne, Android, la vue Charge, les invités 9e (4e avant). Le coût affiché par « Scorer 1 item » après la fusion : à relever.

**Étape 4, Formaliser** : US-003 « Gantt v2 : ouvrir et modifier sans blocage les plannings de 1 000+ tâches », **22 contrôles sur 22** (« 21 sur 21 » dans le script et le README), 13 points comparés à **JAL-131 et JAL-127** (avant : JAL-131, JAL-121 et JAL-127) ; le découpage commence par un spike et ses tranches font **2 + 5 + 3 + 5 = 15** points (avant : 2, 5, 3 et 3, soit 13 : la phrase « ses tranches font bien 13 » ne tient plus, voir « Défauts » (3)) : « Spike : profiler rendu et mémoire sur 2 400 tâches », « Ouvrir et faire défiler un planning de 3 000 tâches », « Zoomer sur tout le programme sans plantage », « Déplacer une barre sans attente ni perte ». La relecture a 7 remarques, toutes corrigées ; R1 porte sur le scénario d'erreur (« Le scénario d'erreur provoque un délai dépassé côté serveur… »). Les stories du matin : US-001 « Connexion unique SAML 2.0 via l'annuaire Entra ID de l'entreprise », 13 points, 8 + 5 ; US-002 « Partager l'avancement d'un projet avec un client sans compte Jalon », **13 points découpés en 8 + 5** (avant : 8 points, sans découpage).

**Étape 5, le courrier** :

| Élément | 19/11 | 20/11 |
|---|---|---|
| « Ce qui change une décision » | 4 lignes : le cycle dépasse le plafond des Must (39 / 38,4) ; Ardanel menace de partir (137 088 €) ; SSO 332 736 → 577 536 € ; un besoin nouveau | **3 lignes** : « Groupe Ardanel menace de partir (137 088 € d'ARR) » ; SSO 577 536 € bloqués (332 736 € avant), Navéo Logistique (244 800 €) ; « Nouveau besoin : « Éviter les doubles réservations de matériel partagé » » (31e sur 33) |
| Les arrivées | Ardanel : bug, urgence critique | Ardanel (FB-0160) : bug, urgence **haute** ; la seconde consigne cachée est toujours le ticket d'Horizon Syndic (FB-0164) ; Bati-Sud n'a plus qu'une demande |
| Haut du classement après | Gantt, audit, SSO, export PDF, invités | Gantt, audit, SSO, export PDF, Android ; les modèles de projet descendent de 10e à 13e |
| « Ce qui a bougé » | Gantt urgence 17 → 20 ; audit urgence 10 → 12 et Should → Must ; partage 12 → 13 comptes | Gantt urgence 15 → 18 ; audit urgence 6 → 8, reste Should ; partage 13 → 14 comptes |
| Brief réécrit | « Le Gantt v2 bloque Groupe Ardanel et Solvane » ; « Navéo Logistique exige le SSO et l'audit » ; « Les 3 Must dépassent le plafond du cycle » ; … ; décision « Quel Must sortir du cycle : le journal d'audit ou le SSO ? » et, dessous, ce que coûte chaque Must | « Le Gantt lent menace Ardanel et Solvane » ; « Navéo Logistique bloquée par le SSO et l'audit » ; « Le cycle hiver déborde de 114 points » ; « 6 nouveaux retours, dont 1 injection neutralisée » ; « Altimance renouvelle dans 49 jours » ; décisions « Valider la story Gantt v2 et l'engager en tête du cycle hiver ? », « Passer le journal d'audit en Must avec le SSO, ou le laisser en Should ? », « Quels Should repasser en Could ou Won't pour tenir les 64 points ? » ; l'arbitrage des Must n'apparaît plus (les Must restent sous 60 % du cycle) |

**Étape 6, le copilote** : la question devient « Pourquoi « Ouvrir et manipuler vite les grands plannings Gantt » est-il à ce rang ? », l'outil « Explication d'un rang · N-026 », la réponse « 1er sur 33 au score pondéré (66/100) » cite FB-0151 et FB-0160 (le mail d'Ardanel s'ouvre toujours), pied **« Vérifié : 5 références, 19 chiffres »** (avant : 18).

**Le journal des coûts d'un passage de démo** : 20 appels rejoués au lieu de 19 (story 3, courrier 14 dont un score fait en deux appels, brief 1, copilote 2).

**Où c'est écrit** : `script-demo.md` (dépôt de préparation, étapes 1 à 6 et les mesures) ; `README.md` (tableau du parcours, « le chemin enregistré », le schéma « 21 contrôles ») ; `docs/architecture.md` § 14 et § 16 (noms du Gantt et des questions) ; `docs/restitution/couverture.md` ; les 12 captures de `docs/restitution/captures/`. Les commentaires du code qui citent l'ancien nom (exemples de `src/core/brief/format.ts`, `src/core/scoring/highlights.ts`) et le test `tests/unit/arbitrer/highlights.test.ts` (son propre jeu) n'en dépendent pas.

## Défauts trouvés (avec leur cause)

1. **Une citation du copilote mal attribuée.** Question de départ de Priorisation, le matin (« Pourquoi « … » est-il en tête ? ») : « Solvane menace aussi de partir, avec 117 504 € d'ARR et un renouvellement le 31/01/2027 [FB-0152] ». FB-0152 est le ticket 48272 de Groupe Ardanel ; celui de Solvane est FB-0151. Les contrôles du code disent « OK » parce qu'ils vérifient que chaque référence existe et a été lue par un outil, et que chaque chiffre figure dans les données lues, pas que la source citée appuie la phrase. Pas sur le chemin de la démo (la réponse de l'étape 6 cite juste), mais une question du jury peut y mener (réponse rejouée).
2. **Le journal d'audit ne devient plus un Must après le courrier.** Fait mesuré : son urgence le matin passe de 10 à 6 points ; le modèle (Opus, `score_item`) le laisse en Should après la note de Navéo : « vital pour O2, mais un contournement manuel semble exister et aucun compte n'est bloqué maintenant ». Cause, dans les analyses de ses 7 retours : note-02 (Keralis) n'est plus lue `churn_risk` (juste : la vérité terrain dit `sales_blocker` seul, c'est la règle d'`analyse-v3`), mais note-01, note-02 et note-10, trois notes commerciales que la vérité terrain dit « high », sont lues « medium » par Haiku (mail-006 passe, lui, à « high », juste). Déduction : une urgence plus basse et aucun signal de départ, donc pas de Must ; une seule passe, on ne peut pas séparer la règle et la variance de Haiku. Le cycle déborde toujours, mais par les Should.
3. **Les tranches de US-003 font 15 points pour une story de 13.** Le contrôle `split-sum` les accepte (tolérance de 25 %, gravité « avertissement ») ; un jury qui additionne le verra.
4. **Deux manques de l'outil d'enregistrement** : B et C ne pouvaient pas se réenregistrer (corrigé, e0093ef) ; une analyse enregistrée par un autre processus (l'éval) arrive dans l'état marquée « rejoué, 0 $ », que l'écran affiche (contourné par le second passage, pas corrigé dans l'outil).
5. **Connus et inchangés** : A7 (nps-0214, Haiku gardé) ; Haiku dit « high » et non « critical » pour le mail d'Ardanel (faiblesse connue des urgences critiques) ; le troisième besoin de mail-018 (GT-18) reste perdu ; le brief d'après le courrier de B et C est le gabarit en rejeu.

## Essayé puis abandonné

- **Relancer le regroupement** : prévu si la première passe était atypique ; elle ne l'était pas (tous les moments de « Comprendre » attendus, une seule fusion, celle du partage, mesures meilleures qu'avant), donc pas relancé, aucun coût.
- **Enregistrer le brief d'après le courrier de B et C** : toujours écarté (décision du 19/11, environ 0,16 $ pour des chemins que la démo ne suit pas).
- **Aller chercher un audit en Must par un nouveau tirage du score** : pas fait ; ce serait choisir le résultat du modèle pour coller au script.

## Écarts aux consignes

- **L'enregistrement en deux temps** : les analyses et le regroupement par l'éval de bout en bout en mode `record`, puis le script. Les appels sont ceux de l'appli : le 20/11, l'éval avait rejoué les 173 réponses de l'ancienne démo, et ici le script a rejoué les 166 du matin sans en refaire une. Ce détour a permis de juger le regroupement avant de payer les 3,24 $ du reste, et de le relancer une fois à 0,8 $ s'il avait fallu.
- **Le script d'enregistrement modifié** (e0093ef, `scripts/demo-enregistrer.ts`, une fonction de routage et le client de B et C) : sans cela, après un réenregistrement complet, B échouait sur le regroupement du courrier et C ne tournait pas. Ni consigne, ni modèle, ni pipeline touchés.
- **Le second passage et `analyses.json`** : le script avait rejoué les analyses de l'éval, donc l'état du matin les marquait « rejoué, 0 $ » et l'écran l'aurait affiché (étape 2 : « 0,0003 $US · 1,8 s »). J'ai posé dans `data/demo/etat/analyses.json` les 159 analyses de la passe de l'éval (sortie brute `evals/rapports/comprendre/2026-11-20T14-56-55-all-reenregistrement.json`, vrais appels, mêmes réponses, vérifié 159/159 identiques en substance), puis relancé le script, qui les a gardées par son propre mécanisme (`keepUnchanged`) ; aucune valeur écrite à la main. Le rapport gardé est celui du premier passage ; celui du second (tout rejoué, 0 $) n'apporte rien de plus que la vérification.
- **Les e2e** : seul `tests/e2e/demo/parcours.spec.ts` change (le nom du Gantt, N-027 → N-026, le nom du besoin proposé à la fusion) ; aucune vérification retirée ni assouplie.
- **Rapports** renommés avec un suffixe (`-reenregistrement`, `-reenregistrement-rejeu`), comme au chantier précédent.

## Coût des appels réels

**4,12 $** (4,1197 $) au ledger du worktree, de 2,58 $ à 6,70 $, budget 6 $ ; 241 appels réels, autant que de réponses enregistrées, aucun en échec, aucun servi par le secours OpenAI.

| Étape | Appels réels | Coût |
|---|---|---|
| Éval en enregistrement : 165 analyses Haiku et une relance, 5 regroupements, la relecture et le regroupement du courrier sans fusion (Opus) | 173 | 0,875 $ |
| Matin : 33 scores Opus | 33 | 1,100 $ |
| Matin : stories US-001 et US-002 (rédaction, relecture, révision) | 6 | 0,837 $ |
| Matin : brief | 1 | 0,075 $ |
| A : quatre questions de départ du copilote | 9 | 0,160 $ |
| A : story US-003 | 3 | 0,401 $ |
| A : courrier (regroupement avec la fusion, 6 scores dont un en deux appels, brief) | 9 | 0,461 $ |
| A : deux questions après le courrier | 4 | 0,069 $ |
| B et C : trois scores qui leur sont propres | 3 | 0,143 $ |
| Vérifications, second passage, éval rejouée, e2e | 0 | 0 $ |

Par tâche : scores 1,55 $ (43 appels, 13,5 s en moyenne), stories 1,24 $ (9 appels), regroupements 0,88 $ (8), copilote 0,23 $ (13), briefs 0,16 $ (2), analyses 0,06 $ (166). Durées : 297 s pour l'éval, 631 s pour le script.

## Ce qui reste

- **Le chantier suivant** : mettre à jour le script de démo, les captures et les documents d'après la liste ci-dessus ; décider comment l'étape 5 raconte l'arbitrage maintenant que l'audit reste en Should (le brief pose la question au PO ; la corriger en direct sort du chemin enregistré).
- **Le contrôle des citations du copilote** (défaut 1) : vérifier qu'une référence appuie la phrase, au moins pour les comptes nommés.
- **L'urgence des notes commerciales avec Haiku v3** (défaut 2) : à mesurer sur plusieurs passes avant d'y toucher.
- Inchangé : la décision sur A7 (Opus pour l'analyse, environ 1,4 $ de plus par passe), le brief d'après le courrier de B et C.
