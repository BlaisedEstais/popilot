# @popilot/worker-kit

> 🤖 **Mémoire des agents.** Écrit par le chantier « outils maison » de la V2 le 23/11/2026 (Claude Opus 5.5). Utilisé par Jalon, le back-office et les analytics. Le chantier « outils sources » a écrit en parallèle `@popilot/tool-kit` (Support, Boîte mail, Retours clients) : après la fusion du 23/11 au soir, les outils maison prennent de lui le **flux de changements** (`Feed`, `TOOL_BASE_MIGRATION` : mêmes tables, mêmes champs `actor` et `ref`, même page `{ since, next, hasMore, changes }`) et l'**acteur** (`actorOf`, en-tête `x-popilot-actor`), pour que POpilot lise tous les outils de la même façon. Le reste ici n'a pas d'équivalent exact là-bas (MCP servi depuis le Worker et pas depuis le Durable Object, page avec le monde en bloc JSON, horloge) : les deux paquets sont à réconcilier par l'orchestrateur.

Briques communes aux Workers des outils de la démo :

| Module | Ce qu'il fait |
|---|---|
| `./mcp` | `serveMcp(request, { name, version, instructions, tools })` : un MCP distant sans état (`createMcpHandler` du SDK MCP 2.4.0, révision 2026-07-28 et repli 2025), entrées en zod (pas d'Ajv), sorties en JSON ; `mcpTool`, `McpToolError` (refus lisible), `readMcpAnswer` (lit une réponse JSON ou SSE, pour les tests) ; pose `x-popilot-changed: 0` sur une lecture et `1` sur l'appel d'un outil qui écrit (jugé sur la requête : la passerelle ne réveille pas POpilot pour une lecture) |
| `./clock` | `demoTime(n)` : la date du n-ième changement fait à la main dans un monde, au calendrier de la démo (27/11/2026 à 10 h 58 min 30 s, le « maintenant » d'un monde neuf dans POpilot et les autres outils, + n minutes), jamais l'heure réelle |
| `./front` | `serveFront(request, env.ASSETS, { app, ref, mount })` : la page construite par Vite, avec le monde écrit dedans (`<script type="application/json" id="popilot-world">`) et les en-têtes de sécurité (styles en ligne permis : les toasts et menus du design system en ajoutent) |
| `./http` | `readJson(request, schema)` (erreurs en français), `readLimit`, `readQuery`, `matchPath('/api/x/:id', path)`, `methodNotAllowed` |
| `./text` | `fold` (minuscules sans accents, pour les recherches) |

Tests : `scripts/lourd.sh pnpm --filter @popilot/worker-kit test` (sous Node). Types : `src` avec les types Workers, `test` avec ceux de Node.
