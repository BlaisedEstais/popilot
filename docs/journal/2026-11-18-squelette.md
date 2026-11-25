# 18/11/2026 : chantier « squelette technique »

> Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), sur `main` dans le dépôt principal, le soir du 18/11/2026 (environ 1 h 30).

## Mission

Poser les fondations sur lesquelles trois agents construiront en parallèle les blocs Comprendre, Arbitrer et Formaliser : vérifier la stack, monter le projet, écrire les schémas du domaine, la couche IA, le serveur et son Store, la coquille de l'appli, les tests et la CI, faire un seul appel réel minuscule, documenter.

## Ce qui est fait

- **Outillage** : pnpm 11.28.10 par corepack, TypeScript 7.0.2 strict (deux projets : serveur en `nodenext`, navigateur en `bundler`), Biome 2.6.5, Vite 8.3.5, vitest 5.1.0, Playwright 1.64.1, GitHub Actions. Scripts `dev`, `build`, `start`, `typecheck`, `lint`, `format`, `test`, `check`, `e2e`, `eval`, `reset`, `ai:ping`. `.env.example`, `.gitignore` complété (`data/runtime/`, `data/runtime-e2e/`).
- **Schémas du domaine** (`src/core`, zod 4, une ligne de JSDoc par champ) : le contrat des données (`WorkspaceSchema`, `GroundTruthSchema`, objets stricts, contrôles croisés), `Feedback` par canal, `FeedbackAnalysisDraft` (rempli par le modèle) et `FeedbackAnalysis` (stockée), `Need` et `NeedStats` (calculées, jamais par le modèle), priorisation (valeurs RICE avec provenance et justification, MoSCoW et contrôle de capacité DSDM, critères et poids, explication d'un rang, photos et diff), `UserStory` (Gherkin français, INVEST, ancres, découpage, DoR), `LedgerEntry` et son résumé, formes de l'API.
- **Couche IA** (`src/ai`) : un point d'entrée par tâche (`runTask`, `runText`, `streamTask`) ; modèle et effort par tâche dans `config.ts` ; Anthropic par défaut, OpenAI seulement après un 402 avec pause d'Anthropic de 6 h dans `data/runtime/ai-state.json` ; plafond OpenAI de 30 $ par mois calculé sur le ledger ; trois tentatives avec attente sur 429, 529, 5xx, délai et réseau ; limite de concurrence ; cache du prompt système ; sortie validée par zod avec une seule relance (et des contrôles du code, `check`) ; ledger JSONL avec le coût calculé d'après une table de prix datée et sourcée ; modes `live`, `record`, `replay` (réponses rangées par empreinte de la requête) ; indicateur « rejoué » jusqu'à l'interface ; aide contre l'injection (`untrusted`) ; vérificateur des schémas de sortie (`structuredOutputProblems`).
- **Serveur** (Hono) : `/api/health`, `/api/workspace`, `/api/ledger` (résumé par tâche, modèle, fournisseur, mois), `/api/reset` ; erreurs en JSON et en français. **Store** en fichiers JSON (validés, écrits atomiquement, mises à jour sérialisées), amorcé depuis `data/demo/` ou, à défaut, depuis le jeu factice `tests/fixtures/demo/` (conforme au contrat, une source par canal) ; `MemoryStore` pour les tests ; `pnpm reset` archive avant de ré-amorcer.
- **Appli** : coquille React en français (barre latérale, six pages avec titre et phrase, en-tête avec le mode des appels et le coût cumulé, panneau du copilote fermé), thème sobre (une couleur d'accent, police Geist auto-hébergée), quinze composants shadcn/ui, page Réglages qui affiche le ledger.
- **Tests** : 66 tests unitaires (et un test qui s'active quand `data/demo/` arrivera), 5 tests e2e, CI verte. **Évals** : harnais et une suite d'exemple sans appel au modèle.
- **Docs** : [`docs/architecture.md`](../architecture.md) (choix et pourquoi, sources datées, schéma des modules, modèles et prix, exemples), section « Commandes » d'`AGENTS.md`.

## Vérifié, et comment

| Quoi | Comment | Mesure |
|---|---|---|
| Versions | registre npm, date de publication de chaque version (au moins 14 jours) ; puis pnpm lui-même (`minimumReleaseAge`) | 1 version refusée par pnpm : `@tanstack/react-query` 5.106.0, publiée 13 j 23 h avant → 5.105.3 |
| Prise en charge des modèles 5.5 par l'AI SDK | doc du fournisseur Anthropic, puis lecture du code installé (`@ai-sdk/anthropic` 4.0.96) | effort jusqu'à `max`, réflexion adaptative, sorties structurées natives et contraintes retirées du schéma envoyé, `tool_choice` forcé évité |
| Installation | `pnpm install` | 98 paquets directs et indirects avant shadcn, 7,8 s ; un worktree neuf (`--frozen-lockfile`, 240 paquets, aucun téléchargement) en 53 s sous une charge moyenne de ~700 |
| Types, lint | `pnpm typecheck`, `pnpm lint` | ~5 s et < 1 s, 0 erreur |
| Tests unitaires | `pnpm test` (un worker) | 66 réussis, 5 à 8 s |
| Build | `pnpm build` | 1,5 s (9 s sous forte charge) ; socle partagé 576 kB (178 kB gzip), pages à la demande |
| Serveur de dev | `vite` + curl de `/api/health`, `/api/workspace`, d'une route inconnue (404 JSON) et de la page | réponses correctes, `.env` chargé, état amorcé depuis le jeu factice |
| E2E | `pnpm e2e` (Chromium muet, rejeu) | 5 réussis en 17 s (1 min 12 sous forte charge) ; aucun serveur laissé ouvert |
| CI | push sur `main`, GitHub Actions | verte du premier coup, 50 s (types, Biome, unitaires, build, e2e) |
| Rendu | captures avec `playwright-cli` (muet), bureau 1440 px et mobile 390 px | séparateur mal placé et titre tronqué sur mobile, corrigés |
| **Appel réel** | `LLM_MODE=record pnpm ai:ping` : Claude Haiku 5.5, sortie structurée avec un entier borné | **357 jetons en entrée, 24 en sortie, 0,000048 $, 2,6 s** ; réponse `{ ok: true, word: 'compass', confidence: 5 }` ; une ligne de ledger ; prompt sous le minimum de cache (512 jetons), donc pas de cache |
| Rejeu | `LLM_MODE=replay pnpm ai:ping` sans clé | même réponse, 0 $, 298 ms, marquée « rejoué » |

## Essayé puis abandonné

- **pnpm 12** (le plus récent) : réécrit en Rust et distribué en binaires natifs par paquets optionnels et scripts d'installation, ce que corepack ne sait pas installer → pnpm 11.28.10 (JavaScript), dernière version de plus de 14 jours.
- **npm** : une copie complète de `node_modules` par worktree (trois agents en parallèle), contre des clones depuis le store partagé avec pnpm, sans téléchargement → pnpm.
- **Le CLI shadcn en dépendance** (ce que fait `shadcn init` en version 4, pour son fichier CSS) : 381 paquets, installation d'un worktree en 1 min 39 s (machine saturée, charge moyenne ~600) → fichier CSS copié dans `src/web/styles/`, CLI retiré : 240 paquets, 53 s dans les mêmes conditions.
- **`@hono/vite-dev-server`** : dernière version en juillet 2026, encore sur `@hono/node-server` 1.x → plugin Vite de 30 lignes avec `runner.import`.
- **Biome sur le Markdown** : `biome check --write` a reformaté les tableaux de `docs/cahier-des-charges.md` → modification annulée, `**/*.md` exclu de Biome.
- **Chromium déjà en cache** (révision 1223, Playwright 1.60) : garder Playwright 1.60 pour l'utiliser aurait figé un outil de six mois → Playwright 1.64.1 et son « headless shell » (104 Mo téléchargés une fois).
- **Inter** (prévue) : le preset Nova de shadcn 4 installe Geist, aussi lisible → Geist, une seule police.
- **`next-themes`** ajouté par le composant de notifications : inutile sans thème sombre → retiré, thème clair fixe.
- **Un seul gros fichier JS** (628 kB) : pages chargées à la demande → 576 kB pour le socle, seuil d'alerte relevé à 700 kB avec sa raison.
- **`isolate: false` dans vitest** (2 à 3 s de gagnées par passe) : gardé l'isolation, plus sûre pour les tests des blocs.

## Écarts au cahier des charges

- pnpm plutôt que npm, Biome plutôt qu'ESLint et Prettier, TypeScript 7 : plus légers sur le Mac 2 cœurs (le cahier ne fixait pas ces outils).
- Synthèse, priorisation, stories et copilote sur **Claude Opus 5.5** par défaut (le cahier disait « Sonnet ou Opus, à trancher par les évals ») : qualité d'abord (règle de Blaise) ; Sonnet 5.5 reste prêt pour les évals.
- Secours OpenAI : `gpt-6-luna` pour les tâches rapides, `gpt-6.2-sol` pour les autres (pages d'OpenAI du 18/11), `store: false`.
- `src/node/` ajouté à l'arborescence (configuration, `.env`, écriture atomique partagés par la couche IA, le serveur et les scripts) ; `data/replay/` commité (réponses enregistrées) ; amorçage optionnel depuis `data/demo/etat/` (état pré-analysé).
- La remise à zéro archive l'état au lieu de l'effacer, et garde le ledger.
- Pas d'alerte par mail sur la bascule (décision en attente de Blaise) : elle est journalisée et visible (ledger, badge « Secours OpenAI » dans l'en-tête, Réglages).

## Ce qui reste

- Secours OpenAI et repli sur refus (bêta, tâches Opus) testés en simulé seulement.
- Route HTTP et panneau `useChat` du copilote (phase 3) ; `streamTask` est prêt.
- Les blocs : ingestion et analyse, priorisation, stories, et leurs suites d'évals ; enregistrer leurs réponses pour la démo et les e2e.
