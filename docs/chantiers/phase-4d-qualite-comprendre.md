# Phase 4d-1 : Comprendre, le bon modèle pour lire un retour, et les deux défauts connus

> 🤖 **Mémoire des agents.** Consignes écrites par l'orchestrateur le 20/11/2026, après l'accord de Blaise pour une passe qualité (budget total du projet porté à 30 $ d'appels ; 14,93 $ dépensés avant cette passe).

## Pourquoi

1. **Le modèle de l'analyse.** Chaque retour est lu par Claude Haiku 5.5 (le moins cher : 0,10 $ / 0,50 $ par million de jetons, contre 2 / 10 pour Sonnet 5.5 et 4 / 20 pour Opus 5.5, `src/ai/prices.ts`). Blaise demande si la qualité est vraiment au rendez-vous (son autre projet utilise Opus partout). Les chiffres actuels sur l'état de démo : type juste à 79,2 % (tolérant ; 69,8 % strict), urgence exacte autour de 66 %, bruit rattaché 10,2 %. Haiku n'a jamais été comparé à Sonnet ni à Opus pour cette tâche. Règle de Blaise : la qualité d'abord ; à qualité égale (dans le bruit de mesure), le moins cher.
2. **A6** : une note commerciale qui porte deux besoins (note-06, compte rendu de QBR d'Ardanel : le hors-ligne et « le planning transmis aux maîtres d'ouvrage ») n'en donne qu'un. **A7** : un éloge (nps-0214, « Le Kanban a été adopté… Reste à fiabiliser le mobile sur chantier. ») est rattaché au hors-ligne. Détail : [`journal/2026-11-19-integration.md`](../journal/2026-11-19-integration.md), « Les deux assertions qui échouent ».

## Ce qu'il faut faire

1. **Comparer Haiku, Sonnet et Opus pour l'analyse**, avec la consigne actuelle, sur un même échantillon de la moitié « dev » : une quarantaine de retours choisis pour couvrir les canaux et les cas difficiles (plusieurs besoins dans un message, éloges avec une remarque, injections, types ambigus, urgences fortes). Mesures : type (strict et tolérant), urgence (exacte et à un cran), extraction des demandes (rappel des besoins attendus, notamment pour les messages à plusieurs besoins), citations valides, injections repérées, éloges sans demande, coût par retour, durée. Outils existants : `pnpm eval comprendre` avec `EVAL_STAGES=analyse`, `EVAL_MODEL_ANALYSE`, `EVAL_LIMIT`, le découpage `EVAL_SPLIT` (voir l'en-tête de `evals/comprendre/suite.ts`) ; ajoute ce qu'il faut pour choisir l'échantillon, sans retoucher la vérité terrain.
2. **Choisir le modèle sur ces mesures** (qualité d'abord ; à qualité égale, le moins cher), et le confirmer **une fois** sur la moitié « test », jamais vue, avec le modèle retenu (et l'actuel, pour comparer, si le budget le permet).
3. **Corriger A6 et A7 à la racine**, par des règles générales et non pour ces deux messages : un message qui porte plusieurs besoins donne une demande par besoin, chacune avec sa citation exacte ; un éloge ou une remarque vague ne devient pas une demande rattachée à un besoin précis, sauf si le texte demande clairement quelque chose. Mettre au point sur « dev », mesurer une fois sur « test ». Vérifier que les autres messages à plusieurs besoins en profitent et que rien ne régresse (type, urgence, injections, citations).
4. **Une passe complète** (analyse puis regroupement Opus) sur tout le jeu, avec le modèle et la consigne retenus, pour les mesures au niveau des besoins (pureté, couverture, bruit rattaché) et les assertions de scénario (A6 et A7 doivent passer ; les autres ne doivent pas tomber).
5. Mettre le modèle retenu dans `src/ai/config.ts`, monter la version de la consigne, et écrire la comparaison dans `docs/architecture.md` (le choix de modèle par tâche) et dans le journal.

## Ne pas faire

- **Ne pas enregistrer** (`LLM_MODE=record`) et ne pas toucher à `data/replay/**` ni à `data/demo/**` : l'enregistrement complet de la démo sera refait une seule fois après cette passe et celle des stories. Mesurer en `LLM_MODE=live` ou `hybrid`.
- Ne pas toucher aux fichiers de Formaliser (`src/ai/pipelines/formaliser/**`, `src/core/stories/**`, `evals/formaliser/**`) : un autre chantier y travaille en même temps.
- Ne pas retoucher la vérité terrain ni les données pour faire passer une assertion.

## Pratique

- Worktree `../boussole-wt/qualite-comprendre`, branche `feat/qualite-comprendre`, `.env` copié (ne jamais l'afficher).
- Commandes lourdes par `scripts/lourd.sh` (il attend aussi les gros travaux des autres projets du Mac : un seul gros travail à la fois en journée) ; fichiers temporaires préfixés `qualite-comprendre-` ; jamais de `pkill` large.
- **Budget : 4 $ d'appels réels, plafond strict.** Le ledger du worktree fait foi ; le relire avant chaque passe et estimer son coût avant de la lancer (Opus coûte environ 40 fois Haiku). Si le reste ne suffit pas pour une étape, s'arrêter et le dire.

## Fini quand

`scripts/lourd.sh pnpm check` vert ; rapports d'éval datés dans `evals/rapports/` ; `docs/journal/2026-11-20-qualite-comprendre.md` écrit (le tableau de comparaison des trois modèles, le choix et pourquoi, A6 et A7 avant / après, dev puis test, les régressions éventuelles, le coût) ; branche poussée, `git status` propre, rien d'ouvert. Rapport final de 300 mots au plus, qui commence par la réponse à la question de Blaise : Haiku suffit-il, et sinon, lequel et pour quel gain.
