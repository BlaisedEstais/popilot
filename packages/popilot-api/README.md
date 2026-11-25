# @popilot/popilot-api : le contrat entre les écrans de POpilot et son Worker

> 🤖 **Mémoire des agents.** Écrit par le chantier « front de POpilot » le 23/11/2026 (consigne : [`docs/chantiers/v2-vague-2.md`](../../docs/chantiers/v2-vague-2.md), section « Front de POpilot »). Le chantier d'orchestration l'implémente dans `apps/popilot/worker` ; le front (`apps/popilot`) le lit. Toute évolution passe par ce paquet : schéma, route, puis les deux implémentations.

## Ce qu'il contient

| Fichier | Contenu |
|---|---|
| `src/views.ts` | Les schémas zod des vues et des corps d'actions des nouveaux écrans : tableau de bord (étapes, cockpit, chiffres, graphiques, LLMOps), test en direct, nouveaux retours, demandes, groupes, tickets (user story, critères, V1/V2 et coût Claude, horizon, justification), « À valider » (groupes, éléments, brouillons, commentaires), réglages (déclencheurs, MCP et jetons, code d'accès), garde des coûts |
| `src/live.ts` | Le journal numéroté d'`AgentWorld` (format du portage), les événements du tableau de bord qui y passent (`LiveEvent`, `encodeEvent`, `decodeEntry`) et les messages du WebSocket `/ws` |
| `src/routes.ts` | La table des routes (`ROUTES` : méthode, chemin, corps, réponse) |
| `src/common.ts` | Dates du calendrier de la démo, canaux, sources (et leur adresse fictive : `sourceUrl`), compte enrichi |
| `src/v1.ts` | Le seul point de contact avec le cœur de la V1 (`@popilot/core`) : types et calculs de la priorisation, du ledger et du copilote |
| `src/client.ts` | L'interface `PopilotApi` que les écrans emploient, `ApiError` |
| `src/http.ts` | L'implémentation HTTP (la seule construite pour la production) : `/popilot/api/…`, `/popilot/ws`, `/_world/reset` de la passerelle ; chaque réponse validée |
| `src/demo/` | Le jeu de démonstration : le monde de `@popilot/world-data` dans le navigateur, et un test en direct simulé au rythme réel (scénario S1). Jamais dans un build de production |

## Ce que l'orchestration doit implémenter

Toutes les routes de `ROUTES`, sous le Worker `popilot-agent` (la passerelle les sert sous `/popilot`). Erreurs : `{ error: { code, message } }`, le message en français.

| Route | Écran | Notes |
|---|---|---|
| `GET /api/dashboard` | Tableau de bord | vue complète au numéro `seq` du journal |
| `GET /api/journal?since=`, `GET /ws` | Tableau de bord, barre latérale | **déjà là (portage)** : le journal numéroté d'`AgentWorld` ; l'orchestration y écrit ses entrées `popilot.<événement>` (`popilot.run`, `popilot.test`, `popilot.pipeline`, `popilot.arrival`, `popilot.review`, `popilot.data`, `popilot.costs` : `encodeEvent` de `live.ts`) ; les `run.*` des tâches de la V1 arrivent aux écrans comme un événement `task` |
| `GET /api/scenarios`, `GET /api/live-test`, `POST /api/live-test` | Tableau de bord | 409 `world_used` si le monde a déjà servi ; 403 `access_required` pour `libre` sans code |
| `GET /api/arrivals` | Nouveaux retours | |
| `GET /api/requests`, `GET /api/requests/:id` | Demandes | `quote` = sous-chaîne exacte de `sourceText` |
| `GET /api/groups`, `GET /api/groups/:id` | Groupes | `weekly` : 8 semaines, la plus ancienne d'abord |
| `GET /api/tickets`, `GET /api/tickets/:id` | Tickets | |
| `GET /api/review`, `POST /api/review/groups/:id/validate`, `POST /api/review/items/:id/validate`, `POST /api/review/groups/:id/comments`, `PATCH /api/review/items/:id` | À valider | une validation renvoie le groupe à jour ; un élément validé part vers son outil (réponse, brouillon, note) et `draft.delivery` le dit |
| `GET /api/settings`, `PUT /api/settings` | Réglages | déclencheurs, adresse et outils du MCP, plafonds |
| `GET`, `POST`, `DELETE /api/access` | Réglages | **déjà là (portage)** |
| `GET /api/costs` | Coûts, barre latérale | **déjà là (socle)** |

## Vague 3 (24/11/2026) : ce que le contrat ajoute

Écrit par le chantier « corrections de l'orchestration » (`feat/v2-fix-orchestration`), d'après la revue jury du 24/11 ([`docs/revues/2026-11-24-jury-v2.md`](../../docs/revues/2026-11-24-jury-v2.md)). Les champs nouveaux ont une valeur par défaut dans les schémas : une réponse d'avant se lit encore.

| Où | Champ ou route | Pour |
|---|---|---|
| `Step` | `original` : `{ model, usd, ms, tokens }` ou null | 🔥 2 : « rejoué · coût d'origine 0,031 $ · 2,4 s » (le rejeu coûte 0 $ et prend quelques ms) |
| `Run` | `original` : `{ usd, ms }` ou null | idem, pour la ligne du fil |
| `Dashboard` | `llmops.original` (`calls`, `usd`, `latency`), `charts.originalCostByStep` | 🔥 2 : coût et latence d'origine des réponses rejouées |
| `Dashboard` | `errors` : `{ steps, runs, last }` | 🔥 3 : jamais « 0 erreur » avec une étape en erreur |
| `Dashboard` | `alerts` (`AlertSchema`, `kind: 'churn'`) ; `Arrival.outcome` gagne `churn`, `Arrival.alertId` | 🔥 5 : une résiliation, signalée au customer success, sans demande |
| `Group`, `TicketSummary`, `PriorityRow` | `accountCount` et `arrEur` = **clients seulement** ; `prospectCount`, `prospectArrEur` à part | 🔥 4 : une seule définition de « comptes » et d'« ARR concerné » (« 2 clients, 174 k€ + 3 prospects, 333 k€ potentiels ») |
| `ReviewGroup.stats` | `accounts`, `arrEur` = clients ; `prospects`, `prospectArrEur`, `pending`, `rejected` | idem, et le refus |
| `ReviewGroup` | `stake` (`rank`, `lookAt`, `arrEur`, `prospectArrEur`, `dueAt`, `dueLabel`, `reason`) ; la liste de `GET /api/review` est triée par enjeu | 🔥 9 : « À regarder » d'abord, puis l'ARR concerné, puis l'échéance |
| `ReviewGroup`, éléments | `rejected`, `rejectedAt` ; `Draft.delivery.state` gagne `rejected` ; un élément ticket gagne `reason` (la raison, une fois) | m19, 💣 3 |
| Routes | `POST /api/review/items/:id/reject`, `POST /api/review/groups/:id/reject` (`{ rejected, comment? }`) | m19 : « Refuser » (défait le changement de ticket, ne poste pas le brouillon, demande `rejected`) |
| Route | `GET /api/priorities` (`PrioritiesSchema`, constructeur pur `buildPriorities` de `priorities.ts`) | 💣 1 : capacité et MoSCoW du cycle, horizons, rangs renumérotés, « ce qui a bougé », sur les tickets de la V2 ; la V1 (`/api/prioritization`) reste l'éclairage |
| `ScenarioInfo` | `recorded` | 💣 2 : le menu ne propose sans code que les scénarios enregistrés |
| Route | `GET /api/copilot/questions` (`questions`, `freeAsk`) | 💣 2 : les suggestions du copilote seulement enregistrées ; message « code d'accès » pour le reste |
| `LiveEvent` | `worldAt` (facultatif) | 🔥 1, m6 : l'horloge du monde portée par chaque événement, jamais l'heure réelle |

**Finitions (25/11/2026, seconde revue jury)** : `flagKind(flag)` (`views.ts`) dit ce qu'un drapeau d'élément demande au PO : `look` (« À regarder… », « Déplacé… » : compté dans la pastille, le bouton « dont N à regarder » et l'enjeu `stake.lookAt`), `security` (« Consigne cachée… » neutralisée : une note, jamais un enjeu), `info` (demande floue, question ouverte). L'écran et le Worker suivent cette seule règle ; `stake.reason` commence par « À regarder : <pourquoi> » quand `lookAt`. Côté cœur, `LedgerEntry.worldAt` (facultatif) date un appel à l'heure du monde.

La passerelle sert, hors de `/popilot` : `POST /_world/reset` (« Réinitialiser », 10 par minute et par monde, puis `429`) et `GET`, `POST`, `DELETE /_world/mcp-token` (le jeton du MCP, un par monde, montré une fois : portage).

Les vues de la V1 gardent leurs routes et les types du cœur (portage) : `GET /api/prioritization`, `PUT /api/prioritization/weights`, `POST /api/prioritization/snapshots`, `GET /api/prioritization/snapshots/:id`, `GET /api/ledger`, `GET /api/copilot`, `POST /api/copilot` (flux de messages de l'AI SDK). « Réinitialiser » est la route de la passerelle, `POST /_world/reset`.

## Envoi d'office des mails internes (25/11/2026)

Blaise : « les mails internes (pour les AM etc), tu peux auto-send ». Ce que le contrat ajoute, chaque champ avec une valeur par défaut (une réponse d'avant se lit encore) :

- `autoSend(draft)` : la règle, une fonction pure. Un brouillon pour un collègue (`mode` `colleague`, `am` ou `support`), envoyé par mail interne (`via.tool` `inbox`), où le contrôle du code ne trouve rien à redire (`problems` vide), part à la consolidation. Tout le reste (client, prospect, mention publique, question ouverte) attend le PO. `INTERNAL_DRAFT_MODES` liste les trois modes ; `autoSentFlag(to)` écrit le drapeau (« Envoyé d’office à Sarah Benali, AM », `flagKind` `info`).
- `Draft.auto` : vrai pour un mail parti d'office. Son élément est `validated` (à l'heure du lot), `draft.delivery.state` vaut `delivered` (« Envoyé d’office : mail envoyé »), et il ne se reprend, ne se refuse ni ne se retouche (409 `auto_sent`). L'écran le montre dans son groupe, pour information, sans bouton.
- `Dashboard.review.autoSent`, `LiveEvent` `review.counts.autoSent`, `ReviewGroup.stats.autoSent` : le nombre de mails partis d'office. `stats.drafts` ne compte plus que les brouillons à valider.

Le jeu de démonstration suit la même règle (S1 : Sarah Benali et Julien Morel).

## Le temps réel

Le tableau de bord lit `GET /api/dashboard` (qui porte `seq`, le dernier numéro du journal qu'elle inclut), puis ouvre `/popilot/ws` et envoie `{ type: 'since', seq }`. `AgentWorld` renvoie les entrées suivantes (`journal.since`), puis les nouvelles (`journal`), au format du portage `{ seq, at, runId, type, data }` ; le client les décode (`decodeEntry`). Chaque événement du tableau de bord porte un objet entier (un `run` avec toutes ses étapes, le `test`, le `pipeline`) : l'écran remplace ce qu'il a par identifiant, rien ne se perd après une coupure (le client se reconnecte et redemande depuis son dernier numéro), rien n'est montré deux fois (un numéro déjà vu est ignoré).

## Le jeu de démonstration

`createDemoApi({ speed })` (`@popilot/popilot-api/demo`) : l'état « avant » de `@popilot/world-data` (demandes, groupes, tickets, back-office, sources des outils), la priorisation de la V1 calculée par le cœur sur `data/demo/etat`, et le scénario S1 joué au rythme réel (une arrivée toutes les 10 s, chaque étape à la durée d'un appel), puis la consolidation qui écrit « À valider ». Les résultats du scénario sont écrits à la main dans `src/demo/s1.ts`, d'après le README des données (jamais d'après la vérité terrain, que seuls les tests chargent). `speed` accélère le temps pour les tests (`?vitesse=8` dans l'adresse de l'app).

## Vérifier

`scripts/lourd.sh pnpm --filter @popilot/popilot-api typecheck` et `scripts/lourd.sh pnpm --filter @popilot/popilot-api test` (client HTTP sur un faux `fetch`, jeu de démonstration de bout en bout).
