# V2, vague 2 : les consignes communes et les chantiers

> 🤖 **Mémoire des agents.** Écrit par l'orchestrateur le 23/11/2026, après la fusion dans main du socle, des données et du design. Chaque chantier de la vague 2 lit ce fichier en entier, puis la section de son chantier.

## À lire avant tout

1. [`v2-cahier.md`](v2-cahier.md) : le cahier de Blaise, qui fait foi sur le quoi. Chaque chantier coche dans son journal les exigences qu'il couvre, et dit pourquoi il n'a pas fait celles qui lui revenaient.
2. [`../v2/architecture.md`](../v2/architecture.md) : le comment (§ 3 passerelle, § 4 monde, § 5 contrat d'une app, § 6 flux et signal, § 8 temps réel, § 12 MCP, § 13 sécurité, § 14 limites).
3. [`../v2/design-system.md`](../v2/design-system.md) et [`packages/ui/README.md`](../../packages/ui/README.md) : l'identité et le mode d'emploi des composants. Les maquettes de `apps/shell/src/maquettes/` et les captures de `docs/v2/captures-design/` sont la barre de qualité visuelle.
4. [`packages/world-data/README.md`](../../packages/world-data/README.md) et ses règles (`docs/regles-brouillons.md`, `docs/regles-tri.md`) : les données de chaque outil, les scénarios, la vérité terrain (`truth` : jamais chargé par une app ni envoyé au modèle).
5. `AGENTS.md` du dépôt et les journaux de la vague 1 (`docs/journal/2026-11-23-v2-*.md`).

## Règles communes

- **Beau d'abord.** Blaise a jugé la V1 « horrible, ça fait pas du tout rêver ». Chaque écran doit être au niveau des maquettes du design : cartes, couleurs par rôle, hiérarchie claire, panneaux latéraux à la Medley, états vides soignés, micro-interactions sobres. Regarder chaque écran en vrai (capture à 1440 × 900, et une à 390 de large) avant de le dire fini. Le Back-office est volontairement un peu terne, mais lisible.
- **Noms transparents** : aucune marque copiée (ni Zendesk, ni Gmail, ni Mixpanel, ni leurs logos). Les noms, adresses fictives et icônes sont ceux du design system (`packages/ui/src/tools.ts`).
- **Un outil = son code et sa base.** Un Worker par app (`apps/<app>/worker`), un Durable Object SQLite par monde et génération, amorcé depuis `@popilot/world-data` (§ 5 : ce qui change copié en une instruction, le reste lu en mémoire). Les apps ne se parlent que par leurs API (liaisons de service, ou même origine depuis un front) et leurs MCP, jamais par la base d'une autre.
- **Contrat d'un outil** : `/api/health` ; une API JSON publique (lister, chercher, lire, créer, répondre, changer un statut) qu'emploient l'écran, le demandeur du test en direct et POpilot ; `/api/changes?since=` (flux écrit dans la même transaction que le changement) ; `/ws` pour voir arriver un élément en direct ; `/mcp` (lecture et écritures utiles au Claude Code du PO). Les réponses que POpilot renvoie après validation (« déploiement » du cahier : mettre à jour les gens et les tickets d'où vient la demande) passent par cette API : réponse publique ou note interne sur un ticket, brouillon ou réponse dans un fil de mail, réponse à un commentaire. Rien ne part pour de vrai : c'est un monde fictif.
- **Déterminisme** : dates du calendrier de la démo (jamais l'heure réelle dans les données), ordres stables, identifiants sans collision entre l'état « avant » et les scénarios. « Réinitialiser » doit tout remettre à l'état « avant » (nouvelle génération).
- **Déploiement** : chaque chantier ne déploie que ses propres Workers (`scripts/lourd.sh pnpm v2:deploy --only=<app>`). Attention, `--only` prend le **nom du dossier de l'app** (`DEPLOY_ORDER` de `packages/platform/src/apps.ts`), pas le nom du Worker : `support`, `inbox`, `feedback`, `jalon`, `backoffice`, `analytics`, `popilot` (le Worker `popilot-agent`) et `shell` (la passerelle, Worker `popilot`) ; correction du 23/11 au soir. La passerelle (Worker `popilot`, `apps/shell/worker`, qui sert aussi le front du faux navigateur) ne se déploie que depuis main, par l'orchestrateur : une branche écraserait sinon le travail d'une autre. Modifier la passerelle reste permis au chantier qui en a besoin : commiter, tester en local (`scripts/lourd.sh pnpm v2:dev`), le dire dans la réponse finale.
- **Partagé** : `packages/ui` s'enrichit seulement par ajout (nouveau composant, nouvelle variante), jamais en cassant une API ; ce qui n'est utile qu'à une app reste dans l'app. Racine (`package.json`, lockfile, CI, `vitest.config.ts`) : modifications minimales, lockfile régénéré par `pnpm install`, jamais édité à la main. Les vérifications de bout en bout d'un chantier vont dans leur propre fichier (`scripts/v2/smoke-<chantier>.ts`, `tests/v2/<chantier>.spec.ts`), pas dans celui d'un autre.
- **Machine** : Mac de 2 cœurs, quatre chantiers en parallèle. Tout ce qui est lourd (install, tests, build, `wrangler dev`, deploy, Playwright) passe par `scripts/lourd.sh` (verrou global, partagé avec les autres projets du Mac) ; vitest à un seul worker ; un seul navigateur à la fois, sans son (playwright-cli avec `--config ~/.claude/playwright/cli.config.json`), fermé après usage ; jamais de `pkill` large.
- **Budget API** : les outils n'appellent pas le modèle. POpilot (orchestration) : appels réels au strict nécessaire, chiffrés, dans l'enveloppe du cahier § 8 ; tout le reste en rejeu.
- **Git** : une branche `feat/v2-<chantier>` dans son worktree `../boussole-wt/v2-<chantier>`, poussée au fil de l'eau, jamais fusionnée dans main par le chantier (l'orchestrateur le fait). Commits en français, titre de 5 à 10 mots, terminés par la ligne `Co-Authored-By` de l'agent.
- **Doc** : journal `docs/journal/2026-11-23-v2-<chantier>.md` (fait, choix et écarts, vérifié comment, exigences du cahier cochées, ce qui reste) ; `docs/v2/architecture.md` mis à jour (date et raison) quand un choix change ; README de chaque app (ce qu'elle fait, son API, son MCP). Pas de retour à la ligne en dur dans un paragraphe.
- **Qualité** avant de rendre : `scripts/lourd.sh pnpm check` vert, tests de l'app (logique sur l'interface `Sql` testée sous Node), parcours Playwright en local, captures regardées, diff relu.

## Les chantiers

### Portage (en cours depuis 20 h, `feat/v2-portage`)

Le cœur de la V1 dans `packages/core`, `SqlStore` sur `AgentWorld`, la couche IA sur Workers (garde des coûts, rejeu en fichiers statiques), le code d'accès, l'API de la V1 servie sous `/popilot/api`, les tâches par étapes sur alarme, la mesure CPU. Il ne fait ni écrans ni orchestration.

### Outils sources : Support, Boîte mail, Retours clients (`feat/v2-outils-sources`)

- Les trois Workers et leurs fronts, au contrat ci-dessus, amorcés depuis `@popilot/world-data/support`, `/inbox` et `/feedback`.
- **Support** : file des tickets (vues, statuts, priorités, canaux), ticket ouvert avec sa conversation, notes internes, macros, satisfaction, client et organisation ; répondre, noter, changer de statut.
- **Boîte mail** : la boîte de Camille (PO), les transferts des collègues (sales, AM, CS, support) avec l'original joint, la boîte partagée ; fils, libellés, lire, répondre, brouillons.
- **Retours clients** (tout-en-un) : commentaires in-app, campagnes NPS et leurs réponses, formulaires, mentions repérées sur les réseaux ; filtres par source, compte, note ; répondre à un retour.
- **La passerelle** : le signal à POpilot après une écriture réussie vers un outil (§ 6, `POST /internal/nudge`, après la réponse), et le vrai front du faux navigateur branché (ligne `assets` de `apps/shell/worker/wrangler.jsonc`, construction avec `VITE_POPILOT_FRAMES=gateway`), en vérifiant que la page minimale n'est plus servie. Les onglets des apps non encore livrées gardent une page « bientôt » propre.

### Outils maison : Jalon, Back-office, Analytics (`feat/v2-outils-jalon`)

- **Jalon** (`jalon.app`, P0) : le SaaS de gestion de projet de la startup, assez poussé pour être crédible en démo : barre latérale (projets, planning Gantt, kanban, charge, rapports, réglages et administration avec les droits, quelques fonctions IA), données de `@popilot/world-data/jalon`, la bannière d'incident, et le **widget de retour in-app** qui écrit un commentaire dans Retours clients par son API publique (même origine, `/feedback/api/…`). Le Gantt est au cœur de l'histoire de la démo (régression du Gantt v2 sur les grands plannings) : il doit être beau et vrai.
- **Back-office** (`admin.jalon.app`, P0, volontairement terne) : tous les comptes (plan, ARR, AM, renouvellement, sièges, usage, réglages actuels et passés, journaux), une fiche compte, des statistiques ; API et MCP pour que POpilot enrichisse une demande (retrouver un compte par e-mail ou domaine, lire usage, réglages, historique).
- **Analytics** (P1) : usage par fonctionnalité, entonnoirs, rétention simple ; API et MCP (usage d'une fonctionnalité, d'un compte).
- Ces outils n'écrivent pas de flux vers POpilot sauf Jalon s'il en a besoin ; le Back-office et l'Analytics sont lus à la demande.

### Front de POpilot (`feat/v2-popilot-front`)

- `apps/popilot` (Vite, React, `@popilot/ui`, `base: '/popilot/'`), lié au Worker `popilot-agent` par ses fichiers statiques (architecture § 5). Écrans, au niveau des maquettes du design : **Tableau de bord** (temps réel, « Lancer un test en direct », « Réinitialiser », les trois blocs Comprendre, Arbitrer, Formaliser, étapes avec entrée, sortie, modèle, durée, coût et journal, graphiques, LLMOps), **Nouveaux retours**, **Demandes**, **Groupes**, **Tickets** (user story, critères d'acceptation, contexte, détails techniques, V1/V2 avec coût Claude, horizon, justification notée), **Priorisation** (RICE, MoSCoW, score pondéré, « ce qui a bougé »), **À valider** (groupes → groupe → élément en panneaux 1/3–2/3 puis 1/5–2/5–2/5, valider groupe et élément, commenter ; brouillons de réponse ; « Updates à valider » en avant / après expliqué, avec liens), **Copilote**, **Réglages** (déclencheurs, N, horaires ; « Brancher Claude Code » : jeton du MCP et tuto ; code d'accès ; coûts et plafonds), **Coûts**, et l'onglet **Doc** (`/popilot/docs/` : la doc du dépôt rendue, la place du deck).
- **Le contrat d'API** : le chantier écrit tôt `packages/popilot-api` (schémas zod et types des vues et des actions des nouveaux écrans, flux WebSocket du tableau de bord), le pousse, et le tient à jour ; le chantier d'orchestration l'implémente. Les vues de la V1 (priorisation, stories, copilote) gardent les types du cœur. Un client d'API à deux implémentations : HTTP (la seule construite pour la production) et un jeu de démonstration tiré de `@popilot/world-data/popilot` pour travailler et tester les écrans avant que l'orchestration ne livre.

### Orchestration de POpilot (après le portage, `feat/v2-orchestration`)

Boîte d'arrivée (flux et signal), déclencheurs (à chaque élément, à N, à l'heure), demandeur du test en direct (scénarios de world-data, génération libre derrière le code d'accès), nouveaux pipelines (lecture, enrichissement par le Back-office et l'existant, demandes mot pour mot, groupes, typologie, tickets V1/V2 et coût Claude, horizon et justification, repriorisation avec la règle d'équilibre, brouillons de réponse routés, « Updates à valider »), retour vers les outils après validation, MCP et tuto, enregistrement des réponses pour le rejeu, tests contre la vérité terrain des scénarios.

### Vague 3

Déploiement final, réenregistrement, QA à plusieurs niveaux (dont revue « jury » et revue visuelle), deck refait aux couleurs de POpilot dans l'onglet Doc, doc et démarche, dépôt GitHub prêt pour Thiga.
