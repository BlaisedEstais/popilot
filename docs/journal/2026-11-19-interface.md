# 19/11/2026 : chantier « Passe d'interface » (phase 4b)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/interface`, branche `feat/interface` partie de `main` (d030967), le 19/11 de 6 h 15 à 7 h 30 environ, en parallèle du chantier du copilote borné, Mac très chargé (charge moyenne de 33 à 176). Consignes : [`chantiers/phase-4b-interface.md`](../chantiers/phase-4b-interface.md). Référence technique : [`architecture.md`](../architecture.md) § 7 (écriture) et § 17.

## Mission

Qu'un PO pressé comprenne chaque écran en quelques secondes, sans rien perdre des preuves, qui restent à un clic (revue du jury, § 3.2, 3.5, 3.6 et améliorations n° 2, 4 et 10 ; journal des branchements, « Points faibles ») : le courrier qui se lit, un arbitrage plutôt qu'un candidat, des fiches en deux niveaux, des fiches non modales à côté du copilote, les finitions, le moment juste avant le courrier. Budget des appels réels : 0,30 $.

## Ce qui est fait

1. **Le courrier qui se lit.** Un calcul du code, `decisionHighlights` (`src/core/scoring/highlights.ts`), garde des changements depuis une photo ce qui change une décision : le cycle qui franchit un plafond, un mouvement dans les cinq premiers, un compte qui menace de partir, une vente qui se bloque, un item qui entre ou sort des Must, un nouveau besoin, chacun avec sa cause et sa preuve. Sur le chemin de démo, après le courrier : « Le cycle dépasse le plafond des Must : 39 / 38,4 points » (le journal d'audit passe de Should à Must après la note commerciale de Navéo, FB-0161), « Groupe Ardanel menace de partir (137 088 € d'ARR) » (FB-0160), « « SSO SAML 2.0 » : 577 536 € d'ARR potentiel bloqués (332 736 € avant) » (FB-0161), « Nouveau besoin : « Éviter les doubles réservations de matériel entre chantiers » » (FB-0163). Ces lignes ouvrent la carte du courrier, l'onglet « Ce qui a bougé » et la carte « Depuis la photo » du brief. Le reste est replié : « Le haut du classement ne bouge pas : les 5 premiers gardent leur rang », « Le détail, item par item (6 changements) », « 13 reclassements sans changement de leurs entrées ». La tuile « Ce qui a bougé » passe de 19 à 6 (items changés) ; le résumé du brief dit « N items changés depuis la photo ».
2. **Un arbitrage, pas un candidat.** `mustArbitrage` (`src/core/scoring/arbitrage.ts`) pose chaque Must avec ce qu'il coûte (points, comptes, ARR, ARR potentiel, comptes qui menacent de partir, objectif) et les poids sous lesquels il est le dernier Must : le SSO avec « Équilibré », « Rétention » et « Quick wins », le Gantt v2 avec « Croissance Enterprise ». Ces lignes remplacent, dans le fait `capacite` du brief, la phrase « repasser en Should le Must le moins bien classé : SSO » ; le gabarit demande « Quel Must sortir du cycle pour tenir le plafond de 38,4 points ? » ; le brief rédigé par l'IA (réenregistré) demande « Quel Must sortir du cycle : le journal d'audit ou le SSO ? ». La liste du code s'affiche sous cette décision, et dans « MoSCoW et capacité » avec un bouton « Repasser en Should » par Must (à la place du bouton unique).
3. **Fiches en deux niveaux.** Fiche d'un item : son verdict en trois lignes (`src/core/scoring/verdict.ts` : « 1er sur 33 au score pondéré (66/100, poids « Équilibré ») », ce qui le porte, « Selon les poids, de 1er (« Équilibré », « Rétention ») à 3e (« Croissance Enterprise ») »), la story, puis replié : la formule et les faits, l'avis de l'IA, les seuils et divergences, les entrées (ouvertes quand le PO en a corrigé une), les preuves. Fiche d'un besoin : chiffres et tendance, puis replié : la série, le backlog, les comptes, les preuves, la fusion. L'onglet « Comparaison » commence par « Comment le lire : une ligne à plat, les trois cadres classent l'item au même endroit ; une ligne qui plonge ou remonte, ils divergent… ».
4. **Fiches non modales quand le copilote est ancré** (`src/web/app/detail-sheet.tsx`, contexte fourni par `layout.tsx`) : la fiche d'un retour, d'un besoin ou d'un item s'ouvre à gauche du copilote, sans voile ; le copilote reste lisible par les lecteurs d'écran ; un clic, une question de départ ou une question tapée dans le copilote garde la fiche ouverte, donc son contexte (« Contexte : Priorisation · N-027 »). Ailleurs, les fiches restent modales.
5. **Finitions.**
   - « 1er » au lieu de « 1e » (colonne RICE, MoSCoW, Comparaison, carte du courrier) ; « 1er déc. » dans les dates.
   - Pluriels écrits : « 2 points à discuter », « 1 citation proposée par le modèle écartée », « 1 fusion proposée », « 1 appel, 0,097 $ » (au lieu de « appel(s), 0.097 $ »).
   - « Situation : quand j'ouvre… » (minuscule, un seul « quand », un seul point).
   - Canaux en mots dans le journal du courrier : « Arrivés : FB-0160 (mail), FB-0161 (note commerciale)… » au lieu de « (email) », « (sales_note) ».
   - Titres du brief qui ne coupent plus un nom (« Tendance émergente : Retrouver un Gantt rapide sur les gros plannings ») ; preuves et graphe de Comparaison coupés après le dernier mot entier.
   - Espace insécable avant « ? ! ; : » (et « % », « € », l'intérieur des guillemets) dans tous les textes affichés, par le runtime JSX de l'appli (`src/web/lib/french/`).
   - Un seul format de date (`src/core/dates.ts`) : « 27 nov., 08:47 » au lieu de « 27/11/2026 08:10:49 » (Réglages), « 27/11 08:48 » (Priorisation) et « 19/11 04:57 » ; titre du brief « vendredi 27 nov. ». Le nom proposé pour une photo ne porte plus de date réelle (« Photo n° 3 »).
   - Hors liste : les étiquettes des plafonds de la barre de capacité ne se chevauchent plus ; la fiche écrit « Claude Opus 5.5 » au lieu de `claude-opus-5-5` ; à 390 px, la marque « Analyse proposée par l'IA » ne réduit plus le résumé d'une arrivée à une colonne étroite.
6. **Le moment avant le courrier.** Sur le chemin A, après la fusion et la story, le bandeau n'est plus un avertissement : « Vous avez avancé depuis le brief de 08:00 : il se réécrira avec le courrier du jour. En attendant, les points ci-dessous sont recalculés sur les faits actuels, sans IA. », la liste des 17 faits changés repliée ; sous le bouton du courrier : « Le brief se réécrira avec le courrier du jour. ». Aucune rédaction automatique à chaque geste du PO.
7. **Enregistrement.** `pnpm demo:enregistrer --seulement=daily_brief` : seules les tâches nommées peuvent enregistrer, toute autre requête doit se rejouer. Le brief d'après le courrier est réenregistré ; l'ancienne réponse, orpheline, est retirée.

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| Types, Biome, tests unitaires, build | `scripts/lourd.sh pnpm check` | vert : 43 fichiers, 385 tests dont 14 nouveaux, build en 2,9 s |
| Les nouveaux calculs | `tests/unit/arbitrer/highlights.test.ts`, sur le jeu factice d'Arbitrer après le courrier : départ d'Ardanel, vente bloquée par le SSO, nouveau besoin ; franchissement du plafond simulé (audit en Should sur la photo) ; rien quand rien ne change ; diff en trois groupes ; arbitrage (ordre, poids, rien sous le plafond, lignes du fait sans le candidat unique, gabarit qui passe les contrôles du brief) ; verdict ; dates | vert (11 tests) |
| Espaces insécables | `tests/unit/web/french-spacing.test.ts` (ponctuation, heures et liens intacts, idempotent, enfants d'un élément, code laissé tel quel) | vert (3 tests) |
| Faits du brief du matin inchangés | clé des faits recalculée sur l'état de démo par le service du brief | `8bb45f7b48950b25`, celle de B-001 : le brief du matin se rejoue |
| Réenregistrement | `LLM_MODE=record pnpm demo:enregistrer --apres-midi --seulement=daily_brief` | 59 appels, 58 rejoués (brief du matin, courrier, six questions du copilote), 1 réel : le brief d'après le courrier, 0,0966 $, 0 relance |
| Démo rejouable | `LLM_MODE=replay pnpm demo:enregistrer --verifier` | 265 appels rejoués, 0 $, les sept collections identiques à `data/demo/etat` (après la réécriture de l'état du matin, voir les écarts) |
| Parcours et écrans | `scripts/lourd.sh pnpm e2e` (appli construite, rejeu) | 22/22, dont le parcours de démo complet ; premier passage : étape 6 rouge (voir « Essayé puis abandonné »), puis vert deux fois, la dernière sur le code final |
| Fiche gardée avec le copilote | script Playwright de débogage : question de départ cliquée, clic dans la zone de saisie, question tapée | la fiche reste ouverte, l'adresse garde `?item=N-027`, « Contexte : Priorisation · N-027 » |
| Écrans avant / après | script Playwright (Chromium lancé avec `--mute-audio`), appli construite servie en rejeu sur le port 4185 avec un état à part ; chemin A par l'API, puis le courrier lancé depuis l'accueil comme en démo ; avant sur `main` d030967, après sur le code final ; 1440 × 900 et 390 × 844 | 12 captures ci-dessous ; à 390 px, la page fait 390 px de large ; aucune erreur de console |
| Autres écrans touchés | mêmes conditions : MoSCoW et capacité, Comparaison, fiche d'un besoin, fiche d'un item à 390 px, accueil à 390 px, story | regardés un par un ; seul défaut trouvé (étiquettes de la barre de capacité qui se chevauchent, déjà là avant) corrigé |

Captures (`docs/revues/captures/interface/`, chaque écran en `-avant` et `-apres`) :

- `01-accueil-avant-courrier-1440` : le bandeau du brief avant le courrier ;
- `02-carte-courrier-1440` : la carte du courrier, ce qui change une décision en tête ;
- `03-brief-decisions-1440` : le brief d'après le courrier et l'arbitrage des Must ;
- `04-ce-qui-a-bouge-1440` : l'onglet « Ce qui a bougé » et sa tuile ;
- `05-fiche-et-copilote-1440` : la fiche du Gantt v2 en deux niveaux, à côté du copilote, sans voile ;
- `06-carte-courrier-390` : la carte du courrier sur un téléphone.

## Essayé puis abandonné (avec la mesure)

- **Garder la fiche en lisant la cible du clic** (`onInteractOutside`, `closest` sur le copilote) : l'étape 6 de l'e2e a échoué, fiche fermée et adresse sans `?item`. Radix juge un clic « dehors » une fois le clic fini (`deferPointerDownOutside`) ; la question de départ cliquée a déjà quitté la page (la conversation la remplace), et `closest` ne trouve plus le copilote. Gardé : l'endroit où le pointeur descend, retenu à ce moment-là.
- **Des espaces insécables posées à la main** (`&nbsp;`) : plus de 900 lignes de `src/web` contiennent « : » ou « ? », dont beaucoup de code, et les textes du modèle y échappaient. Gardé : un runtime JSX qui les pose au rendu, 40 lignes testées.
- **Une phrase de coût unique par Must dans les faits** : le modèle n'aurait pas su sous quels poids chacun est le dernier. Gardé : une ligne par Must, avec ses coûts et ces poids.
- **Les coûts de tous les Must dans la phrase de la décision du gabarit** : trop long à côté de la liste que l'écran met dessous. Gardé : « Must : 39 points pour un plafond de 38,4 ; sortir un seul des 3 Must suffit. Le moins bien classé change avec les poids. »
- **Compter « mouvements » dans la tuile en retirant seulement l'effet d'échelle** (19 → 9) : la tuile aurait compté trois items décalés par le nouveau besoin (30e → 31e…), sans changement de leurs entrées. Gardé : les items dont les entrées ont changé (6).

## Écarts aux consignes

- **Espaces insécables** : en plus de « ? ! : ; », « % », « € » et l'intérieur des guillemets (même règle typographique) ; fine (U+202F) avant « ? ! ; », normale (U+00A0) ailleurs. Un texte rendu par le code d'une bibliothèque (un toast) n'est pas concerné.
- **Un seul format de date** : pour les écrans et les textes que le code écrit pour eux ; pas pour les lignes des faits envoyées au modèle (« 15 janvier 2027 »), ni pour les outils du copilote, ni pour ce que le modèle écrit (« 31/01 »), parce qu'en changer les mots changerait les empreintes des réponses enregistrées. Dit dans `architecture.md` § 7. Le test e2e de navigation attend désormais « vendredi 27 nov. ».
- **État du matin réécrit** (`data/demo/etat/briefs.json`) : le brief du matin garde ses points et ses décisions (réponse du modèle rejouée) ; seuls les textes du gabarit gardés avec ses faits ne coupent plus les noms, et `--verifier` ne les trouvait plus identiques. Réécrit par le script (`LLM_MODE=record pnpm demo:enregistrer --seulement=daily_brief`, 265 appels rejoués, 0 $), pas à la main ; le diff ne touche que ces textes et trois champs volatils.
- **Réponse orpheline retirée** : `data/replay/daily_brief/d41e3ad7…`, le brief d'après le courrier des anciens faits, qu'aucune requête ne peut plus produire.
- **Rapports du jour réécrits** par le script : `evals/rapports/2026-11-19-demo.md`, `…-demo-apres-midi.md`, `…-demo-verification.md` (les précédents restent dans l'historique git).
- **Fichiers touchés hors de la liste des consignes** : la fin de `tests/e2e/copilote/panel.spec.ts` (elle testait la fermeture de la fiche par un clic dans le copilote) et `scripts/demo-enregistrer.ts` (option `--seulement`). Aucun fichier réservé au copilote borné n'est touché.
- **Fiche d'un retour** : non repliée ; son contenu principal est le texte du client, et l'e2e exige « Ce qu'a écrit l'auteur » visible.

## Coût des appels réels

**0,0966 $** (0,096637 $) sur le ledger du worktree (`data/runtime/ledger.jsonl`), budget 0,30 $ : un seul appel réel, le brief d'après le courrier (Claude Opus 5.5, 0 relance). 1 118 appels rejoués sur ce ledger (enregistrement de l'après-midi, réécriture du matin, trois vérifications) ; les e2e et les captures tournent sur leurs propres états, en rejeu, à 0 $. Les questions du copilote n'ont pas été réenregistrées : elles se rejouent toutes.

## Ce qu'il faut des autres chantiers

- **Orchestrateur** : fusionner `feat/interface`. Conflits possibles avec le copilote borné : la fin de `tests/e2e/copilote/panel.spec.ts` ; `src/core/scoring/explain.ts` (un seul mot, l'`export` de `riceFactors`).
- **Copilote borné** : ses textes reçoivent les espaces insécables par le runtime JSX, sans changement de ses fichiers ; s'il écrit des dates, `src/core/dates.ts` donne le format de l'appli. `src/web/features/comprendre/api.ts`, qui lui est réservé, garde « élément(s) mal lus ».
- **Dossier du jury, script de démo** : à l'étape 3, la formule de la fiche du Gantt v2 est repliée sous le verdict (« Pourquoi ce rang (Score pondéré) : la formule et les faits », un clic) ; à l'étape 5, « Ce qui change une décision » ouvre la carte du courrier ; le brief d'après le courrier a changé (sa deuxième décision : « Quel Must sortir du cycle : le journal d'audit ou le SSO ? »). Le README décrit encore la fiche et le courrier d'avant.

## Points faibles

- Les causes des points qui changent une décision sont écrites par des règles : la phrase d'une vente bloquée reste longue (« La signature de Navéo Logistique (prospect, 244 800 €) en dépend : note commerciale du 27 nov. ; elle dépend aussi de… »). Aucun PO n'a lu ces écrans : le gain de lecture n'est pas mesuré.
- Le brief rédigé par l'IA après le courrier n'arbitre qu'entre le journal d'audit et le SSO (il écarte le Gantt v2) ; la liste du code, juste dessous, montre les trois Must.
- Les dates écrites par le modèle et celles des faits ne suivent pas le format unique (exception assumée, documentée).
- Un clic dans le copilote ne ferme plus la fiche : il faut la fermer (croix, ou Échap hors du copilote). Voulu, mais c'est un changement d'habitude pour qui a répété la démo.
- La capture « avant » de la carte du courrier a été prise 2,5 s après la fin du courrier : le toast cache le haut d'une arrivée (les captures « après » attendent qu'il parte).

## Ce qui reste

- Faire lire les écrans à un PO et chronométrer (cahier § 4, Could).
- Le README et la restitution (orchestrateur) : décrire le courrier qui dit d'abord ce qui change une décision, l'arbitrage des Must et la fiche en deux niveaux.
