# Jalon (`jalon.app`)

> 🤖 **Mémoire des agents.** Écrit par le chantier « outils maison » de la V2 le 23/11/2026 (Claude Opus 5.5). Architecture commune : [`docs/v2/architecture.md`](../../docs/v2/architecture.md) ; données : [`packages/world-data`](../../packages/world-data/README.md) (`@popilot/world-data/jalon`).

Le SaaS français de gestion de projet de la startup cliente, vu depuis l'organisation de démonstration « Démo Jalon - BTP et études » (Camille Martin, PO, administratrice), au vendredi 27/11/2026. C'est là que naissent les commentaires in-app (widget « Votre avis ») et que se voit l'incident du Gantt v2 sur les grands plannings, au cœur de l'histoire de la démo.

## Ce qu'on y voit

- **Accueil** (`#/projets`) : les six projets actifs en cartes (avancement, dates, personnes, prochain jalon, tâche bloquée), chiffres de la semaine, prochains jalons, point bloquant, nouveautés.
- **Un projet** (`#/projets/<id>/gantt|kanban|liste`) :
  - **Gantt** : lots (couloirs), tâches et leur détail dépliable, échelle jours, semaines ou mois, barres colorées par lot et remplies selon l'avancement, tâche bloquée hachurée en rouge, jalons en losanges, liens fin-début dessinés, trait rouge du jour de la démo. Seules les lignes à l'écran sont dessinées (1 240 tâches fluides). Une tâche stockée se glisse : le Worker la déplace et décale ce qui en dépend. Un clic ouvre la tâche à côté (dates, liens, responsable, détail, Jalon IA « découper en sous-tâches »). Sur un planning de plus de 1 000 tâches, l'ouverture attend 1,4 s et la bannière d'incident reste affichée : c'est la régression que les clients signalent.
  - **Kanban** : colonnes et couloirs du projet, glisser-déposer (la colonne fixe le statut).
  - **Liste** : les tâches principales, et le nombre de tâches de détail.
- **Planning** (`#/planning`) : tous les projets sur une frise, avec jalons et jour de la démo.
- **Charge** (`#/charge`) : heures planifiées par personne et par semaine contre 35 h pour tous (temps partiels et congés ignorés, dit en clair).
- **Temps passés** (`#/temps`), **Rapports** (`#/rapports`, les trois tableaux de bord et leurs widgets, export CSV ; PDF et lien de partage absents, dit au survol).
- **Jalon IA** (`#/ia`, bêta) : résumé d'avancement, alertes de glissement des jalons, découpage en sous-tâches, calculés par règle (un outil n'appelle jamais le modèle).
- **Nouveautés**, **Réglages** (ce qui existe et ce qui n'existe pas encore : « Pas encore disponible »), **Administration** (`#/admin/membres|droits|securite|integrations|api|facturation`).
- **Bannière d'incident** en haut de chaque page, masquable pour la session.
- **Widget « Votre avis »** en bas à droite : le visiteur choisit quel client écrit (trois clients du back-office : Enterprise et Business suivis par un AM, Pro en self-serve), son texte et sa note ; la page, le compte, l'utilisateur et la plateforme sont joints.

## Les adresses (liens entre onglets, 24/11/2026)

`#/projets/<id>/gantt|kanban|liste`, et une tâche ouverte à côté du Gantt : `#/projets/<id>/gantt/<tâche>` (`jalon.app/projets/9101/gantt/9101-003` ; cliquer une tâche met l'adresse à jour). Un projet inconnu est presque toujours celui d'un client que cite un retour (`/projets/4402/gantt`) : la page le dit, avec un bouton vers un projet de démo dans la même vue (le plus gros planning pour le Gantt). Les anciennes adresses que citent les retours mènent à leur page actuelle (`/parametres/integrations` et `/parametres/api` → Administration, `/parametres/notifications` → Réglages) ; toute autre adresse donne « Page introuvable ». Vérifié par `tests/v2/liens.spec.ts`.

## Le widget et Retours clients

Le widget écrit un commentaire in-app dans l'outil Retours clients par son API publique, même origine : `POST /feedback/api/comments`. Tout l'appel est dans `src/lib/feedback.ts` (`sendFeedbackComment`). Contrat de [`apps/feedback/README.md`](../feedback/README.md), vérifié après la fusion du 23/11 : le corps est un `CommentSchema` de `@popilot/world-data/feedback` sans ce que l'outil fixe lui-même (`id` à partir de `c-5001`, `createdAt` à son horloge, `status: 'new'`) :

```json
{ "user": { "name": "Yann Le Goff", "email": "yann@boisbrut.example" }, "accountId": "ACC-047",
  "platform": "web", "page": "/projets/9102/gantt", "projectId": null,
  "text": "…", "rating": 4 }
```

Réponse : `201` avec `{ record }` ; erreur `{ error: { code, message } }`. « Voir dans Retours clients » ouvre le retour créé (`retours.app/jalon/retours/<id>`) dans l'onglet de l'outil. `projectId` est toujours `null` : les projets de l'organisation de démo ne sont pas ceux d'un client.

## L'API (sous `/jalon/` à la passerelle)

| Méthode et chemin | Réponse |
|---|---|
| `GET /api/health` | `{ ok, app, generation }` |
| `GET /api/bootstrap` | tout ce qu'il faut à l'écran (organisation, membres, projets chiffrés, tâches, temps, charge, tableaux de bord, réglages, fonctions IA, widget, bannière, nouveautés) |
| `GET /api/projects`, `/api/projects/:id` | projets avec tâches en retard ou bloquées, prochain jalon, heures ; un projet avec tâches, membres, invités |
| `GET /api/projects/:id/planning` | le planning complet : lots, tâches et détail (exactement `taskCount` tâches), liens |
| `GET /api/tasks?q=&project=&status=&assignee=`, `GET /api/tasks/:id` | chercher, lire une tâche |
| `PATCH /api/tasks/:id` | `{ status?, kanbanColumn?, startDate?, endDate?, assigneeId? }` → `{ task, pushed, changes }` ; erreurs en français (400, 404) |
| `GET /api/members`, `/api/members/:id`, `/api/workload`, `/api/time-entries?project=&user=`, `/api/dashboards` | lecture |
| `GET /api/settings`, `/api/permissions`, `/api/status`, `/api/whats-new`, `/api/feedback-widget` | lecture |
| `GET /api/ai/features`, `/api/ai/summary?project=`, `/api/ai/slippage`, `/api/ai/split?task=` | Jalon IA, par règle |
| `GET /api/changes?since=` | flux de changements au format commun des outils (`Feed` de `@popilot/tool-kit`) : `{ since, next, hasMore, changes: [{ seq, at, type: 'task', id, op: 'updated', ref, actor, summary }] }`, une ligne par tâche modifiée ou décalée ; `actor` = `po` (navigateur), `mcp`, ou ce que dit `x-popilot-actor` |
| `POST /mcp` | MCP |

## Le MCP (`/jalon/mcp`)

`list_projects`, `get_project`, `get_planning` (compte les tâches de détail sans les lister), `search_tasks`, `update_task` (écriture), `get_settings` (avec ce qui n'existe pas encore), `get_permissions`, `get_status` (bannière et nouveautés), `ai_features`. Révision 2026-07-28 du protocole et repli sans état pour 2025 (`@popilot/worker-kit/mcp`).

## La base

Un Durable Object `JalonWorld` par monde et génération : les 52 tâches de l'état « avant » copiées en une instruction au premier accès, le flux de changements, une alarme d'oubli à 30 jours. Le reste (projets, membres, réglages, temps, charge) est lu en mémoire. Le détail des plannings (1 220 tâches pour « Les Hauts de Vèze ») est calculé par règle à chaque lecture (`worker/src/planning.ts`), en lecture seule, et suit les dates de sa tâche parente. « Réinitialiser » ouvre un objet neuf (nouvelle génération).

## Commandes

- Front : `scripts/lourd.sh pnpm --filter @popilot/jalon build` (dans `apps/jalon/dist`, servi par le Worker), types : `pnpm --filter @popilot/jalon typecheck`.
- Worker : tests `scripts/lourd.sh node_modules/.bin/vitest run apps/jalon/worker/test`, types `pnpm --filter @popilot/jalon-worker typecheck`, déploiement `scripts/lourd.sh pnpm v2:deploy --only=jalon` (front construit d'abord).
- Bout en bout : `node scripts/v2/smoke-outils-jalon.ts <adresse>` et `tests/v2/outils-jalon.spec.ts`.
