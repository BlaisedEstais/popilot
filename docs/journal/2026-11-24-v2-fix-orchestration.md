# 24/11/2026 : vague 3, corrections de l'orchestration

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/v2-fix-orchestration`, branche `feat/v2-fix-orchestration` (partie de `main` 73abd6e). Mission : les défauts de la revue jury du 24/11 ([`../revues/2026-11-24-jury-v2.md`](../revues/2026-11-24-jury-v2.md)) qui reviennent à l'orchestration, d'après [`../chantiers/v2-vague-3-corrections.md`](../chantiers/v2-vague-3-corrections.md). Référence mise à jour : [`../v2/architecture.md`](../v2/architecture.md) § 19 (paragraphe « Vague 3 »), [`../../packages/popilot-api/README.md`](../../packages/popilot-api/README.md) (section « Vague 3 »).

## Le contrat, en premier (commit 273d7e9, poussé avant le reste)

Champs et routes nouveaux de `@popilot/popilot-api`, chacun avec une valeur par défaut (une réponse d'avant se lit encore), implémentés aussi par le jeu de démonstration :

- `Step.original` (`model`, `usd`, `ms`, `tokens`) et `Run.original` (`usd`, `ms`) : ce qu'a coûté l'appel d'origine d'une réponse rejouée ;
- `Dashboard.errors` (`steps`, `runs`, `last`), `Dashboard.alerts` (`AlertSchema`, `kind: 'churn'`), `llmops.original`, `charts.originalCostByStep` ; `Arrival.outcome` gagne `churn`, `Arrival.alertId` ;
- `Group`, `TicketSummary` : `accountCount` et `arrEur` = **clients seulement**, `prospectCount` et `prospectArrEur` à part ; `ReviewGroup.stats` : `prospects`, `prospectArrEur`, `pending`, `rejected` ;
- `ReviewGroup.stake` (rang, « à regarder », ARR, échéance, raison) et `rejected` ; éléments : `rejected`, `rejectedAt` ; élément ticket : `reason` ; `Draft.delivery.state` gagne `rejected` ;
- routes `POST /api/review/items/:id/reject` et `POST /api/review/groups/:id/reject` (`{ rejected, comment? }`), `GET /api/priorities` (`PrioritiesSchema`, constructeur pur `buildPriorities`), `GET /api/copilot/questions` ; `ScenarioInfo.recorded` ; `LiveEvent.worldAt`.

## Les défauts, du plus grave au moins grave

| Défaut | Fait | Où |
|---|---|---|
| 💣 1 Priorisation sur la V1 | `GET /api/priorities` : capacité du cycle (64, Must ≤ 38,4, Must + Should ≤ 51,2) et charge par MoSCoW, la même que `GET /api/tickets` et la carte « Arbitrer » ; les horizons avec leurs versions, rangs renumérotés 1, 2, 3… ; les tickets hors roadmap ; « ce qui a bougé » lu dans les lots de la V2 (avant / après : horizon, MoSCoW, priorité, rang ; raison ; en attente, refusé, groupe d'« À valider ») ; le RICE du ticket V2. Le constructeur est pur et partagé (`buildPriorities`), le jeu de démonstration s'en sert aussi. La V1 (`/api/prioritization`) reste là, comme éclairage (phrase `lighting` pour l'écran) | `packages/popilot-api/src/priorities.ts`, `views.ts` (`prioritiesView`, `movesView`) |
| 💣 2 Rejeu hors du chemin | S3 enregistré et ajouté à `RECORDED_SCENARIOS` (un scénario non enregistré demande le code : 403) ; `ScenarioInfo.recorded` ; les questions suggérées du copilote dans le monde V2 enregistrées (`GET /api/copilot/questions`, session `scripts/v2/record/copilote-v2.json`) ; le message d'un rejeu manquant renvoie au code d'accès (« saisissez le code d'accès (Réglages › Code d'accès)… »), plus jamais à « Hybride » dans POpilot (la V1 garde le sien) ; l'avis libre de Jalon non enregistré : étape en avertissement « Pas encore lu : … saisissez le code d'accès… », pas une erreur | `requester.ts`, `copilot-questions.ts`, `packages/ai/src/model.ts` (`replayMissHint`), `worker-ai.ts`, `engine.ts` |
| 💣 3 Résumé illisible | Une raison par ticket, après son titre (la raison de l'arbitrage, sinon « priorité inchangée, … » donnée par le modèle, sinon le fait nouveau), puis les champs en liste, avant barré → après, sans parenthèse répétée ; « Rattachée à » seulement si une demande du lot arrive dans le groupe ; plus de ligne « Inchangé » à côté de « Mis à jour » (la raison du modèle devient la raison du ticket). Le rendu des `~~` et des listes est au front | `review.ts` (`buildReview`), `reprioritize-apply.ts` |
| 🔥 2 Gratuit et instantané | Le coût, la durée et les jetons d'origine (déjà dans chaque enregistrement) passent au journal des appels (`LedgerEntry.original`), au résumé d'un appel (`AiCallMeta.original`), à l'étape (`Step.original`), au fil (`Run.original`) et au tableau de bord (`llmops.original` : appels, dollars, latence médiane et à 95 % d'origine ; `charts.originalCostByStep`) | `packages/core/src/ledger.ts`, `api.ts`, `packages/ai/src/model.ts`, `client.ts`, `engine.ts`, `events.ts`, `views.ts` |
| 🔥 3 « 0 erreur » | `Dashboard.errors` compte les étapes et les fils en erreur (et dit la dernière) | `views.ts` |
| 🔥 4 Comptes et ARR | Une définition : « comptes » = clients, « ARR concerné » = leur ARR ; les prospects à part avec leur ARR potentiel, partout (groupes, tickets, priorisation, statistiques et texte d'« À valider » : « 2 clients (173 k€ d'ARR) + 3 prospects (333 k€ potentiels) ») | `views.ts` (`splitAccounts`, `reviewAccounts`), `product.ts` (`accountsPhrase`), `review.ts` |
| 🔥 5 Résiliation lue comme éloge | Un formulaire de résiliation, ou une lecture `churn` sans demande : enrichi quand même (compte, plan, ARR, AM), signalé au customer success (`Dashboard.alerts`, `Arrival.outcome = 'churn'`), sans demande, ticket ni brouillon. Détecté par le code sur le formulaire : la lecture ne change pas (pas d'empreinte de plus) | `engine.ts` (`isChurn`, `churnStep`) |
| 🔥 6 L'agent nie l'injection | Le rédacteur de tickets ne reçoit plus un signal « injection » nu : la demande est marquée `consigne_retiree`, et une règle dit que POpilot l'a retirée en amont, sans effet, à ne pas commenter | `packages/ai/src/pipelines/orchestration/tickets.ts` |
| 🔥 7 Tickets sans story | Une version qui entre dans le cycle sans user story en reçoit une (tâche `write_ticket_story`, Opus, une étape « User story de JAL-135 » du lot), proposée dans « À valider » (champs « user story » et « critères d'acceptation » ajoutés) | `batch.ts` (`storyPhase`, `storyFromOutput`), `tickets.ts`, `config.ts` |
| 🔥 9 Pas trié par enjeu | `ReviewGroup.stake` : « à regarder » (une priorité qui change, une consigne cachée, un ticket déplacé pour la capacité, un brouillon à revoir), ARR des clients puis potentiel des prospects, échéance la plus proche (renouvellement, décision d'un prospect, dans les 120 jours) ; la liste est triée ainsi, les groupes décidés en dernier | `review.ts` (`stakeOf`, `byStake`), `views.ts` (`orderedReview`) |
| 🔥 10 Un groupe en mélange deux | Un groupe d'« À valider » par sujet : un groupe de demandes et ses tickets ; une arrivée à deux demandes donne sa demande à chaque sujet, son brouillon va au premier ; deux sujets ne se rejoignent que par un ticket commun ou par la capacité. La mesure de cohésion contre la vérité accepte un élément dans deux groupes. La faute « través » venait d'une sortie enregistrée : réenregistrée | `review.ts`, `test/eval-metrics.ts` |
| 🔥 11 Rangs à trous | Les rangs de l'écran Tickets sont renumérotés par horizon (un ticket à deux versions dans le même horizon ne prend qu'un rang) ; ceux de la priorisation le sont par version ; un refus remet les rangs à plat | `views.ts` (`ViewContext.rankOf`), `priorities.ts` (`renumberRoadmap`) |
| 🔥 13 Garde-fous de charge | Compteur exact dans le garde global (`CostGuard.hit`, une table SQLite, fenêtre fixe) : 10 essais de code par minute et par adresse (la liaison `ACCESS_LIMIT` reste en premier filtre ; elle est par emplacement et approximative), 6 tests par dix minutes et par adresse sans code, 400 tests par jour pour la démo (un test compte quand il démarre, pas quand il est refusé) ; `?rythme=rapide` réservé au code d'accès. « Réinitialiser » est à la passerelle (chantier shell) : non touché ici | `cost-guard.ts`, `index.ts`, `routes.ts` |
| m1 « (s) » | Pluriels écrits par le code (`plural`) dans les étapes, le lot, « À valider », les indicateurs | `product.ts`, `batch.ts`, `engine.ts`, `views.ts` |
| m3 Anglais | Horizons, MoSCoW, priorités, statuts en français dans les changements, les étapes et les textes donnés aux brouillons (« horizon short » n'y arrive plus) ; « RICE · portée (comptes) » ; « environ 4,50 $ avec Claude Code » | `batch.ts`, `reprioritize-apply.ts`, `review.ts` |
| m5 Historique de JAL-165 | Plus de « Créé par POpilot · 09:00 » inventé avant l'entrée du lot | `views.ts` (`ticketDetail`) |
| m6 Horloge | Le lot avance l'horloge du monde à sa date (deux minutes après la dernière arrivée), ses étapes sont datées après lui ; chaque événement porte `worldAt` (l'en-tête du front peut le suivre) | `batch.ts`, `events.ts`, `engine.ts` |
| m7 Signature | La proposition de réponse au client d'un brouillon à l'AM est signée de l'AM (consigne, et contrôle du code avec une ronde de réparation) | `drafts.ts` |
| m12 Émergents à une voix | « Émergent » demande deux demandes de deux comptes au moins | `views.ts` |
| m14 Brouillon à Julien Morel | Les faits donnés au rédacteur disent le cycle et ses dates (« au programme du cycle en cours (Cycle hiver : 30/11/2026 → 08/01/2027) »), « prêt à démarrer, le développement n'a pas commencé », et qu'un arbitrage est « proposé, pas encore validé par le PO » | `batch.ts` (`draftInput`) |
| m15 Commentaire sur un brouillon | Il ne devient plus une « suite sur JAL-157 » : « Remarque sur le brouillon à … : retouchez-le (« Modifier ») avant de le valider, ou refusez-le » | `review.ts` (`comment`) |
| m19 Refuser | `POST /api/review/items/:id/reject` et `…/groups/:id/reject` : un changement de ticket défait (le ticket d'avant, ses entrées de roadmap remises ; un ticket créé retiré en `dropped`, sorti de son groupe), un brouillon jamais posté (`rejected`), une demande `rejected` qui ne compte plus ; commentaire facultatif gardé sur le groupe ; refus repris = changement rétabli ; valider un élément refusé reprend d'abord le refus ; la dernière validation avance quand tout est décidé | `review.ts` (`applyRefusal`, `rejectItem`, `rejectGroup`, `settle`) |

## Non réglé, et pourquoi

- **🔥 13 (b), limite sur « Réinitialiser »** : la route est à la passerelle (`apps/shell/worker`, `POST /_world/reset`), que ce chantier ne déploie pas. Les tests en direct, eux, sont limités (ci-dessus) : une boucle « réinitialiser, tester » bute sur la limite des tests. Le plan Workers Paid reste une décision de Blaise.
- **Le copilote lit toujours l'état de la V1** (« 159 retours · 27 besoins », le nom « Boussole » dans sa consigne) : le brancher sur la V2 changerait ses outils et toutes ses empreintes, et sa consigne est partagée avec la V1 (plan B, ses tests attendent ses réponses enregistrées). Ses quatre questions suggérées se rejouent maintenant dans le monde V2 ; ses chiffres sont ceux de ce qu'il lit. Le front peut dire « lit la base de la V1 ».
- **S2, regroupement « ESN »** (Altimance et Néréis réunis par segment dans la vérité) : écart gardé du chantier d'orchestration, POpilot regroupe par sujet.
- **S3, JAL-135** : le modèle le monte d'un cran (2 → 3, Must du T1, hors du cycle) parce que Navéo, prospect Enterprise à 244 800 € potentiels, fait des journaux de connexion une condition de son appel d'offres daté du 15/02 ; la vérité le laisse à 2. Défendable (un cran, cycle intact, à valider), gardé et dit dans le test de rejeu.
- **La revue hebdomadaire automatique** : toujours pour le Claude Code du PO (tuto), pas lancée par POpilot.

## Le réenregistrement

Après la fusion de `main` (deck et doc, puis les corrections du front) et de `feat/v2-fix-outils` (titre d'AM de Sarah Benali et Thomas Nguyen, qui entre dans le prompt d'un brouillon), tout en local sous Node (`node scripts/v2/orchestration-eval.ts S1 S2 S3 --mode record`), puis le copilote par le Worker local (`pnpm v2:dev` en mode `record`, `node scripts/v2/record.ts scripts/v2/record/copilote-v2.json`) :

1. S1, S2, S3 une première fois (1,14 $) : S1 et S2 sans écart nouveau ; S3 (jamais enregistré en entier) avec trois écarts de lecture et de routage. La lecture de S3-01 (Haiku) prenait « nous suspendons l'extension » pour la demande et S3-03 lisait une demande claire comme floue : ces deux lectures relancées (la mesure de la veille, avec la même consigne, les trouvait justes) ; la note commerciale de Julien Morel n'avait pas d'adresse, d'où un brouillon « à null » : corrigé dans le code (`fromNote` prend l'adresse dans l'équipe). S3 relancé (0,20 $) : un seul écart, JAL-135 (ci-dessus).
2. Relecture du contenu (ci-dessous), puis deux corrections de consigne qui changent les empreintes, et S1, S2 réenregistrés (0,68 $), puis S1, S2, S3 (0,94 $).
3. Le copilote : quatre questions, neuf réponses (0,16 $).
4. Les enregistrements orphelins (anciennes consignes) retirés : `data/replay` garde, pour les tâches de la V2, exactement les 85 réponses que S1, S2 et S3 relisent (25 lectures, 19 rattachements, 3 tickets créés, 15 mises à jour, 3 repriorisations, 1 story, 19 brouillons) ; celles de la V1 ne bougent pas.

Résultat contre la vérité terrain (`evals/rapports/2026-11-23-orchestration-vague3.md`) : **S1 tout juste ; S2 tout juste sauf « ESN » (6 / 7) ; S3 tout juste sauf JAL-135 (4 / 5 mises à jour)**. En rejeu : 85 appels sur 85 rejoués, 0 $.

## Relu comme un PM senior (contenu réenregistré)

Lu en entier (`--contenu` du script d'évaluation) : les 33 brouillons de S1, S2, S3, les explications des groupes d'« À valider », les mises à jour de tickets (raison, contexte, questions ouvertes, justification avant / après), les stories écrites ou proposées (JAL-135 à l'entrée du cycle ; JAL-165 et JAL-166 créés).

- Bien : le routage (AM, collègue, self-serve, question ouverte, commercial) et le « ce que tu peux dire / ce que tu ne dois pas dire » ; les dates justes (« au programme du cycle d'hiver (30/11/2026 → 08/01/2027) », « le développement n'a pas commencé ») ; l'arbitrage proposé dit « pas encore validé » dans les brouillons aux collègues ; la consigne cachée de Mobiloo dite « ignorée et sans effet » (plus de démenti, 🔥 6) ; la résiliation de Clé de Sol signalée, sans brouillon.
- Corrigé dans les consignes après relecture : la user story s'écrivait « afin de je puisse produire… » (deux tickets sur trois) : description des trois parties (« lu après « afin de » : un infinitif ») et un contrôle du code avec une ronde de réparation ; les signaux passaient en anglais au rédacteur (« le signal « sales_blocker » ») : donnés en mots (« vente bloquée », « risque de départ », « enjeu chiffré ») ; « Mail de Hélène Vidal » : élision ; la proposition de réponse au client d'un brouillon à l'AM signée de l'AM (m7) ; la faute « jours non través » (une sortie de rattachement enregistrée) : relancée, disparue.
- Reste, mineur : quelques « En tant que administrateur » (l'élision est au gabarit du front, m2) ; une date ISO dans une justification (« la mise en production du 2026-11-26 ») ; des raisons d'arbitrage longues (elles disent tout : comptes, ARR, échéance, capacité). Aucun anglais, aucun identifiant interne, aucune promesse de date au client dans les brouillons relus.

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| Les règles nouvelles, avec l'oracle | `apps/popilot/worker/test/orchestration-vague3.test.ts` (S1 et S2) : priorisation V2 (même charge que les tickets, plafonds, rangs sans trou, JAL-135 « en attente ») ; « À valider » (pas de raison entre parenthèses par champ, pas de « Inchangé », jamais « n → n demandes », pas d'anglais écrit par le code, clients et prospects à part, ordre par enjeu, story de JAL-135) ; refus d'un ticket (défait puis rétabli, charge du cycle), d'un groupe avec un ticket créé (retiré, brouillons jamais postés, dernière validation qui avance) ; résiliation de Clé de Sol (`churn`, enrichie, alerte, 0 étape en erreur) ; un groupe d'« À valider » par sujet | 5 tests verts |
| S1, S2, S3 en rejeu, contre la vérité | `orchestration-replay.test.ts` (les trois scénarios de `RECORDED_SCENARIOS`, la couche IA du Worker, aucune réponse manquante) | vert ; écarts gardés : « ESN » (S2), JAL-135 (S3) |
| Le dépôt | `scripts/lourd.sh pnpm check` | vert : 568 tests (68 fichiers) et ceux des paquets (5, 46, 3, 7), types, Biome, build |
| La V1 | `scripts/lourd.sh pnpm e2e` | 25 sur 25 (1,5 min) |
| Bout en bout, local | `pnpm v2:dev` (port 8797), `node scripts/v2/smoke-orchestration.ts http://localhost:8797 --scenarios=S2,S3` | tout vert : S1 joué en 54 s au rythme normal, 23 / 23 rejoués ; priorisation, refus, 0 erreur ; les quatre questions du copilote rejouées ; S2 (13 / 13, 40 / 40 rejoués, 185 s), S3 (6 / 6, 22 / 22, 53 s) |
| À l'écran, sur le vrai Worker | `node scripts/v2/captures-fix-orchestration.ts` (S2 en rejeu dans un monde neuf), captures regardées : [`../v2/captures-fix-orchestration/`](../v2/captures-fix-orchestration/) | coût d'origine sur chaque étape (« rejoué · 27,9 s · 0,072 $ d'origine »), « Coût par étape » au prix d'origine, « 0 erreur » juste ; « Signalé à une autre équipe : Résiliation : Clé de Sol Productions » ; « À valider » trié par enjeu (« 1 à regarder · 154 k€ d'ARR », « décision de Groupe Teknéo le 15/12 »), « Tout refuser » ; Priorisation V2 (« Must 28 / 38,4 », « Ce qui a bougé 1 dont 1 à valider », rangs 1, 2, 3) ; « Départ · signalé au CS » dans Nouveaux retours |
| En ligne | `scripts/lourd.sh pnpm v2:deploy --only=popilot` (version 97b99989, 4,5 Mo, démarrage 176 ms), puis `node scripts/v2/smoke-orchestration.ts https://popilot.btdestais-615.workers.dev --scenarios=S2,S3` | tout vert : S1 (55 s, 23 / 23 rejoués), S2 (13 / 13, 40 / 40, 186 s), S3 (6 / 6, 22 / 22, 54 s), 0 étape en erreur, copilote rejoué, refus, priorisation ; garde des coûts du jour : 0 $ |
| Les autres smokes, en ligne | `smoke`, `smoke-portage`, `smoke-outils-sources`, `smoke-outils-jalon` sur l'adresse déployée | « All checks passed » pour les quatre |
| Limite du code d'accès, en ligne | 13 essais faux d'affilée avec `curl` | 10 fois 401, puis 429 dès le 11ᵉ |

## Coût API du chantier

**3,12 $** en appels réels (budget : 10 $), tous en local, aucun sur la démo déployée :

| Quoi | Coût |
|---|---|
| S1, S2, S3, premier enregistrement | 1,14 $ |
| S3, deux lectures relancées | 0,20 $ |
| S1, S2 après la consigne de la story et la relance du rattachement « través » | 0,68 $ |
| S1, S2, S3 après les signaux en mots et l'élision | 0,94 $ |
| Copilote, quatre questions (neuf réponses) | 0,16 $ |

Ensuite tout se rejoue à 0 $ : 85 réponses de la V2 et 9 du copilote dans `data/replay`.
