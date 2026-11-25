# @popilot/tool-kit : le socle des outils sources

> 🤖 **Mémoire des agents.** Écrit le 23/11/2026 par le chantier « outils sources » de la V2. Ce paquet sert Support, la Boîte mail et les Retours clients (`apps/support`, `apps/inbox`, `apps/feedback`) ; il applique le contrat d'un outil de [`docs/v2/architecture.md`](../../docs/v2/architecture.md) § 5, 6, 8 et 12.

Ce que les trois outils sources partagent, pour qu'ils se comportent tous pareil vis-à-vis de POpilot et du faux navigateur.

| Entrée | Où ça tourne | Ce qu'il y a |
|---|---|---|
| `@popilot/tool-kit/store` | partout (pur, sur l'interface `Sql`) | `ToolBase` (SQL, transactions, table `meta`, flux, horloge), `toolMigrations` (les tables communes d'abord), `seedOnce`, `DemoClock` et `parisIso`, `Feed` (le flux de changements), `sqlTransaction` pour les tests |
| `@popilot/tool-kit/worker` | Workers | `ToolObject` (le Durable Object d'un outil : migrations, amorçage, API, temps réel en hibernation, MCP, alarme d'oubli), `toolWorker(app)` (le Worker : `/api/health`, fichiers construits, page, le reste à l'objet du monde), `Router`, `readJson` (zod, erreurs en français), `actorOf`, `servePage`, `addFeedRoute`, `mcpTool` |
| `@popilot/tool-kit/client` | navigateur | `createApi(base)`, `useLive` (WebSocket avec reconnexion), `useResource`, `useHashPath` |
| `@popilot/tool-kit/react` | navigateur | `ToolBrand`, `LivePill`, `ViewerCard`, `SearchField`, `FilterChip`, `RelativeTime` (sur l'horloge de la démo), `TextBody`, `useFresh` et `FreshMark` (« Nouveau ») |

## Les choix

- **Le flux fait foi** : chaque écriture ajoute sa ligne à `changes` dans la même transaction (`transactionSync` dans le Durable Object, `BEGIN`/`COMMIT` dans les tests) ; `GET /api/changes?since=` la donne à POpilot avec un curseur. L'état « avant » n'y est pas : POpilot l'a lu avant la démo. Après chaque écriture, l'objet diffuse les nouvelles lignes aux pages ouvertes (`{ type: 'change', change }`).
- **Qui écrit** (`actor`) : `outside` (une arrivée, jouée par le demandeur), `po` (le navigateur), `popilot` (une réponse validée), `mcp` (le Claude Code du PO), `system`. Un Worker le dit par l'en-tête `x-popilot-actor`, que la passerelle retire de tout ce qui vient d'un navigateur.
- **L'horloge de la démo** : jamais l'heure réelle dans les données ; le « maintenant » d'un outil est le dernier moment qu'il contient (10 h 58 min 30 s le 27/11 au départ, le « maintenant » d'un monde neuf dans POpilot ; 9 h avant le 24/11/2026, revue jury m6) ; une arrivée garde sa date, une écriture sans date vient une minute après. Déterministe : mêmes actions, mêmes dates.
- **La page** : `index.html` du front (Vite) servi par le Worker avec le monde écrit sur `<html>` (`data-world-label="w4k2…x7q · génération 1"`) et une politique de sécurité stricte (scripts du site seulement, pas de script en ligne ; styles en ligne permis pour les toasts, polices en `data:` pour les sous-ensembles que Vite intègre).
- **Le MCP** : sans état (`createMcpHandler` du SDK 2.4, `legacy: 'stateless'`, réponses JSON), un serveur par requête ; la réponse dit `x-popilot-changed: 0` quand l'appel n'a rien changé, pour que la passerelle ne réveille pas POpilot pour une lecture.
- **Écarté** : mettre ce code dans `@popilot/platform` (au socle et à l'orchestrateur, et partagé par des chantiers en parallèle : conflits) ; un seul Worker pour les trois outils (le cahier veut un outil = son code et sa base).

Les apps l'importent en sources TypeScript (rien à construire) ; leur CSS ajoute `@source "../../../packages/tool-kit/src";` pour que Tailwind génère les classes des composants partagés.
