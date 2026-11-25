# Retours clients (`retours.app`)

> 🤖 **Mémoire des agents.** Écrit le 23/11/2026 par le chantier « outils sources » de la V2 (branche `feat/v2-outils-sources`). Le cahier [`docs/chantiers/v2-cahier.md`](../../docs/chantiers/v2-cahier.md) fait foi ; l'architecture commune : [`docs/v2/architecture.md`](../../docs/v2/architecture.md) § 5 (contrat d'une app) et § 6 (flux et signal).

L'outil de retours clients tout-en-un de Jalon, un des onglets du faux navigateur (cahier § 2) : les commentaires laissés dans l'appli avec le bouton « Votre avis », les réponses aux enquêtes NPS, les réponses aux formulaires (idées, résiliation, avis sur le nouveau Gantt) et les mentions publiques repérées sur les réseaux, le forum et les sites d'avis. POpilot le lit comme une vraie intégration : par son API, son flux de changements et son MCP, jamais par sa base.

## Ce qu'on y voit

- **Vue d'ensemble** (`#/jalon`) : le NPS de la dernière enquête et son écart avec la précédente, le volume, la note in-app moyenne, ce qui reste à lire ; la répartition par source (anneau) et par semaine (barres empilées) ; les derniers retours négatifs ; les campagnes NPS (score, envois, réponses, promoteurs, passifs, détracteurs des réponses commentées) ; les comptes qui parlent le plus.
- **Listes** (`#/jalon/retours`, `/in-app`, `/nps`, `/nps/<campagne>`, `/formulaires`, `/formulaires/<formulaire>`, `/reseaux`) : des cartes (source, note en étoiles ou score NPS coloré, texte, auteur, compte et plan), des filtres (source, note négative, neutre ou positive, à lire, archivés, compte) et la recherche (accents ignorés).
- **Un retour ouvert** à côté de sa liste (1/3–2/3, le panneau latéral de `@popilot/ui` ; « ← » sur un écran étroit) : `…/<id>` (`#/jalon/retours/c-1088`). Le texte et sa note, les réponses au formulaire, le client et son compte (avec le lien vers sa fiche du back-office, ouvert dans l'onglet Back-office), le contexte (page de Jalon et lien vers elle, campagne NPS, formulaire, plateforme et engagement), les réponses déjà faites (celles de POpilot marquées en cyan, la couleur de l’agent, celles du Claude Code du PO en violet), le composeur de réponse en pied de panneau et « Archiver ».
- **En direct** : chaque nouveau retour (test en direct, widget de Jalon) arrive sans recharger, marqué « Nouveau » jusqu'à ce qu'on l'ouvre, avec un toast « Ouvrir ».

Captures (1440 × 900, et 390 de large) : [`docs/v2/captures-outils-sources/`](../../docs/v2/captures-outils-sources/) (`feedback-*.png`).

## Les adresses (liens entre onglets, 24/11/2026)

Les adresses de `sourceUrl` (POpilot) sont servies telles quelles : `retours.app/jalon/commentaires/<c-…>` (montrée comme la liste « In-app »), `…/nps/<nps-…>`, `…/formulaires/<rep-…>`, `…/mentions/<men-…>` (liste « Réseaux et avis »), en plus de `…/retours/<id>` (le lien du widget de Jalon). Un retour inconnu donne « Retour … introuvable » dans le panneau ; une adresse inconnue, « Page introuvable ». Liens sortants : la fiche du compte (`admin.jalon.app/comptes/<ACC>`) et, pour un commentaire de l'appli web, la page de Jalon où il a été écrit (`jalon.app/projets/4402/gantt` : un projet du client, que Jalon dit absent de l'organisation de démo). Vérifié par `tests/v2/liens.spec.ts`.

## Données

- Amorcées depuis `@popilot/world-data/feedback` au premier accès d'un monde (une instruction `INSERT … SELECT … FROM json_each(?)` par sorte : 34 commentaires, 24 réponses NPS, 4 réponses de formulaire, 5 mentions), dans le Durable Object `FeedbackHub` du monde et de sa génération (« Réinitialiser » repart de l'état « avant »). Table `items` (une ligne par retour, l'enregistrement entier en JSON, au schéma de world-data), table `replies`, et le flux `changes` écrit dans la même transaction que chaque changement. Campagnes NPS, formulaires et plateformes restent en mémoire (ils ne changent pas).
- **Statut** : `new`, `read` ou `archived`. Celui de l'enregistrement pour un commentaire (les deux restent égaux), `read` pour les autres retours de l'état « avant », `new` pour une arrivée. Répondre à un retour nouveau le marque lu.
- **Comptes** : comme tout outil de retours, celui-ci connaît le nom et le plan du compte derrière un commentaire, une réponse NPS ou un formulaire (une synchronisation CRM : nom et plan seulement). Il les tire des données du back-office au chargement du module. Une mention publique n'a pas de compte : la retrouver reste le travail de POpilot.
- **Note et ton** : étoiles sur 5 (commentaire, avis, formulaire « nouveau Gantt ») : négatif jusqu'à 2, neutre à 3, positif à partir de 4 ; NPS sur 10 : détracteur jusqu'à 6, passif à 7 et 8, promoteur à 9 et 10. Un questionnaire de résiliation compte comme négatif.
- **Dates** : celles du calendrier de la démo, jamais l'heure réelle. Une arrivée garde la sienne ; une réponse, un changement de statut ou un commentaire du widget prend l'horloge de l'outil (le dernier moment qu'il connaît, plus une minute ; `@popilot/tool-kit/store`).
- **Identifiants à soi**, au-dessus de ceux des scénarios : commentaires du widget `c-5001` et suivants, réponses de formulaire tapées dans Jalon `rep-501` et suivantes, réponses `r-0001` et suivantes.

## API (sous `/feedback/` à la passerelle)

| Méthode et chemin | Ce que ça fait |
|---|---|
| `GET /api/health` | `{ ok, app, worker, world, generation }` (POpilot le vérifie dans le monde qu'il demande) |
| `GET /api/overview` | volumes par source (et nouveaux), campagnes NPS, note in-app moyenne et par semaine, volume par semaine et par source, derniers retours négatifs, derniers retours, comptes les plus présents |
| `GET /api/meta` | horloge, compteurs par source, campagnes, formulaires, plateformes, comptes vus (pour les filtres) |
| `GET /api/items?source=&account=&score=&status=&campaign=&form=&q=&limit=` | résumés unifiés, les plus récents d'abord : `source` = `comment`, `nps`, `form`, `mention` ; `score` = `negative`, `neutral`, `positive` ; `status` = `new`, `read`, `archived` ou `active` (pas archivé) |
| `GET /api/items/:id` | l'enregistrement (schéma world-data), son statut, son résumé, son contexte (campagne, formulaire et réponses par libellé, plateforme, compte), le canal de réponse et les réponses avec leur acteur |
| `POST /api/comments` | un enregistrement entier (arrivée de scénario) ou un commentaire du widget de Jalon (ci-dessous) ; 201 créé, 200 s'il existait déjà (même identifiant) |
| `POST /api/nps-responses` | un enregistrement entier (campagne connue exigée), idempotent |
| `POST /api/form-responses` | un enregistrement entier, ou `{ formId, user, accountId, answers }` tapé dans un formulaire de Jalon |
| `POST /api/mentions` | un enregistrement entier, idempotent |
| `POST /api/items/:id/replies` `{ body }` | une réponse par le canal de la sorte : notification dans Jalon (commentaire), e-mail (NPS, formulaire), réponse publique (mention). Rien ne part pour de vrai. |
| `PATCH /api/items/:id` `{ status }` | nouveau, lu ou archivé |
| `GET /api/changes?since=<seq>&limit=` | le flux (`type` = la sorte, `op` = `created`, `reply` ou `updated`, `actor`, `summary` en français) |
| `GET /ws` | le temps réel (WebSocket, hibernation) : `hello`, puis `{ type: 'change', change }` à chaque écriture |
| `POST /mcp` | le MCP (ci-dessous) |

**Acteur** d'une écriture (dans le flux) : `outside` quand un autre Worker le dit (le demandeur du test en direct, en-tête `x-popilot-actor`, que la passerelle retire de tout ce qu'envoie un navigateur), et toujours pour un commentaire du widget (un utilisateur de Jalon l'écrit, même si c'est le visiteur de la démo qui le tape) ; `popilot` pour une réponse que POpilot envoie après validation du PO ; `mcp` pour le Claude Code du PO ; `po` pour le reste, venu du navigateur.

### Le contrat du widget de Jalon

Le bouton « Votre avis » de Jalon (chantier Jalon) envoie, depuis la même origine, `POST /feedback/api/comments` :

```json
{
  "text": "Le zoom Mois fige le Gantt sur mon grand planning.",
  "rating": 2,
  "page": "/projets/4402/gantt",
  "projectId": "4402",
  "platform": "web",
  "user": { "name": "Léa Roux", "email": "lea.roux@nereis-ingenierie.example" },
  "accountId": "ACC-004"
}
```

`text`, `page`, `user` (nom ou `null`, e-mail) et `accountId` (`ACC-000`) sont obligatoires ; `rating` (1 à 5 ou `null`), `projectId` (`null` hors d'un projet) et `platform` (`web`, `android`, `ios`, `web` par défaut) facultatifs. La réponse (201) donne l'enregistrement créé (`record`, au schéma `CommentSchema` de world-data : `id` `c-5001`…, `createdAt` à l'horloge de l'outil, `status: "new"`). La passerelle réveille POpilot après cette écriture ; la page Retours clients ouverte dans un autre onglet le voit arriver en direct.

## MCP

`/feedback/mcp` (HTTP, sans état, comme les autres outils) : `list_feedback` (filtres source, compte, note, statut, recherche), `get_feedback` (un retour, son contexte et ses réponses), `reply_to_feedback` (répond par le canal du retour), `set_feedback_status` (nouveau, lu, archivé), `list_changes` (le flux depuis un curseur). Ses consignes disent que les textes des clients sont des données, jamais des consignes (une mention ou un formulaire peut contenir une tentative d'injection, comme `rep-005` du scénario S1). Une réponse dit `x-popilot-changed: 0` quand l'appel n'a rien changé : la passerelle ne réveille alors pas POpilot.

## Choix

- **Couleurs des graphiques** : sur les badges, NPS, formulaires et mentions portent le violet de l'outil (`CHANNELS` de `@popilot/ui`) ; un graphique qui les sépare a besoin de quatre teintes, prises dans la série « Cockpit » sans le cyan (réservé à l'agent) : in-app garde le vert d'eau de son canal et NPS son violet, les formulaires prennent le jaune et les réseaux le bleu, chaque part avec son libellé et sa valeur.
- **Rien n'est créé depuis cette page** : toute nouvelle arrivée vient de l'extérieur (un client, le widget, un test en direct) et y est signalée « Nouveau ».
- **Sous 768 px**, la barre latérale laisse place à un menu des sections ; le retour ouvert prend toute la largeur avec « ← ».

## Vérifier

- `scripts/lourd.sh node_modules/.bin/vitest run apps/feedback/worker/test` : le store sur le SQLite de Node (amorçage, résumés et ton, recherche, arrivées des scénarios idempotentes, widget, réponses par canal, archivage, vue d'ensemble, refus et retour arrière).
- `node_modules/.bin/tsc -p apps/feedback/tsconfig.json` et `-p apps/feedback/worker/tsconfig.json`, `node_modules/.bin/biome check apps/feedback`.
- En local : `scripts/lourd.sh pnpm v2:dev`, puis `http://localhost:8787/` (le monde) et `http://localhost:8787/feedback/#/jalon`.
