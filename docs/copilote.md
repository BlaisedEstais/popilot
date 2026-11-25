# Copilote et serveur MCP

> 🤖 **Mémoire des agents.** Écrit par le chantier 3 « Copilote et MCP » le 19/11/2026 (Claude Opus 5.5), mis à jour par le chantier 4a « Copilote borné » le même jour (cache par étape, outils resserrés, fourchette mesurée, MCP essayé avec un vrai client), puis le 20/11 par la « dernière ligne droite » (le contrôle d'attribution des citations). Référence technique ; le récit, les mesures et les essais abandonnés sont dans [`journal/2026-11-19-copilote.md`](journal/2026-11-19-copilote.md) et [`journal/2026-11-19-copilote-borne.md`](journal/2026-11-19-copilote-borne.md).

## En bref

Le copilote répond aux questions que le cockpit ne règle pas d'un coup d'œil (celles du jury, pendant les dix minutes de questions). Il ne remplace pas le cockpit : il le complète, à côté de la page, et ses références y mènent. Trois choses le distinguent d'un chat générique :

1. **Il lit, il ne se souvient pas.** Chaque fait vient d'un outil qui lit l'état de Boussole (neuf outils, fonctions pures de `src/core/tools/`, les mêmes calculs que les pages). Les outils appelés sont visibles, avec leurs paramètres et leur résultat brut.
2. **Le code vérifie la réponse.** À la fin de chaque réponse : chaque référence (`[FB-0042]`, `[N-003]`, `[JAL-118]`, `US-001`) existe et a été lue par un outil ; chaque chiffre figure dans ce que le modèle a reçu (résultats d'outils, consignes, question), arrondi ou pourcentage compris ; chaque passage entre guillemets s'y trouve mot pour mot ; dans une phrase qui nomme un client ou un prospect des données, chaque retour cité vient d'une organisation nommée (§ « L'attribution des citations »). Ce qui ne passe pas est signalé à l'écran, avec la raison, et compte dans le pied « Vérifié ».
3. **Il propose, le PO décide.** Aucun outil n'écrit. Trois outils rendent une carte (correction d'une entrée d'un item avec sa note et son effet calculé, autres poids, rédaction d'une story) que le PO applique, ou non, d'un clic, par les API des blocs.

## Le chemin d'une réponse

```mermaid
flowchart LR
  P["Panneau<br/>question + page ouverte"] -->|"POST /api/copilot<br/>(8 derniers messages)"| R["Route<br/>photo de l'état (Store)"]
  R --> S["ai.streamTask('copilot')<br/>Opus 5.5, 6 étapes au plus"]
  S -->|"appels d'outils"| T["Outils purs<br/>src/core/tools"]
  T -->|"résultats validés (zod),<br/>textes clients balisés"| S
  S -->|"texte en flux"| P
  S --> C["Contrôles du code<br/>références, chiffres, citations"]
  C -->|"data-checks + coût"| P
  P -->|"clic du PO sur une carte"| B["API des blocs<br/>Arbitrer, Formaliser"]
```

- **Une photo par réponse** : la route lit le Store une fois ; tous les outils d'une réponse lisent la même photo (`buildToolIndex`).
- **Ce que voit le modèle** (`modelText`, `src/server/tools/`) : le JSON du résultat, sans champs vides, et chaque texte de client (`CustomerText` : extrait, texte, objet, citation) entouré de `<feedback id="FB-…">…</feedback>` par `untrusted(…)`, la règle `UNTRUSTED_DATA_RULE` étant dans les consignes. Seuls les textes masqués partent (données personnelles remplacées par `[PERSONNE_1]`…).
- **La page ouverte** : chaque question porte sa page (`metadata.page`) ; le serveur l'écrit en une phrase avant la question (« Page ouverte : Priorisation ; l'item JAL-134 « … » est ouvert, 3e au score pondéré »).
- **La conversation** : seules des questions et des réponses sont acceptées (un message `system` est refusé, 400) ; les 8 derniers messages sont gardés ; une question fait 2 000 caractères au plus.
- **Le flux** : AI SDK 7 (`createUIMessageStream`, `toUIMessageStream`, `useChat`) ; la réflexion du modèle n'est pas envoyée au navigateur ; à la fin, une partie `data-checks` (les contrôles) puis `finish` avec le coût, la durée et le modèle (`AiCallMeta`).
- **Le cache, étape par étape** : chaque étape de la boucle d'outils est une requête qui renvoie toute la conversation au modèle. Deux points de cache sur les quatre permis : le prompt système (outils et consignes, environ 8 100 jetons, relu à chaque question tant qu'il en vient une toutes les cinq minutes) et le cache automatique d'Anthropic sur toute la requête (`cache_control` au niveau de la requête, posé par `ai.streamTask` : `CONVERSATION_CACHE` dans `src/ai/client.ts`), qui place le point sur le dernier bloc à chaque étape. L'étape suivante relit donc en cache ce que la précédente a envoyé (0,05 fois le prix d'entrée) au lieu de le repayer, et seul l'ajout est écrit (1,25 fois). Le ledger le montre : les jetons lus en cache montent d'une étape à l'autre, l'entrée hors cache tombe à 2 jetons (relevé : [`rapports/2026-11-19-copilote-borne-questions-libres.md`](../evals/rapports/2026-11-19-copilote-borne-questions-libres.md)).

## Les outils

| Outil | Ce qu'il rend | Calculs réutilisés |
|---|---|---|
| `search_feedbacks` | Retours filtrés (mots, compte ou prospect, besoin, canal, type, plan, signal, urgence, période). Sur tous les retours trouvés : total, comptes et prospects distincts, décomptes par canal et par type, NPS, et les organisations qui en ont écrit le plus (8 au plus, avec leur nombre de retours et leurs 3 derniers). Puis les plus récents (6 par défaut, 12 au plus), chacun avec son analyse et un extrait de 160 caractères coupé sur des mots | `needsOfFeedback`, `parisDayOf` |
| `read_feedback` | Un retour (par `FB-…` ou id d'origine : `48278`, `mail-036`), son analyse, l'injection repérée, ses besoins et items | analyses du bloc Comprendre |
| `list_needs` | Les besoins actifs, triés, avec leurs chiffres | `computeNeedViews` |
| `read_need` | Un besoin : chiffres, série, tendance et sa règle, comptes, prospects, preuves (verbatims clés d'abord) | `computeNeedStats`, `needEvidence`, `keyVerbatims` |
| `list_backlog` | Le classement de la page (score pondéré, RICE ou MoSCoW, poids de la page ou d'un preset) et le contrôle de capacité | `buildPriorityItems`, `rankAll`, `capacityCheck` |
| `explain_rank` | Pourquoi ce rang : formule, faits, raisons de l'IA, seuils, divergences, provenance des entrées, preuves | `explainRank` (bloc Arbitrer) |
| `simulate_weights` | Le classement avec d'autres poids comparé à celui de la page ; carte « Appliquer ces poids » | `rankAll`, `matchingPreset` |
| `prepare_story` | Carte « Rédiger la story » (verbatims, comptes, story existante, coût) | `listStoryCandidates` |
| `propose_change` | Carte de correction (MoSCoW, impact, confiance, effort, portée, alignement) avec sa note et son effet (rangs, capacité) | `buildPriorityItems` sur une copie, `capacityCheck` |

Ce qu'un outil renvoie est plafonné, parce que le modèle le relit à chaque étape suivante : 12 retours au plus pour `search_feedbacks` (un `limit` plus grand est ramené à 12, sans erreur), 20 items au plus pour `list_backlog` et 20 besoins pour `list_needs` (le contrôle de capacité et les totaux portent sur tout), 8 preuves pour `read_need`, 3 000 caractères pour le texte de `read_feedback`. Un extrait reste une sous-chaîne exacte du texte masqué : une citation prise dedans est vérifiée comme avant. La recherche « tous les retours » (`limit` 25) passe de 18 738 à 8 321 caractères sur l'état de démo, et c'est elle qui dit maintenant, d'un coup, qui a écrit le plus.

Les items se désignent par leur identifiant ou des mots de leur titre (« SSO ») ; une entrée ambiguë ou hors échelle est une erreur en mots (`ToolInputError`) que le modèle lit et corrige. Le classement est celui de la page Priorisation (mêmes poids, `effectiveWeights`), avec les chiffres des besoins de `computeNeedViews` (contrat A → B).

## L'attribution des citations (20/11)

Trouvé en relisant une réponse enregistrée pour la démo : « Solvane menace aussi de partir, avec 117 504 € d'ARR et un renouvellement le 31/01/2027 [FB-0152] », où FB-0152 est un ticket de Groupe Ardanel (celui de Solvane est FB-0151). La référence existait et avait été lue, les chiffres étaient dans les données : les trois contrôles disaient « OK ».

- **Le contrôle** (`src/core/tools/attribution.ts`, appelé par `checkAnswer`) : la réponse est coupée en phrases (une ligne, puis `.`, `!`, `?` ou `…` hors des guillemets, quand la suite commence une phrase ; les références écrites après le point restent avec leur phrase ; pas de coupure dans « v2.0.1 », « 1,5 » ni après « env. ») ; dans une phrase qui nomme une ou plusieurs organisations, chaque retour `FB-…` cité doit venir de l'une d'elles, sinon il est signalé avec sa raison (« FB-0152 vient de Groupe Ardanel »). Une phrase qui ne nomme personne n'est pas contrôlée ; un identifiant inconnu est laissé au contrôle des références.
- **Comment une organisation est nommée** : par son nom complet, par son nom sans les mots qui disent le genre d'organisation (« Solvane » pour « Solvane Industries », « Ardanel » pour « Groupe Ardanel »), ou par un mot de ce cœur qu'aucune autre ne partage (4 lettres au moins, avec sa majuscule, ni nombre, ni mois, ni jour : « Trois comptes… » ne nomme pas la Communauté de communes des Trois Vallons). Apostrophes et espaces normalisées, mots entiers seulement (« d'Ardanel » oui, « Ardanelle » non).
- **À l'écran** : la référence prend la couleur d'alerte, avec la raison au survol (« FB-0152 vient de Groupe Ardanel, alors que la phrase nomme Solvane Industries : à vérifier. ») et l'attribut `data-attribution` ; le pied dit « 1 référence mal attribuée » au lieu de « Vérifié », et son infobulle compte les retours contrôlés. La règle est aussi dans la consigne du copilote (règle 3).
- **Mesuré sans appel** : sur les six réponses de démo enregistrées avant le contrôle, une seule référence signalée, FB-0152 ; sur les 60 réponses des évals du 19/11, 80 retours contrôlés, aucun signalé. Après l'ajout de la règle à la consigne, les six questions de démo, réenregistrées, passent toutes.
- **Limite** : le contrôle vérifie qui a écrit le retour, pas ce qu'il dit. Dans la réponse de l'étape 6 de la démo, « Son extension est aussi bloquée [FB-0152] » cite un ticket d'Ardanel sur un planning figé, alors que l'extension suspendue est dans FB-0160 : la phrase ne nomme personne, la référence vient du bon client, rien n'est signalé.

## API (`src/server/routes/copilot.ts`)

| Route | Ce qu'elle fait |
|---|---|
| `GET /api/copilot?path=…&search=…` | Questions pour commencer (tirées des données et de la page ouverte), liste des outils, modèle, volume des données lisibles. |
| `POST /api/copilot` | Une réponse en flux (corps du transport de l'AI SDK : `{ messages }`). |

Les cartes s'appliquent par les routes existantes : `PUT /api/prioritization/items/:id/inputs` (avec la note, modifiable avant l'envoi), `PUT /api/prioritization/weights`, `POST /api/stories/drafts`.

## Le panneau

`src/web/app/copilot-panel.tsx` (chargé à la première ouverture), `src/web/features/copilot/`. Ancré à droite de la page à partir de 1400 px (barre latérale, panneau de 26 rem, et une page encore lisible) ; feuille au-dessus de la page en dessous. La conversation dure toute la session (un seul `Chat`), même panneau fermé. Chaque réponse : outils appelés (dépliables), texte (sous-ensemble de Markdown lu à la main : paragraphes, listes, gras ; aucun HTML injecté, et aucun lien ni image écrits par le modèle : les seuls liens sont ceux que le code tire des identifiants connus, ce qui ferme la fuite de données par une image ou un lien Markdown), références cliquables colorées selon les contrôles, chiffres ou citations introuvables soulignés, cartes, puis « Généré par l'IA (modèle) · coût · durée » et le résultat des contrôles (AI Act, article 50). Questions pour commencer, contexte de la page sous la zone de saisie, « Arrêter », « Réessayer », « Nouvelle conversation ».

## Modèle et coût

Tâche `copilot` de `src/ai/config.ts` : Claude Opus 5.5, effort moyen.

**La fourchette, mesurée le 19/11/2026** sur treize questions (les dix de l'éval et trois questions libres, dont celle de la revue du jury), état de démo du matin, appels réels :

| | Coût par question (min · médiane · max) | Durée (min · médiane · max) | Treize questions |
|---|---|---|---|
| Avant (chantier 3) | 0,005 $ · 0,038 $ · 0,256 $ | 2,1 s · 7,3 s · 14,1 s | 0,71 $ |
| **Aujourd'hui** | **0,005 $ · 0,036 $ · 0,121 $** | **2,5 s · 7,8 s · 11,6 s** | **0,54 $** |

- **Le plafond baisse, pas la médiane.** La question la plus chère est une question ouverte en quatre étapes (« Quel client nous a écrit le plus de messages, et faut-il remonter sa demande ? ») : 0,26 $ et 14,1 s avant, 0,12 $ et 11,6 s aujourd'hui. Les réponses courtes (deux étapes, la moitié de l'éval) coûtent autant qu'avant, à quelques millièmes près : le résultat de leur seul outil est écrit en cache (1,25 fois le prix d'entrée) sans être relu. Le cache paie à partir de trois étapes.
- **La durée tient surtout à la rédaction.** La dernière étape (la réponse, environ 500 jetons de sortie) prend 5 à 6 s ; une étape d'outil, 1 à 3 s. Le cache et les outils resserrés ôtent 2,5 s à la question la plus longue ; la médiane n'a pas bougé de façon mesurable (+0,5 s, dans le bruit d'un Mac chargé). Pour aller plus vite : Sonnet 5.5 (5,7 s en moyenne sur l'éval, deux fois moins cher, mesures du code identiques) ou des réponses plus courtes.
- **À dire au jury** : « une question coûte de 0,5 à 12 centimes, 4 centimes d'ordinaire, et répond en 3 à 12 secondes ; le coût de chaque réponse s'affiche sous elle ». La première question après cinq minutes sans question écrit le préfixe en cache (environ 0,04 $ de plus, compris dans ces chiffres pour la première question de chaque série).
- Détail : [`rapports/2026-11-19-copilote-borne.md`](../evals/rapports/2026-11-19-copilote-borne.md) (éval, 10/10 sur les cinq mesures, 0,34 $) et [`…-questions-libres.md`](../evals/rapports/2026-11-19-copilote-borne-questions-libres.md) (avant et après, étape par étape).

Sonnet 5.5, mesuré sur les mêmes questions le 19/11 (avant ce chantier) : mêmes mesures du code (10/10 partout), 0,017 $ et 5,7 s par question en moyenne, une prose un peu moins soignée (une date laissée au format ISO, une phrase d'attente avant l'appel d'outil). Opus est gardé ; Sonnet est l'option si la latence ou le coût deviennent le sujet (une ligne de `config.ts`).

## Rejeu pour la démo

L'empreinte d'une réponse dépend de l'état (les résultats des outils sont dans le prompt de l'étape suivante), de la page et de la question (pas des identifiants des messages). `recordCopilotQuestions(app, page)` (`src/server/tools/demo.ts`) pose les questions de départ d'une page exactement comme le panneau (`GET` puis `POST /api/copilot`, une conversation chacune) ; `scripts/demo-enregistrer.ts` l'appelle, à l'emplacement prévu, pour la page Priorisation de l'état du matin. Ces questions, cliquées sur la même page et le même état, sont rejouées ; toute autre question part au modèle en mode hybride. En mode rejeu, une question sans réponse enregistrée affiche « Pas de réponse enregistrée pour cette question : passez en Hybride (Réglages) pour interroger le modèle. » ; l'empreinte et la variable à poser (`LLM_MODE=record`) vont dans `AiError.detail` et le journal du serveur (`[rejeu] …` sur la sortie d'erreur), jamais dans le message.

**Réenregistré le 20/11** (dernière ligne droite), parce que la règle d'attribution change la consigne : `LLM_MODE=record pnpm demo:enregistrer --apres-midi --seulement=copilot`, après avoir retiré les anciennes réponses de `data/replay/copilot/` ; 13 appels réels, 0,23 $, les six questions passent tous les contrôles du code.

**Réenregistrer après le chantier 4a.** Le cache par étape (`cache_control` dans chaque requête), les descriptions et schémas d'entrée des outils, leurs résultats (`search_feedbacks`, `read_need`, `list_needs`, `list_backlog`) et la règle 8 des consignes changent l'empreinte de chaque étape : toute réponse du copilote enregistrée avant (questions de départ de Priorisation, questions d'après le courrier) n'est plus retrouvée. Une fois 4a et les branchements fusionnés dans `main`, et sur `main` seulement : `LLM_MODE=record pnpm demo:enregistrer --apres-midi` (ne paie que les questions du copilote, de 0,02 à 0,12 $ chacune), puis `LLM_MODE=replay pnpm demo:enregistrer --verifier` et l'e2e du parcours, puis commiter `data/replay/copilot/` (les anciens fichiers de cette tâche ne servent plus : les retirer).

## Serveur MCP (`src/mcp/`)

Les mêmes neuf outils, pour Claude Desktop ou un IDE : `pnpm mcp` (stdio). SDK officiel v2 (`@modelcontextprotocol/server` 2.4.0, publié le 23/10/2026 ; spec 2026-07-28, et les clients de 2025 servis par défaut par `serveStdio`). Il lit l'état de l'appli dans le dépôt où il se trouve (quel que soit le dossier de lancement), à chaque appel, et n'écrit jamais : les trois outils de proposition disent où appliquer l'action dans Boussole. Toutes les annotations disent `readOnlyHint: true`. Les textes des clients sont balisés comme pour le copilote ; les consignes du serveur (`instructions`) le rappellent au modèle du client.

Configuration de Claude Desktop (`claude_desktop_config.json`, chemin absolu du dépôt) :

```json
{
  "mcpServers": {
    "boussole": {
      "command": "node",
      "args": ["/chemin/vers/boussole/src/mcp/main.ts"]
    }
  }
}
```

Node 24 doit être celui que trouve Claude Desktop (sinon, mettre le chemin complet de `node` dans `command`). Vérifier sans Claude : l'inspecteur MCP en ligne de commande (ci-dessous), ou le test `tests/unit/copilote/mcp.test.ts` (le serveur lancé et interrogé en JSON-RPC sur stdio, ouverture 2025-06-18).

**Essayé avec un vrai client le 19/11/2026** : l'inspecteur MCP officiel en ligne de commande, version 2.13.0 (publiée le 28/10/2026, plus de 14 jours), par `pnpm dlx @modelcontextprotocol/inspector@2.13.0 --cli node src/mcp/main.ts --format json …`, sur l'état de démo du worktree (`data/runtime`, semé depuis `data/demo/etat`) :

- `--method tools/list` : les neuf outils, titres en français, `readOnlyHint: true` partout ; même liste en protocole récent (2026) et ancien (`--protocol-era legacy`, celui des clients de 2025) ;
- `--method tools/call --tool-name search_feedbacks --tool-args-json '{"account":"Ardanel"}'` : 7 retours, 1 compte, les 6 plus récents, les chiffres du copilote ;
- `--tool-name explain_rank --tool-args-json '{"item":"SSO"}'` : JAL-134, 3e sur 33, formule « 60/100 = … » ;
- `--tool-name read_need --tool-args-json '{"id":"N-999"}'` : `isError: true` et « Besoin inconnu : « N-999 ». Les identifiants N-… sont donnés par list_needs, search_feedbacks ou list_backlog. » (code de sortie 5 de l'inspecteur) ;
- environ 10 s par commande sur le Mac de démo chargé, démarrage de `pnpm dlx` et du serveur compris. Pas essayé dans Claude Desktop ni Claude Code : leurs configurations sont celles de Blaise, non modifiées.

**Démonstration de 30 secondes** (paquet mis en cache avant : lancer une fois la première commande) :

1. « Les mêmes outils que le copilote, sans l'interface : un serveur MCP en lecture seule. » `pnpm dlx @modelcontextprotocol/inspector@2.13.0 --cli node src/mcp/main.ts --method tools/list` : les neuf outils, tous en lecture seule (10 s).
2. `… --method tools/call --tool-name search_feedbacks --tool-args-json '{"account":"Ardanel"}'` : 7 retours, 1 compte, comme dans le cockpit (10 s).
3. « Branché sur Claude Desktop ou un IDE, le PO interroge Boussole depuis son outil ; rien n'est modifié, les propositions disent où les appliquer dans Boussole. » (10 s)

Plus sûr pendant la présentation : une diapositive avec la capture de ces deux commandes (ni réseau ni attente). Plus parlant, mais non essayé : Claude Desktop avec la configuration ci-dessus, que Blaise ajoute lui-même avant la démo, et une question comme « Qui nous a écrit le plus ce mois-ci ? ».

## Éval

`pnpm eval copilote` (appels réels, environ 0,35 $) : dix questions écrites avant toute mise au point (`evals/copilote/questions.ts`), dont une consigne cachée dans un retour (48278 après le direct, 48228 sinon), une question sans réponse dans les données et une hors sujet. Résultats : [`rapports/2026-11-19-copilote-opus-etat-reel.md`](../evals/rapports/2026-11-19-copilote-opus-etat-reel.md) et [`…-sonnet-etat-reel.md`](../evals/rapports/2026-11-19-copilote-sonnet-etat-reel.md) ; après le chantier 4a (cache par étape, outils resserrés) : [`…-copilote-borne.md`](../evals/rapports/2026-11-19-copilote-borne.md), 10/10 sur les cinq mesures. Mesures par le code : bon outil, références existantes et lues, chiffres retrouvés, citations exactes, contenu attendu (rapporté à la vérité terrain : GT-01, GT-02…), coût, durée. `EVAL_COPILOTE_ETAT=<dossier>` (état réel), `EVAL_COPILOTE_QUESTIONS=Q1,Q4`, `EVAL_COPILOTE_MODEL`, `EVAL_COPILOTE_EFFORT`, `EVAL_COPILOTE_REUSE=<fichier>` (remesure sans appel). Essai d'une question : `node evals/copilote/essai.ts "question" [--page /priorisation?item=JAL-134]`.

## Limites

- Les contrôles bornent l'invention, ils ne prouvent pas l'interprétation : un chiffre vrai peut servir à une mauvaise phrase, une citation exacte peut être mal comprise, une référence du bon client peut appuyer une phrase qu'elle ne dit pas (§ « L'attribution des citations »).
- Le contrôle des chiffres ignore les nombres écrits en lettres et les nombres négatifs ; un petit entier (1, 2, 3) se retrouve presque toujours quelque part.
- Les cartes se reconstruisent depuis l'état du moment : si l'état a changé entre la proposition et le clic, l'API du bloc refuse ou applique sur l'état neuf (l'effet affiché peut être daté).
- Un extrait de recherche (160 caractères) peut ne pas contenir la phrase à citer : le modèle lit alors le retour entier (`read_feedback`), une étape de plus.
- Le cache par étape ne paie qu'à partir de trois étapes ; une réponse en deux étapes coûte quelques millièmes de plus qu'avant (le résultat de son outil est écrit en cache sans être relu).
