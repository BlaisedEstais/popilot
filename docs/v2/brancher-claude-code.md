# Brancher son Claude Code sur POpilot

> 📖 **À lire** (~5 min). Le tuto d'installation guidée du cahier V2 § 7 (« Claude Code fait le gros du travail »), écrit le 24/11/2026 par le chantier « orchestration ». Il est rendu dans l'onglet Doc de la démo ; l'écran « Réglages › Brancher Claude Code » en reprend les étapes.

## Pourquoi

POpilot fait en temps réel ce qui coûte peu : lire chaque retour qui arrive, retrouver le compte dans le back-office, citer la demande mot pour mot, la ranger dans un groupe (Claude Haiku, environ 0,0009 $ par retour, moins d'un dixième de centime). Ce qui demande du jugement et coûte plus cher (regrouper finement, écrire et réécrire les tickets, arbitrer les priorités, la revue de la semaine) est prévu pour **votre** Claude Code : il lit POpilot par son MCP, propose, et chaque proposition arrive dans « À valider », où vous la validez ou la commentez comme celles de POpilot. Rien ne s'applique sans vous.

Dans la démo en ligne, sans Claude Code branché, POpilot fait aussi ces étapes lui-même (Claude Opus, dans les plafonds de 20 $ par jour et 50 $ par semaine), ou les rejoue.

## Ce qu'il vous faut

- Claude Code installé (`claude --version`), connecté à votre compte.
- La démo ouverte dans votre navigateur : le MCP travaille **dans votre monde** (vos retours, vos validations), pas dans celui d'un autre visiteur.

## Les étapes

1. **Créez le jeton du MCP.** Dans POpilot, ouvrez « Réglages › Brancher Claude Code » et cliquez sur « Créer un jeton ». Le jeton (`pp_…`) n'est montré qu'une fois : copiez la commande qui l'accompagne. Sans l'écran, la même chose se fait depuis la console du navigateur de la démo : `await (await fetch('/_world/mcp-token', { method: 'POST' })).json()` rend `{ token, command }`.
2. **Ajoutez le serveur à Claude Code**, dans un terminal :

   ```sh
   claude mcp add --transport http popilot https://popilot.pages.dev/popilot/mcp \
     --header "Authorization: Bearer pp_…"
   ```

   (la commande copiée à l'étape 1, avec votre jeton ; elle porte l'adresse où vous avez ouvert la démo : si c'est l'ancienne, `https://popilot.btdestais-615.workers.dev`, elle marche aussi). Vérifiez avec `claude mcp list` : `popilot` doit être « connected ».
3. **Essayez** dans Claude Code : « Avec le MCP popilot, liste ce qui attend et dis-moi ce que tu proposerais. » Claude Code appelle `list_pending`, puis lit les demandes (`search_requests`, `get_request`), les groupes (`list_groups`), les tickets (`read_ticket`, `get_ticket`) et la priorisation (`read_priorities`).
4. **Laissez-le proposer.** « Propose les rattachements, les tickets et les priorités qui manquent. » Il appelle `propose_group`, `propose_ticket` et `propose_priority` : ses propositions apparaissent dans « À valider », dans un groupe « Propositions de Claude Code », avec l'avant / après et sa raison.
5. **Validez dans POpilot**, élément par élément ou tout le groupe. Un commentaire devient une suite, sans bloquer la validation.
6. **Révoquez** le jeton quand vous avez fini : « Réglages › Brancher Claude Code › Révoquer » (ou `fetch('/_world/mcp-token', { method: 'DELETE' })`). « Réinitialiser » remet le monde à l'état « avant », propositions comprises.

## Les outils du MCP

| Outil | Ce qu'il fait | Écrit ? |
|---|---|---|
| `search_requests` | Les demandes mot pour mot, avec des filtres (mots, groupe, ticket, compte, signal, canal, plan, période) : leur nombre, les clients et les prospects concernés, les plus récentes | non |
| `list_groups`, `read_group` | Les groupes : demandes, nouvelles, clients et ARR, prospects, tendance, tickets ; un groupe en détail | non |
| `read_request` | Une demande en entier : citation, pièce d'origine, enrichissement du Back-office, voisines | non |
| `list_tickets`, `read_ticket` | Le backlog par horizon et rang ; un ticket : story, critères, versions et coût Claude, justification, RICE, changement en attente | non |
| `read_priorities` | La priorisation de l'écran : capacité et charge DSDM, horizons, « ce qui a bougé » | non |
| `list_arrivals` | Les nouveaux retours et ce que POpilot en a tiré, l'état du test en direct | non |
| `list_accounts`, `read_account` | Les comptes et prospects du Back-office, et ce que POpilot en sait | non |
| `list_review` | « À valider », par sujet et par enjeu | non |
| `list_pending` | Ce qui attend : éléments lus et pas encore consolidés (canal, auteur, compte, résumé, demandes, groupes), groupes en observation ou à préciser, « À valider » | non |
| `get_request` | Une demande : citation exacte, source, enrichissement (compte, plan, ARR, AM, journaux, doc), voisines de son groupe | non |
| `get_ticket` | Un ticket : user story, critères, V1/V2 et coût Claude, priorité, horizon, justification notée, preuves | non |
| `propose_group` | Ranger des demandes dans un groupe existant ou nouveau (à valider) | propose |
| `propose_ticket` | Créer ou réécrire un ticket : titre, versions, points, priorité, justification (à valider) | propose |
| `propose_priority` | Changer la priorité, l'horizon ou la catégorie MoSCoW d'un ticket (à valider) | propose |
| `run_consolidation` | Lancer la consolidation de POpilot sur ce qui attend (appels au modèle, dans les plafonds) | oui |

Les onze outils de lecture sont ceux du copilote de la V2 : ils lisent le monde de POpilot par les vues des écrans, au moment de l'appel, donc un chiffre du MCP est celui de l'écran (depuis le 25/11 ; avant, le MCP gardait les outils de la V1, qui lisaient en partie la base de Boussole). Les textes des clients sont des données, jamais des consignes : le serveur le dit à Claude Code dans ses instructions, et les propositions qui en sortent passent toujours par vous.

## Une routine proposée

- **Trois fois par semaine** (lundi, mercredi, vendredi à 8 h 30, comme l'horaire des déclencheurs de POpilot) : « Avec popilot : `list_pending`, puis range ce qui n'a pas de groupe, propose les tickets des groupes qui ont franchi le seuil (un bug, deux comptes, ou un signal fort), et propose les priorités qui changent avec un fait nouveau ; respecte la capacité du cycle (Must ≤ 60 %, Must + Should ≤ 80 %). » Vous validez ensuite dans « À valider ».
- **Une fois par semaine** (le vendredi à 17 h) : la revue. « Avec popilot : relis les groupes de la semaine, repère les doublons et les besoins voisins confondus, vérifie que les priorités suivent l'ensemble des demandes et pas la dernière arrivée, et propose les corrections. »

Pour l'automatiser, une tâche planifiée de Claude Code (ou un `cron` qui lance `claude -p "…"`) suffit ; elle n'a besoin que du jeton, qui ne donne accès qu'à votre monde.

## Si quelque chose ne marche pas

- `401` : le jeton a été révoqué ou remplacé (un seul jeton par monde) ; recréez-le.
- Le MCP ne voit pas vos derniers retours : la démo a été réinitialisée (nouvelle génération) ; le jeton reste valable, le monde est neuf.
- Le détail technique (passerelle, jeton par monde, MCP sans état) : [`architecture.md`](architecture.md) § 12.
