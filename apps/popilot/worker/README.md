# `popilot-agent`, le Worker de POpilot

> 🤖 **Mémoire des agents.** Écrit par le chantier « portage » le 23/11/2026. Le pourquoi : [`docs/v2/architecture.md`](../../../docs/v2/architecture.md) § 9 (portage), § 10 (garde des coûts), § 12 (MCP), § 13 (sécurité), § 14 (limites et CPU mesuré).

Le Worker de l'agent du PO, sans adresse publique : la passerelle (`popilot`) lui passe tout ce qui est sous `/popilot/`, sans ce préfixe, avec le monde du visiteur (`x-popilot-world`, `x-popilot-generation`).

## Ce qu'il contient

- **`AgentWorld`** (un Durable Object par monde et génération) : l'état de la V1 en SQL (`SqlStore`, amorcé depuis l'état de démo de la V1), l'API de la V1 (`V1Host`, `@popilot/api`), les tâches longues (`DurableRunner` : un appel au modèle par alarme ; tâches par étapes enregistrables), le journal numéroté du tableau de bord, le canal temps réel (WebSocket hibernable), le ledger du monde, le MCP.
- **`CostGuard`** (un seul) : la garde des coûts de toute la démo (20 $ par jour, 50 $ par semaine), réservation avant chaque appel payant, état des fournisseurs (pause d'Anthropic après un 402, dépenses du mois par fournisseur), boîte d'envoi des mails d'alerte.

## L'orchestration (chantier « orchestration », 23 et 24/11/2026)

Le cerveau du produit, dans `src/orchestration/` (le pourquoi : [`docs/v2/architecture.md`](../../../docs/v2/architecture.md) § 19, et le journal [`docs/journal/2026-11-23-v2-orchestration.md`](../../../docs/journal/2026-11-23-v2-orchestration.md)) :

- **le modèle V2** (`store.ts`) : demandes, groupes, tickets et roadmap de `@popilot/world-data/popilot` en mémoire, et seulement ce que la démo change ou crée en SQL (collections `v2.*`) ; la boîte d'arrivée, les tâches du tableau de bord, les consolidations, « À valider », l'historique des tickets, l'état (curseurs, déclencheurs, test en direct) ;
- **les outils** (`tools.ts`, `sim-tools.ts`) : une interface typée par outil (Support, Boîte mail, Retours clients, Back-office), par leur API (liaisons de service, `x-popilot-actor`), ou leur faux quand un outil ne sert pas encore son flux ;
- **la boîte d'arrivée et les déclencheurs** (`engine.ts`, `batch.ts`) : le signal de la passerelle, les flux lus depuis un curseur par outil, une tâche par étapes par élément (lecture, enrichissement et demandes mot pour mot, rattachement) puis la consolidation (groupes, tickets, repriorisation, brouillons, « À valider »), une étape par alarme ;
- **le demandeur du test en direct** (`requester.ts`), **« À valider »** et le retour vers les outils (`review.ts`), **les vues du contrat du front** (`views.ts`, contrat copié dans `src/contract/`), **le MCP** (`mcp.ts`).

## Ses routes (vues du navigateur : `/popilot/…`)

| Route | Ce qu'elle fait |
|---|---|
| `GET /api/health` | santé : la V1 (version, mode des appels, état), les six outils dans le même monde |
| `GET /api/costs` | la garde des coûts (jour, semaine, plafonds, mode, mails en attente) |
| `GET`, `POST`, `DELETE /api/access` | le code d'accès : état et mode ; `{ code }` (même origine) pose un cookie signé de 12 h ; le retirer |
| `GET /api/world`, `GET /api/journal?since=`, `GET /api/runs/:id/steps` | l'objet du monde, son journal (pour reprendre après une coupure), les étapes d'une tâche |
| `GET`, `POST /api/copilot`, `GET /api/copilot/questions` | le copilote de la V2 (`src/copilot/`, 25/11/2026) : ce qu'il peut lire dans ce monde et ses onze outils ; une réponse en flux ; les questions suggérées qui se rejouent ici à 0 $ |
| `/api/…` (le reste) | l'API de la V1 : `comprendre/…`, `prioritization…`, `stories…`, `brief…`, `courrier…`, `jobs…`, `ledger`, `workspace` (liste dans `packages/api/src/routes/`) ; son copilote reste celui de la V1, à la racine |
| `GET /api/dashboard`, `GET /api/events?since=` | le tableau de bord temps réel (au numéro `seq` du journal), le rattrapage des événements |
| `GET /api/scenarios`, `GET`, `POST /api/live-test` | les scénarios ; le test en direct (`{ scenarioId }`, 409 `world_used`, 403 `access_required` pour `libre` ; `?rythme=rapide` pour le smoke) |
| `GET /api/arrivals`, `/api/requests[/:id]`, `/api/groups[/:id]`, `/api/tickets[/:id]` | « Nouveaux retours », demandes, groupes, tickets |
| `GET /api/review`, `POST /api/review/groups/:id/validate`, `POST /api/review/items/:id/validate`, `POST /api/review/groups/:id/comments`, `PATCH /api/review/items/:id` | « À valider » : valider (un brouillon validé part dans son outil), commenter, retoucher un brouillon. **Envoi d'office** (25/11) : un mail interne à un collègue (AM, commercial, responsable du support) que le contrôle du code trouve juste part seul à la consolidation (`autoSend` de `@popilot/popilot-api`) ; il reste visible dans son groupe, validé, avec « Envoyé d’office à … » (`draft.auto`), et ne se reprend, ne se refuse ni ne se retouche (409 `auto_sent`) ; une réponse à un client attend toujours le PO |
| `GET`, `PUT /api/settings` | déclencheurs, MCP (adresse, outils), accès, plafonds |
| `GET /api/orchestration/state`, `POST /api/orchestration/consolidate` | état de l'orchestration (curseurs, outils réels ou simulés), consolidation demandée |
| `POST /internal/nudge` | le signal de la passerelle après une écriture dans un outil (jamais routé de l'extérieur) |
| `GET /ws` | le canal du tableau de bord : `hello` (avec `seq`), `{ type: 'event', event }` (contrat), `journal` et `run` (tâches de la V1), `{ type: 'since', seq }` pour reprendre |
| `POST /mcp` | le MCP du monde : les onze outils de lecture du copilote de la V2 (`search_requests`, `list_groups`, `read_group`, `read_request`, `list_tickets`, `read_ticket`, `read_priorities`, `list_arrivals`, `list_accounts`, `read_account`, `list_review` ; depuis le 25/11, les outils de la V1 avant) et ceux de l'orchestration (`list_pending`, `get_request`, `get_ticket`, `propose_group`, `propose_ticket`, `propose_priority`, `run_consolidation`) ; cookie du monde, ou jeton `Bearer pp_…` vérifié par la passerelle (`/_world/mcp-token`) |
| `/`, `/docs/` | le front de POpilot quand il est construit (`apps/popilot/dist`, `frontPage`), sinon des pages « bientôt » |
| `/_replay/…`, `/_v1/…` | jamais (404) : fichiers privés lus par le Worker |

## Ses fichiers statiques

`node scripts/v2/popilot-assets.ts` (lancé par `pnpm v2:dev` et `pnpm v2:deploy`) compose `public/` (non versionné) : le front construit dans `apps/popilot/dist` quand il existe, les réponses enregistrées (`_replay/`), l'état de démo validé et le jeu de données de la V1 (`_v1/`).

## Commandes

- Local : `scripts/lourd.sh pnpm v2:dev` (tous les Workers, http://localhost:8787), puis `node scripts/v2/smoke-portage.ts`.
- Déployer ce Worker seul : `scripts/lourd.sh pnpm v2:deploy --only=popilot` ; vérifier : `node scripts/v2/smoke-portage.ts https://popilot.pages.dev` (`--appel-reel` : un appel réel de contrôle, moins d'un dixième de centime).
- Secrets (jamais affichés) : `node scripts/v2/popilot-secrets.ts keys --remote` (clés d'API depuis `.env`), `access --remote` (empreinte du code d'accès, clé du cookie ; `--new` pour un nouveau code, écrit dans le fichier de secrets de Blaise) ; `--local` pour `.dev.vars`.
- Enregistrer des réponses par le Worker : `ALLOW_RECORD=1` et `LLM_MODE=record` dans `.dev.vars`, `pnpm v2:dev`, puis `node scripts/v2/record.ts <séance.json>` (exemple : `scripts/v2/record/copilote-priorisation.json`) ; retirer les deux lignes ensuite.
- Mesurer le CPU déployé : `node scripts/v2/cpu.ts`.
- Tests (sous Node, avec le SQLite de Node) : `apps/popilot/worker/test/`, lancés par `pnpm test` ; l'orchestration jouée avec l'oracle de la vérité terrain (`orchestration.test.ts`) et en rejeu des réponses enregistrées, S1 et S2 de bout en bout (`orchestration-replay.test.ts`).
- Mesurer l'orchestration contre la vérité terrain : `node scripts/v2/orchestration-eval.ts S1 S2` (rejeu, 0 $) ; `--mode record --replay-dir data/replay-evals --models tâche=modèle` pour comparer des modèles ; `--promote` copie dans `data/replay` les réponses employées.
- Bout en bout de l'orchestration : `node scripts/v2/smoke-orchestration.ts [adresse]` (un test S1 en rejeu joué jusqu'au bout, la validation, le MCP, la réinitialisation).
