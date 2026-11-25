# 19/11/2026 : chantier 4a « Copilote borné »

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/copilote-borne`, branche `feat/copilote-borne` (partie de `main` à 0033f23), le matin du 19/11 (de 5 h 30 à 6 h 30 environ, heure de Paris), Mac partagé avec les chantiers « branchements » et « dossier » (charge moyenne autour de 300, processeur bridé à 66 %). Consignes : [`chantiers/phase-4a-copilote-borne.md`](../chantiers/phase-4a-copilote-borne.md). Référence technique : [`../copilote.md`](../copilote.md).

## Mission

D'après la revue du jury (§ 3.4, § 3.6, améliorations 5, 7 et 9) : borner le coût et la latence du copilote (une question libre mesurée à 0,26 $ et 14 s, sept fois la moyenne annoncée), écrire pour un PO les erreurs du rejeu et du collage, et essayer une fois le serveur MCP avec un vrai client. Budget des appels réels : 0,80 $.

## Ce qui est fait

- **Un point de cache sur le dernier bloc, à chaque étape.** `ai.streamTask` (le copilote) envoie le cache automatique d'Anthropic : `cache_control` au niveau de la requête (`CONVERSATION_CACHE`, `src/ai/client.ts`), que le fournisseur place sur le dernier bloc de chaque requête, donc sur la question à l'étape 1, puis sur les derniers résultats d'outils. Avec le point du prompt système : deux sur les quatre permis. `runTask` n'en a pas (requête unique, jamais relue).
- **Des résultats d'outils plafonnés et resserrés** (`src/core/tools/`). `search_feedbacks` : 6 retours par défaut, 12 au plus (un `limit` plus grand est ramené à 12, sans erreur qui coûterait une étape), extraits de 160 caractères coupés sur des mots et toujours sous-chaînes exactes du texte masqué, l'organisation de chaque retour par son nom, et une liste `orgs` calculée sur tous les retours trouvés (8 au plus, avec leur nombre de retours, le jour du dernier et leurs 3 derniers identifiants), qui remplace `topOrgs` et l'ancienne liste des seules organisations montrées. `list_backlog` et `list_needs` : 20 au plus ; `read_need` : 8 preuves au lieu de 12. La recherche « tous les retours » (`limit` 25) passe de 18 738 à 8 321 caractères sur l'état de démo, la recherche par défaut de 8 395 à 5 215, la recherche d'un compte (Ardanel) de 5 855 à 4 242.
- **Une règle de plus dans les consignes** (règle 8) : rien d'écrit entre deux appels d'outils, la réponse vient en une fois après le dernier (voir « Essayé »).
- **Des erreurs écrites pour un PO.** En rejeu, une demande sans réponse enregistrée dit « Pas de réponse enregistrée pour cette question : passez en Hybride (Réglages) pour interroger le modèle. » (« l'analyse de ce message », « ce score »… selon la tâche, `replayMissMessage`) ; l'empreinte, le nombre de réponses enregistrées et `LLM_MODE=record` vont dans `AiError.detail` et dans le journal du serveur (`[rejeu] …` sur la sortie d'erreur). Un message collé dont l'analyse échoue fait échouer sa tâche (`JobFailure`, code `analysis_failed`) avec la raison et « Le message est gardé (FB-0166) : vous pourrez l'analyser depuis sa fiche. » ; le toast dit « Analyse du message collé : échec. … ». Une tâche de « Comprendre » qui finit avec des analyses en échec le dit aussi (« terminé, mais 2 analyses ont échoué »), au lieu d'un « terminé » seul (`jobEndNotice`, `src/core/comprendre.ts`).
- **Le serveur MCP essayé avec un vrai client** : l'inspecteur MCP officiel 2.13.0 en ligne de commande, par `pnpm dlx` (détail et démonstration de 30 s dans [`../copilote.md`](../copilote.md)).
- **Docs** : [`../copilote.md`](../copilote.md) (cache, plafonds, fourchette mesurée à la place de la seule moyenne, réenregistrement, MCP essayé, démonstration), [`../architecture.md`](../architecture.md) (§ 4, § 11, § 15) ; rapports [`2026-11-19-copilote-borne.md`](../../evals/rapports/2026-11-19-copilote-borne.md) (éval) et [`…-questions-libres.md`](../../evals/rapports/2026-11-19-copilote-borne-questions-libres.md) (avant et après, étape par étape, réponses).

## Vérifié, et comment

| Quoi | Comment | Résultat |
|---|---|---|
| Le cache monte d'une étape à l'autre | ledger du worktree, une ligne par étape | Question de la revue : lus en cache 0, 8 225, 10 861, 13 260 ; écrits 8 225, 2 636, 2 399, 6 017 ; entrée hors cache 4 puis 2 jetons. Avant : lus 7 911 à chaque étape (le préfixe seul), entrée hors cache 146, 9 198, 17 950, 19 763. Même signature sur toutes les réponses de deux étapes et plus (éval et questions libres). |
| La requête porte le cache à chaque étape, pas `runTask` | test `streamTask` (trois étapes, faux modèle) et test `runTask` | `cacheControl` dans les options Anthropic des trois appels, prompt système toujours marqué ; aucun pour `runTask` |
| Plafonds et extraits | tests des outils sur le jeu factice | 12 retours au plus, 8 organisations triées, décomptes sur les 94 retours, chaque extrait ≤ 160 caractères et sous-chaîne exacte, moins de 9 000 caractères pour la recherche la plus large, 20 items, 8 preuves |
| Erreurs en mots | tests (`replay_miss` du client et de la route, tâche du collage en rejeu, `jobEndNotice`), puis navigateur | En rejeu, sur l'appli construite (port 4312, `playwright-cli` muet) : le panneau du copilote affiche la phrase du PO et « Réessayer » ; le collage affiche « Analyse du message collé · Échec », la raison, et le toast « … : échec. … » ; le journal du serveur a la ligne `[rejeu]` avec l'empreinte. Navigateur et serveur fermés. |
| Ensemble | `scripts/lourd.sh pnpm check` | vert : types, Biome (324 fichiers), 370 tests sur 40 fichiers, build |
| E2E du copilote | `playwright test tests/e2e/copilote tests/e2e/navigation.spec.ts` sur l'appli construite, port 4311 (configuration temporaire, pour ne pas prendre le 4174 des branchements) | 6 sur 6 verts |
| Éval | `EVAL_COPILOTE_ETAT=data/demo/etat node evals/run.ts copilote`, appels réels | 10/10 sur les cinq mesures (bon outil, références, chiffres, citations, contenu attendu) |
| MCP | inspecteur 2.13.0 `--cli` | `tools/list` (9 outils, `readOnlyHint`), `tools/call` `search_feedbacks` (Ardanel : 7 retours, 1 compte) et `explain_rank` (SSO : JAL-134, 3e sur 33), une erreur (`read_need` N-999 : `isError` et la phrase, code de sortie 5) ; mêmes résultats en protocole 2025 (`--protocol-era legacy`) et 2026 |

## Avant / après

**Éval de dix questions** (avant : la passe 5 du chantier 3, même code du copilote et même état, rien n'ayant changé depuis sur ce chemin, l'écart de `list_needs` sur les besoins sans preuve ne touchant aucun besoin de cet état) :

| | Coût total | Coût par question (min · médiane · max) | Durée (min · médiane · max) | Étapes | Mesures du code |
|---|---|---|---|---|---|
| Avant (03:28 UTC) | 0,3469 $ | 0,0049 · 0,0320 · 0,0682 $ | 2,1 · 6,7 · 9,2 s | 23 | 10/10 |
| Après (04:55 UTC) | 0,3395 $ | 0,0050 · 0,0346 · 0,0712 $ | 2,5 · 7,4 · 11,4 s | 23 | 10/10 |

**Trois questions libres** (relevé complet : [`…-questions-libres.md`](../../evals/rapports/2026-11-19-copilote-borne-questions-libres.md)) :

| Question | Avant | Après |
|---|---|---|
| « Quel client nous a écrit le plus de messages, et faut-il remonter sa demande ? » (la revue) | 0,2561 $ · 14,1 s · 4 étapes | 0,1212 $ · 11,6 s · 4 étapes |
| « Que disent les clients Enterprise depuis un mois, et qu'est-ce qui revient le plus ? » | 0,0577 $ · 11,9 s · 2 | 0,0534 $ · 11,1 s · 3 |
| « Le cycle tient-il dans la capacité, et que faudrait-il sortir des Must pour qu'il tienne ? » | 0,0499 $ · 9,3 s · 2 | 0,0226 $ · 8,0 s · 2 |

**Sur les treize** : coût 0,005 · 0,038 · 0,256 $ avant, 0,005 · 0,036 · 0,121 $ après (min · médiane · max), 0,71 $ puis 0,54 $ en tout ; durée 2,1 · 7,3 · 14,1 s avant, 2,5 · 7,8 · 11,6 s après.

Lecture honnête :

- **Le plafond est divisé par deux, la médiane ne bouge pas.** Le cache ne paie qu'à partir de trois étapes : une réponse en deux étapes (la moitié de l'éval) écrit en cache le résultat de son seul outil (1,25 fois le prix d'entrée) sans jamais le relire, et coûte quelques millièmes de plus (Q1 de l'éval : 0,0682 → 0,0712 $). Les réponses longues gagnent beaucoup (la question de la revue : −53 %), et les outils resserrés rendent les étapes plus légères pour toutes (à la dernière étape de la question de la revue, 19 279 jetons lus au lieu de 27 674, dont 69 % en cache).
- **La latence dépend surtout de la rédaction de la réponse** : la dernière étape (environ 500 jetons de sortie) prend 5 à 6 s, une étape d'outil 1 à 3 s. Le maximum baisse de 2,5 s ; la médiane de l'éval monte de 0,7 s, sans cause dans le code (23 étapes de part et d'autre, et le même volume lu par le modèle à 2 % près : 220 097 jetons d'entrée avant, 223 021 après) : variation du service et Mac chargé, une seule passe de chaque côté. Je ne prétends pas avoir réduit la latence ordinaire.
- Une passe par configuration (pas de pass^k), questions et données écrites par nous ; les trois questions libres ne sont pas tirées au hasard (une de la revue, deux choisies pour solliciter les outils les plus lourds).

## Essayé, choisi, abandonné

- **Où poser le cache.** Deux façons documentées : un `cacheControl` explicite sur le dernier message à chaque étape (option d'un message ou d'une partie dans l'AI SDK, à reposer par `prepareStep`, en retirant les anciens points pour rester sous quatre), ou le cache automatique d'Anthropic (un `cache_control` au niveau de la requête, que le fournisseur déplace seul sur le dernier bloc). La documentation d'Anthropic recommande la seconde pour les conversations, et précisément « un point explicite sur le préfixe stable plus le cache automatique » pour les boucles d'agent. La page de l'AI SDK ne décrit pas l'option au niveau de la requête, mais le code installé de `@ai-sdk/anthropic` 4.0.96 la transmet telle quelle (`anthropicOptions.cacheControl` → `cache_control`). Choisi : le cache automatique, une ligne, sans comptage de points ; vérifié dans le ledger. Fenêtre de 20 positions : une étape n'ajoute que trois ou quatre positions (réflexion, appels d'outils, résultats, une suite d'appels ou de résultats comptant pour une), loin de la limite.
- **Refuser un `limit` trop grand** (schéma à 12 au plus) : le modèle demande souvent 25 (Q3 de l'éval, la question de la revue), et un refus coûte une étape de plus. Abandonné : pas de maximum dans le schéma, la valeur est ramenée à 12 et la description le dit (le modèle a ensuite demandé 12 ou moins).
- **Une note en anglais dans la réponse.** Au premier essai après le cache, la réponse à la question de la revue commençait par « Groupe Ardanel, 7 feedbacks. Look at its feedbacks. », écrite en texte avant un appel d'outil, à une étape sans réflexion (le panneau l'aurait affichée). Aucune des 40 réponses d'Opus des passes précédentes n'en avait (Sonnet en avait écrit une, en français : « Je cherche d'abord l'item… »). Écarté : la cacher dans le panneau (on cacherait aussi une vraie explication écrite avant une carte). Fait : une phrase dans la règle 8. Les douze réponses suivantes (éval et questions 2 et 3) n'en ont aucune ; c'est peu pour conclure.
- **`topOrgs` (5 organisations, un compte chacune) gardé à côté de la nouvelle liste** : doublon, retiré ; la liste `orgs` donne aussi le plan, l'ARR, le renouvellement et les identifiants à citer.

## Écarts aux consignes

- **Budget dépassé : 0,9005 $ pour 0,80 $** (+0,10 $). Les trois questions libres avant ont coûté 0,36 $, dont 0,256 $ pour celle de la revue, comme la revue l'avait mesuré ; l'éval après, obligatoire, 0,34 $ ; les trois questions après, 0,20 $. J'ai réutilisé l'éval de la passe 5 comme « avant » (0,35 $ évités), mais l'éval après a coûté autant qu'avant (réponses courtes, voir plus haut), ce que je n'avais estimé qu'au moment de la lancer. Aucun autre appel réel ensuite (MCP, e2e et navigateur sans modèle ou en rejeu).
- **La question de la revue est reconstituée** : la revue n'en cite que le début ; la fin (« et faut-il remonter sa demande ? ») vient de sa réponse (capture 09). Elle a été posée sur l'état du matin, pas sur l'état d'après le courrier de la revue.
- **La question de la revue, après, a été posée avant la phrase ajoutée à la règle 8** ; l'éval et les deux autres questions, après. Le préfixe diffère d'une phrase (environ 40 jetons, en cache) : sans effet attendu sur le coût et la durée mesurés.
- **Fichiers hors de la liste du chantier**, touchés pour le strict nécessaire : `src/ai/client.ts` (le cache de `streamTask`, le journal du serveur pour le rejeu), `src/ai/errors.ts` (`AiError.detail`), `src/server/jobs.ts` (`JobFailure`, une erreur de tâche dite telle quelle), `src/core/comprendre.ts` (`jobEndNotice`, testable), `docs/architecture.md`. Rien dans le périmètre des branchements (`store.ts`, `main.ts`, script de démo, brief, courrier, `data/**`).
- Inspecteur MCP 2.13.0 (28/10) plutôt que 2.16.0 (18/11, moins de 14 jours).

## Coût des appels réels

**0,9005 $** sur le ledger du worktree (`data/runtime/ledger.jsonl`), 16 appels de tâche, 40 appels au fournisseur, aucune erreur, aucun rejeu : questions libres avant 0,3637 $, question de la revue après 0,1212 $, éval 0,3395 $, questions 2 et 3 après 0,0760 $.

## Points faibles

- La médiane du coût et de la durée ne baisse pas ; seul le plafond est borné. Pour la latence ordinaire, les leviers restent Sonnet 5.5 (mesuré au chantier 3 : 5,7 s et deux fois moins cher, mêmes mesures du code) ou des réponses plus courtes ; non essayés ici.
- Une réponse en deux étapes coûte quelques millièmes de plus qu'avant (écriture en cache non relue).
- Un extrait de 160 caractères peut ne pas contenir la phrase à citer : le modèle doit alors lire le retour (une étape de plus).
- La note en anglais entre deux outils n'a été vue qu'une fois ; la règle ajoutée n'est vérifiée que sur douze réponses.
- Un chiffre compté par le modèle passe les contrôles s'il est petit (« 12 Should ne tiennent pas », juste, mais compté et non calculé) : limite connue.
- La démonstration MCP dépend de `pnpm dlx` (environ 10 s par commande sur ce Mac) : la préparer en diapositive.

## Pour l'orchestrateur : réenregistrer les questions de démo du copilote

- Après la fusion de 4a et des branchements, **toute réponse du copilote enregistrée avant est perdue** : le `cache_control` de chaque requête, les descriptions et schémas des outils, leurs résultats et la règle 8 changent l'empreinte de chaque étape. En rejeu, l'étape 6 afficherait « Pas de réponse enregistrée pour cette question… » ; en hybride, ces questions partiraient au modèle.
- Sur `main` fusionné seulement : `LLM_MODE=record pnpm demo:enregistrer --apres-midi` (le reste est rejoué ; seules les questions du copilote partent au modèle, de 0,02 à 0,12 $ chacune, environ 0,2 $ pour quatre ou cinq questions), puis `LLM_MODE=replay pnpm demo:enregistrer --verifier`, l'e2e du parcours, et le commit de `data/replay/copilot/` (retirer les anciens fichiers de cette tâche, que plus rien ne lit).
- Conflits probables à la fusion : `docs/architecture.md` (§ 4 et § 11, si les branchements y écrivent aussi) ; `docs/copilote.md` si 3b y décrit ses questions enregistrées.
