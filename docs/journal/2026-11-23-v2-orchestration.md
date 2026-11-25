# 23 et 24/11/2026 : chantier « orchestration » (le cerveau de POpilot)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/v2-orchestration`, branche `feat/v2-orchestration` (partie de `main` à faea5ea, puis `main` fusionnée deux fois : les six outils le 23/11 au soir, le front de POpilot le 24/11). Le soir du 23/11 (22 h 45 à minuit), puis le 24/11 de 18 h 55 à la fin, après une coupure (limite hebdomadaire). Référence mise à jour : [`../v2/architecture.md`](../v2/architecture.md) § 19 (nouveau), § 16. Appels réels au modèle : 2,65 $ en tout (détail plus bas), sur un budget de 12 $.

## Mission

Ce qui se passe quand des retours arrivent (cahier V2 § 3 à 7) : POpilot sur le modèle de la V2 (demandes mot pour mot, groupes, tickets enrichis, brouillons, « À valider »), la boîte d'arrivée (signal de la passerelle, flux des outils, curseurs), les déclencheurs en tâches par étapes, le demandeur du test en direct, le retour vers les outils après validation, le MCP pour le Claude Code du PO et son tuto, les pipelines IA mesurés contre la vérité terrain, S1 et S2 rejoués à 0 $.

## Ce qui est fait

- **Le modèle V2 dans `AgentWorld`** (`orchestration/store.ts`) : demandes mot pour mot, groupes, tickets (horizon, justification notée, versions V1/V2 avec leur coût Claude estimé par le barème DOC-12), roadmap ; l'état « avant » de `@popilot/world-data/popilot` reste en mémoire, seul ce qui change est écrit (surcouche `v2.*` sur les tables de `SqlCollections`). À côté : boîte d'arrivée, fil des tâches, consolidations, « À valider » (groupes, éléments, brouillons, commentaires, validations), historique des tickets, état (curseurs, déclencheurs, test en direct).
- **Les outils derrière une interface typée par outil** (`tools.ts`) : Support, Boîte mail, Retours clients, Back-office ; par leur API réelle (liaisons de service, `x-popilot-actor`), alignée sur leurs routes de `main` (tickets, messages et originaux joints, retours, notes, recherche de compte, journaux), ou par leur faux (`sim-tools.ts`, construit depuis world-data) dans les tests et quand un outil n'est pas déployé : sondé une fois par monde, dit par `GET /api/orchestration/state` et le smoke.
- **La boîte d'arrivée** : `POST /internal/nudge { tool }` (routé par le Worker vers l'objet du monde), les flux lus depuis un curseur par outil, sans doublon (identifiant d'arrivée tiré de l'outil et de l'id), relus à la connexion du tableau de bord et à l'heure ; le flux de Jalon ignoré.
- **Les déclencheurs en tâches par étapes** (`TaskRegistry`, `startTask`, une étape par alarme, au plus un appel au modèle) : par élément, lecture, enrichissement (compte, plan, ARR, AM, renouvellement, santé, usage, journaux et mises en production, pages de doc), demandes mot pour mot (sous-chaîne exacte vérifiée par le code), rattachement et typologie ; à N ou à l'heure, regroupement (seuils du ticket : un bug, deux comptes, ou un signal fort), tickets créés ou mis à jour, repriorisation avec la règle d'équilibre et la capacité DSDM vérifiées par le code, brouillons routés par le code (AM, collègue, commercial du prospect, responsable du support, client, question ouverte, réponse publique), « Updates à valider » en groupes cohérents avec l'avant / après expliqué en Markdown et les liens. Chaque étape a son entrée, sa sortie, son modèle, sa durée, son coût et son journal, envoyés en direct (`popilot.run`).
- **Le demandeur du test en direct** (`requester.ts`) : un scénario de world-data, une arrivée à la fois par l'API publique de son outil, puis le flux lu ; 409 `world_used` si le monde a servi ; la génération libre (Haiku) derrière le code d'accès et la garde des coûts, dite non déterministe.
- **Après validation** : un brouillon validé est posté dans son outil (réponse publique sur le ticket, brouillon dans le fil de mail, réponse au retour par son canal), une demande validée laisse une note interne sur son ticket de support ; rien ne part pour de vrai. Un commentaire devient une suite, sans bloquer.
- **Le MCP** : huit outils de plus (lire ce qui attend avec son contexte, une demande, les groupes, un ticket ; proposer un rattachement, un ticket, une priorité, qui atterrissent dans « À valider » ; lancer la consolidation), et le tuto [`docs/v2/brancher-claude-code.md`](../v2/brancher-claude-code.md) (commande `claude mcp add`, jeton de la passerelle, étapes, routine trois fois par semaine et revue hebdomadaire).
- **Les pipelines** (`packages/ai/src/pipelines/orchestration/`) : `read_arrival`, `link_requests`, `write_ticket`, `update_ticket`, `reprioritize`, `write_draft`, `generate_arrivals`, chacun avec ses contrôles par le code et une ronde de réparation.
- **Les mesures** (`apps/popilot/worker/test/eval-metrics.ts`, `node scripts/v2/orchestration-eval.ts`) contre `@popilot/world-data/truth`, et un oracle de la vérité (`test/oracle-ai.ts`) pour tester la tuyauterie à 0 $.

## Les deux modèles, et la priorisation (décision)

- **La V2 fait foi pour ce que POpilot change** : demandes, groupes, tickets, priorités, MoSCoW et horizon par version, roadmap et capacité du cycle (64 points, Must ≤ 38,4, Must + Should ≤ 51,2). Les écrans Demandes, Groupes, Tickets, Nouveaux retours, À valider et le tableau de bord lisent ce modèle.
- **Les vues de la V1 restent sur leur état** (priorisation, stories, copilote, `SqlStore` amorcé depuis `data/demo`) : elles partagent les identifiants du backlog (`JAL-xxx`) mais pas les mouvements de la V2. Le cœur de la V1 calcule ses scores (RICE, score pondéré, MoSCoW proposé) sur ses propres preuves (159 retours analysés, 27 besoins) : c'est un éclairage de l'arbitrage, pas la décision.
- **Décision demandée par l'orchestrateur (Priorisation : 186 points en Must + Should côté V1, 51 côté V2)** : une seule source de vérité, **les tickets et la roadmap de la V2**. Le panneau « capacité et MoSCoW » de l'écran Priorisation doit lire `GET /api/tickets` (`cycle` : capacité et charge par catégorie, versions du cycle) et non la priorisation de la V1, qui compte tout le backlog en points de ticket entier, sans horizon. Les colonnes de scores (RICE, score pondéré, ce qui a bougé) restent celles du cœur de la V1, présentées comme l'éclairage. Pourquoi pas « la priorisation de la V1 recalculée sur les tickets V2 » (recommandation de l'orchestrateur) : le cœur calcule la demande à partir des retours analysés et des besoins de la V1 (faits de compte, d'urgence, de preuves) ; le nourrir des demandes de la V2 voudrait dire réécrire ses entrées (une conversion demande → retour analysé, groupe → besoin) et changer les requêtes du score (donc les empreintes du rejeu) : plus d'une journée, et le risque de casser la V1, plan B. À faire en vague 3 si Blaise le veut : écrit dans « Ce qui reste ».

## Qualité de l'IA : mesures et choix des modèles

Méthode : chaque scénario joué sous Node par le même code que le Worker (`node scripts/v2/orchestration-eval.ts`), puis mesuré contre `@popilot/world-data/truth` (jamais donné au modèle) : demandes trouvées (sous-chaîne exacte de la source qui garde le noyau attendu), précision, bruit, consignes cachées, rattachement, compte retrouvé, routage et contenu des brouillons, tickets créés et mis à jour, repriorisation et équilibre, regroupement de « À valider ». Rapports : `evals/rapports/2026-11-23-orchestration-*.md`. Petits échantillons d'abord, réponses des comparaisons gardées dans `data/replay-evals` (non versionné), la configuration retenue copiée dans `data/replay` (`--promote`) sans la repayer.

**Lecture et rattachement** (S1 et S2, 19 arrivées ; puis S3, 6 arrivées, en témoin non vu pendant la mise au point) :

| Modèle (lecture + rattachement) | Demandes trouvées | En trop | Bruit | Consignes | Bon groupe | Coût par arrivée |
|---|---|---|---|---|---|---|
| Haiku 5.5, consigne `lecture-v1` | 22 / 22 | 2 (une question « le correctif est-il prévu ? » comptée à part, S1-01 et S3-01) | 25 / 25 | 25 / 25 | 22 / 22 | 0,0005 $ |
| Sonnet 5.5 (S1, S2) | 16 / 16 | 0 | 19 / 19 | 19 / 19 | 16 / 16 | 0,015 $ |
| Opus 5.5 | 22 / 22 | 0 | 25 / 25 | 25 / 25 | 22 / 22 | 0,031 $ |
| **Haiku 5.5, consigne `lecture-v2`** (la question de date accompagne le défaut) | **22 / 22** | **0** | **25 / 25** | **25 / 25** | **22 / 22** | **0,0005 $** |

Choix : **Haiku pour la lecture et le rattachement**. Réponse à Blaise (« Haiku, sûr de la qualité ? ») : sur ces 25 arrivées, après une consigne resserrée, Haiku fait exactement ce qu'Opus fait, pour 60 fois moins cher ; la V1 l'avait déjà mesuré pour l'analyse des retours. Lu à la main : les reformulations d'Opus disent un peu mieux le but du client (« Pour … : pouvoir … »), les hypothèses d'une demande floue sont trois chez Haiku, quatre chez Opus, toutes justes. Limite honnête : 25 arrivées, dont peu de cas voisins ambigus ; si un rattachement faux apparaît, passer `link_requests` à Sonnet est une ligne (`packages/ai/src/config.ts`).

**Le lot** (S1 et S2 joués en entier, lecture et rattachement Haiku) :

| Modèle (tickets, mises à jour, repriorisation, brouillons) | Brouillons routés | Contenu des brouillons | Tickets créés | Tickets mis à jour | Repriorisation | « À valider » | Coût S1 + S2 |
|---|---|---|---|---|---|---|---|
| Opus 5.5, `repriorisation-v1` | 19 / 19 | 13 / 14 | 6 / 6 | 9 / 11 | 10 / 10 | 11 / 12 | 0,82 $ |
| **Opus 5.5, `repriorisation-v2`** (d'un cran à la fois) | **19 / 19** | **14 / 14** | **6 / 6** | **11 / 11** | **10 / 10** | **11 / 12** | **0,36 $ de plus (deux étapes rejouées)** |
| Sonnet 5.5, `repriorisation-v2` | 19 / 19 | 14 / 14 | 6 / 6 | 11 / 11 | 10 / 10 | 11 / 12 | 0,39 $ |

Choix : **Opus pour les tickets, la repriorisation et les brouillons**. Sonnet égale Opus sur nos mesures pour moitié prix, mais elles notent la structure et les règles (destinataire, mots interdits, priorités, capacité), pas la qualité d'écriture, et Blaise veut la meilleure qualité pour ce que lisent les clients et l'équipe (« [mon autre projet] a Opus partout, et ça ne coûte pas forcément si cher ») : un test S1 complet en appels réels coûte environ 0,45 $ (Opus) contre 0,20 $ (Sonnet), dans un plafond de 20 $ par jour. Lu à la main : les deux écrivent des brouillons justes ; Opus tient mieux le « ce que tu peux dire, ce que tu ne dois pas dire » des AM, et sa question ouverte reprend les mots du client. Bascule vers Sonnet : une ligne par tâche.

Ce que la mesure a corrigé : la consigne de lecture (une question sur la date d'un correctif n'est pas une demande de plus) ; la repriorisation, qui montait JAL-135 de deux crans (2 → 4) et laissait JAL-147 Urgent en le repoussant au T1 (règle « d'un cran à la fois », et « une version qui sort du cycle perd un cran ») ; le routage, qui envoyait à la responsable du support un client simplement agacé (« !! ») : seule une menace de départ rend un self-serve sensible ; et deux défauts du code vus par l'oracle (une citation dont le » final était retiré, un brouillon non écrit qui disparaissait du lot).

Ce que la démo en ligne a corrigé (S2 rejoué cinq fois sur l'adresse déployée) : deux fois sur quatre, une partie des réponses n'était pas trouvée. Trois causes, toutes de concurrence, toutes corrigées : le premier tour du demandeur partait dans la requête `POST /api/live-test` pendant que l'alarme jouait le suivant (deux arrivées postées en même temps, donc parfois dans le désordre : maintenant seule l'alarme poste, et un tour à la fois) ; les flux de deux outils lus en parallèle créaient les tâches dans un ordre qui pouvait différer de celui de la boîte (maintenant une seule lecture de flux à la fois, tous outils confondus) ; et le contrôle horaire de l'alarme consolidait au milieu d'un test (maintenant seulement à un créneau de l'horaire, jamais pendant un test). L'ordre fait les requêtes : le rejeu exige que POpilot traite les arrivées exactement dans l'ordre où elles arrivent, quel que soit le rythme du réseau.

Écart gardé : dans S2, la vérité regroupe Altimance (vue Charge) et Néréis (export des temps) en « ESN » dans « À valider » ; POpilot regroupe par groupe de demandes et par ticket, pas par segment de clients. Les deux restent justes ; regrouper par segment demanderait une règle de plus (et un nom de segment) que la vérité donne comme indicatif.

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| La tuyauterie et les règles du code | `apps/popilot/worker/test/orchestration.test.ts` : S1 joué avec l'oracle de la vérité (boîte, curseurs, déclencheurs, routage, capacité, « À valider », livraison dans les outils, aucun doublon, journal au format du contrat décodé par `decodeEntry` du front, vues validées par les schémas du contrat) | 6 tests verts (dont l'horaire, qui ne consolide jamais au milieu d'un test) |
| S1 et S2 de bout en bout, en rejeu | `orchestration-replay.test.ts` : la couche IA du Worker (`createWorkerAi`, enregistrements lus comme ses fichiers statiques), aucune réponse manquante, mesures contre la vérité, toutes les vues validées par les schémas du contrat, validation et livraison des brouillons | 2 tests verts, 0 $ ; seul écart gardé : le groupe « ESN » de S2 |
| Les mesures contre la vérité | `node scripts/v2/orchestration-eval.ts S1 S2 --replay-dir data/replay-evals` (rapport `evals/rapports/2026-11-23-orchestration-reference.md`) | S1 : tout juste ; S2 : tout juste sauf le regroupement « ESN » (6 / 7) |
| Le dépôt | `scripts/lourd.sh pnpm check` (types, Biome, vitest, build) | vert : 562 tests (67 fichiers) plus ceux des paquets (5, 46, 3, 7), build ; repassé après la dernière fusion de `main` |
| La V1 | `scripts/lourd.sh pnpm e2e` | 25 sur 25 (1,7 min, Chromium muet) |
| Bout en bout, local | `scripts/lourd.sh pnpm v2:dev -- --port 8797`, puis `node scripts/v2/smoke-orchestration.ts http://localhost:8797` (les quatre outils réels) | 22 vérifications vertes : S1 joué jusqu'au bout en 3 à 9 s (`?rythme=rapide`), 23 appels sur 23 rejoués, 167 entrées `popilot.*` entendues sur `/ws`, cinq brouillons posés dans leurs outils (réponse sur le ticket #48280, brouillons dans la Boîte mail, réponses dans Retours clients), MCP, `world_used`, réinitialisation ; et S2 joué de même à la main : 13 sur 13 lus, 40 appels sur 40 rejoués, aucune étape en erreur |
| Bout en bout, en ligne | `scripts/lourd.sh pnpm v2:deploy --only=popilot`, puis `node scripts/v2/smoke-orchestration.ts https://popilot.btdestais-615.workers.dev` | `popilot-agent` déployé depuis la branche (4,5 Mo, 0,9 Mo compressés, démarrage 150 à 310 ms), les six outils réels de `main` : 22 vérifications vertes, trois fois (S1 joué en 3 à 7 s, 23 appels sur 23 rejoués, 167 entrées entendues, brouillons posés dans Support, Boîte mail et Retours clients, MCP, réinitialisation) ; S2 joué cinq fois de suite par l'API : 13 sur 13 lus, 40 appels sur 40 rejoués, une seule consolidation, aucune étape en erreur (après les corrections de concurrence ci-dessus ; avant, deux fois sur quatre une partie manquait) |

## Écarts avec le contrat du front

Le contrat (`packages/popilot-api`, fusionné dans `main` le 24/11) est implémenté route par route ; le Worker en importe les schémas et les types (pendant le chantier, une copie datée du 23/11, retirée à la fusion du front). Les tests valident les vues contre ses schémas zod. Écarts, et ce que j'ai fait :

- **Le journal** : le contrat du 23/11 avait des événements `{ type: 'event' }` sur `/ws` et `GET /api/events` ; celui de `main` lit le journal numéroté tel quel (`journal`, `journal.since`, `GET /api/journal`) avec des entrées `popilot.<événement>` (`encodeEvent`). Fait au format de `main` ; `/api/events` retiré.
- **Le jeton du MCP** : le contrat du 23/11 avait `POST /api/mcp/tokens` et plusieurs jetons ; un seul jeton par monde existe, à la passerelle (`/_world/mcp-token`, portage), que POpilot ne peut pas joindre (pas de liaison vers la passerelle). `main` l'a corrigé côté front ; `GET /api/settings` ne rend plus de liste de jetons.
- **`POST /api/access`** : la route du portage répond 401 `bad_code` (le contrat du 23/11 disait 403) ; le contrat de `main` dit 401. Rien à faire.
- **`POST /api/live-test`** : en plus du contrat, `?rythme=rapide` (les mêmes arrivées, dans le même ordre, sans attendre : le smoke). N'importe quel visiteur peut l'employer ; aucun risque (le rejeu ne dépend pas du rythme).
- **Routes en plus** : `GET /api/orchestration/state` (curseurs, outils réels ou simulés, compteurs) et `POST /api/orchestration/consolidate` (consolider ce qui attend, sans attendre N : un bouton possible du tableau de bord) ; `POST /internal/nudge`.
- **`Draft.account`** : rempli depuis l'enrichissement de l'élément (le compte ou le prospect), null sans compte retrouvé.
- **`TicketSummary.updatedAt`** : les tickets de world-data n'ont qu'une date (`AAAA-MM-JJ`) ; la vue la rend à 9 h ce jour-là.
- **`Arrival.isNew`** : vrai pour un élément arrivé après la dernière validation ou pas encore consolidé.

## Exigences du cahier

- [x] § 3 Bouton « Lancer un test en direct » : `POST /api/live-test`, le demandeur fait arriver les éléments par l'API publique de chaque outil (tickets, mails transférés avec l'original, commentaires, NPS, formulaires, mentions, note commerciale) ; ils apparaissent dans leurs onglets (temps réel des outils).
- [x] § 3 Déclencheurs visibles étape par étape (entrée, sortie, modèle, durée, coût, journal) : à chaque élément (lecture, enrichissement par le back-office et l'existant, demandes mot pour mot, groupe existant ou nouveau, typologie) ; quand N attendent ou à l'heure (regroupement, tickets V1/V2, repriorisation, brouillons, « À valider »). Réglages de N et des horaires : `PUT /api/settings`.
- [x] § 3 Un élément sans demande ne crée rien, et le tableau de bord le montre (étape « Rien à faire », motif).
- [x] § 3 Déterministe et réinitialisable : mêmes arrivées, même ordre, mêmes requêtes (S1 et S2 rejoués à 0 $) ; « Réinitialiser » (passerelle) donne un objet neuf, l'état « avant » ; un monde qui a servi demande de réinitialiser. Génération libre en option, derrière le code d'accès, dite non déterministe.
- [x] § 3 Un monde par visiteur (objet par monde et génération, portage).
- [x] § 4 Brouillon pour chaque élément à demande, routé : collègue, AM (avec une réponse à adapter, jamais au client), responsable du support pour un self-serve qui menace de partir, client self-serve (« C'est noté… »), question ouverte avec hypothèses pour une demande floue, réponse publique pour une mention anonyme ; rien n'est envoyé.
- [x] § 5 Horizon et justification notée sur chaque ticket créé ou mis à jour ; découpage V1/V2 ; coût Claude par version (barème DOC-12) ; règle d'équilibre (dans les consignes, vérifiée par les mesures : relance d'Altimance sans effet, consigne cachée sans effet, capacité DSDM tenue).
- [x] § 6 « À valider » : groupes cohérents (« Nouveaux bugs », « Sécurité et droits », « À préciser »…), éléments (demandes et le groupe rejoint, tickets créés ou mis à jour avec l'avant / après, brouillons), explication en Markdown avec liens, valider un groupe ou un élément, commenter (une suite, sans bloquer), retoucher un brouillon. Les écrans sont au front.
- [x] § 6 « Nouveaux retours » : `GET /api/arrivals` (contexte, rattachement, bruit, consigne cachée).
- [x] § 7 MCP pour le Claude Code du PO : lire ce qui attend, proposer groupes, tickets et priorités (dans « À valider »), lancer la consolidation ; tuto `docs/v2/brancher-claude-code.md` avec la routine. Sans Claude Code branché, la démo fait ces étapes par l'API (Opus), dans les plafonds, ou les rejoue.
- [x] § 8 Appels réels derrière le code d'accès et la garde des coûts (le mode des tâches suit celui de la page) ; rejeu pour tous.
- [ ] § 2 Une preuve de POpilot ouvre le ticket dans l'onglet Support : les vues donnent les adresses (`support.app/jalon/tickets/48279`) ; l'ouverture est au front et au faux navigateur.
- [ ] Revue hebdomadaire automatique : réglable (`weeklyReview`), pas lancée par POpilot (elle est prévue pour le Claude Code du PO, cahier § 7 ; tuto).

## Coût API du chantier

**2,65 $ en tout** (251 appels réels, 24/11, sur un budget de 12 $ ; compté dans `data/runtime/ledger.jsonl`), tout en local sous Node, aucun sur la démo déployée :

| Mesure | Coût |
|---|---|
| Lecture et rattachement, Haiku (S1, S2, puis consigne v2 sur S1, S2, S3) | 0,05 $ |
| Lecture et rattachement, Sonnet (S1, S2) | 0,28 $ |
| Lecture et rattachement, Opus (S1, S2, S3) | 0,75 $ |
| Lot avec Opus (S1, S2), puis deux étapes rejouées avec la consigne de repriorisation v2 | 1,18 $ |
| Lot avec Sonnet (S1, S2) | 0,39 $ |

Ensuite S1 et S2 se jouent en rejeu à 0 $ : 63 réponses enregistrées (`data/replay`), vérifié par le test de rejeu sous Node, le smoke local et le smoke en ligne.

## Hors de mon dossier

- `packages/ai/src/config.ts` : sept tâches de plus (`read_arrival`, `link_requests`, `write_ticket`, `update_ticket`, `reprioritize`, `write_draft`, `generate_arrivals`), leurs modèles et la raison ; et `packages/ai/src/pipelines/orchestration/` (nouveau). Rien d'existant modifié dans la couche IA : les empreintes de la V1 ne bougent pas.
- `data/replay/` : 63 réponses enregistrées (S1 et S2, 1,4 Mo), servies par les fichiers statiques du Worker.
- `.gitignore` : `data/replay-evals/` (les réponses des comparaisons de modèles, 4 Mo, rejouables en local).
- `pnpm-lock.yaml` : régénéré par `pnpm install` (dépendances du Worker : `@popilot/world-data`, `@popilot/popilot-api`, `@modelcontextprotocol/server`).
- `scripts/v2/orchestration-eval.ts`, `scripts/v2/smoke-orchestration.ts` (nouveaux) ; `docs/v2/brancher-claude-code.md` (nouveau) ; `docs/v2/architecture.md` § 19 (nouveau) et § 16.
- **Pas touché** : la passerelle (`apps/shell/worker` : le signal `/internal/nudge` y est déjà, livré par les outils sources), `apps/popilot` (le front), `packages/ui`, `packages/popilot-api` (lu, importé tel quel).

## Ce qui reste

- **La priorisation sur les tickets de la V2** (décision ci-dessus) : au front, le panneau capacité et MoSCoW de l'écran Priorisation lit `GET /api/tickets` (`cycle`) ; puis, si Blaise le veut, recalculer les scores du cœur sur les demandes et groupes de la V2 (vague 3, plus d'une journée, empreintes du score à réenregistrer).
- **S3 en rejeu** : la lecture et le rattachement sont enregistrés pour Haiku et Opus dans `data/replay-evals`, pas le lot ; S3 se joue en hybride avec le code d'accès (environ 0,4 $) ou s'enregistre par `node scripts/v2/orchestration-eval.ts S3 --mode record --promote` (environ 0,5 $).
- **La revue hebdomadaire** est réglable mais ne se lance pas d'elle-même : elle est pour le Claude Code du PO (tuto). La consolidation à l'horaire se déclenche à l'alarme horaire du monde.
- **Les mails d'alerte de la garde** attendent le geste de Blaise (portage, § 11) ; **le plan Workers Paid** reste recommandé (une étape du lot dépasse 10 ms de CPU, comme celles de la V1).
- **Revue « jury » des brouillons et des tickets** (vague 3) : nos mesures notent les règles, pas l'écriture ; une relecture humaine des 15 brouillons de S1 et S2 est la suite naturelle.
