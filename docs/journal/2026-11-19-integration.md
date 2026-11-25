# 19/11/2026 : chantier 1 « Intégration et démo » (phase 3)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/integration`, branche `feat/integration`, la nuit du 19/11 (de 2 h à 5 h environ, Mac très chargé : charge moyenne entre 440 et 1 000, verrou `lourd.sh` souvent tenu par les serveurs des chantiers 2 et 3). Consignes : [`chantiers/phase-3-assemblage.md`](../chantiers/phase-3-assemblage.md). Référence technique : [`architecture.md`](../architecture.md) § 14.

## Mission

Que les trois blocs n'en fassent qu'un sur les vraies données, que la démo se rejoue à l'identique sans réseau, et que le courrier du jour fasse bouger la priorité devant le jury. Budget des appels réels : 6 $.

## Ce qui est fait

- **Branchements.** « Arbitrer » lit les chiffres des besoins par `computeNeedViews` (route, éval, jeu factice) ; `interim-need-stats.ts` est supprimé. L'effort d'une story passe par `storyEffortForItem` (bloc C : une esquisse seule ne compte pas, les tranches d'un découpage s'additionnent), « fiable » quand le PO a fixé les points ou relu chaque story ; et un brouillon écrit par le modèle ne remplace plus l'estimation de l'équipe (sur l'état réel, la story du SSO faisait passer sa confiance de 100 % à 80 % alors qu'elle reprenait les 13 points de l'équipe) : l'ordre devient PO, story relue, équipe, story en brouillon, modèle. Un besoin vidé par une réanalyse sort du classement et la page « Besoins » le marque « sans preuve » (choix : le marquer plutôt que le masquer, pour ne pas faire disparaître en silence un besoin que le PO avait peut-être accepté ou renommé). Liens profonds unifiés (`links` : `?fb=`, `?besoin=`, `/priorisation?item=`, `/stories?story=`, `/stories?item=`), les `?id=` du bloc B corrigés, et trois ponts : besoin → son rang, item → « Rédiger la story » (ou sa story), story → son item et ses besoins.
- **Un seul exécuteur de tâches longues** : « Tout scorer » (piloté jusqu'ici par le navigateur) et la rédaction d'une story (registre propre au bloc C) passent par `jobs.ts`, qui gagne les étapes nommées et la référence de la tâche. Un seul panneau (étapes, progression, durée, coût, appels rejoués, « Arrêter », erreur et « Réessayer ») sur « Feedbacks », « Besoins », « Priorisation », « Stories » et le courrier.
- **Mode `hybrid`** : rejoue l'enregistré, appelle le modèle pour le reste sans l'enregistrer. Changement depuis Réglages sans redémarrer (live, hybrid, replay ; refusé quand le serveur enregistre), mode lisible dans l'en-tête, journal des coûts par tâche (en mots) et par modèle avec appels réels et rejoués à part.
- **Courrier du jour** : bouton sur « Feedbacks » (composants réutilisables par le brief), tâche serveur : photo « Avant le courrier du jour » → `runLive` des 6 arrivées → regroupement → nouvelle proposition pour chaque item dont les preuves ont changé → brief s'il existe → passage gardé. La carte montre chaque arrivée dès qu'elle est analysée (canal, compte, résumé marqué IA, consigne cachée barrée, demandes et besoin rejoint ou créé), puis le haut du classement et les mouvements avec leur cause, et le bouton « Ouvrir « Ce qui a bougé » ». Réglages : « Revenir au matin de la démo ».
- **État de démo** : `pnpm demo:enregistrer` (pilote l'API dans le processus, dans l'ordre de la démo), `--apres-midi` (ajoute les appels du brief ou du copilote sans refaire le matin), `--verifier` (tout rejouer sans réseau et comparer). `data/demo/etat/` et 246 réponses dans `data/replay/` commitées (224 pour la démo, 21 de la mise au point du bloc B, 1 pour `pnpm ai:ping`).
- **E2E** du parcours (`tests/e2e/demo/parcours.spec.ts`) : étapes 2 à 5 en rejeu, sans erreur de console, l'étape 1 prévue (sautée tant que `/api/brief` répond 404). Les e2e existants adaptés à l'état de démo (deux stories le matin).

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| État du matin | `LLM_MODE=record pnpm demo:enregistrer` | 159 retours analysés (0 échec), 142 demandes placées, 27 besoins, 2 fusions proposées, 33/33 items scorés, US-001 (SSO, 13 points, découpage proposé) et US-002 (partage client, 8 points), photo du matin ; 946 s |
| Reproductibilité | `LLM_MODE=replay pnpm demo:enregistrer --verifier` | 250 appels, tous rejoués, 0 $, 10 à 54 s ; les 6 collections du matin identiques à `data/demo/etat` (hors dates, durées, coûts, ordre d'arrivée des réponses) |
| Courrier du jour | les trois chemins de l'après-midi | appels réels : 79 s (sans fusion), 49 s (avec fusion, une partie déjà enregistrée) ; rejoué : 2 à 7 s |
| A11, le moment fort | assertions de B sur l'état réel, trois chemins | Gantt v2 1er au score pondéré avant et après, +1 signal de départ (Ardanel), SSO de 332 736 à 577 536 € d'ARR potentiel, partage +1 compte, GT-20 nouveau et non émergent, modèles de projet sans gain d'urgence malgré l'injection |
| Assertions de B | `evaluateScenarioAssertions` sur le matin et l'après-courrier | A1, A2, A3, A4, A5, A10, A11, A12 : oui ; A6 : non (voir plus bas) |
| Éval Comprendre de bout en bout | `LLM_MODE=replay EVAL_SPLIT=all pnpm eval comprendre` (les appels de l'éval sont ceux de l'appli : elle mesure l'état de démo, 173 réponses rejouées, 0 $, 7 s) | type 79,2 % (tolérant), urgence à un cran 98,7 %, 0/142 citation écartée, pureté 95,9 %, couverture 91,7 % (95,8 % si le PO accepte les 2 fusions proposées), bruit rattaché 10,2 %, backlog 20/21 ; assertions 6/7 (A7 non) |
| Vérification complète | `scripts/lourd.sh sh -c 'pnpm check && pnpm exec playwright test'` (19/11, 4 h) | vert : types, Biome, 282 tests unitaires (32 fichiers, dont le courrier avec de faux modèles, le mode hybride, l'effort B ↔ C, les tâches à étapes), build ; e2e 17 réussis et 1 sauté (le brief, pas encore fusionné) en 1,7 min, dont le parcours de démo : étape 2 en 8,9 s, 3 en 8,2 s, 4 en 5,5 s (story rejouée), 5 en 7,7 s (courrier rejoué, Gantt v2 1er, diff avec FB-0160), sans erreur de console |

Écrans vérifiés au navigateur (`playwright-cli`, muet, appli construite en rejeu sur un état à part, à 1440 px puis 390 px) : « Feedbacks » et la carte du courrier (6 arrivées, consigne cachée barrée, nouveau besoin, classement après, mouvements ; 3,4 s rejoué), « Ce qui a bougé » depuis « Avant le courrier du jour », Réglages (bascule Rejeu → Hybride : l'en-tête suit sans rechargement), le détail d'un item (« Rédiger la story »), une story (lien vers son item), un besoin (« Son rang dans la priorisation ») ; aucune page plus large que l'écran à 390 px, aucune erreur de console (un avertissement du routeur, d'avant). Deux retouches après coup : la carte montre aussi les items qui gardent leur rang mais gagnent des raisons (le Gantt v2 et le signal de départ d'Ardanel : le cœur du moment) ; les colonnes du journal des coûts raccourcies pour tenir sur un téléphone.

## Les deux assertions qui échouent : le produit, pas la donnée

- **A6 (B) : « le partage client passe de 13 à 14 comptes »**. Mesuré : 12 → 13 si le PO accepte la fusion proposée, 8 → 9 sinon. L'arrivée c-1087 rejoint bien le besoin sans en créer (+1 compte : la part « Comprendre » d'A6 passe). Les deux écarts viennent du produit : le regroupement range « imprimer ou exporter un planning lisible » à part (la relecture propose la fusion, le PO décide : c'est le chemin A de la démo), et l'analyse de note-06 (compte rendu de QBR d'Ardanel, qui porte deux besoins) n'extrait que le hors-ligne, pas « le planning transmis aux maîtres d'ouvrage » : Ardanel manque au partage. Non corrigé : changer la consigne d'analyse change l'empreinte des 165 analyses, donc tout l'enregistrement (≈ 3,5 $, au-delà du reste du budget). À traiter avec une passe « un message, plusieurs besoins ».
- **A7 (Comprendre) : « les éloges ne deviennent pas des demandes »**. nps-0214 (« Le Kanban a été adopté… Reste à fiabiliser le mobile sur chantier. ») est lu comme une amélioration, et sa demande est rattachée au hors-ligne (« où le manque de réseau est le problème connu »), ce qui ajoute Ardanel (Enterprise) à la portée du hors-ligne. La lecture « amélioration » se défend, le rattachement non : c'est un piège annoncé du jeu, et le produit y tombe. Même raison de ne pas corriger ce soir.

Aucune donnée n'a été retouchée. Les deux écarts sont dans le rapport `evals/rapports/2026-11-19-demo*.md`.

## Essayé puis abandonné (avec la mesure)

- **Arrivées une par une** (l'ancienne passe `EVAL_SPLIT=all` et le bouton « Importer le courrier du jour ») : six regroupements Opus d'environ 20 s, deux minutes au moins, au-delà de la minute et demie visée → les six arrivées en un passage, un seul regroupement : 79 s en appels réels. L'éval suit désormais le même chemin, et rejoue donc l'enregistrement de la démo.
- **Une photo après le courrier** (consigne) : le diff de B compare la dernière photo à l'état courant ; une photo après deviendrait la référence et viderait « Ce qui a bougé » et le brief → pas de photo après, la carte et l'onglet lisent le diff depuis la photo d'avant (test unitaire qui le vérifie).
- **Les deux stories du matin en parallèle** : l'identifiant d'une story est pris à l'enregistrement, donc US-001 et US-002 pouvaient s'échanger d'un passage à l'autre → l'une après l'autre (90 s de plus, 0 $).
- **Comparer l'état rejoué au fichier tel quel** : deux faux écarts (`analyses[1]`, `prioritization.items[6]`), dus à l'ordre d'arrivée des réponses (4 et 3 appels à la fois) → comparaison par identifiant.
- **Un seul chemin d'après-midi enregistré** : accepter la fusion proposée (le bon geste de démo, A6 de 8 → 9 à 12 → 13 comptes) change le prompt du regroupement du courrier → un chemin de plus (0,18 $) ; les chemins B et C restent pour une démo qui ne fusionne pas ou saute la story.
- **Ouvrir « Ce qui a bougé » tout seul à la fin du courrier** : en rejeu le passage dure 3 s, les arrivées n'auraient pas été lisibles → un bouton, le présentateur garde la main.

## Écarts aux consignes

- Pas de photo après le courrier (ci-dessus). « Puis ouvre « Ce qui a bougé » » : un bouton plutôt qu'une ouverture automatique.
- Contrat B ↔ C précisé : une story en brouillon passe après l'estimation de l'équipe (ci-dessus), avant celle du modèle.
- API changée pour C : la rédaction d'une story répond `202 { job }` et se suit par `/api/jobs/:id` (plus de `/api/stories/runs/:id`) ; `GET /api/stories` rend `jobs` au lieu de `runs`.
- Le mode choisi dans Réglages vaut jusqu'au redémarrage du serveur (pas gardé sur disque : les scripts et les évals lisent le même `data/runtime`, un mode oublié y changerait leur comportement).
- `docs/architecture.md` : § 14 ajouté.

## Coût des appels réels

**3,73 $** sur le ledger du worktree (budget 6 $), 224 appels réels, aucun en échec : analyses Haiku 0,06 $ (166 appels), regroupements Opus 0,89 $ (8), scores Opus 1,60 $ (41), stories Opus 1,18 $ (3 stories, 9 appels). Premier enregistrement 3,49 $, chemin avec la fusion 0,18 $, nouvelle règle d'effort 0,06 $ (un score). Les passes de vérification, d'éval et d'e2e : 0 $ (rejouées).

## Pour la démo

- Ordre : étape 2, accepter la fusion « Imprimer ou exporter un planning Gantt lisible → Partager l'avancement » ; étape 3, revenir à « Équilibré » avant le courrier (les mouvements se lisent avec les poids en cours) ; étape 4, la story du Gantt v2 ; étape 5, le courrier. Tout autre geste qui change l'état avant le courrier (une autre fusion, une correction du PO) le fait partir au modèle en hybride (≈ 50 s, quelques centimes) et échouer en rejeu : la démo se joue en **hybride**.
- Répéter : Réglages, « Revenir au matin de la démo ».

## Ce qu'il faut des autres chantiers

- **Brief (2)** : `POST /api/brief/regenerate` répond `202 { job }` (tâche de `jobs.ts`, dans une autre voie que `comprendre`, sinon elle ne partirait qu'après le courrier qui l'attend) ou `200` ; le courrier l'attend trois minutes au plus, puis l'écran recharge toutes les requêtes. Les composants `CourrierButton` et `CourrierCard` (`src/web/features/courrier/`) se posent sur la page d'accueil. Les changements de priorité « depuis la dernière photo » : la dernière photo est « Avant le courrier du jour » après un passage, « Photo du matin » avant. Après la fusion : `LLM_MODE=record pnpm demo:enregistrer --apres-midi` enregistre le brief du matin et celui d'après le courrier.
- **Copilote (3)** : ses questions de démo s'ajoutent dans l'après-midi du script (emplacement commenté), puis même commande.

## Ce qui reste

Le rejeu de l'éval « arbitrer » sur le jeu factice manque ses réponses enregistrées (le texte de la tendance a changé avec `computeNeedViews`) : la mesure sur l'état réel la remplace, la ré-enregistrer coûterait environ 0,9 $. A6 et A7 (ci-dessus). Les passages du courrier ne survivent pas à un redémarrage du serveur pendant qu'ils tournent (comme toute tâche) ; le passage fini est gardé.
