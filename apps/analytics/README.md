# Analytics (`analytics.app`, P1)

> 🤖 **Mémoire des agents.** Écrit par le chantier « outils maison » de la V2 le 23/11/2026 (Claude Opus 5.5). Données : `@popilot/world-data/analytics` (et l'usage par compte de `@popilot/world-data/backoffice`).

Les analytics produit de Jalon, sur toute la base (1 060 comptes, dont les 53 que suit le back-office), au vendredi 27/11 à 9 h, la dernière semaine partielle : usage par fonction et par semaine, indicateurs (temps d'ouverture du Gantt par taille de planning, rendus interrompus, reconnexions Android…), entonnoirs, rétention simple, usage d'un compte. En lecture seule, en mémoire : pas de Durable Object, rien à réinitialiser.

## Écrans

**Vue d'ensemble** (`#/jalon/apercu` : fonctions les plus utilisées, plus fortes variations, indicateurs qui ont doublé), **Usage par fonction** (`#/jalon/usage`, l'accueil : comptes et utilisateurs actifs, événements, variation contre les quatre semaines d'avant, courbe sur 11 semaines), **une fonction** (`#/jalon/usage/gantt` : séries, indicateurs et entonnoir liés), **Indicateurs**, **Entonnoirs** (taux par étape), **Rétention** (indice des comptes actifs, semaine du 14/09 = 100 ; ce n'est pas une rétention par cohorte, dit sur l'écran), **Comptes** (usage d'un compte comparé à la base).

## Les adresses (liens entre onglets, 24/11/2026)

`analytics.app/jalon/usage/<fonction>` (une fonction inconnue : « Fonction introuvable »), `/jalon/comptes/<ACC>` (inconnu : « Compte … introuvable »), et les écrans ci-dessus ; toute autre adresse donne « Page introuvable ». Lien sortant : « Fiche dans le Back-office » depuis l'usage d'un compte. Vérifié par `tests/v2/liens.spec.ts`.

## L'API (sous `/analytics/`)

`GET /api/health`, `/api/overview`, `/api/weeks`, `/api/features`, `/api/features/:key`, `/api/usage?week=`, `/api/metrics`, `/api/metrics/:key`, `/api/funnels`, `/api/funnels/:id`, `/api/retention`, `/api/accounts`, `/api/accounts/:id/usage`, `/api/changes` (toujours vide : rien ne change ici), `POST /mcp`.

## Le MCP (`/analytics/mcp`)

`overview`, `list_features`, `feature_usage`, `account_usage`, `get_metrics`, `get_funnels`, `get_retention`.

L'usage d'un compte vient du même monde que celui du back-office (part des utilisateurs actifs sur 30 jours par fonction) : les deux outils d'une vraie entreprise montreraient les mêmes chiffres ; `export`, `recherche` et `notifications` ne sont pas mesurés par compte (`null`).

## Commandes

Front `scripts/lourd.sh pnpm --filter @popilot/analytics build` ; tests `scripts/lourd.sh node_modules/.bin/vitest run apps/analytics/worker/test` ; déploiement `scripts/lourd.sh pnpm v2:deploy --only=analytics`.
