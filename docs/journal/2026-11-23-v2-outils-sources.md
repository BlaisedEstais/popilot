# V2, chantier « outils sources » : Support, Boîte mail, Retours clients (23/11/2026)

> 🤖 **Mémoire des agents.** Journal du chantier, branche `feat/v2-outils-sources` (worktree `boussole-wt/v2-outils-sources`), Claude Opus 5.5, avec deux fourches (Boîte mail, Retours clients) sur le modèle de Support. Consigne : [`docs/chantiers/v2-vague-2.md`](../chantiers/v2-vague-2.md), section « Outils sources ».

## Mission

Les trois outils d'où viennent les retours (Support, Boîte mail, Retours clients), chacun avec son Worker, son Durable Object SQLite par monde et génération amorcé depuis `@popilot/world-data`, son API publique, son flux de changements, son temps réel, son MCP et un front au niveau des maquettes ; puis la passerelle : le signal à POpilot après une écriture et le vrai faux navigateur branché.

## Ce qui est fait

- **`@popilot/tool-kit`** (nouveau paquet) : le socle commun aux trois outils. Côté pur : horloge de la démo (`DemoClock`, `parisIso`), flux de changements (`Feed`, table `changes` écrite dans la transaction du changement), table `meta`, amorçage unique, transactions. Côté Worker : `ToolObject` (le Durable Object : migrations, amorçage, API, temps réel en hibernation, MCP sans état, diffusion des changements aux pages ouvertes, alarme d'oubli à 30 jours), `toolWorker(app)` (santé, fichiers construits, page avec le monde, le reste à l'objet du monde), routeur, corps validés par zod avec erreurs en français, acteur de chaque écriture. Côté front : API, WebSocket avec reconnexion, chargement, routeur sur le hash, et les pièces visuelles communes (marque de l'outil, « En direct », recherche, filtres, dates relatives à l'horloge, « Nouveau »).
- **Support** (`apps/support`) : file de tickets par vues (non résolus, non assignés, nouveaux, en attente, notés, résolus, tous) avec leurs comptes, recherche sans accents, ticket ouvert en panneau 1/3–2/3 (conversation, notes internes sur ambre, « Envoyé par POpilot » en magenta, propriétés modifiables, demandeur, organisation et lien vers sa fiche du back-office, autres tickets du compte), composeur (réponse publique ou note interne, macros, statut après l'envoi, ⌘ Entrée), satisfaction. API, flux, MCP (6 outils), 9 tests du store.
- **Boîte mail** (`apps/inbox`, fourche) : la boîte de Camille, dossiers, boîtes partagées (facturation@ en lecture seule), libellé « Transferts de l'équipe », transferts avec l'original joint intact dans une carte imbriquée, réponses, brouillons (ceux de POpilot marqués), suivi, archivage. API, flux, MCP (6 outils), 11 tests.
- **Retours clients** (`apps/feedback`, fourche) : vue d'ensemble (NPS de la dernière campagne, volumes, note moyenne, anneau par source, barres par semaine, derniers négatifs, campagnes), liste unifiée filtrable (source, compte, ton, nouveaux), retour ouvert avec son contexte (page et projet, campagne, champs du formulaire, plateforme et engagement), réponses par canal, archivage ; le widget de Jalon a son contrat (`POST /feedback/api/comments`). API, flux, MCP (5 outils), 9 tests.
- **Passerelle** (`apps/shell/worker`) : le signal à POpilot (`nudge.ts` : `POST /internal/nudge { tool }` avec le monde, après la réponse par `ctx.waitUntil`, erreur ignorée, rien si l'outil répond `x-popilot-changed: 0`), 7 tests avec un faux POpilot ; le vrai faux navigateur servi par la passerelle (bloc `assets` et `build` de `wrangler.jsonc`, script `build:gateway` de `@popilot/shell` avec `VITE_POPILOT_FRAMES=gateway`), avec la politique de sécurité sur sa page.
- **Vérifications de bout en bout** : `scripts/v2/smoke-outils-sources.ts` et le parcours Playwright `tests/v2/outils-sources.spec.ts` (sa config `tests/v2/outils-sources.config.ts`, Chromium muet).

## Choix, et ce qui a été écarté

- **Un paquet à soi plutôt que `@popilot/platform`** : la plateforme est au socle et à l'orchestrateur, et les autres chantiers y touchent en même temps (conflits) ; le chantier Jalon a fait de même avec son propre `@popilot/worker-kit`. À l'orchestrateur de les rapprocher s'il le veut.
- **Un ticket, un mail, un retour = une ligne JSON au schéma de world-data** : ce que l'API rend est exactement ce qu'une arrivée envoie (POpilot lit un seul format) ; une réponse réécrit une ligne (le plan gratuit compte les lignes écrites, pas les octets). Ce qui n'est pas dans le schéma (qui a écrit quoi, brouillons, réponses aux retours) vit dans des tables à côté. Écarté : une table par message (plus de lignes écrites, rien de plus utile ici).
- **L'horloge d'un outil est le dernier moment qu'il contient** (9 h le 27/11 au départ) ; une écriture sans date vient une minute après. Jamais l'heure réelle, et déterministe : mêmes actions dans le même ordre, mêmes dates. Écarté : l'heure de Paris réelle posée sur le 27/11 (une réponse faite à 2 h du matin serait plus vieille que le ticket).
- **L'acteur d'une écriture** par l'en-tête `x-popilot-actor` (`outside` pour le demandeur, `popilot` pour une réponse validée), que la passerelle retire du navigateur : le flux dit vrai, et POpilot saute ses propres écritures. Seul `outside` peut écrire au nom d'un client.
- **Identifiants à soi au-dessus de ceux des scénarios** (tickets 48501+, mails envoyés `mail-601`+, brouillons `draft-001`+, commentaires du widget `c-5001`+, réponses `r-0001`+) ; une arrivée déjà présente n'est pas écrite deux fois (200 `created: false`), pour qu'un demandeur qui réessaie ne double rien.
- **Le signal ne part pas pour une lecture MCP** : tout appel MCP est un `POST` ; l'outil répond `x-popilot-changed: 0` quand rien n'a changé. La règle de l'architecture (écriture 2xx) reste celle par défaut pour les outils qui ne le disent pas.
- **Le front construit par wrangler** (`build` dans chaque `wrangler.jsonc`) : `wrangler dev` et `wrangler deploy` (dry-run de la CI compris) construisent le front avant de lier `assets`, sans toucher aux scripts communs. Vite 8 construit un front en 1 à 2 s.
- **Politique de sécurité des pages** : scripts du site seulement ; styles en ligne permis (les toasts injectent un `<style>`) et polices en `data:` (Vite intègre les plus petits sous-ensembles) ; essayé d'abord sans : polices bloquées, vu dans la console.
- **Retours clients et noms de comptes** : un instantané `{ id → nom, plan }` du back-office, présenté comme la synchronisation CRM qu'a tout outil de retours ; une mention publique n'a pas de compte (la retrouver reste le travail de POpilot).

## Vérifié, et comment

- Tests sous Node (vitest, un worker) : 9 (Support) + 11 (Boîte mail) + 9 (Retours clients) + 7 (signal de la passerelle).
- Types (`tsc` de chaque paquet), Biome propre.
- En local (`pnpm v2:dev`) : curl à travers la passerelle (page avec « génération 1 », arrivée 201 puis 200, réponse datée 09:01, flux, MCP `initialize`, `tools/list`, `tools/call` avec `x-popilot-changed` à 0 puis 1) ; captures regardées (dossier [`../v2/captures-outils-sources/`](../v2/captures-outils-sources/)).
- 23/11 au soir, en local, en une session sous le verrou : `pnpm check` vert (types, Biome, 505 tests à la racine dont ceux des outils et de la passerelle, tests des paquets, build de la V1) ; `pnpm v2:deploy --dry-run` construit les huit Workers, fronts compris (le champ `build` de wrangler) ; `node scripts/v2/smoke-outils-sources.ts` : 48 vérifications passées (vrai faux navigateur servi, pas la page minimale ; ses onglets chargent les vraies apps ; pour chaque outil : page et fichiers construits, API, arrivée d'un scénario entendue en direct et écrite une fois, réponse datée 11:01 sur l'horloge, flux dans l'ordre, MCP qui dit 0 pour une lecture et 1 pour une écriture ; « Réinitialiser » ; isolement de deux visiteurs ; refus sans cookie) ; le smoke du socle passe toujours (27) ; Playwright `tests/v2/outils-sources.spec.ts` : 3 parcours passés (30 s).
- Un premier passage du parcours a échoué sur une sélection ambiguë (le texte de la réponse est aussi dans l'extrait de la file) : corrigé par une recherche exacte. Les captures ont montré deux défauts, corrigés et revus : une arrivée passée par la passerelle n'était pas marquée « Nouveau » (filtre sur l'acteur, retiré), et une note ajoutée restait hors de vue (défilement vers le nouveau message).

- Après la fusion de main (portage, 23/11 au soir ; conflits de la passerelle et de l'architecture réglés en gardant les deux côtés : le jeton du MCP de main donne aussi son monde au signal) : tests des outils et de la passerelle (42), `pnpm typecheck`, smoke des outils (48) et du socle, Playwright (3) de nouveau verts en local.
- **Déployé** le 23/11 au soir (`scripts/lourd.sh pnpm v2:deploy --only=support,inbox,feedback`, fronts construits par wrangler) : `popilot-support` version `6b9e5596-cc21-4da8-90b8-80770d800aca`, `popilot-inbox` `32786888-e70e-4fbc-b09e-d14a39836919`, `popilot-feedback` `6039a9d9-5099-46be-b9a3-d832e6ceb03c`. `node scripts/v2/smoke-outils-sources.ts https://popilot.btdestais-615.workers.dev` : 45 vérifications passées ; les 3 du faux navigateur sautées (la passerelle en ligne est encore celle de main d'avant ce chantier, avec la page minimale). Retour arrière : `pnpm exec wrangler rollback <version> --name popilot-<outil>`.

## Exigences du cahier couvertes

- [x] § 2 Support, Boîte mail, Retours clients (P0) : chacun son code, sa base par monde, son API et son MCP ; noms transparents.
- [x] § 2 Un lien d'un outil vers un autre onglet (Support → fiche du back-office, Retours → page de Jalon, `ShellLink`).
- [x] § 3 Les arrivées du test en direct apparaissent en direct dans leur onglet (temps réel de chaque outil, « Nouveau », toast).
- [x] § 3 Déterministe et réinitialisable : horloge de la démo, identifiants sans collision, « Réinitialiser » remet chaque outil à l'état « avant » (nouvelle génération).
- [x] § 3 Un monde par visiteur (vérifié par le smoke).
- [x] § 4 (côté outils) Les réponses validées par le PO ont où aller : réponse publique ou note sur un ticket, brouillon ou réponse dans un fil, réponse à un retour ; rien ne part pour de vrai.
- [x] § 7 Claude Code passe par le MCP de chaque outil, jamais par sa base.
- [x] § 1 Panneaux latéraux 1/3–2/3, à la Medley ; beau, au niveau des maquettes.
- [ ] § 3 Le signal à POpilot est envoyé ; la route `/internal/nudge` est au chantier POpilot (orchestration).

## Ce qui reste

- Côté POpilot : implémenter `POST /internal/nudge` (lire le flux de l'outil depuis son curseur), et le demandeur qui écrit avec `x-popilot-actor: outside`.
- La passerelle de cette branche (signal, vrai faux navigateur) se déploie depuis main, par l'orchestrateur ; ensuite, `node scripts/v2/smoke-outils-sources.ts <adresse>` fait aussi les 3 vérifications du faux navigateur.
