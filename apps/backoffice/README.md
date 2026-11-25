# Back-office (`admin.jalon.app`)

> 🤖 **Mémoire des agents.** Écrit par le chantier « outils maison » de la V2 le 23/11/2026 (Claude Opus 5.5). Données : `@popilot/world-data/backoffice`.

L'outil interne de Jalon, volontairement terne mais lisible : tous les comptes clients, les prospects, l'équipe, les journaux, les réglages et leur historique, les notes CRM. C'est la source de l'enrichissement de POpilot : retrouver le compte derrière un e-mail ou un domaine, puis lire plan, ARR, AM ou self-serve, renouvellement, santé, usage, réglages actuels et passés, journaux et notes.

## Écrans

Barre du haut sombre avec la recherche (nom, domaine ou e-mail d'un contact : la fiche s'ouvre directement) et les sections : **Comptes** (filtres plan, suivi, santé, tri ARR, renouvellement, santé, nom), **fiche compte** (`#/comptes/ACC-001` : compte, santé et raisons, usage sur 30 jours, contacts, réglages actuels, historique des réglages, journaux, notes CRM avec ajout, projets suivis), **Prospects** (pipeline, notes d'un prospect), **Notes CRM** (une note qui arrive s'affiche aussitôt, marquée « nouvelle »), **Journaux**, **Historique des réglages**, **Statistiques** (ARR par plan, santé, renouvellements à 90 jours, usage moyen pondéré, portefeuilles des AM), **Équipe**.

## Les adresses (liens entre onglets, 24/11/2026)

`admin.jalon.app/comptes/<ACC>` (inconnu : « Compte … introuvable »), `/prospects/<PRO>`, `/notes/<note>` (la note surlignée et amenée à l'écran : l'adresse que donne `sourceUrl` pour une note CRM), et `/recherche?q=<nom, domaine ou e-mail>` : le compte (ou le prospect) trouvé s'ouvre sur place, l'adresse reste celle de la recherche (lien « Fiche client » de la boîte mail). Toute autre adresse donne « Page introuvable ». Lien sortant : « Usage détaillé dans Analytics » sur la fiche (`analytics.app/jalon/comptes/<ACC>`). Vérifié par `tests/v2/liens.spec.ts`.

## L'API (sous `/backoffice/`)

| Méthode et chemin | Réponse |
|---|---|
| `GET /api/health` | `{ ok, app, generation }` |
| `GET /api/accounts?q=&plan=&followUp=&health=&status=&am=&sort=` | comptes résumés (AM et commercial nommés, jours avant renouvellement) |
| `GET /api/accounts/lookup?email=` ou `?domain=` ou `?name=` | `{ match: 'contact'|'domain'|'name'|null, account, prospect, contact }` ; rien ne correspond : `match: null` (une mention publique n'a pas de compte) |
| `GET /api/accounts/:id` et `/usage`, `/settings`, `/logs`, `/notes`, `/projects` | la fiche complète ou une partie |
| `GET /api/prospects`, `/api/prospects/:id` | pipeline, un prospect et ses notes |
| `GET /api/notes?account=&prospect=&author=` · `POST /api/notes` | notes CRM ; `POST` prend une note complète (arrivée d'un scénario, `note-12` de S3) ou `{ authorId, accountId|prospectId, text }` (id `note-50` et suivants, date du calendrier de la démo) ; `201` créée, `200` déjà là à l'identique, `409` même id autre contenu |
| `GET /api/logs?account=&category=&level=&related=`, `/api/settings-history?account=`, `/api/stats`, `/api/staff`, `/api/projects/:id` | lecture |
| `GET /api/changes?since=` | flux au format commun des outils (`{ since, next, hasMore, changes }`) : une ligne `note`, `op: 'created'` par note ajoutée, à la date de la note ; `actor` = `outside` quand le demandeur l'écrit (`x-popilot-actor`), `po`, `mcp` |
| `GET /ws` | temps réel : `{ type: 'hello', cursor }`, puis `{ type: 'change', change, note }` |
| `POST /mcp` | MCP |

## Le MCP (`/backoffice/mcp`)

`find_account`, `get_account`, `get_account_usage`, `get_account_settings`, `get_logs`, `list_accounts`, `get_prospect`, `list_notes`, `add_note` (écriture), `get_stats`, `get_settings_history`.

## La base

L'état « avant » reste en mémoire (jamais modifié par la démo). Un Durable Object `BackofficeWorld` par monde et génération ne garde que les notes ajoutées (rien à copier quand un monde démarre), le flux et les WebSocket (API Hibernation). « Réinitialiser » ouvre un objet neuf.

## Commandes

Front `scripts/lourd.sh pnpm --filter @popilot/backoffice build` ; tests `scripts/lourd.sh node_modules/.bin/vitest run apps/backoffice/worker/test` ; déploiement `scripts/lourd.sh pnpm v2:deploy --only=backoffice`.
