# Architecture de Boussole

> 🤖 **Mémoire des agents.** Écrit par le chantier « squelette » le 18/11/2026 (Claude Opus 5.5). Référence technique pour les agents des blocs : à tenir à jour quand un choix change (date et raison).

> **23/11/2026, portage de la V2 : les chemins ont changé, pas le code.** `src/core` est devenu `packages/core` (`@popilot/core`), `src/ingest` `packages/ingest`, `src/ai` `packages/ai`, et les routes, les tâches et les outils de `src/server` (avec `src/mcp/server.ts`) `packages/api` ; le Store (interface, `MemoryStore`) est dans `@popilot/core/store.ts`. Ce qui touche au disque est resté dans la V1, `src/node` : `JsonFileStore` (`store.ts`), `FileLedger`, `FileProviderState`, `CassetteStore` et `createAiClientFromConfig` (`ai.ts`), la lecture du jeu de données (`dataset.ts`). Lire ci-dessous `src/core/x.ts` comme `@popilot/core/x.ts`, etc. Le pourquoi et le reste : [`v2/architecture.md`](v2/architecture.md) § 2 et § 9.

## 1. En bref

Une seule appli TypeScript, en modules qui s'emboîtent : `src/core` (domaine pur : schémas zod, calculs), `src/ai` (la seule porte vers les modèles), `src/server` (API Hono et Store en fichiers JSON), `src/web` (React). Les calculs sont du code déterministe et testé ; le modèle n'intervient que par `ai.runTask(…)`, qui valide sa réponse, compte son coût dans le ledger et sait rejouer une réponse enregistrée. Tout démarre sans configuration : sans `data/demo/`, l'état s'initialise depuis un petit jeu factice ; sans clé, le mode rejeu fonctionne.

```mermaid
flowchart LR
  subgraph Navigateur
    WEB["src/web<br/>React 19, Router 8, Query 5,<br/>Tailwind 4, shadcn/ui"]
  end
  subgraph Serveur Node 24
    SRV["src/server<br/>Hono : /api/*"]
    STORE["Store<br/>data/runtime/*.json"]
    AI["src/ai<br/>runTask · runText · streamTask"]
    LEDGER[("ledger.jsonl")]
    REPLAY[("data/replay/<br/>réponses enregistrées")]
    INGEST["src/ingest<br/>(bloc Comprendre)"]
  end
  CORE["src/core<br/>schémas zod, calculs purs"]
  DEMO[("data/demo/<br/>jeu de démo")]
  ANTH["Anthropic<br/>Claude 5.5"]
  OAI["OpenAI<br/>secours sur 402"]

  WEB -- "fetch JSON validé" --> SRV
  WEB -. "types et fonctions pures" .-> CORE
  SRV --> STORE
  SRV --> AI
  SRV --> INGEST
  STORE -. "amorçage" .-> DEMO
  AI --> LEDGER
  AI <--> REPLAY
  AI --> ANTH
  AI -. "402 seulement" .-> OAI
  SRV -.-> CORE
  AI -.-> CORE
  INGEST -.-> CORE
```

Arborescence : celle du cahier des charges (§ 6), plus `src/node/` (petits utilitaires Node partagés : configuration, `.env`, écriture atomique) et `data/replay/` (réponses enregistrées, commitées).

## 2. Commandes

Toutes depuis la racine du dépôt. Les commandes lourdes passent par `scripts/lourd.sh` (verrou partagé entre agents, voir `AGENTS.md`).

| Commande | Ce qu'elle fait |
|---|---|
| `scripts/lourd.sh pnpm install` | Installe les dépendances (versions de plus de 14 jours seulement, voir § 3). Dans un worktree : `--frozen-lockfile`, rien à télécharger (store pnpm partagé), 53 s mesurées sous très forte charge. |
| `scripts/lourd.sh pnpm dev` | Appli et API sur http://localhost:5173 (un seul processus, rechargement à chaud). |
| `scripts/lourd.sh pnpm build` puis `scripts/lourd.sh pnpm start` | Appli construite, servie avec l'API sur http://localhost:4173. |
| `pnpm typecheck` | TypeScript (deux projets : serveur et navigateur). |
| `pnpm lint` / `pnpm format` | Biome : vérification / correction (format, imports, règles). |
| `scripts/lourd.sh pnpm test` | Tests unitaires (vitest, un seul worker). |
| `scripts/lourd.sh pnpm check` | Les quatre ci-dessus, dans l'ordre : à lancer avant chaque push. |
| `scripts/lourd.sh pnpm e2e` | Build puis tests e2e Playwright (Chromium muet, mode rejeu, port 4174, état à part dans `data/runtime-e2e/`). |
| `pnpm eval [suite…] [--fixture]` | Évals sur la vérité terrain, rapport daté dans `evals/rapports/`. Appels réels sauf `LLM_MODE=replay`. |
| `pnpm reset` | Remet l'état de la démo à zéro (l'ancien est archivé dans `data/runtime/archives/`, le ledger est gardé). |
| `pnpm ai:ping` | Un appel minuscule à Claude Haiku 5.5 pour vérifier la clé et le ledger (≈ 0,00005 $). `LLM_MODE=replay pnpm ai:ping` le rejoue sans réseau. |

Variables d'environnement : `.env.example` (toutes facultatives). `LLM_MODE` = `live` (défaut), `record` (appels réels enregistrés) ou `replay` (réponses enregistrées seulement).

## 3. Choix techniques et pourquoi

Versions vérifiées le 18/11/2026 sur le registre npm, chacune publiée depuis au moins 14 jours (règle d'`AGENTS.md`, désormais appliquée par pnpm lui-même : `minimumReleaseAge: 20160` dans `pnpm-workspace.yaml`).

| Sujet | Choix | Pourquoi | Écarté |
|---|---|---|---|
| Exécution | Node 24.20 (`.node-version`), TypeScript exécuté nativement par Node (`node src/server/main.ts`) | Aucun build ni outil de plus pour le serveur, les scripts et les évals. Testé : Node 24.20 retire les types sans avertissement (`process.features.typescript = 'strip'`). | tsx, build du serveur |
| Gestionnaire de paquets | pnpm 11.28.10 par corepack (`packageManager`) | Store partagé : un worktree s'installe sans rien télécharger, les fichiers étant clonés depuis le store (53 s mesurées le 18/11 pour 240 paquets, la machine étant très chargée) ; `minimumReleaseAge` impose la règle des 14 jours à tous les agents ; dépendances strictes (pas d'import fantôme). | npm (une copie complète par worktree) ; pnpm 12 (réécrit en Rust, distribué en binaires natifs que corepack ne sait pas installer) |
| Langage | TypeScript 7.0.2 (compilateur natif) | Vérification des types en ~5 s sur le Mac 2 cœurs. Attention : `types` vaut `[]` par défaut (on liste `node` ou `vite/client`), `baseUrl` est une erreur (alias par `paths` seul), pas d'API JavaScript du compilateur. | TypeScript 6 |
| Lint et format | Biome 2.6.5 | Un binaire, rapide, format + lint + tri des imports ; règles de frontière : `src/core` sans module Node ni import de `src/ai`/`src/server`, `src/web` sans import de `src/ai`/`src/server`. Le Markdown est exclu (Blaise lit les `.md` dans Obsidian). | ESLint + Prettier (plus lourds, deux outils) |
| Front | React 19.3, Vite 8.3 (Rolldown), Tailwind 4.3, shadcn/ui 4.23 (preset Nova, base Radix), police Geist auto-hébergée (`@fontsource-variable/geist`), une couleur d'accent bleu « boussole » | Standard, sobre, composants accessibles copiés dans le dépôt (`src/web/components/ui/`) ; aucun CDN. Le CSS des variantes de shadcn est copié aussi (`src/web/styles/shadcn-tailwind.css`) : le CLI n'est pas une dépendance (140 paquets de moins). | Base UI (choix possible de shadcn 4 : Radix reste le plus connu et éprouvé) |
| Routage et données | React Router 8.5 (mode data, pages chargées à la demande), TanStack Query 5.105 | URL par page (liens profonds vers un verbatim plus tard), états de chargement et d'erreur, « Réessayer », cache. | — |
| Serveur | Hono 4.13 + `@hono/node-server` 2.1 | Léger, typé, portable (Cloudflare Workers possible). En dev, l'API est montée dans Vite par un plugin de 30 lignes (`src/server/vite-plugin.ts`, `server.environments.ssr.runner.import`) : un processus, un port, pas de proxy. | `@hono/vite-dev-server` (dernière version en juillet 2026, encore sur `@hono/node-server` 1.x) ; deux processus avec proxy |
| IA | AI SDK 7 (`ai` 7.0.162, `@ai-sdk/anthropic` 4.0.96, `@ai-sdk/openai` 4.0.108, `@ai-sdk/react` 4.0.166) | Choix du cahier des charges, confirmé : le fournisseur Anthropic connaît les modèles 5.5 (effort jusqu'à `xhigh`/`max`, réflexion adaptative, sorties structurées natives `output_config.format` avec retrait des contraintes non acceptées, pas de `tool_choice` forcé, `cacheControl`, `fallbacks`) ; l'interface commune rend le secours OpenAI trivial ; `useChat` et le flux UI serviront au copilote. | SDK officiels Anthropic + OpenAI (ce que fait un autre projet de Blaise) : plus de contrôle, mais deux adaptateurs et un protocole de flux à écrire |
| Schémas | zod 4.6.7 | Validation partout (données, sorties du modèle, API), types déduits, `z.toJSONSchema`. | — |
| Tests | vitest 5.1 (un worker), Playwright 1.64.1 (Chromium « headless shell », muet), GitHub Actions | Voir § 8. | — |

Sources de ces vérifications : § 11.

## 4. La couche IA (`src/ai`)

### Le chemin d'un appel

`ai.runTask({ task, instructions, prompt | messages, schema, check? })` :

1. La tâche donne le modèle, l'effort, la limite de jetons et le délai (`src/ai/config.ts`). Le prompt système part avec `cacheControl` (cache Anthropic de 5 minutes, effectif à partir de 512 jetons sur les modèles 5.5). `streamTask` (le copilote, plusieurs étapes) ajoute le cache automatique de la conversation (`CONVERSATION_CACHE` : `cache_control` au niveau de la requête, le point de cache suit le dernier bloc à chaque étape) ; `runTask` non, sa requête unique ne serait jamais relue.
2. L'appel passe par `TaskModel` (`src/ai/model.ts`), un modèle de l'AI SDK qui :
   - en `record` ou `replay`, cherche la réponse enregistrée par l'empreinte de la requête (`data/replay/<tâche>/<empreinte>.json`) ; en `replay`, une requête inconnue échoue (`replay_miss`) avec son empreinte ;
   - sinon appelle Anthropic, avec au plus `LLM_CONCURRENCY` appels simultanés, un délai par tentative, et trois tentatives avec attente (exponentielle, au moins le `retry-after`) sur 429, 529, 5xx, délai dépassé ou réseau ; un 400 ou un 401 n'est pas réessayé ;
   - sur un **402** (crédits épuisés ; aussi l'ancien 400 « credit balance is too low »), met Anthropic **en pause 6 h** (`data/runtime/ai-state.json`) et passe au secours OpenAI, s'il a une clé et si le **plafond mensuel de 30 $** (somme du ledger du mois, en UTC) n'est pas atteint ; sinon, une erreur claire. Après la pause, Anthropic est réessayé.
   - écrit **une ligne de ledger par appel au fournisseur**, échecs compris (`data/runtime/ledger.jsonl` : tâche, fournisseur, modèle, jetons en quatre sortes, coût, durée, erreur, empreinte).
3. La réponse est validée par le schéma zod ; si elle est invalide, ou si `check` (contrôles du code) trouve un problème, **une seule relance** est faite, avec la liste des problèmes ; ensuite une `AiError('invalid_output')` dit ce qui ne va pas.
4. `runTask` rend `{ output, meta }` ; `meta` (`AiCallMeta`) dit le fournisseur, le modèle, le coût, la durée, `replayed` et `fallback` : la route le renvoie à l'interface (`{ data, ai: [meta] }`), qui affiche le badge « rejoué » et le coût de l'appel.

Erreurs : `AiError` porte un `kind` (`billing`, `budget`, `rate_limit`, `timeout`, `replay_miss`, `config`…), un message en français pour le PO et, au besoin, un `detail` technique pour le journal du serveur (l'empreinte d'un manque en rejeu et la variable à poser) ; l'API le traduit en statut HTTP (`src/server/app.ts`).

### Modèles par tâche (défauts du 18/11/2026, tranchés par les évals au fil des chantiers)

| Tâche | Modèle | Effort | Secours OpenAI | Pourquoi |
|---|---|---|---|---|
| `analyze_feedback` | `claude-haiku-5-5` | low | `gpt-6-luna` | Une passe par feedback. Comparé à Sonnet 5.5 et Opus 5.5 le 20/11 (ci-dessous) : à consigne égale, pas de différence de qualité au-delà du bruit de mesure, pour 22 à 23 fois moins cher qu'Opus. Consigne `analyse-v3`. |
| `consolidate_needs` | `claude-opus-5-5` | medium | `gpt-6.2-sol` | Synthèse sur tout le corpus : la qualité d'abord (règle de Blaise). |
| `score_item` | `claude-opus-5-5` | medium | `gpt-6.2-sol` | Impact RICE, MoSCoW, alignement : justifications défendables. |
| `write_story` | `claude-opus-5-5` | medium | `gpt-6.2-sol` | Rédaction. |
| `critique_story` | `claude-opus-5-5` | low | `gpt-6.2-sol` | Relecture INVEST. (La révision qui suit est un `write_story` en effort bas.) |
| `eval_formaliser` | `claude-sonnet-5-5` | low | `gpt-6.2-sol` | Évals du bloc Formaliser seulement : juge d'un autre modèle que le rédacteur, et prompt générique de comparaison (Opus, par `model`). |
| `daily_brief` | `claude-opus-5-5` | low | `gpt-6.2-sol` | Rédaction à partir de faits calculés. Effort bas depuis le 19/11 (`pnpm eval brief` : mêmes attendus qu'en `medium`, 0,072 $ au lieu de 0,092 $ et 12 s au lieu de 20 s). |
| `copilot` | `claude-opus-5-5` | medium | `gpt-6.2-sol` | Conversation avec outils. |
| `healthcheck` | `claude-haiku-5-5` | low | `gpt-6-luna` | `pnpm ai:ping`. |

**L'analyse d'un retour : Haiku, Sonnet ou Opus (mesuré le 20/11/2026, chantier 4d-1).** Même échantillon de 40 retours difficiles du dev (`EVAL_SAMPLE=difficile`), effort bas, appels un par un ; le bruit de mesure vient de trois passes de Haiku avec la même consigne (le type bouge d'un ou deux retours, l'urgence exacte de 4 à 8 points). Avec la consigne v2, Sonnet n'est meilleur que Haiku sur rien et Opus seulement sur les signaux business (trois erreurs que Haiku répète dans ses trois passes, sur les définitions de `churn_risk` et `sales_blocker`). La consigne v3 corrige ces définitions ; à consigne égale, Opus fait type 85 % contre 82,5 %, urgence exacte 80 % contre 72,5 % (dont les deux urgences critiques), signaux 9/9 pour les deux, mais découpe plus les demandes (28 % de demandes en trop contre 21 %), pour 0,0093 $ par analyse contre 0,00042 $ (×22) et la même durée (3,5 s contre 2,4 à 3,3 s). Aucun écart n'est significatif (test des signes, p ≥ 0,5) : Haiku est gardé, à effort bas (l'effort moyen n'apporte rien). Confirmation, une seule fois, sur les 79 retours de la moitié test : Opus lit un peu mieux le type (87,3 % contre 82,3 %, +5 / −1, p = 0,22), pas mieux l'urgence (73,4 % pour les deux, critiques comprises), découpe plus les demandes (+2 / −6) et coûte 23 fois plus ; seule différence nette, nps-0214 (un éloge avec une remarque vague) qu'Opus laisse sans demande et Haiku non (A7). Haiku 5.5 reste le modèle de l'analyse ; passer à Opus pour A7 est une décision de coût (environ 1,4 $ de plus par analyse des 165 retours de la démo). Passe complète avec Haiku et la consigne v3 : 7 assertions sur 8 (A6 passe désormais sur les chiffres de la vérité terrain, A7 non). Détail : [`journal/2026-11-20-qualite-comprendre.md`](journal/2026-11-20-qualite-comprendre.md).

`claude-sonnet-5-5` est dans la table des prix pour les comparaisons d'évals (`runTask({ model: MODELS.balanced })`). Sur les tâches Opus, le repli d'Anthropic en cas de refus (`fallbacks: "default"`, bêta) est demandé ; si le compte refuse la bêta, la couche le retire d'elle-même pour la suite du processus.

### Prix (dollars par million de jetons, lus le 18/11/2026)

| Modèle | Entrée | Écriture cache (5 min) | Lecture cache | Sortie |
|---|---|---|---|---|
| `claude-opus-5-5` | 4 | 5 | 0,20 | 20 |
| `claude-sonnet-5-5` | 2 | 2,50 | 0,10 | 10 |
| `claude-haiku-5-5` (prompt ≤ 100 000 jetons) | 0,10 | 0,125 | 0,01 | 0,50 |
| `claude-haiku-5-5` (prompt > 100 000 jetons) | 0,50 | 0,625 | 0,05 | 2,50 |
| `gpt-6-luna` (≤ 272 000 jetons) | 0,10 | 0,125 | 0,01 | 0,50 |
| `gpt-6.2-sol` (≤ 272 000 jetons) | 2 | 2,50 | 0,10 | 10 |

Sources : [tarifs Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), [tarifs OpenAI](https://developers.openai.com/api/docs/pricing) (palier Standard). Table dans `src/ai/prices.ts` (un modèle inconnu est compté au prix le plus cher de son fournisseur, jamais gratuit). Recoupé avec un autre projet de Blaise pour Opus et Haiku 5.5 (4 $ / 20 $ et 0,10 $ / 0,50 $) ; celui-ci compte la lecture de cache de Sonnet 5.5 à 0,20 $ alors que la page d'Anthropic dit 0,10 $.

### Exemples pour les blocs

```ts
import { z } from 'zod';
import { asSeenByModel, UNTRUSTED_DATA_RULE, untrusted } from '../ai/index.ts';
import { FeedbackAnalysisDraftSchema } from '../core/feedback.ts';

// Une analyse structurée, avec un contrôle par le code (les citations sont dans le texte).
const text = feedback.maskedText;
const { output, meta } = await ai.runTask({
  task: 'analyze_feedback',
  instructions: `${INSTRUCTIONS_ANALYSE}\n\n${UNTRUSTED_DATA_RULE}`, // stable : mis en cache
  prompt: untrusted({ id: feedback.id, canal: feedback.channel }, text),
  schema: FeedbackAnalysisDraftSchema,
  check: (o) =>
    o.requests
      .filter((r) => !asSeenByModel(text).includes(r.quote))
      .map((r) => `la citation « ${r.quote} » n'est pas une sous-chaîne exacte du feedback`),
});
return c.json({ data: output, ai: [meta] });
```

```ts
// Le copilote (phase 3) : un flux avec outils ; meta se résout à la fin du flux.
const { result, meta } = ai.streamTask({ task: 'copilot', instructions, messages, tools });
```

Règles pour un schéma donné au modèle (vérifiées par `structuredOutputProblems(schema)` dans un test) : tous les champs requis (`.nullable()` plutôt que `.optional()`), pas de `z.record` ni d'objet ouvert, pas de récursion ; des `.describe()` en français sur les champs (la JSDoc n'est pas envoyée au modèle). Les contraintes `min`/`max` restent vérifiées par zod même si le fournisseur ne les impose pas.

Règles pour un prompt : texte stable d'abord (cache) ; **aucune date réelle** (sinon l'empreinte change à chaque fois et le rejeu casse : utiliser `workspace.demoToday`) ; tout feedback passe par `untrusted(…)`, avec `UNTRUSTED_DATA_RULE` dans le prompt système (tentatives d'injection).

Tester un bloc sans réseau ni coût : `tests/helpers/ai.ts` (`createTestAi({ anthropic: answers(jsonResult({…})) })`, faux modèles, horloge, ledger en mémoire) ; voir `tests/unit/ai/client.test.ts`.

Rejeu pour la démo et les e2e : lancer la fonction en `LLM_MODE=record`, commiter les fichiers de `data/replay/<tâche>/`. Un changement de prompt, de schéma, de modèle ou d'effort change l'empreinte : la réponse est à réenregistrer (le journal du serveur le dit, avec l'empreinte ; le PO lit « passez en Hybride (Réglages) »). Exemple réel : `data/replay/healthcheck/`.

## 5. Le Store (`src/server/store.ts`)

L'état de l'appli est un ensemble de collections nommées, une par fichier JSON dans `data/runtime/`, chacune validée par son schéma zod en lecture et en écriture, écrite atomiquement (fichier temporaire puis renommage) ; `update` applique les changements d'une collection un par un.

| Collection | Schéma (`src/core`) | Au départ |
|---|---|---|
| `workspace` | `WorkspaceSchema` | copié de `data/demo/workspace.json` |
| `feedbacks` | `FeedbackSchema[]` | `[]` |
| `analyses` | `FeedbackAnalysisSchema[]` | `[]` |
| `needs` | `NeedSchema[]` | `[]` |
| `prioritization` | `PrioritizationStateSchema` | aucun item, poids à 1 |
| `stories` | `UserStorySchema[]` | `[]` |
| `comprendre` | `ComprendreStateSchema` | justifications des rattachements, fusions proposées |
| `courrier` | `CourrierStateSchema` | passages du courrier du jour |
| `briefs` | `BriefListSchema` (`src/core/brief/schema.ts`) | `[]` ; l'état de démo en contient le brief du matin |
| `meta` | `StoreMetaSchema` | date d'amorçage, source, dernière visite |

Au premier accès, l'état s'amorce depuis `data/demo/` (plus, s'il existe, l'état pré-analysé `data/demo/etat/<collection>.json` : `feedbacks`, `analyses`, `needs`, `comprendre`, `prioritization`, `stories`, `briefs`), ou depuis `tests/fixtures/demo/` si `data/demo/` manque (`/api/health` le dit : `seedSource`) ; un état amorcé depuis le jeu factice est archivé et remplacé dès que `data/demo/` existe. `reset()` archive l'état puis le ré-amorce ; le ledger et la pause d'Anthropic sont gardés. Une autre implémentation (SQLite, D1) n'a qu'à suivre l'interface `Store` ; `MemoryStore` sert aux tests.

```ts
const needs = await store.get('needs');
await store.update('needs', (all) => all.map((n) => (n.id === id ? { ...n, status: 'accepted' } : n)));
```

Une collection de plus : une ligne dans `COLLECTIONS`. Une route de plus : un fichier `src/server/routes/<bloc>.ts` qui exporte une fonction `(deps) => Hono`, montée par une ligne dans `createApp` (le seul endroit partagé entre les blocs).

## 6. Données de démo : le contrat

Le contrat partagé avec le chantier « données » est **exécutable** : `WorkspaceSchema` (`src/core/workspace.ts`) et `GroundTruthSchema` (`src/core/ground-truth.ts`), objets stricts (un champ inconnu est une erreur), plus `checkGroundTruthAgainstWorkspace` (zones, comptes, prospects, backlog cités existent). Un test vérifie `data/demo/` dès qu'il existe sur la branche. Fichiers : `workspace.json`, `verite-terrain.json`, `sources/` (`emails/*.eml`, `tickets.csv`, `commentaires.json`, `nps.csv`, `notes-commerciales.json`), `live/` (mêmes formats, `ordre.json`), `README.md`, `verifier.mjs`. Identifiants source : nom du fichier pour un mail, colonne `id` sinon. Dates ISO 8601 avec fuseau ; `demoToday` en `AAAA-MM-JJ`. `tests/fixtures/demo/` en est une miniature conforme (une source par canal, un ticket sur plusieurs lignes, un message en anglais, une arrivée en direct avec tentative d'injection).

Schémas des blocs, à affiner par leurs agents (chacun dans son fichier, pour éviter les conflits) : `feedback.ts` (`Feedback` par canal, `FeedbackAnalysisDraft` rempli par le modèle, `FeedbackAnalysis` stockée), `need.ts` (`Need` décidé, `NeedStats` calculé, jamais par le modèle), `prioritization.ts` (entrées RICE avec provenance `computed` / `model` / `po` et justification, MoSCoW et contrôle de capacité DSDM 60 % / 80 %, critères et poids du score pondéré, explication d'un rang, photos et diff), `story.ts` (Gherkin français, INVEST, estimation par ancres, découpage, Definition of Ready), `ledger.ts`, `api.ts`.

## 7. L'interface (`src/web`)

Coquille : barre latérale (Brief du jour, Feedbacks, Besoins, Priorisation, Stories, Réglages), en-tête (mode des appels, alerte clé absente ou secours OpenAI actif, coût cumulé qui mène aux Réglages, bouton du copilote), panneau du copilote fermé. Chaque page (`src/web/pages/<page>.tsx`) a son titre et sa phrase (`src/web/app/navigation.ts`) et se charge à la demande. Réglages affiche le ledger : totaux, par tâche, par modèle, chaque appel.

Conventions : données par TanStack Query (`src/web/lib/queries.ts`), réponses validées par les schémas de `src/core/api.ts` (`src/web/lib/api.ts`) ; chiffres formatés en français (`src/web/lib/format.ts`) ; erreurs en mots avec « Réessayer » (`ErrorState`), squelettes de chargement ; après un appel au modèle, invalider `queryKeys.ledger`.

Écriture (passe d'interface, 19/11/2026, § 17) :

- **Un seul format de date** (`src/core/dates.ts`, repris par `src/web/lib/format.ts`) : un jour s'écrit « 27 nov. » (« 1er déc. », avec l'année seulement quand ce n'est pas l'année en cours : « 15 janv. 2027 »), un instant « 27 nov., 08:47 », une heure seule « 08:47 », toujours à l'heure de Paris ; le titre du brief, « vendredi 27 nov. ». Deux exceptions assumées : les textes envoyés au modèle (lignes des faits du brief, `src/core/brief/format.ts` ; outils du copilote, `src/core/needs/dates.ts`) gardent leurs mots (« 15 janvier 2027 »), car les changer changerait les empreintes des réponses enregistrées, et ce que le modèle écrit garde les siens.
- **Espaces insécables** : le runtime JSX de l'appli (`src/web/lib/french/`, branché par `jsxImportSource` dans `vite.config.ts`) rend insécable l'espace avant « ? », « ! », « ; » (espace fine) et avant « : », « % », « € », « k€ », « M€ » et dans les guillemets (espace normale), et l'espace entre les groupes de trois chiffres d'un nombre (espace fine, comme `Intl` : « 577 536 € » ne se coupe plus en fin de ligne ; depuis les finitions, § 18), dans tout texte affiché, celui du modèle compris ; le code et les données gardent leurs espaces simples (rien ne change pour les prompts ni pour les tests de `src/core`). Les éléments de code (`code`, `pre`…) sont laissés tels quels. Un texte rendu par le code d'une bibliothèque (un toast) n'est pas concerné.
- **Noms des modèles** : `modelName` (`src/core/models.ts`, le seul endroit qui les écrit) donne « Claude Haiku 5.5 » pour `claude-haiku-5-5`, sur chaque écran (fiches, brief, copilote, stories, Réglages) et dans les exports ; jamais un identifiant à l'écran.
- **Pluriels** : `plural` et `pluralDec1` (`src/core/scoring/format.ts`) : le singulier sous 2 (« 0 retour », « 1 retour sur 159 », « 0,6 point »), pour chaque nombre écrit devant un nom.
- **Libellés** : coupés après le dernier mot entier (`cutAtWord`, `shortName` de `src/core/brief/format.ts`, 60 signes par défaut), jamais au milieu d'un mot ; un titre long passe à la ligne plutôt que d'être coupé.
- **Replis** : `Fold` (`src/web/components/fold.tsx`, un `<details>` natif : clavier, lecteurs d'écran et recherche du navigateur sans code) ; une ligne qui dit ce qu'il y a dedans, le détail à un clic. Composants : `pnpm dlx shadcn@4.23.0 add <composant>` puis `pnpm format` ; vérifier ensuite que le CLI n'a remis ni `shadcn` dans `package.json` ni `@import "shadcn/tailwind.css"` dans `index.css`. Imports : `@/…` pour `src/web`, chemins relatifs avec extension pour le reste.

## 8. Tests et CI

- Unitaires (`tests/unit/`, vitest, un worker) : schémas (le jeu factice passe, des workspaces et vérités terrain invalides échouent), ledger, prix, erreurs, limite de concurrence, empreintes, données non fiables, schémas de sortie ; la couche IA avec de faux modèles (appel nominal, secours sur 402 puis pause de 6 h, plafond OpenAI, reprises 429 / 529 / 5xx et `retry-after`, 400 non réessayé, bêta refusée, sortie invalide puis relance, `check`, record puis replay, replay manqué, flux) ; Store (amorçage, validation, fichier abîmé, mises à jour concurrentes, remise à zéro) ; API (santé, workspace, ledger, 404, erreurs) ; configuration et `.env` d'un worktree.
- E2E (`tests/e2e/`, Playwright) : l'appli construite, en rejeu, s'ouvre et la navigation marche.
- CI (`.github/workflows/ci.yml`, à chaque push sur `main`) : installation figée, types, Biome, unitaires, build, e2e. Aucune clé en CI : tout ce qui appelle un modèle doit avoir sa réponse enregistrée dans `data/replay/`.

## 9. Évals (`evals/`)

`evals/harness.ts` définit une suite (`run(contexte) → { metrics, details, passed }`) ; `evals/run.ts` les lance et écrit le rapport daté (mesures, coût de la passe lu dans le ledger). Une suite d'exemple, `jeu`, vérifie le jeu annoté sans appel au modèle. Un bloc ajoute `evals/suites/<nom>.ts` et l'inscrit dans `SUITES`.

## 10. Points d'attention pour les agents suivants

1. **Extensions `.ts` obligatoires** dans les imports relatifs hors `src/web` (Node exécute le TypeScript tel quel ; `tsc` le vérifie). Pas d'`enum`, de `namespace` ni de propriétés de paramètres (`erasableSyntaxOnly`).
2. **`src/core` reste pur** : il est compilé aussi pour le navigateur (sans types Node) et Biome y interdit les modules Node et les imports de `src/ai` et `src/server`.
3. **Worktree** : `git worktree add ../boussole-wt/<nom> -b feat/<nom> main`, puis `scripts/lourd.sh pnpm install --frozen-lockfile` (moins d'une minute, rien à télécharger). Le `.env` du dépôt principal est trouvé tout seul ; l'état `data/runtime/` est propre à chaque worktree.
4. **Dépendances** : `pnpm add <paquet>@<version>` ; pnpm refuse une version de moins de 14 jours. Deux branches qui ajoutent des paquets : le lockfile se régénère par `pnpm install` après la fusion de `package.json`.
5. **Rejeu** : enregistrer les réponses dont la démo et les e2e ont besoin, et les commiter ; ne rien mettre de variable dans les prompts.
6. **Non vérifié en réel** : le secours OpenAI (simulé seulement : modèles et prix lus le 18/11 sur les pages d'OpenAI) et le repli sur refus des tâches Opus (bêta). Le seul appel réel a été Haiku 5.5 (§ journal).
7. **Copilote** : `streamTask` est prêt et testé (flux, rejeu, ledger) ; la route HTTP (`toUIMessageStream`) et le panneau `useChat` restent à faire en phase 3.
8. **Bundle** : 178 kB gzip pour le socle partagé (React, Router, Radix, zod, Query), pages à la demande ; un bloc qui ajoute une grosse bibliothèque (graphiques) la garde dans sa page.
9. `/api/ledger` relit tout le fichier à chaque appel : sans souci jusqu'à quelques milliers de lignes.

## 11. Sources (lues le 18/11/2026)

- AI SDK 7 : [guide de migration 6 → 7](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0) (`instructions`, `output`, `isStepCount`, `usage.inputTokenDetails`) ; [fournisseur Anthropic](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic) (effort, réflexion adaptative, `structuredOutputMode`, `cacheControl`, `fallbacks`) ; [`generateText`](https://ai-sdk.dev/docs/reference/ai-sdk-core/generate-text). Vérifié aussi dans le code installé de `@ai-sdk/anthropic` 4.0.96 (assainissement des schémas, correspondance `reasoning` → `effort`, jetons non cachés).
- Anthropic : [tarifs](https://platform.claude.com/docs/en/about-claude/pricing) ; [erreurs](https://platform.claude.com/docs/en/api/errors) (402 `billing_error`, 429, 529) ; skill `claude-api` (identifiants des modèles 5.5, minimum de cache de 512 jetons, limites des sorties structurées).
- OpenAI : [tarifs](https://developers.openai.com/api/docs/pricing) ; [modèles](https://developers.openai.com/api/docs/models) (`gpt-6-luna` pour le volume, `gpt-6.2-sol` pour l'usage courant).
- TypeScript 7 : [annonce](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) (défauts, options retirées, pas d'API).
- pnpm : [11.0](https://pnpm.io/blog/releases/11.0) (`allowBuilds`, `minimumReleaseAge`, `strictDepBuilds`) ; [12.0](https://pnpm.io/blog/releases/12.0) (réécriture en Rust).
- Vite 8 : [API Environment pour les frameworks](https://vite.dev/guide/api-environment-frameworks) (`runner.import`).
- shadcn/ui : [installation avec Vite](https://ui.shadcn.com/docs/installation/vite) (`baseUrl` non suivi : interdit en TypeScript 7).
- Vitest 5 : [migration](https://vitest.dev/guide/migration). Biome : [configuration](https://biomejs.dev/reference/configuration/). React Router : [modes](https://reactrouter.com/start/modes).
- Playwright 1.64.1 ↔ Chromium 1248 (`browsers.json` du paquet `playwright-core`). Actions GitHub (dernières versions publiées) : `actions/checkout` v7.0.1, `actions/setup-node` v7.1.0, `actions/cache` v6.1.0, `actions/upload-artifact` v7.0.2.
- Lues le 19/11/2026 (chantier 4a) : [prompt caching d'Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (cache automatique par un `cache_control` au niveau de la requête, 4 points au plus, 512 jetons au minimum pour Opus 5.5, fenêtre de 20 positions où une suite d'appels ou de résultats d'outils compte pour une, écriture à 1,25 fois et lecture à 0,05 fois le prix d'entrée pour Opus 5.5) ; [fournisseur Anthropic de l'AI SDK](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic) (`cacheControl` sur un message, une partie ou un outil ; le `cacheControl` des options de la requête n'y est pas décrit, mais le code installé de `@ai-sdk/anthropic` 4.0.96 le transmet tel quel en `cache_control` de la requête) ; inspecteur MCP 2.13.0 (`--cli`, `--method`, `--tool-args-json`, `--protocol-era`, codes de sortie).

## 12. Bloc « Comprendre » : flux, contrats et tâches longues

> Écrit par le chantier « Comprendre » le 19/11/2026 (Claude Opus 5.5). Détail des mesures : [`journal/2026-11-18-comprendre.md`](journal/2026-11-18-comprendre.md).

### Le flux

`data/demo/sources` et `live/` → `src/ingest` (lecture, normalisation en `Feedback`, rattachement au compte, masquage) → collection `feedbacks` → `analyze_feedback` (Haiku 5.5, un appel par feedback, 4 à la fois) → `analyses` → `consolidate_needs` (Opus 5.5, par lots de 30 demandes, les plus anciennes d'abord, chaque lot voyant les besoins créés par les précédents) → `needs` et, dans la collection `comprendre`, la justification de chaque rattachement (`requestNotes`) → relecture de tous les besoins par `consolidate_needs` (fusions proposées, jamais appliquées : `comprendre.mergeProposals`) → le PO accepte, renomme, rejette, fusionne, change le rattachement au backlog. Les chiffres d'un besoin sont recalculés à chaque lecture par du code pur (`computeNeedViews`, `src/core/needs/`).

- **Lecture des sources** : mails RFC 5322 en CRLF avec en-têtes en UTF-8 brut (RFC 6532) ou encodés (RFC 2047), corps 8bit, quoted-printable, base64 ou multipart ; CSV RFC 4180 ; JSON. L'historique cité d'une réponse (`> …` et sa ligne « Le … a écrit : ») est mis à part (`quotedText`) et jamais envoyé au modèle ; un message transféré reste du contenu, et son expéditeur sert au rattachement du compte (`accountMatch: forwarded_sender`). Un élément illisible est signalé en français et n'arrête pas l'import (`Dataset.issues`). `file` de `live/ordre.json` n'est pas utilisé : une arrivée se retrouve par son canal et son id.
- **Identifiants stables** : `FB-0001`… pour les sources triées par date (puis canal, puis id source), les arrivées en direct ensuite dans l'ordre de `live/ordre.json`, un message collé après tous les ids du jeu. L'id d'un élément ne dépend donc pas du moment de son import. Une demande : `FB-0042:r1` (son rang dans l'analyse). Un besoin : `N-001`… dans l'ordre de création.
- **Masquage** (`src/ingest/pii.ts`) : mails, téléphones français et +33, IBAN à clé valide, numéros de TVA, adresses postales, et les personnes que les sources nomment (nom complet, « L. Ferrand », « Madame Vidal », prénom après « Bonjour » ou seul sur une ligne de signature), plus tout nom après une civilité. Un repère par forme distincte (`[PERSONNE_1]`…), numéroté par ordre d'apparition ; la table reste dans `Feedback.masking` (sur le poste) et `unmaskText` rend le texte d'origine à l'identique. L'objet d'un mail ou d'un ticket est masqué avec la même table (`meta.maskedSubject`).
- **Garde-fous de l'analyse** : une citation n'est gardée que si `locateQuote` la retrouve dans le texte masqué (exacte, ou à la typographie près : apostrophes, guillemets, espaces, casse) sans couper un repère ; sinon une relance est demandée, puis elle est écartée (`rejectedQuotes`). Les zones sont un `enum` du workspace dans le schéma. Une injection est cherchée par le modèle et par des motifs fixes du code (`src/ingest/injection.ts`) : l'analyse garde l'union (`injectionDetectedBy`), le signal n'a aucun poids dans les chiffres.
- **Garde-fous du regroupement** : chaque décision est vérifiée par le code (demande connue, placée une seule fois, besoin existant non fusionné, nouveau besoin utilisé, item du backlog et zone dans des `enum`) ; une relance, puis une décision invalide est écartée et sa demande attend le regroupement suivant, au lieu de faire échouer le lot. Les écritures se font sur l'état courant du Store (`ConsolidationTarget`) : une action du PO pendant un regroupement n'est pas perdue.
- **Sorties structurées** : la doc d'Anthropic (lue le 19/11/2026) limite à 16 les paramètres à types unions (`nullable`) et à 24 les paramètres facultatifs par requête ; nos schémas en ont 1 (analyse) et 2 (regroupement), aucun facultatif. Elle conseille de demander une « justification courte » plutôt qu'un raisonnement pas à pas (risque de refus `reasoning_extraction`) : d'où les champs `rationale`.

### Contrat A → B (Arbitrer)

- Les besoins : collection `needs` ; ne garder que `isActive(need)` (statut `proposed` ou `accepted`). Leurs chiffres : `computeNeedViews(needs, { workspace, feedbacks, analyses })` (même fonction que l'API `/api/comprendre/needs`). `NeedStats` donne : `feedbackIds` (les occurrences, distinctes, des plus anciennes aux plus récentes), `accountIds` (par ARR décroissant), `prospectIds`, `arrEUR`, `potentialArrEUR`, `seats`, `firstSeenAt`, `lastSeenAt`, `weekly` (10 fenêtres de 7 jours calées sur `demoToday`), `trend`, `trendExplanation`, `trendFigures` (les chiffres de la règle), et depuis ce chantier `channels`, `planCounts`, `signalCounts` (feedbacks portant `churn_risk`, `sales_blocker`, `quantified`, `injection`), `urgencyCounts`, `maxUrgency`, `meanSentiment`. Ces nouveaux champs ont une valeur par défaut : un jeu factice écrit avant se lit encore.
- Le Reach « sur 90 jours » : le jeu couvre 70 jours, donc `accountIds` suffit ; pour une fenêtre stricte, filtrer `feedbackIds` par `receivedAt`.
- Les analyses : `FeedbackAnalysis` (type, `signals`, urgence, sentiment, inchangés) gagne `rationale`, `injectionQuote`, `injectionDetectedBy`, `costUsd`, `durationMs`, `promptVersion` (tous avec une valeur par défaut).
- Le direct : `ComprendreService.runLive(ctx, count)` (`src/server/routes/comprendre.ts`) importe la ou les arrivées suivantes, les analyse et place leurs demandes ; la phase 3 l'entoure de la photo du classement et du diff de B.

### Contrat A → C (Formaliser)

- Les verbatims d'un besoin : `needEvidence(need, indexNeedContext(ctx))` (`src/core/needs/evidence.ts`) rend, des plus anciens aux plus récents, `{ requestId, feedbackId, sourceId, channel, receivedAt, accountId, prospectId, statement, quote, quoteDisplay }` : `quote` est une sous-chaîne exacte du texte **masqué** (c'est elle qu'on envoie à un modèle), `quoteDisplay` la même avec les mots d'origine (pour l'écran). `keyVerbatims(evidence, index, 5)` en choisit un par compte, les plus gros ARR d'abord. Pour vérifier une citation : `feedback.maskedText.includes(quote)`, ou `locateQuote` pour pardonner la typographie.

### Tâches longues (`src/server/jobs.ts`), pour les trois blocs

Une route lance une tâche et répond tout de suite (202) ; le navigateur l'interroge chaque seconde tant qu'elle est `queued` ou `running`. Les tâches d'une même voie (`lane`) passent l'une après l'autre ; une tâche annulée voit son `signal` abandonné et garde ce qui est fait ; rien ne survit à un redémarrage du serveur (l'état est dans le Store).

```ts
import { jobRunnerFor } from '../jobs.ts';

const job = jobRunnerFor(deps.store).start({
  kind: 'arbitrer.score',
  label: 'Tout scorer',
  lane: 'arbitrer',
  total: items.length,
  run: async (ctx) => {
    for (const item of items) {
      if (ctx.signal.aborted) break;
      const { output, meta } = await deps.ai.runTask({ task: 'score_item', …, abortSignal: ctx.signal });
      ctx.addCall(meta); // coût et nombre d'appels de la tâche
      ctx.advance(1, `Score de ${item.id}`);
    }
    return { scored: items.length }; // du JSON : il est renvoyé au navigateur
  },
});
return c.json({ job }, 202);
```

Routes (montées une fois dans `createApp`) : `GET /api/jobs/:id`, `GET /api/jobs?active=1`, `POST /api/jobs/:id/cancel` ; réponses validées par `JobResponseSchema` et `JobListResponseSchema` (`src/core/job.ts`). Côté écran, `src/web/features/comprendre/job-panel.tsx` (progression, coût, dernières lignes du journal, « Arrêter ») et le crochet `useComprendreJob` montrent la façon de faire. Une tâche qui échoue rend son erreur en français (`AiError` : son genre et son message).

### Écrans

« Feedbacks » (`?fb=FB-0042` ouvre le détail) et « Besoins » (`?besoin=N-001`) : liens profonds sans toucher au routeur. Ce que le modèle a écrit porte la marque « Proposé par l'IA » (AI Act, art. 50) ; les chiffres affichés sont ceux de `NeedStats`.

### Évals

`pnpm eval masquage` (sans appel) et `pnpm eval comprendre` : `EVAL_SPLIT` = `dev` (défaut ; on y met au point les prompts), `test` (mesuré seulement) ou `all` (les 159 sources puis les 6 arrivées une par une, avec les assertions A1, A2, A5, A6, A7, A9 et la part « Comprendre » d'A11 : la passe de bout en bout de la phase 3) ; `EVAL_STAGES` (`analyse`, `regroupement`, ou `mesure` avec `EVAL_REUSE`), `EVAL_REUSE` (reprend les sorties d'un vidage), `EVAL_MODEL_ANALYSE`, `EVAL_MODEL_REGROUPEMENT`, `EVAL_EFFORT_ANALYSE` (comparaisons), `EVAL_LIMIT`, `EVAL_SAMPLE=difficile` (avec `EVAL_SPLIT=dev` : 40 retours choisis par des règles fixes sur les annotations, jamais sur les réponses d'un modèle : tous les messages à plusieurs besoins, éloges, injections et urgences critiques du dev, les types que l'annotateur dit ambigus, les pièges sans besoin, puis des signaux business et des urgences hautes ; `evals/comprendre/sample.ts`), `EVAL_CONCURRENCY` (1 pour des durées par appel comparables et une seule écriture du cache). Chaque passe écrit ses sorties brutes dans `evals/rapports/comprendre/` (avec le nombre d'appels de chaque analyse). `node evals/comprendre/compare.ts [--split dev|test|all] [--sample difficile] [--details] nom=vidage.json …` compare des passes sans appel, sur les éléments que toutes ont analysés : une colonne par passe, puis, élément par élément contre la première, « juste ici et faux là » dans les deux sens avec le test exact des signes (deux passes du même modèle et de la même consigne donnent le bruit de la mesure). Depuis le 20/11, la passe `all` vérifie aussi A6 sur les chiffres de la vérité terrain (le partage avec les clients passe de 13 à 14 comptes, fusions proposées acceptées), et le regroupement mesure si chaque besoin d'un message à plusieurs besoins tombe dans le bon besoin. Le découpage dev / test est `evals/split.ts` (stratifié par besoin, graine fixe, le direct à part) ; l'oracle (`evals/oracle.ts`) construit les analyses, besoins et chiffres « parfaits » depuis la vérité terrain, pour les évals de B et C à entrées parfaites : `node evals/oracle.ts --write <dossier> [--live]` écrit `feedbacks.json`, `analyses.json` et `needs.json` à mettre dans un `data/runtime` de travail (jamais l'état de démo).

## 13. Bloc « Formaliser »

Référence : [`formaliser.md`](formaliser.md) (chaîne de rédaction, API, contrats avec A et B).

## 14. Intégration (phase 3) : un seul produit, une démo rejouable

> Écrit par le chantier « Intégration et démo » le 19/11/2026 (Claude Opus 5.5). Récit et mesures : [`journal/2026-11-19-integration.md`](journal/2026-11-19-integration.md).

### Les branchements

- **Les chiffres des besoins** : « Arbitrer » lit ceux de « Comprendre » (`computeNeedViews`) dans sa route, son éval et son jeu factice ; le calcul provisoire du bloc B a disparu. Un besoin qui n'a plus aucune preuve (vidé par une réanalyse) n'entre plus dans le classement (`isRankable`) et la page « Besoins » le marque « sans preuve ».
- **L'effort B ↔ C** : `storyEffortForItem` (bloc C) donne l'effort d'un item (une esquisse seule ne compte pas, des stories découpées s'additionnent) ; l'estimation est « fiable » pour la confiance quand le PO a fixé les points ou relu (ou validé) chaque story. Ordre des sources : le PO, une story relue, l'équipe (`storyPoints` du backlog), une story en brouillon, le modèle : un brouillon de l'IA ne remplace pas l'estimation de l'équipe.
- **Les liens profonds**, les mêmes partout (`links` dans `src/web/app/navigation.ts`) : `/feedbacks?fb=FB-…`, `/besoins?besoin=N-…`, `/priorisation?item=…` (avec `vue=…` pour l'onglet), `/stories?story=US-…`, et `/stories?item=…` pour rédiger la story d'un item. Ponts : un besoin mène à son rang (`itemIdOfNeed`), un item à « Rédiger la story » (ou à sa story), une story à son item et à ses besoins.
- **Un seul exécuteur de tâches longues** (`jobs.ts`) : « Tout analyser », « Tout scorer » (`POST /api/prioritization/score`), la rédaction d'une story (`POST /api/stories/drafts`, étapes nommées : rédaction, relecture, révision, contrôles) et le courrier du jour. Une tâche peut déclarer ses étapes (`JobSpec.steps`, `JobContext.updateStep`) et ce sur quoi elle porte (`ref`). Côté écran, un seul panneau (`src/web/features/jobs/job-panel.tsx` : étapes, progression, durée, coût et appels rejoués, « Arrêter », erreur et « Réessayer ») et un seul crochet (`useJob`).

### Le mode hybride des appels

`LLM_MODE` vaut `live`, `hybrid`, `record` ou `replay`. En `hybrid`, une requête déjà enregistrée est rejouée (même empreinte : la démo prévue est identique et rapide) et une autre part au modèle sans être enregistrée (une question imprévue du jury a sa réponse). Le mode se change depuis Réglages sans redémarrer (`PUT /api/llm/mode`, jusqu'au prochain démarrage ; refusé quand le serveur enregistre) et se lit dans l'en-tête (« Appels réels », « Hybride », « Rejeu », « Enregistrement »). Le journal des coûts sépare appels réels et rejoués, par tâche et par modèle.

### Le courrier du jour (`src/server/routes/courrier.ts`)

Une tâche dans la voie de « Comprendre » : photo « Avant le courrier du jour » → `runLive` (toutes les arrivées restantes, analysées puis regroupées) → nouvelle proposition de `score_item` pour chaque item dont les preuves ont changé depuis la photo → `POST /api/brief/regenerate` s'il existe → le passage est gardé (collection `courrier`). Pas de photo après : elle deviendrait la référence de « Ce qui a bougé » et du brief et les viderait ; le diff se lit contre la photo d'avant. `GET /api/courrier` donne chaque arrivée (canal, qui, ce que l'analyse en a tiré, où vont ses demandes, injection écartée), le haut du classement et les mouvements. Écran : `src/web/features/courrier/` (bouton et carte, sur « Feedbacks », réutilisables depuis le brief).

### L'état de démo (`pnpm demo:enregistrer`)

Le script pilote l'API dans le processus, comme le navigateur, dans l'ordre de la démo : il produit `data/demo/etat/` (le matin : 159 retours analysés, besoins, fusions proposées, items scorés, stories du SSO et du partage client, « Photo du matin », brief du jour) et enregistre dans `data/replay/` les réponses des chemins de l'après-midi (A : questions de départ du copilote sur Priorisation, fusion du partage acceptée, retour à « Équilibré », story du Gantt v2, courrier et son brief, deux questions du copilote depuis la fiche du Gantt v2 ; B : sans la fusion ; C : le courrier seul). B et C rejouent ce qui est enregistré pour eux et n'enregistrent rien de nouveau (voir § 16). `LLM_MODE=record` rejoue ce qui est déjà enregistré : relancer ne paie que le nouveau, et `--apres-midi` ajoute les appels du brief ou du copilote sans refaire le matin. `LLM_MODE=replay pnpm demo:enregistrer --verifier` rejoue tout sans réseau et compare le matin à `data/demo/etat/`. Le rapport (assertions de « Comprendre » et d'« Arbitrer » sur l'état réel, coût, durées) va dans `evals/rapports/<date>-demo*.md`. Un autre chemin (une autre fusion acceptée, une correction du PO avant le courrier) change les requêtes : en hybride elles partent au modèle, en rejeu elles échouent clairement.

## 15. Copilote et serveur MCP (chantier 3)

> Écrit par le chantier « Copilote et MCP » le 19/11/2026 (Claude Opus 5.5). Référence : [`copilote.md`](copilote.md) ; récit et mesures : [`journal/2026-11-19-copilote.md`](journal/2026-11-19-copilote.md).

- Chantier 4a (« Copilote borné ») : conversation en cache à chaque étape, résultats d'outils plafonnés (12 retours, 20 items ou besoins, 8 preuves), fourchette de coût et de durée mesurée, serveur MCP essayé avec l'inspecteur : [`copilote.md`](copilote.md), récit dans [`journal/2026-11-19-copilote-borne.md`](journal/2026-11-19-copilote-borne.md).
- Une seule couche d'outils : `src/core/tools/` (neuf outils purs, schémas zod en entrée et en sortie, contrôles d'une réponse), adaptée pour l'AI SDK dans `src/server/tools/` (textes clients balisés par `untrusted(…)`) et pour MCP dans `src/mcp/`. Aucun outil n'écrit : trois rendent une carte que le PO applique par les API des blocs.
- Le copilote : `POST /api/copilot` (`src/server/routes/copilot.ts`) → `copilotAnswer` (`src/ai/pipelines/copilot/`, `ai.streamTask` avec outils, flux UI de l'AI SDK 7, contrôles à la fin) → panneau `src/web/app/copilot-panel.tsx` et `src/web/features/copilot/` (`useChat` de `@ai-sdk/react`).
- Dépendance ajoutée : `@modelcontextprotocol/server` 2.4.0 (SDK officiel v2, publié le 23/10/2026, une seule dépendance : `@modelcontextprotocol/core`), plutôt que `@modelcontextprotocol/sdk` 1.32 (ligne v1 en maintenance depuis la sortie de la v2 le 27/07/2026, 17 dépendances dont express). Sources lues le 19/11/2026 : [README v1](https://www.npmjs.com/package/@modelcontextprotocol/sdk) (avertissement « maintenance line »), [README v2](https://www.npmjs.com/package/@modelcontextprotocol/server), [outils](https://ts.sdk.modelcontextprotocol.io/v2/servers/tools), [stdio](https://ts.sdk.modelcontextprotocol.io/v2/serving/stdio), [clients anciens](https://ts.sdk.modelcontextprotocol.io/v2/serving/legacy-clients) (`serveStdio` sert les ouvertures de 2025 par défaut).

## 16. Branchements finaux (phase 3b)

> Écrit par le chantier « Branchements » le 19/11/2026 (Claude Opus 5.5). Récit, mesures et écarts : [`journal/2026-11-19-branchements.md`](journal/2026-11-19-branchements.md).

### Une seule horloge de démo (`src/core/demo-clock.ts`)

L'état de démo est daté au jour de la démo (`workspace.demoToday`, le 27/11) par `pnpm demo:enregistrer`. Le serveur datait à l'heure réelle ce qui arrive pendant la démo : la photo « Avant le courrier du jour » tombait avant les analyses du matin et le brief comptait 60 retours arrivés au lieu de 6 (revue du jury, § 3.1). Désormais une seule horloge sert au script, au serveur, aux évals et aux e2e (qui lancent le serveur) : le jour de la démo dès 8 h (heure de Paris), ou une minute après la dernière date que l'état garde ce jour-là si elle est plus tardive, puis le temps avance comme le vrai. Elle ne revient donc jamais en arrière, même pour un serveur démarré après le script ou redémarré après le courrier (8 h 48 sur l'état de démo actuel, dont le dernier retour est daté de 8 h 47).

- `createAppContext` (serveur et `pnpm dev`) construit l'horloge (`serverDemoClock` : jour de la démo lu dans `workspace.json`, dernière date lue dans les collections de `data/runtime` et dans `data/demo/etat`) ; `createApp` la passe à toutes les routes (`AppDeps.clock`), ce qui évite qu'une route retombe sur l'heure réelle.
- Le registre garde l'heure réelle (`AppDeps.realClock`) : coût du jour du brief, mois des dépenses de Réglages. C'est de l'argent réel, hors de l'histoire de la démo.
- Test qui échoue avec deux horloges : `tests/unit/server/courrier.test.ts` (« une seule horloge, du script au serveur »), matin écrit avec l'horloge du script, après-midi par le contexte du serveur, jour réel simulé au 19/11 ; et l'étape 5 de l'e2e vérifie « 6 retours depuis la photo ».

### Le brief gardé dans le Store

Collection `briefs` (20 au plus, rangés par l'empreinte de leurs faits), dans l'état de démo : « Revenir au matin » remet le brief du matin, un redémarrage ne l'oublie plus. L'identifiant (`B-001`…) est donné au moment où le brief est gardé (`keepBrief`). `daily_brief` est en effort `low` dans `config.ts` (l'empreinte des réponses enregistrées n'a pas changé : l'effort envoyé était déjà `low`). Le courrier demande le brief avec `{ "trigger": "courrier" }`.

### Le courrier depuis l'accueil

`CourrierButton` et `CourrierCard` sont aussi sur la page d'accueil (« Feedbacks » garde les siens) : le présentateur lance le courrier, voit les six arrivées, puis le brief réécrit et « Ouvrir « Ce qui a bougé » ». Avant le courrier sur le chemin A, l'accueil garde le brief du matin et dit « Le brief se réécrira avec le courrier du jour. » (passe d'interface, § 17 ; observé le 20/11 en rejouant le script).

### Enregistrement et e2e

- `LLM_MODE=record pnpm demo:enregistrer --apres-midi` : le brief du matin, écrit sur `data/demo/etat` et gardé dans `etat/briefs.json`, puis les trois chemins. `LLM_MODE=replay pnpm demo:enregistrer --verifier` : tout rejoué, 0 $, sept collections identiques (briefs compris).
- Le chemin A enregistre aussi les questions du copilote : les quatre questions de départ de Priorisation (état du matin) et les deux premières de la fiche du Gantt v2 après le courrier (`/priorisation?item=N-026` depuis le réenregistrement du 20/11), posées comme le panneau (`askOverApi`).
- `tests/e2e/demo/parcours.spec.ts` joue les étapes 1 à 7 en rejeu (la 7, ajoutée par les finitions, ferme la carte du courrier) : brief du matin écrit par l'IA et une preuve ouverte ; fusion ; presets et retour à « Équilibré » ; story ; courrier depuis l'accueil et brief réécrit ; question du copilote depuis la fiche du Gantt v2 à 1440 px, rejouée, citation `FB-0160` vérifiée et ouverte à gauche du copilote.

### Le panneau ancré, vérifié au navigateur

Copilote ancré (dès 1400 px), les détails (retour, besoin, item) s'ouvrent à sa gauche : vérifié depuis l'accueil (preuve d'un point → détail du retour) et depuis Priorisation (fiche du Gantt v2). Depuis la passe d'interface (§ 17), ils ne sont plus modaux tant que le copilote est ancré : un clic ou une question tapée dans le copilote garde le détail ouvert, la question part avec lui comme contexte (« Depuis : Priorisation · N-026 »), et le copilote reste lisible par les lecteurs d'écran. Avant, un clic dans le copilote fermait le détail et la fenêtre modale masquait le copilote (`aria-hidden`).

### Accueil sur téléphone

La grille de l'accueil déclare une colonne bornée à l'écran (`grid-cols-1`) : sans elle, la colonne implicite prenait la largeur des titres tronqués des mouvements (504 px pour un écran de 390). Vérifié à 390 px avant et après le courrier, brief de l'IA et gabarit.

## 17. Passe d'interface (phase 4b)

> Écrit par le chantier « Passe d'interface » le 19/11/2026 (Claude Opus 5.5). Récit, mesures et écarts : [`journal/2026-11-19-interface.md`](journal/2026-11-19-interface.md).

### Ce qui change une décision (`src/core/scoring/highlights.ts`)

`decisionHighlights({ before, items, settings, demoToday })` lit les changements depuis une photo et n'en garde que ce qui change une décision, dans cet ordre : le cycle qui franchit un plafond DSDM (dans un sens ou dans l'autre), un item qui entre, sort ou bouge dans les cinq premiers, un compte qui menace de partir (nouveau signal `churn_risk`), une vente qui se bloque (nouveau `sales_blocker` ou ARR potentiel en hausse, une ligne par organisation), un item qui entre ou sort des Must, un nouveau besoin ; six au plus, chacun avec sa cause et ses preuves. Écrit par des règles, jamais envoyé au modèle. Les mêmes lignes ouvrent la carte du courrier (`CourrierView.highlights`, calculé par le serveur), l'onglet « Ce qui a bougé » (calculé dans le navigateur, pour le cadre choisi) et la carte « Depuis la photo » du brief (`BriefView.highlights`).

`splitMoves` range le reste du diff : les rangs qui changent avec un changement de leurs entrées (et les items apparus ou sortis), les « même rang » aux entrées changées, les reclassements sans changement de leurs entrées (dépassés par un autre item, ou effet d'échelle du score pondéré, rapporté au maximum de la liste) ; les deux derniers groupes sont repliés. `changedCount` (les items dont les entrées ont changé, apparus ou sortis) est le nombre de la tuile « Ce qui a bougé » et du résumé du brief (« N items changés depuis la photo ») : les reclassements n'y comptent plus. Les lignes des faits du brief (« N mouvements ») ne changent pas : elles vont au modèle.

### L'arbitrage des Must (`src/core/scoring/arbitrage.ts`)

Quand les Must dépassent 60 % du cycle, `mustArbitrage` pose chaque Must (rang avec les poids actuels, points libérés, comptes et ARR concernés, ARR potentiel, comptes qui menacent de partir, objectif servi) et les jeux de poids sous lesquels il est le dernier Must, celui que la règle du plafond sortirait en premier. Dans le fait `capacite` du brief, ces lignes remplacent le candidat unique de l'alerte de `capacityCheck` (inchangée : les outils du copilote la lisent) ; la décision du gabarit devient « Quel Must sortir du cycle pour tenir le plafond de 38,4 points ? ». L'écran met la liste sous la décision qui cite `capacite` (`BriefView.arbitrage`) et dans « MoSCoW et capacité », avec un bouton « Repasser en Should » par ligne (le PO choisit ; une note est gardée avec la correction). Le matin, les Must tiennent (26 / 38,4) : les faits du brief du matin ne changent pas, seul le brief d'après le courrier a été réenregistré.

### Le verdict d'un item (`src/core/scoring/verdict.ts`)

Trois lignes, pour le cadre choisi dans la fiche : le rang (sur combien, score, poids), ce qui le porte ou le retient (les deux critères qui pèsent le plus, dits avec leurs faits), ce qui le ferait bouger (de quel rang à quel rang selon les quatre jeux de poids ; en RICE, le seuil calculé). Mêmes règles que l'explication (`explain.ts`, dont `riceFactors` est désormais exportée, sans autre changement).

### Fiches en deux niveaux, non modales à côté du copilote

Fiche d'un item : en-tête, rangs, verdict, story ; replié : la formule et les faits, l'avis de l'IA, les seuils et divergences, les entrées (ouvertes quand le PO en a corrigé une), les preuves. Fiche d'un besoin : chiffres et tendance ; replié : la série, le backlog, les comptes, les preuves, la fusion. Les fiches (`src/web/app/detail-sheet.tsx`) ne sont plus modales quand le copilote est ancré (`CopilotDockedContext`, fourni par `layout.tsx`). Radix juge un clic « dehors » une fois le clic fini (`deferPointerDownOutside`) : la question de départ cliquée a alors quitté la page, l'endroit où le pointeur est descendu est donc retenu au moment même. Ailleurs (écran étroit, copilote fermé), les fiches restent modales.

### Le moment avant le courrier

Sur le chemin de démo, la fusion et la story rendent le brief du matin plus ancien que les faits : c'est attendu, le brief n'est pas réécrit à chaque geste du PO. Avant le courrier, le bandeau le dit calmement (« Vous avez avancé depuis le brief de 08:00 : il se réécrira avec le courrier du jour », les faits changés repliés) et une ligne sous le bouton du courrier aussi.

### Enregistrement

`LLM_MODE=record pnpm demo:enregistrer [--apres-midi] --seulement=daily_brief` n'autorise l'enregistrement que pour les tâches nommées ; toute autre requête doit se rejouer, sinon le script échoue. C'est le garde-fou qui empêche de réenregistrer par erreur les questions du copilote quand seuls les faits du brief changent.

## 18. Finitions (phase 4c)

> Écrit par le chantier « Finitions » le 19/11/2026 (Claude Opus 5.5), après la démo jouée par le chantier 5b. Récit, tests et mesures : [`journal/2026-11-19-finitions.md`](journal/2026-11-19-finitions.md).

- **Fiches sous l'en-tête** : les fiches d'un retour, d'un besoin et d'un item (`src/web/app/detail-sheet.tsx`) et le voile d'une fiche modale commencent sous l'en-tête (`top-14`, la hauteur de `app-header.tsx`) ; le bouton « Copilote » reste visible, et cliquable même quand la fiche est modale (`pointer-events: auto`, attribut `data-copilot-toggle`). Un clic sur ce bouton n'est pas un clic « dehors » : la fiche reste ouverte, le copilote s'ancre à côté d'elle (la fiche devient non modale) ; un second clic referme le copilote, la fiche reste. Sous 1 400 px, le copilote s'ouvre en feuille par-dessus la page, la fiche restant ouverte dessous.
- **Carte du courrier gardée** : le serveur garde le dernier passage (`CourrierRun.closedAt`, nul tant que le PO n'a pas fermé sa carte, `POST /api/courrier/close`) ; l'écran montre la carte tant qu'un passage tourne, puis celle du dernier passage, rechargement compris, jusqu'à sa fermeture ou à « Revenir au matin » (qui oublie les passages). Après un rechargement, le navigateur retrouve aussi la tâche du dernier passage tant que le serveur ne l'a pas oubliée (son journal dans la carte), sans annoncer sa fin une seconde fois.
- **Nom proposé pour une photo** : le champ de `SnapshotForm` suit « Photo n° N » (photos existantes + 1) tant que le PO n'y a rien tapé, et repart du numéro suivant après chaque photo.
